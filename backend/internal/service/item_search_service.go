package service

import (
	"context"
	"strings"
	"sync"

	"github.com/google/uuid"
	"github.com/myankoi/ktemu/backend/internal/domain"
	"github.com/myankoi/ktemu/backend/internal/repository"
)

type PublicListInput struct {
	Type     string
	Category string
	HasGeo   bool
	Lat      float64
	Lng      float64
	RadiusKm float64
	Page     int
	Limit    int
}

type SearchItemsInput struct {
	Query      string
	ImageBytes []byte
	Type       string
	Category   string
	HasGeo     bool
	Lat        float64
	Lng        float64
	RadiusKm   float64
}

func clampRadius(r float64) float64 {
	if r <= 0 {
		return 10
	}
	if r > 50 {
		return 50
	}
	return r
}

func (s *ItemService) ListPublicItems(ctx context.Context, in PublicListInput) ([]domain.PublicItem, int, error) {
	itemType := strings.ToLower(strings.TrimSpace(in.Type))
	if itemType != "" && itemType != "found" && itemType != "lost" {
		return nil, 0, domain.ErrValidation("Filter tipe tidak valid", nil)
	}
	cat := strings.TrimSpace(in.Category)
	if cat != "" && !domain.IsValidCategory(cat) {
		return nil, 0, domain.ErrValidation("Filter kategori tidak valid", nil)
	}

	page := in.Page
	if page < 1 {
		page = 1
	}
	limit := in.Limit
	if limit < 1 || limit > 50 {
		limit = 20
	}

	items, total, err := s.repo.ListPublicItems(ctx, repository.PublicListFilter{
		Type:     itemType,
		Category: cat,
		HasGeo:   in.HasGeo,
		Lat:      in.Lat,
		Lng:      in.Lng,
		RadiusKm: clampRadius(in.RadiusKm),
		Page:     page,
		Limit:    limit,
	})
	if err != nil {
		return nil, 0, domain.ErrInternal("Gagal memuat daftar laporan peta")
	}
	return items, total, nil
}

func (s *ItemService) SearchItems(ctx context.Context, in SearchItemsInput) ([]domain.PublicItem, error) {
	query := s.cleanText(in.Query)
	hasText := len(query) > 0
	hasImage := len(in.ImageBytes) > 0

	if !hasText && !hasImage {
		return nil, domain.ErrValidation("Masukkan kata kunci atau unggah foto untuk mencari", nil)
	}

	itemType := strings.ToLower(strings.TrimSpace(in.Type))
	if itemType == "" {
		itemType = "found"
	}
	if itemType != "found" && itemType != "lost" && itemType != "all" {
		return nil, domain.ErrValidation("Tipe pencarian tidak valid", nil)
	}
	if itemType == "all" {
		itemType = ""
	}

	cat := strings.TrimSpace(in.Category)
	if cat != "" && !domain.IsValidCategory(cat) {
		return nil, domain.ErrValidation("Kategori pencarian tidak valid", nil)
	}

	var searchJPEG []byte
	if hasImage {
		var err error
		searchJPEG, err = s.images.PrepareSearchJPEG(in.ImageBytes)
		if err != nil {
			return nil, err
		}
	}

	var (
		txtVec []float32
		imgVec []float32
		txtErr error
		imgErr error
		wg     sync.WaitGroup
	)
	if hasText {
		wg.Add(1)
		go func() {
			defer wg.Done()
			txtVec, txtErr = s.embed.EmbedText(ctx, query)
		}()
	}
	if hasImage {
		wg.Add(1)
		go func() {
			defer wg.Done()
			imgVec, imgErr = s.embed.EmbedImage(ctx, searchJPEG)
		}()
	}
	wg.Wait()

	if txtErr != nil || imgErr != nil {
		return nil, domain.ErrInternal("Gagal memproses pencarian visual, coba lagi sebentar")
	}

	imgLiteral := domain.FormatVector(domain.L2Normalize(imgVec))
	txtLiteral := domain.FormatVector(domain.L2Normalize(txtVec))
	if imgLiteral == nil && txtLiteral == nil {
		return nil, domain.ErrInternal("Vektor pencarian tidak valid")
	}

	minVisual := 0.12
	if cat != "" {
		minVisual = 0.0
	}

	results, err := s.repo.HybridSearch(ctx, repository.HybridSearchParams{
		QueryImageVector: imgLiteral,
		QueryTextVector:  txtLiteral,
		QueryText:        query,
		Type:             itemType,
		Category:         cat,
		HasGeo:           in.HasGeo,
		Lat:              in.Lat,
		Lng:              in.Lng,
		RadiusKm:         clampRadius(in.RadiusKm),
		MinVisualScore:   minVisual,
		Limit:            20,
	})
	if err != nil {
		return nil, domain.ErrInternal("Gagal mencari barang mirip")
	}
	return results, nil
}

