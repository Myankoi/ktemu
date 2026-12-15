package repository

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/myankoi/ktemu/backend/internal/domain"
)

type ClaimRepository struct {
	pool *pgxpool.Pool
}

func NewClaimRepository(pool *pgxpool.Pool) *ClaimRepository {
	return &ClaimRepository{pool: pool}
}

type CreateClaimAnswerParam struct {
	QuestionID string
	AnswerText string
}

type CreateClaimParams struct {
	ItemID     string
	ClaimantID string
	Answers    []CreateClaimAnswerParam
	IPAddress  string
}

type TicketDraft struct {
	ShortCode     string
	Nonce         string
	SignatureHMAC string
	ExpiresAt     time.Time
}

type TicketBuilderFunc func(ticketID, claimID, itemID string) (TicketDraft, error)

type ReviewClaimParams struct {
	ClaimID       string
	FinderID      string
	Decision      string
	MeetupNote    string
	ReviewNote    string
	IPAddress     string
	BuildTicketFn TicketBuilderFunc
}

type TicketRecord struct {
	TicketID      string
	ClaimID       string
	ItemID        string
	ItemTitle     string
	LocationLabel string
	ClaimantID    string
	ClaimStatus   string
	MeetupNote    *string
	ShortCode     string
	Nonce         string
	SignatureHMAC string
	ExpiresAt     time.Time
	UsedAt        *time.Time
	Finder        domain.ClaimParty
	FinderPhone   string
}

type VerifySignatureFunc func(ticketID, claimID, itemID, shortCode, nonce string, expiresAtUnix int64, providedSig, storedSig string) bool

type VerifyHandoverParams struct {
	FinderID        string
	Method          string
	TicketID        string
	ShortCode       string
	Nonce           string
	Signature       string
	IPAddress       string
	VerifySignature VerifySignatureFunc
}

