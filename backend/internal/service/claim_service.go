package service

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"html"
	"log"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/microcosm-cc/bluemonday"
	"github.com/myankoi/ktemu/backend/internal/domain"
	"github.com/myankoi/ktemu/backend/internal/repository"
)

const shortCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

type ClaimService struct {
	repo       *repository.ClaimRepository
	hmacSecret []byte
	ticketTTL  time.Duration
	sanitizer  *bluemonday.Policy
}

func NewClaimService(repo *repository.ClaimRepository, hmacSecret string, ticketTTL time.Duration) *ClaimService {
	if ticketTTL <= 0 {
		ticketTTL = 48 * time.Hour
	}
	return &ClaimService{
		repo:       repo,
		hmacSecret: []byte(hmacSecret),
		ticketTTL:  ticketTTL,
		sanitizer:  bluemonday.StrictPolicy(),
	}
}

type ClaimAnswerInput struct {
	QuestionID string `json:"question_id"`
	AnswerText string `json:"answer_text"`
}

type SubmitClaimInput struct {
	ItemID     string
	ClaimantID string
	Answers    []ClaimAnswerInput
	IPAddress  string
}

type ReviewClaimInput struct {
	ClaimID    string
	FinderID   string
	Decision   string
	MeetupNote string
	ReviewNote string
	IPAddress  string
}

type VerifyHandoverInput struct {
	FinderID  string
	QRPayload string
	ShortCode string
	IPAddress string
}

func (s *ClaimService) cleanText(raw string) string {
	return strings.TrimSpace(html.UnescapeString(s.sanitizer.Sanitize(raw)))
}

func (s *ClaimService) SubmitClaim(ctx context.Context, in SubmitClaimInput) (*domain.ClaimDetail, error) {
	if _, err := uuid.Parse(in.ItemID); err != nil {
		return nil, domain.ErrNotFound("Laporan barang tidak ditemukan")
	}

	details := map[string]string{}
	if len(in.Answers) == 0 {
		details["answers"] = "Minimal satu jawaban verifikasi wajib diisi"
	}

	sanitizedAnswers := make([]repository.CreateClaimAnswerParam, 0, len(in.Answers))
	for _, a := range in.Answers {
		if _, err := uuid.Parse(a.QuestionID); err != nil {
			details["answers"] = "ID pertanyaan verifikasi tidak valid"
			break
		}
		ansText := s.cleanText(a.AnswerText)
		if len(ansText) < 2 || len(ansText) > 500 {
			details["answers"] = "Setiap jawaban verifikasi harus antara 2 sampai 500 karakter"
			break
		}
		sanitizedAnswers = append(sanitizedAnswers, repository.CreateClaimAnswerParam{
			QuestionID: a.QuestionID,
			AnswerText: ansText,
		})
	}

	if len(details) > 0 {
		return nil, domain.ErrValidation("Data klaim belum lengkap atau tidak valid", details)
	}

	return s.repo.CreateClaimTx(ctx, repository.CreateClaimParams{
		ItemID:     in.ItemID,
		ClaimantID: in.ClaimantID,
		Answers:    sanitizedAnswers,
		IPAddress:  in.IPAddress,
	})
}

func (s *ClaimService) ListMyClaims(ctx context.Context, claimantID string) ([]domain.ClaimDetail, error) {
	return s.repo.ListMyClaims(ctx, claimantID)
}

func (s *ClaimService) ListIncomingClaims(ctx context.Context, finderID, rawItemID string) ([]domain.ClaimDetail, error) {
	var itemIDPtr *string
	trimmed := strings.TrimSpace(rawItemID)
	if trimmed != "" {
		if _, err := uuid.Parse(trimmed); err != nil {
			return nil, domain.ErrNotFound("Laporan barang tidak ditemukan")
		}
		itemIDPtr = &trimmed
	}
	return s.repo.ListIncomingClaims(ctx, finderID, itemIDPtr)
}