func (s *ItemService) GetItemDetail(ctx context.Context, itemID string, viewer *domain.User) (*domain.ItemDetail, error) {
	if _, err := uuid.Parse(itemID); err != nil {
		return nil, domain.ErrNotFound("Laporan barang tidak ditemukan")
	}
	detail, err := s.repo.GetItemDetail(ctx, itemID, viewer)
	if err != nil {
		return nil, domain.ErrInternal("Gagal memuat detail barang")
	}
	if detail == nil {
		return nil, domain.ErrNotFound("Laporan barang tidak ditemukan")
	}
	return detail, nil
}

func (s *ItemService) GetLostItemMatches(ctx context.Context, itemID, callerID string) ([]domain.PublicItem, error) {
	if _, err := uuid.Parse(itemID); err != nil {
		return nil, domain.ErrNotFound("Laporan kehilangan tidak ditemukan")
	}
	mc, err := s.repo.GetItemMatchContext(ctx, itemID)
	if err != nil {
		return nil, domain.ErrInternal("Gagal memuat data pencocokan")
	}
	if mc == nil {
		return nil, domain.ErrNotFound("Laporan kehilangan tidak ditemukan")
	}
	if mc.ReporterID != callerID {
		return nil, domain.ErrForbidden("Hanya pemilik laporan yang bisa melihat kecocokan otomatis")
	}
	if mc.ItemType != "lost" {
		return nil, domain.ErrValidation("Pencocokan otomatis hanya tersedia untuk laporan kehilangan", nil)
	}

	matches, err := s.repo.HybridSearch(ctx, repository.HybridSearchParams{
		QueryImageVector: mc.ImageVector,
		QueryTextVector:  mc.TextVector,
		QueryText:        mc.Title + " " + mc.Description,
		Type:             "found",
		HasGeo:           true,
		Lat:              mc.Lat,
		Lng:              mc.Lng,
		RadiusKm:         25,
		MinVisualScore:   0.15,
		Limit:            10,
	})
	if err != nil {
		return nil, domain.ErrInternal("Gagal mencari kecocokan temuan")
	}
	return matches, nil
}

func (s *ItemService) FlagItem(ctx context.Context, itemID, actorID, rawReason, ip string) error {
	if _, err := uuid.Parse(itemID); err != nil {
		return domain.ErrNotFound("Laporan tidak ditemukan")
	}
	reason := s.cleanText(rawReason)
	if len(reason) < 3 || len(reason) > 160 {
		return domain.ErrValidation("Tuliskan alasan pelaporan minimal 3 karakter", map[string]string{
			"reason": "wajib diisi 3 sampai 160 karakter",
		})
	}

	item, err := s.repo.GetByID(ctx, itemID)
	if err != nil {
		return domain.ErrInternal("Gagal memeriksa laporan")
	}
	if item == nil {
		return domain.ErrNotFound("Laporan tidak ditemukan")
	}
	if item.ReporterID == actorID {
		return domain.ErrForbidden("Kamu tidak bisa menandai laporan milik sendiri")
	}
	return s.repo.FlagItemTx(ctx, itemID, actorID, reason, ip)
}
