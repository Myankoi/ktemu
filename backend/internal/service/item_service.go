package service

import (
	"context"
	"fmt"
	"html"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/microcosm-cc/bluemonday"
	"github.com/myankoi/ktemu/backend/internal/domain"
	"github.com/myankoi/ktemu/backend/internal/repository"
)

type ItemService struct {
	repo      *repository.ItemRepository
	images    *ImagePipeline
	embed     *EmbedClient
	sanitizer *bluemonday.Policy
}

type QuestionInput struct {
	QuestionText string `json:"question_text"`
	ExpectedHint string `json:"expected_hint"`
}

type CreateItemInput struct {
	ReporterID    string
	Type          string
	Title         string
	Description   string
	Category      string
	Latitude      float64
	Longitude     float64
	LocationLabel string
	EventTime     time.Time
	IsBlurred     bool
	ImageBytes    []byte
	Questions     []QuestionInput
	IPAddress     string
}

func NewItemService(repo *repository.ItemRepository, images *ImagePipeline, embed *EmbedClient) *ItemService {
	return &ItemService{
		repo:      repo,
		images:    images,
		embed:     embed,
		sanitizer: bluemonday.StrictPolicy(),
	}
}

func (s *ItemService) cleanText(raw string) string {
	return strings.TrimSpace(html.UnescapeString(s.sanitizer.Sanitize(raw)))
}

func (s *ItemService) CreateItem(ctx context.Context, in CreateItemInput) (*domain.Item, error) {
	details := map[string]string{}

	itemType := strings.ToLower(strings.TrimSpace(in.Type))
	if itemType != "found" && itemType != "lost" {
		details["type"] = "Tipe laporan harus temuan atau hilang"
	}

	title := s.cleanText(in.Title)
	if len(title) < 3 || len(title) > 120 {
		details["title"] = "Nama barang harus 3 sampai 120 karakter"
	}

	description := s.cleanText(in.Description)
	if len(description) < 10 || len(description) > 2000 {
		details["description"] = "Deskripsi harus 10 sampai 2000 karakter"
	}

	category := strings.TrimSpace(in.Category)
	if !domain.IsValidCategory(category) {
		details["category"] = "Pilih kategori barang yang tersedia"
	}

	if in.Latitude < -90 || in.Latitude > 90 || in.Longitude < -180 || in.Longitude > 180 || (in.Latitude == 0 && in.Longitude == 0) {
		details["location"] = "Tentukan titik lokasi di peta terlebih dahulu"
	}

	locationLabel := s.cleanText(in.LocationLabel)
	if len(locationLabel) < 2 || len(locationLabel) > 160 {
		details["location_label"] = "Nama area lokasi wajib diisi"
	}

	eventTime := in.EventTime
	if eventTime.IsZero() {
		eventTime = time.Now()
	}
	if eventTime.After(time.Now().Add(1 * time.Hour)) {
		details["event_time"] = "Waktu kejadian tidak boleh di masa depan"
	}

	if itemType == "found" && len(in.ImageBytes) == 0 {
		details["image"] = "Foto barang wajib diunggah untuk laporan temuan"
	}

	cleanQuestions := make([]domain.ItemQuestion, 0, 2)
	if itemType == "found" {
		if len(in.Questions) < 1 || len(in.Questions) > 2 {
			details["questions"] = "Tambahkan 1 atau 2 pertanyaan ciri rahasia"
		} else {
			for i, q := range in.Questions {
				qt := s.cleanText(q.QuestionText)
				eh := s.cleanText(q.ExpectedHint)
				if len(qt) < 5 || len(qt) > 200 || len(eh) < 1 || len(eh) > 200 {
					details[fmt.Sprintf("question_%d", i+1)] = "Pertanyaan minimal 5 karakter dan jawaban patokan wajib diisi"
				} else {
					cleanQuestions = append(cleanQuestions, domain.ItemQuestion{
						QuestionText: qt,
						ExpectedHint: eh,
						SortOrder:    i + 1,
					})
				}
			}
		}
	}

	if len(details) > 0 {
		return nil, domain.ErrValidation("Periksa kembali detail laporanmu", details)
	}

	var processed *ProcessedImage
	if len(in.ImageBytes) > 0 {
		var err error
		processed, err = s.images.ProcessAndSave(in.ImageBytes, in.IsBlurred)
		if err != nil {
			return nil, err
		}
	}

	embedText := fmt.Sprintf("%s. %s. Kategori: %s", title, description, domain.CategoryLabel(category))
	var (
		txtVec []float32
		imgVec []float32
		txtErr error
		imgErr error
		wg     sync.WaitGroup
	)

	wg.Add(1)
	go func() {
		defer wg.Done()
		txtVec, txtErr = s.embed.EmbedText(ctx, embedText)
	}()

	if processed != nil {
		wg.Add(1)
		go func() {
			defer wg.Done()
			imgVec, imgErr = s.embed.EmbedImage(ctx, processed.CleanJPEG)
		}()
	}

	wg.Wait()

	if txtErr != nil || imgErr != nil {
		if processed != nil {
			s.images.Cleanup(processed.FileName)
		}
		return nil, domain.ErrInternal("Gagal memetakan ciri visual barang, coba beberapa saat lagi")
	}

	txtVec = domain.L2Normalize(txtVec)
	if len(imgVec) > 0 {
		imgVec = domain.L2Normalize(imgVec)
	}
	fusedVec := domain.FuseVectors(imgVec, txtVec, 0.5)

	item := domain.Item{
		ReporterID:    in.ReporterID,
		Type:          itemType,
		Title:         title,
		Description:   description,
		Category:      category,
		Latitude:      in.Latitude,
		Longitude:     in.Longitude,
		LocationLabel: locationLabel,
		EventTime:     eventTime,
		IsBlurred:     in.IsBlurred,
	}
	if processed != nil {
		priv := processed.PrivatePath
		pub := processed.PublicPath
		item.ImagePrivatePath = &priv
		item.ImagePublicPath = &pub
	}

	saved, err := s.repo.CreateItemTx(ctx, repository.CreateItemParams{
		Item:         item,
		ImageVec:     domain.FormatVector(imgVec),
		TextVec:      domain.FormatVector(txtVec),
		FusedVec:     domain.FormatVector(fusedVec),
		Questions:    cleanQuestions,
		IPAddress:    in.IPAddress,
		StrippedEXIF: processed != nil,
	})
	if err != nil {
		if processed != nil {
			s.images.Cleanup(processed.FileName)
		}
		return nil, domain.ErrInternal("Gagal menyimpan laporan barang")
	}

	return saved, nil
}