func (s *ClaimService) ReviewClaim(ctx context.Context, in ReviewClaimInput) (*domain.ClaimDetail, error) {
	if _, err := uuid.Parse(in.ClaimID); err != nil {
		return nil, domain.ErrNotFound("Data klaim tidak ditemukan")
	}

	decision := strings.ToLower(strings.TrimSpace(in.Decision))
	meetupNote := s.cleanText(in.MeetupNote)
	reviewNote := s.cleanText(in.ReviewNote)

	details := map[string]string{}
	if decision != "approved" && decision != "rejected" {
		details["decision"] = "Keputusan harus approved atau rejected"
	}
	if decision == "approved" && (len(meetupNote) < 5 || len(meetupNote) > 500) {
		details["meetup_note"] = "Catatan titik pertemuan wajib diisi (5 sampai 500 karakter)"
	}
	if len(reviewNote) > 500 {
		details["review_note"] = "Catatan tinjauan maksimal 500 karakter"
	}
	if len(details) > 0 {
		return nil, domain.ErrValidation("Data tinjauan klaim tidak valid", details)
	}

	buildTicketFn := func(ticketID, claimID, itemID string) (repository.TicketDraft, error) {
		shortCode, err := generateShortCode()
		if err != nil {
			return repository.TicketDraft{}, err
		}
		nonce, err := generateNonceHex()
		if err != nil {
			return repository.TicketDraft{}, err
		}
		expiresAt := time.Now().UTC().Truncate(time.Second).Add(s.ticketTTL)
		sig := s.signTicket(ticketID, claimID, itemID, shortCode, nonce, expiresAt.Unix())
		return repository.TicketDraft{
			ShortCode:     shortCode,
			Nonce:         nonce,
			SignatureHMAC: sig,
			ExpiresAt:     expiresAt,
		}, nil
	}

	return s.repo.ReviewClaimTx(ctx, repository.ReviewClaimParams{
		ClaimID:       in.ClaimID,
		FinderID:      in.FinderID,
		Decision:      decision,
		MeetupNote:    meetupNote,
		ReviewNote:    reviewNote,
		IPAddress:     in.IPAddress,
		BuildTicketFn: buildTicketFn,
	})
}

func (s *ClaimService) CancelClaim(ctx context.Context, claimID, actorID, rawReason, ipAddress string) error {
	if _, err := uuid.Parse(claimID); err != nil {
		return domain.ErrNotFound("Data klaim tidak ditemukan")
	}
	reason := s.cleanText(rawReason)
	if len(reason) > 300 {
		return domain.ErrValidation("Alasan pembatalan maksimal 300 karakter", map[string]string{
			"reason": "maksimal 300 karakter",
		})
	}
	return s.repo.CancelClaimTx(ctx, claimID, actorID, reason, ipAddress)
}

func (s *ClaimService) GetClaimTicket(ctx context.Context, claimID, claimantID, ipAddress string) (*domain.ClaimTicketResponse, error) {
	if _, err := uuid.Parse(claimID); err != nil {
		return nil, domain.ErrNotFound("Data klaim tidak ditemukan")
	}

	rec, err := s.repo.GetTicketRecord(ctx, claimID, claimantID, ipAddress)
	if err != nil {
		return nil, err
	}

	payload := domain.TicketQRPayload{
		Version:   1,
		TicketID:  rec.TicketID,
		ClaimID:   rec.ClaimID,
		ItemID:    rec.ItemID,
		ShortCode: rec.ShortCode,
		Nonce:     rec.Nonce,
		ExpiresAt: rec.ExpiresAt.UTC().Unix(),
		Signature: rec.SignatureHMAC,
	}
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return nil, domain.ErrInternal("Gagal menyusun data tiket serah terima")
	}

	return &domain.ClaimTicketResponse{
		Ticket: domain.HandoverTicketSummary{
			ID:        rec.TicketID,
			ShortCode: rec.ShortCode,
			ExpiresAt: rec.ExpiresAt,
			UsedAt:    rec.UsedAt,
		},
		QRPayload:     string(payloadBytes),
		ItemID:        rec.ItemID,
		ItemTitle:     rec.ItemTitle,
		LocationLabel: rec.LocationLabel,
		MeetupNote:    rec.MeetupNote,
		Finder:        rec.Finder,
		FinderWAURL:   domain.BuildWhatsAppURL(rec.FinderPhone, rec.ItemTitle),
	}, nil
}