func (r *ClaimRepository) CreateClaimTx(ctx context.Context, p CreateClaimParams) (*domain.ClaimDetail, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		itemReporterID string
		itemType       string
		itemStatus     string
		itemSummary    domain.ClaimItemSummary
		imagePubPath   *string
	)
	const lockItemQ = `
		SELECT id, reporter_id, type, status, title, category, location_label, is_blurred, image_public_path
		FROM items
		WHERE id = $1
		FOR UPDATE
	`
	err = tx.QueryRow(ctx, lockItemQ, p.ItemID).Scan(
		&itemSummary.ID, &itemReporterID, &itemType, &itemStatus,
		&itemSummary.Title, &itemSummary.Category, &itemSummary.LocationLabel,
		&itemSummary.IsBlurred, &imagePubPath,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound("Laporan barang tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	itemSummary.Status = itemStatus
	itemSummary.ImagePublicURL = buildPublicImageURL(imagePubPath)

	if itemType != "found" {
		return nil, domain.ErrValidation("Hanya laporan barang temuan yang dapat diklaim", nil)
	}
	if itemStatus != "open" {
		return nil, domain.ErrConflict("ITEM_NOT_AVAILABLE", "Barang ini sedang dalam proses serah terima atau sudah kembali ke pemiliknya")
	}
	if itemReporterID == p.ClaimantID {
		return nil, domain.ErrForbidden("Kamu tidak dapat mengklaim laporan temuan milikmu sendiri")
	}

	const listQuestionsQ = `
		SELECT id, question_text, sort_order
		FROM item_questions
		WHERE item_id = $1
		ORDER BY sort_order ASC
	`
	qRows, err := tx.Query(ctx, listQuestionsQ, p.ItemID)
	if err != nil {
		return nil, err
	}
	type reqQuestion struct {
		ID        string
		Text      string
		SortOrder int
	}
	reqQuestions := make([]reqQuestion, 0)
	reqSet := make(map[string]reqQuestion)
	for qRows.Next() {
		var rq reqQuestion
		if err := qRows.Scan(&rq.ID, &rq.Text, &rq.SortOrder); err != nil {
			qRows.Close()
			return nil, err
		}
		reqQuestions = append(reqQuestions, rq)
		reqSet[rq.ID] = rq
	}
	qRows.Close()
	if err := qRows.Err(); err != nil {
		return nil, err
	}

	answerMap := make(map[string]string, len(p.Answers))
	for _, ans := range p.Answers {
		if _, ok := reqSet[ans.QuestionID]; !ok {
			return nil, domain.ErrValidation("Pertanyaan verifikasi tidak cocok dengan laporan ini", map[string]string{
				"answers": "terdapat pertanyaan yang tidak valid",
			})
		}
		answerMap[ans.QuestionID] = ans.AnswerText
	}
	for _, rq := range reqQuestions {
		if strings.TrimSpace(answerMap[rq.ID]) == "" {
			return nil, domain.ErrValidation("Semua pertanyaan verifikasi wajib dijawab", map[string]string{
				"answers": "lengkapi seluruh jawaban pertanyaan verifikasi",
			})
		}
	}

	const checkClaimsQ = `
		SELECT status, attempt_no
		FROM claims
		WHERE item_id = $1 AND claimant_id = $2
		ORDER BY attempt_no DESC
	`
	cRows, err := tx.Query(ctx, checkClaimsQ, p.ItemID, p.ClaimantID)
	if err != nil {
		return nil, err
	}
	maxAttempt := 0
	for cRows.Next() {
		var st string
		var att int
		if err := cRows.Scan(&st, &att); err != nil {
			cRows.Close()
			return nil, err
		}
		if st == "pending" || st == "approved" {
			cRows.Close()
			return nil, domain.ErrConflict("ACTIVE_CLAIM_EXISTS", "Kamu masih memiliki klaim aktif untuk barang ini")
		}
		if att > maxAttempt {
			maxAttempt = att
		}
	}
	cRows.Close()
	if err := cRows.Err(); err != nil {
		return nil, err
	}
	if maxAttempt >= 2 {
		return nil, domain.ErrConflict("CLAIM_LIMIT_REACHED", "Batas maksimal 2 kali percobaan klaim untuk barang ini telah tercapai")
	}

	nextAttempt := maxAttempt + 1
	var out domain.ClaimDetail
	const insertClaimQ = `
		INSERT INTO claims (item_id, claimant_id, attempt_no, status)
		VALUES ($1, $2, $3, 'pending')
		RETURNING id, item_id, claimant_id, attempt_no, status, created_at
	`
	if err := tx.QueryRow(ctx, insertClaimQ, p.ItemID, p.ClaimantID, nextAttempt).Scan(
		&out.ID, &out.ItemID, &out.ClaimantID, &out.AttemptNo, &out.Status, &out.CreatedAt,
	); err != nil {
		return nil, err
	}
	out.Item = itemSummary
	out.Answers = make([]domain.ClaimAnswer, 0, len(reqQuestions))

	const insertAnswerQ = `
		INSERT INTO claim_answers (claim_id, question_id, answer_text)
		VALUES ($1, $2, $3)
	`
	for _, rq := range reqQuestions {
		ansText := answerMap[rq.ID]
		if _, err := tx.Exec(ctx, insertAnswerQ, out.ID, rq.ID, ansText); err != nil {
			return nil, err
		}
		out.Answers = append(out.Answers, domain.ClaimAnswer{
			QuestionID:   rq.ID,
			QuestionText: rq.Text,
			AnswerText:   ansText,
			SortOrder:    rq.SortOrder,
		})
	}

	meta, _ := json.Marshal(map[string]any{
		"item_id":    out.ItemID,
		"attempt_no": out.AttemptNo,
	})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'CLAIM_SUBMITTED', 'claim', $2, $3, $4)
	`, p.ClaimantID, out.ID, p.IPAddress, meta); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *ClaimRepository) ListMyClaims(ctx context.Context, claimantID string) ([]domain.ClaimDetail, error) {
	const q = `
		SELECT
			c.id, c.item_id, c.claimant_id, c.attempt_no, c.status,
			c.meetup_note, c.review_note, c.created_at, c.reviewed_at,
			i.title, i.category, i.location_label, i.status, i.is_blurred, i.image_public_path,
			finder.id, finder.name, finder.avatar_mood, finder.phone,
			ht.id, ht.short_code, ht.expires_at, ht.used_at
		FROM claims c
		JOIN items i ON i.id = c.item_id
		JOIN users finder ON finder.id = i.reporter_id
		LEFT JOIN handover_tickets ht ON ht.claim_id = c.id
		WHERE c.claimant_id = $1
		ORDER BY c.created_at DESC
	`
	rows, err := r.pool.Query(ctx, q, claimantID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	claims := make([]domain.ClaimDetail, 0)
	claimIDs := make([]string, 0)

	for rows.Next() {
		var (
			cd           domain.ClaimDetail
			finder       domain.ClaimParty
			finderPhone  string
			imagePubPath *string
			ticketID     *string
			shortCode    *string
			expiresAt    *time.Time
			usedAt       *time.Time
		)
		if err := rows.Scan(
			&cd.ID, &cd.ItemID, &cd.ClaimantID, &cd.AttemptNo, &cd.Status,
			&cd.MeetupNote, &cd.ReviewNote, &cd.CreatedAt, &cd.ReviewedAt,
			&cd.Item.Title, &cd.Item.Category, &cd.Item.LocationLabel, &cd.Item.Status, &cd.Item.IsBlurred, &imagePubPath,
			&finder.ID, &finder.Name, &finder.AvatarMood, &finderPhone,
			&ticketID, &shortCode, &expiresAt, &usedAt,
		); err != nil {
			return nil, err
		}
		cd.Item.ID = cd.ItemID
		cd.Item.ImagePublicURL = buildPublicImageURL(imagePubPath)
		cd.Finder = &finder

		if ticketID != nil && shortCode != nil && expiresAt != nil {
			cd.Ticket = &domain.HandoverTicketSummary{
				ID:        *ticketID,
				ShortCode: *shortCode,
				ExpiresAt: *expiresAt,
				UsedAt:    usedAt,
			}
		}
		if cd.Status == "approved" {
			waURL := domain.BuildWhatsAppURL(finderPhone, cd.Item.Title)
			cd.FinderWAURL = &waURL
		}

		claims = append(claims, cd)
		claimIDs = append(claimIDs, cd.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if err := r.attachAnswers(ctx, claims, claimIDs, false); err != nil {
		return nil, err
	}
	return claims, nil
}

func (r *ClaimRepository) ListIncomingClaims(ctx context.Context, finderID string, itemID *string) ([]domain.ClaimDetail, error) {
	const q = `
		SELECT
			c.id, c.item_id, c.claimant_id, c.attempt_no, c.status,
			c.meetup_note, c.review_note, c.created_at, c.reviewed_at,
			i.title, i.category, i.location_label, i.status, i.is_blurred, i.image_public_path,
			claimant.id, claimant.name, claimant.avatar_mood,
			ht.id, ht.short_code, ht.expires_at, ht.used_at
		FROM claims c
		JOIN items i ON i.id = c.item_id
		JOIN users claimant ON claimant.id = c.claimant_id
		LEFT JOIN handover_tickets ht ON ht.claim_id = c.id
		WHERE i.reporter_id = $1
		  AND ($2::uuid IS NULL OR i.id = $2::uuid)
		ORDER BY
			CASE c.status
				WHEN 'pending' THEN 0
				WHEN 'approved' THEN 1
				ELSE 2
			END,
			c.created_at DESC
	`
	rows, err := r.pool.Query(ctx, q, finderID, itemID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	claims := make([]domain.ClaimDetail, 0)
	claimIDs := make([]string, 0)

	for rows.Next() {
		var (
			cd           domain.ClaimDetail
			claimant     domain.ClaimParty
			imagePubPath *string
			ticketID     *string
			shortCode    *string
			expiresAt    *time.Time
			usedAt       *time.Time
		)
		if err := rows.Scan(
			&cd.ID, &cd.ItemID, &cd.ClaimantID, &cd.AttemptNo, &cd.Status,
			&cd.MeetupNote, &cd.ReviewNote, &cd.CreatedAt, &cd.ReviewedAt,
			&cd.Item.Title, &cd.Item.Category, &cd.Item.LocationLabel, &cd.Item.Status, &cd.Item.IsBlurred, &imagePubPath,
			&claimant.ID, &claimant.Name, &claimant.AvatarMood,
			&ticketID, &shortCode, &expiresAt, &usedAt,
		); err != nil {
			return nil, err
		}
		cd.Item.ID = cd.ItemID
		cd.Item.ImagePublicURL = buildPublicImageURL(imagePubPath)
		cd.Claimant = &claimant

		if ticketID != nil && shortCode != nil && expiresAt != nil {
			cd.Ticket = &domain.HandoverTicketSummary{
				ID:        *ticketID,
				ShortCode: *shortCode,
				ExpiresAt: *expiresAt,
				UsedAt:    usedAt,
			}
		}

		claims = append(claims, cd)
		claimIDs = append(claimIDs, cd.ID)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	if err := r.attachAnswers(ctx, claims, claimIDs, true); err != nil {
		return nil, err
	}
	return claims, nil
}

func (r *ClaimRepository) ReviewClaimTx(ctx context.Context, p ReviewClaimParams) (*domain.ClaimDetail, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		claimID      string
		itemID       string
		claimantID   string
		attemptNo    int
		claimStatus  string
		createdAt    time.Time
		reporterID   string
		itemStatus   string
		itemTitle    string
		itemCategory string
		locationLbl  string
		isBlurred    bool
		imagePubPath *string
	)
	const lockQ = `
		SELECT
			c.id, c.item_id, c.claimant_id, c.attempt_no, c.status, c.created_at,
			i.reporter_id, i.status, i.title, i.category, i.location_label, i.is_blurred, i.image_public_path
		FROM claims c
		JOIN items i ON i.id = c.item_id
		WHERE c.id = $1
		FOR UPDATE OF c, i
	`
	err = tx.QueryRow(ctx, lockQ, p.ClaimID).Scan(
		&claimID, &itemID, &claimantID, &attemptNo, &claimStatus, &createdAt,
		&reporterID, &itemStatus, &itemTitle, &itemCategory, &locationLbl, &isBlurred, &imagePubPath,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound("Data klaim tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if reporterID != p.FinderID {
		return nil, domain.ErrForbidden("Hanya penemu barang yang dapat meninjau klaim ini")
	}
	if claimStatus != "pending" {
		return nil, domain.ErrConflict("CLAIM_ALREADY_REVIEWED", "Klaim ini sudah ditinjau sebelumnya")
	}

	now := time.Now()
	out := domain.ClaimDetail{
		ID:         claimID,
		ItemID:     itemID,
		ClaimantID: claimantID,
		AttemptNo:  attemptNo,
		CreatedAt:  createdAt,
		ReviewedAt: &now,
		Item: domain.ClaimItemSummary{
			ID:             itemID,
			Title:          itemTitle,
			Category:       itemCategory,
			LocationLabel:  locationLbl,
			Status:         itemStatus,
			IsBlurred:      isBlurred,
			ImagePublicURL: buildPublicImageURL(imagePubPath),
		},
	}

	if p.Decision == "rejected" {
		var revNote *string
		if p.ReviewNote != "" {
			n := p.ReviewNote
			revNote = &n
		}
		if _, err := tx.Exec(ctx, `
			UPDATE claims
			SET status = 'rejected', review_note = $2, reviewed_at = $3
			WHERE id = $1
		`, claimID, revNote, now); err != nil {
			return nil, err
		}

		meta, _ := json.Marshal(map[string]any{"item_id": itemID})
		if _, err := tx.Exec(ctx, `
			INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
			VALUES ($1, 'CLAIM_REJECTED', 'claim', $2, $3, $4)
		`, p.FinderID, claimID, p.IPAddress, meta); err != nil {
			return nil, err
		}

		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}
		out.Status = "rejected"
		out.ReviewNote = revNote
		return &out, nil
	}

	if itemStatus != "open" {
		return nil, domain.ErrConflict("ITEM_NOT_AVAILABLE", "Barang ini sudah disetujui untuk pengklaim lain atau sudah selesai")
	}

	meetup := p.MeetupNote
	var revNote *string
	if p.ReviewNote != "" {
		n := p.ReviewNote
		revNote = &n
	}

	if _, err := tx.Exec(ctx, `
		UPDATE claims
		SET status = 'approved', meetup_note = $2, review_note = $3, reviewed_at = $4
		WHERE id = $1
	`, claimID, meetup, revNote, now); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE items
		SET status = 'claimed', updated_at = $2
		WHERE id = $1
	`, itemID, now); err != nil {
		return nil, err
	}

	ticketID := uuid.NewString()
	draft, err := p.BuildTicketFn(ticketID, claimID, itemID)
	if err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO handover_tickets (id, claim_id, short_code, nonce, signature_hmac, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, ticketID, claimID, draft.ShortCode, draft.Nonce, draft.SignatureHMAC, draft.ExpiresAt); err != nil {
		return nil, err
	}

	meta, _ := json.Marshal(map[string]any{
		"item_id":    itemID,
		"ticket_id":  ticketID,
		"short_code": draft.ShortCode,
	})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'CLAIM_APPROVED', 'claim', $2, $3, $4)
	`, p.FinderID, claimID, p.IPAddress, meta); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'TICKET_ISSUED', 'handover_ticket', $2, $3, $4)
	`, p.FinderID, ticketID, p.IPAddress, meta); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	out.Status = "approved"
	out.Item.Status = "claimed"
	out.MeetupNote = &meetup
	out.ReviewNote = revNote
	out.Ticket = &domain.HandoverTicketSummary{
		ID:        ticketID,
		ShortCode: draft.ShortCode,
		ExpiresAt: draft.ExpiresAt,
	}
	return &out, nil
}