func (s *ItemService) ListMyItems(ctx context.Context, reporterID string) ([]domain.Item, error) {
	items, err := s.repo.ListByReporter(ctx, reporterID)
	if err != nil {
		return nil, domain.ErrInternal("Gagal memuat riwayat laporan")
	}
	return items, nil
}

func (s *ItemService) UpdateStatus(ctx context.Context, itemID, reporterID, newStatus string) (*domain.Item, error) {
	if _, err := uuid.Parse(itemID); err != nil {
		return nil, domain.ErrNotFound("Laporan tidak ditemukan")
	}
	if newStatus != "open" && newStatus != "archived" {
		return nil, domain.ErrValidation("Status laporan tidak valid", map[string]string{
			"status": "harus open atau archived",
		})
	}

	existing, err := s.repo.GetByID(ctx, itemID)
	if err != nil {
		return nil, domain.ErrInternal("Gagal memeriksa laporan")
	}
	if existing == nil {
		return nil, domain.ErrNotFound("Laporan tidak ditemukan")
	}
	if existing.ReporterID != reporterID {
		return nil, domain.ErrForbidden("Kamu tidak memiliki akses mengubah laporan ini")
	}
	if existing.Status == "claimed" || existing.Status == "returned" {
		return nil, domain.ErrConflict("ITEM_NOT_OPEN", "Laporan yang sedang diklaim atau sudah kembali tidak bisa diubah")
	}

	updated, err := s.repo.UpdateStatus(ctx, itemID, reporterID, newStatus)
	if err != nil || updated == nil {
		return nil, domain.ErrInternal("Gagal memperbarui status laporan")
	}
	return updated, nil
}

func (s *ItemService) ResolveAuthorizedOriginalImage(ctx context.Context, itemID string, caller *domain.User) (string, error) {
	if _, err := uuid.Parse(itemID); err != nil {
		return "", domain.ErrNotFound("Foto tidak ditemukan")
	}

	item, err := s.repo.GetByID(ctx, itemID)
	if err != nil {
		return "", domain.ErrInternal("Gagal memuat informasi foto")
	}
	if item == nil || item.ImagePrivatePath == nil || *item.ImagePrivatePath == "" {
		return "", domain.ErrNotFound("Foto asli tidak tersedia")
	}

	allowed := caller.Role == "admin" || item.ReporterID == caller.ID
	if !allowed {
		ok, err := s.repo.HasApprovedOrCompletedClaim(ctx, item.ID, caller.ID)
		if err != nil {
			return "", domain.ErrInternal("Gagal memeriksa hak akses foto")
		}
		allowed = ok
	}
	if !allowed {
		return "", domain.ErrForbidden("Foto asli hanya terbuka bagi pemilik laporan atau pengklaim yang disetujui")
	}

	return s.images.ResolvePrivateFile(*item.ImagePrivatePath), nil
}