func (s *ClaimService) VerifyHandover(ctx context.Context, in VerifyHandoverInput) (*domain.HandoverVerifyResult, error) {
	rawQR := strings.TrimSpace(in.QRPayload)
	rawCode := strings.TrimSpace(in.ShortCode)

	if rawQR == "" && rawCode == "" {
		return nil, domain.ErrValidation("Pindai QR atau masukkan kode serah terima terlebih dahulu", map[string]string{
			"handover": "qr_payload atau short_code wajib diisi",
		})
	}

	if rawQR != "" {
		var payload domain.TicketQRPayload
		if err := json.Unmarshal([]byte(rawQR), &payload); err != nil {
			return nil, domain.ErrValidation("Format QR serah terima tidak dikenali", nil)
		}
		if payload.Version != 1 || payload.TicketID == "" || len(payload.Nonce) != 32 || len(payload.Signature) != 64 {
			return nil, domain.ErrValidation("Struktur QR serah terima tidak valid", nil)
		}
		if _, err := uuid.Parse(payload.TicketID); err != nil {
			return nil, domain.ErrValidation("Identitas tiket pada QR tidak valid", nil)
		}

		return s.repo.VerifyHandoverTx(ctx, repository.VerifyHandoverParams{
			FinderID:        in.FinderID,
			Method:          "qr",
			TicketID:        payload.TicketID,
			Nonce:           payload.Nonce,
			Signature:       payload.Signature,
			IPAddress:       in.IPAddress,
			VerifySignature: s.verifyTicketSignature,
		})
	}

	normalizedCode, ok := normalizeShortCode(rawCode)
	if !ok {
		return nil, domain.ErrValidation("Format kode harus KTM-XXXX-XXXX", map[string]string{
			"short_code": "gunakan format KTM-XXXX-XXXX",
		})
	}

	return s.repo.VerifyHandoverTx(ctx, repository.VerifyHandoverParams{
		FinderID:  in.FinderID,
		Method:    "short_code",
		ShortCode: normalizedCode,
		IPAddress: in.IPAddress,
	})
}

func (s *ClaimService) StartAutoExpireWorker(ctx context.Context, interval time.Duration) {
	if interval <= 0 {
		interval = 5 * time.Minute
	}
	go func() {
		runOnce := func() {
			runCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
			defer cancel()
			expired, err := s.repo.ExpireStaleTickets(runCtx)
			if err != nil {
				log.Printf("auto-expire tickets error: %v", err)
				return
			}
			if expired > 0 {
				log.Printf("auto-expired %d stale handover ticket(s)", expired)
			}
		}

		runOnce()
		ticker := time.NewTicker(interval)
		defer ticker.Stop()

		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				runOnce()
			}
		}
	}()
}

func (s *ClaimService) signTicket(ticketID, claimID, itemID, shortCode, nonce string, expiresAtUnix int64) string {
	msg := domain.CanonicalTicketMessage(ticketID, claimID, itemID, shortCode, nonce, expiresAtUnix)
	mac := hmac.New(sha256.New, s.hmacSecret)
	mac.Write([]byte(msg))
	return hex.EncodeToString(mac.Sum(nil))
}

func (s *ClaimService) verifyTicketSignature(ticketID, claimID, itemID, shortCode, nonce string, expiresAtUnix int64, providedSig, storedSig string) bool {
	expected := s.signTicket(ticketID, claimID, itemID, shortCode, nonce, expiresAtUnix)
	pBytes := []byte(strings.ToLower(strings.TrimSpace(providedSig)))
	sBytes := []byte(strings.ToLower(strings.TrimSpace(storedSig)))
	eBytes := []byte(expected)
	return hmac.Equal(pBytes, eBytes) && hmac.Equal(sBytes, eBytes)
}

func generateNonceHex() (string, error) {
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

func generateShortCode() (string, error) {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	chars := make([]byte, 8)
	for i, b := range buf {
		chars[i] = shortCodeAlphabet[b&31]
	}
	return "KTM-" + string(chars[0:4]) + "-" + string(chars[4:8]), nil
}

func normalizeShortCode(raw string) (string, bool) {
	cleaned := strings.ToUpper(strings.TrimSpace(raw))
	cleaned = strings.ReplaceAll(cleaned, "-", "")
	cleaned = strings.ReplaceAll(cleaned, " ", "")

	var codePart string
	if len(cleaned) == 11 && strings.HasPrefix(cleaned, "KTM") {
		codePart = cleaned[3:]
	} else if len(cleaned) == 8 {
		codePart = cleaned
	} else {
		return "", false
	}

	for i := 0; i < len(codePart); i++ {
		if !strings.ContainsRune(shortCodeAlphabet, rune(codePart[i])) {
			return "", false
		}
	}
	return "KTM-" + codePart[0:4] + "-" + codePart[4:8], true
}