func (r *ClaimRepository) CancelClaimTx(ctx context.Context, claimID, actorID, reason, ipAddress string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		itemID      string
		claimantID  string
		reporterID  string
		claimStatus string
	)
	const lockQ = `
		SELECT c.item_id, c.claimant_id, i.reporter_id, c.status
		FROM claims c
		JOIN items i ON i.id = c.item_id
		WHERE c.id = $1
		FOR UPDATE OF c, i
	`
	err = tx.QueryRow(ctx, lockQ, claimID).Scan(&itemID, &claimantID, &reporterID, &claimStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ErrNotFound("Data klaim tidak ditemukan")
	}
	if err != nil {
		return err
	}
	if actorID != claimantID && actorID != reporterID {
		return domain.ErrForbidden("Kamu tidak memiliki izin untuk membatalkan klaim ini")
	}
	if claimStatus != "pending" && claimStatus != "approved" {
		return domain.ErrConflict("CLAIM_NOT_CANCELLABLE", "Klaim dengan status saat ini tidak dapat dibatalkan")
	}

	if _, err := tx.Exec(ctx, `
		UPDATE claims
		SET status = 'cancelled',
		    review_note = COALESCE(NULLIF($2, ''), review_note),
		    reviewed_at = COALESCE(reviewed_at, NOW())
		WHERE id = $1
	`, claimID, reason); err != nil {
		return err
	}

	if claimStatus == "approved" {
		if _, err := tx.Exec(ctx, `
			UPDATE items
			SET status = 'open', updated_at = NOW()
			WHERE id = $1 AND status = 'claimed'
		`, itemID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE handover_tickets
			SET expires_at = NOW()
			WHERE claim_id = $1 AND used_at IS NULL
		`, claimID); err != nil {
			return err
		}
	}

	meta, _ := json.Marshal(map[string]any{
		"item_id":     itemID,
		"prev_status": claimStatus,
	})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'CLAIM_CANCELLED', 'claim', $2, $3, $4)
	`, actorID, claimID, ipAddress, meta); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (r *ClaimRepository) GetTicketRecord(ctx context.Context, claimID, claimantID, ipAddress string) (*TicketRecord, error) {
	const q = `
		SELECT
			ht.id, ht.claim_id, c.item_id, i.title, i.location_label,
			c.claimant_id, c.status, c.meetup_note,
			ht.short_code, ht.nonce, ht.signature_hmac, ht.expires_at, ht.used_at,
			finder.id, finder.name, finder.avatar_mood, finder.phone
		FROM claims c
		JOIN items i ON i.id = c.item_id
		JOIN users finder ON finder.id = i.reporter_id
		LEFT JOIN handover_tickets ht ON ht.claim_id = c.id
		WHERE c.id = $1
	`
	var (
		rec       TicketRecord
		ticketID  *string
		shortCode *string
		nonce     *string
		sigHMAC   *string
		expiresAt *time.Time
	)
	err := r.pool.QueryRow(ctx, q, claimID).Scan(
		&ticketID, &rec.ClaimID, &rec.ItemID, &rec.ItemTitle, &rec.LocationLabel,
		&rec.ClaimantID, &rec.ClaimStatus, &rec.MeetupNote,
		&shortCode, &nonce, &sigHMAC, &expiresAt, &rec.UsedAt,
		&rec.Finder.ID, &rec.Finder.Name, &rec.Finder.AvatarMood, &rec.FinderPhone,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound("Data klaim tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	if rec.ClaimantID != claimantID {
		return nil, domain.ErrForbidden("Tiket serah terima hanya dapat diakses oleh pengklaim")
	}
	if ticketID == nil || shortCode == nil || nonce == nil || sigHMAC == nil || expiresAt == nil {
		return nil, domain.ErrConflict("TICKET_NOT_ISSUED", "Tiket serah terima belum diterbitkan untuk klaim ini")
	}

	rec.TicketID = *ticketID
	rec.ShortCode = *shortCode
	rec.Nonce = strings.TrimSpace(*nonce)
	rec.SignatureHMAC = strings.TrimSpace(*sigHMAC)
	rec.ExpiresAt = *expiresAt

	if rec.UsedAt != nil || rec.ClaimStatus == "completed" {
		return nil, domain.ErrConflict("TICKET_ALREADY_USED", "Tiket serah terima ini sudah digunakan")
	}
	if rec.ClaimStatus == "expired" || (rec.ClaimStatus == "approved" && time.Now().After(rec.ExpiresAt)) {
		if rec.ClaimStatus == "approved" {
			_ = r.expireSingleClaimTx(ctx, claimID, rec.ItemID, ipAddress)
		}
		return nil, domain.ErrGone("TICKET_EXPIRED", "Masa berlaku tiket 48 jam telah habis. Barang dibuka kembali untuk pencarian")
	}
	if rec.ClaimStatus != "approved" {
		return nil, domain.ErrConflict("TICKET_NOT_ACTIVE", "Tiket serah terima tidak lagi aktif")
	}

	return &rec, nil
}

func (r *ClaimRepository) VerifyHandoverTx(ctx context.Context, p VerifyHandoverParams) (*domain.HandoverVerifyResult, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		ticketID      string
		claimID       string
		itemID        string
		itemTitle     string
		locationLbl   string
		reporterID    string
		claimStatus   string
		shortCode     string
		nonce         string
		sigHMAC       string
		expiresAt     time.Time
		usedAt        *time.Time
		claimantParty domain.ClaimParty
		finderParty   domain.ClaimParty
	)

	var query string
	var lookupArg string
	if p.Method == "qr" {
		query = `
			SELECT
				ht.id, ht.claim_id, c.item_id, i.title, i.location_label,
				i.reporter_id, c.status, ht.short_code, ht.nonce, ht.signature_hmac,
				ht.expires_at, ht.used_at,
				claimant.id, claimant.name, claimant.avatar_mood,
				finder.id, finder.name, finder.avatar_mood
			FROM handover_tickets ht
			JOIN claims c ON c.id = ht.claim_id
			JOIN items i ON i.id = c.item_id
			JOIN users claimant ON claimant.id = c.claimant_id
			JOIN users finder ON finder.id = i.reporter_id
			WHERE ht.id = $1
			FOR UPDATE OF ht, c, i
		`
		lookupArg = p.TicketID
	} else {
		query = `
			SELECT
				ht.id, ht.claim_id, c.item_id, i.title, i.location_label,
				i.reporter_id, c.status, ht.short_code, ht.nonce, ht.signature_hmac,
				ht.expires_at, ht.used_at,
				claimant.id, claimant.name, claimant.avatar_mood,
				finder.id, finder.name, finder.avatar_mood
			FROM handover_tickets ht
			JOIN claims c ON c.id = ht.claim_id
			JOIN items i ON i.id = c.item_id
			JOIN users claimant ON claimant.id = c.claimant_id
			JOIN users finder ON finder.id = i.reporter_id
			WHERE ht.short_code = $1
			FOR UPDATE OF ht, c, i
		`
		lookupArg = p.ShortCode
	}

	err = tx.QueryRow(ctx, query, lookupArg).Scan(
		&ticketID, &claimID, &itemID, &itemTitle, &locationLbl,
		&reporterID, &claimStatus, &shortCode, &nonce, &sigHMAC,
		&expiresAt, &usedAt,
		&claimantParty.ID, &claimantParty.Name, &claimantParty.AvatarMood,
		&finderParty.ID, &finderParty.Name, &finderParty.AvatarMood,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound("Tiket atau kode serah terima tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}

	if reporterID != p.FinderID {
		return nil, domain.ErrForbidden("Hanya penemu barang ini yang berhak memverifikasi serah terima")
	}

	nonce = strings.TrimSpace(nonce)
	sigHMAC = strings.TrimSpace(sigHMAC)

	if p.Method == "qr" {
		if nonce != p.Nonce || !p.VerifySignature(ticketID, claimID, itemID, shortCode, nonce, expiresAt.UTC().Unix(), p.Signature, sigHMAC) {
			return nil, domain.ErrValidation("QR serah terima tidak valid atau telah dimodifikasi", nil)
		}
	}

	if usedAt != nil || claimStatus == "completed" {
		return nil, domain.ErrConflict("TICKET_ALREADY_USED", "Tiket serah terima ini sudah pernah digunakan")
	}

	if claimStatus == "expired" || (claimStatus == "approved" && time.Now().After(expiresAt)) {
		if claimStatus == "approved" {
			if _, err := tx.Exec(ctx, `UPDATE claims SET status = 'expired' WHERE id = $1`, claimID); err != nil {
				return nil, err
			}
			if _, err := tx.Exec(ctx, `UPDATE items SET status = 'open', updated_at = NOW() WHERE id = $1 AND status = 'claimed'`, itemID); err != nil {
				return nil, err
			}
			meta, _ := json.Marshal(map[string]any{"item_id": itemID, "reason": "lazy_verify_expiry"})
			_, _ = tx.Exec(ctx, `
				INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
				VALUES ($1, 'TICKET_AUTO_EXPIRED', 'claim', $2, $3, $4)
			`, p.FinderID, claimID, p.IPAddress, meta)
			_ = tx.Commit(ctx)
		}
		return nil, domain.ErrGone("TICKET_EXPIRED", "Masa berlaku tiket 48 jam telah habis. Barang dibuka kembali untuk pencarian")
	}

	if claimStatus != "approved" {
		return nil, domain.ErrConflict("TICKET_NOT_ACTIVE", "Klaim tidak dalam status disetujui")
	}

	verifiedAt := time.Now()
	if _, err := tx.Exec(ctx, `
		UPDATE handover_tickets
		SET used_at = $2, verified_by = $3
		WHERE id = $1
	`, ticketID, verifiedAt, p.FinderID); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE claims
		SET status = 'completed'
		WHERE id = $1
	`, claimID); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE items
		SET status = 'returned', updated_at = $2
		WHERE id = $1
	`, itemID, verifiedAt); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE claims
		SET status = 'rejected',
		    review_note = 'Barang telah berhasil diserahkan kepada pemilik terverifikasi',
		    reviewed_at = $3
		WHERE item_id = $1 AND id <> $2 AND status = 'pending'
	`, itemID, claimID, verifiedAt); err != nil {
		return nil, err
	}

	var autoResolvedLostTitle *string
	const matchLostQ = `
		SELECT l.id, l.title, s.sim_score
		FROM items l
		JOIN items f ON f.id = $1
		CROSS JOIN LATERAL (
			SELECT COALESCE(
				CASE WHEN l.image_embedding IS NOT NULL AND f.image_embedding IS NOT NULL
					THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (l.image_embedding <=> f.image_embedding)) - 0.65) / 0.30))
					ELSE NULL END,
				0.55 * CASE WHEN l.text_embedding IS NOT NULL AND f.image_embedding IS NOT NULL
					THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (l.text_embedding <=> f.image_embedding)) - 0.065) / 0.135))
					ELSE NULL END
				+ 0.45 * (
					SELECT COALESCE(AVG(
						CASE
							WHEN LOWER(f.title || ' ' || f.description) ~ ('\m' || tok) THEN 1.0
							ELSE 0.0
						END
					), 0.0)
					FROM REGEXP_SPLIT_TO_TABLE(LOWER(REGEXP_REPLACE(l.title, '[^a-zA-Z0-9]+', ' ', 'g')), '\s+') AS tok
					WHERE LENGTH(tok) >= 3
				),
				0.0
			) AS sim_score
		) s
		WHERE l.reporter_id = $2
		  AND l.type = 'lost'
		  AND l.status = 'open'
		  AND l.category = f.category
		  AND s.sim_score >= 0.35
		ORDER BY s.sim_score DESC, l.created_at DESC
		LIMIT 1
		FOR UPDATE OF l
	`
	var (
		matchedLostID    string
		matchedLostTitle string
		matchedSimScore  float64
	)
	matchErr := tx.QueryRow(ctx, matchLostQ, itemID, claimantParty.ID).Scan(
		&matchedLostID, &matchedLostTitle, &matchedSimScore,
	)
	if matchErr != nil && !errors.Is(matchErr, pgx.ErrNoRows) {
		return nil, matchErr
	}
	if matchErr == nil {
		if _, err := tx.Exec(ctx, `
			UPDATE items
			SET status = 'returned', updated_at = $2
			WHERE id = $1
		`, matchedLostID, verifiedAt); err != nil {
			return nil, err
		}
		lostMeta, _ := json.Marshal(map[string]any{
			"found_item_id": itemID,
			"claim_id":      claimID,
			"claimant_id":   claimantParty.ID,
			"similarity":    matchedSimScore,
		})
		if _, err := tx.Exec(ctx, `
			INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
			VALUES ($1, 'LOST_ITEM_AUTO_RESOLVED', 'item', $2, $3, $4)
		`, p.FinderID, matchedLostID, p.IPAddress, lostMeta); err != nil {
			return nil, err
		}
		autoResolvedLostTitle = &matchedLostTitle
	}

	meta, _ := json.Marshal(map[string]any{
		"item_id":    itemID,
		"claim_id":   claimID,
		"short_code": shortCode,
		"method":     p.Method,
	})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'HANDOVER_VERIFIED', 'handover_ticket', $2, $3, $4)
	`, p.FinderID, ticketID, p.IPAddress, meta); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return &domain.HandoverVerifyResult{
		TicketID:              ticketID,
		ClaimID:               claimID,
		ItemID:                itemID,
		ItemTitle:             itemTitle,
		ShortCode:             shortCode,
		Method:                p.Method,
		VerifiedAt:            verifiedAt,
		Claimant:              claimantParty,
		Finder:                finderParty,
		LocationName:          locationLbl,
		AutoResolvedLostTitle: autoResolvedLostTitle,
	}, nil
}

func (r *ClaimRepository) ExpireStaleTickets(ctx context.Context) (int, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const selectQ = `
		SELECT ht.claim_id, c.item_id
		FROM handover_tickets ht
		JOIN claims c ON c.id = ht.claim_id
		WHERE ht.used_at IS NULL
		  AND ht.expires_at < NOW()
		  AND c.status = 'approved'
		FOR UPDATE OF ht, c SKIP LOCKED
	`
	rows, err := tx.Query(ctx, selectQ)
	if err != nil {
		return 0, err
	}
	type pair struct {
		claimID string
		itemID  string
	}
	stale := make([]pair, 0)
	for rows.Next() {
		var p pair
		if err := rows.Scan(&p.claimID, &p.itemID); err != nil {
			rows.Close()
			return 0, err
		}
		stale = append(stale, p)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}
	if len(stale) == 0 {
		return 0, nil
	}

	for _, s := range stale {
		if _, err := tx.Exec(ctx, `UPDATE claims SET status = 'expired' WHERE id = $1`, s.claimID); err != nil {
			return 0, err
		}
		if _, err := tx.Exec(ctx, `UPDATE items SET status = 'open', updated_at = NOW() WHERE id = $1 AND status = 'claimed'`, s.itemID); err != nil {
			return 0, err
		}
		meta, _ := json.Marshal(map[string]any{"item_id": s.itemID, "reason": "scheduled_48h_expiry"})
		if _, err := tx.Exec(ctx, `
			INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
			VALUES (NULL, 'TICKET_AUTO_EXPIRED', 'claim', $1, '', $2)
		`, s.claimID, meta); err != nil {
			return 0, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return 0, err
	}
	return len(stale), nil
}

func (r *ClaimRepository) expireSingleClaimTx(ctx context.Context, claimID, itemID, ipAddress string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(ctx, `UPDATE claims SET status = 'expired' WHERE id = $1 AND status = 'approved'`, claimID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return nil
	}
	if _, err := tx.Exec(ctx, `UPDATE items SET status = 'open', updated_at = NOW() WHERE id = $1 AND status = 'claimed'`, itemID); err != nil {
		return err
	}
	meta, _ := json.Marshal(map[string]any{"item_id": itemID, "reason": "lazy_ticket_fetch_expiry"})
	_, _ = tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES (NULL, 'TICKET_AUTO_EXPIRED', 'claim', $1, $2, $3)
	`, claimID, ipAddress, meta)
	return tx.Commit(ctx)
}

func (r *ClaimRepository) attachAnswers(ctx context.Context, claims []domain.ClaimDetail, claimIDs []string, includeHints bool) error {
	if len(claimIDs) == 0 {
		return nil
	}
	const q = `
		SELECT ca.claim_id, ca.question_id, iq.question_text, iq.expected_hint, ca.answer_text, iq.sort_order
		FROM claim_answers ca
		JOIN item_questions iq ON iq.id = ca.question_id
		WHERE ca.claim_id = ANY($1::uuid[])
		ORDER BY iq.sort_order ASC
	`
	rows, err := r.pool.Query(ctx, q, claimIDs)
	if err != nil {
		return err
	}
	defer rows.Close()

	grouped := make(map[string][]domain.ClaimAnswer, len(claimIDs))
	for rows.Next() {
		var (
			claimID string
			ans     domain.ClaimAnswer
			hint    string
		)
		if err := rows.Scan(&claimID, &ans.QuestionID, &ans.QuestionText, &hint, &ans.AnswerText, &ans.SortOrder); err != nil {
			return err
		}
		if includeHints {
			ans.ExpectedHint = hint
		}
		grouped[claimID] = append(grouped[claimID], ans)
	}
	if err := rows.Err(); err != nil {
		return err
	}

	for i := range claims {
		if ansList, ok := grouped[claims[i].ID]; ok {
			claims[i].Answers = ansList
		} else {
			claims[i].Answers = make([]domain.ClaimAnswer, 0)
		}
	}
	return nil
}

func buildPublicImageURL(path *string) *string {
	if path == nil || *path == "" {
		return nil
	}
	u := "/uploads/public/" + *path
	return &u
}
