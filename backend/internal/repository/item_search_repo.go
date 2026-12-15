package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/myankoi/ktemu/backend/internal/domain"
)

type PublicListFilter struct {
	Type     string
	Category string
	HasGeo   bool
	Lat      float64
	Lng      float64
	RadiusKm float64
	Page     int
	Limit    int
}

type HybridSearchParams struct {
	QueryImageVector *string
	QueryTextVector  *string
	QueryText        string
	Type             string
	Category         string
	HasGeo           bool
	Lat              float64
	Lng              float64
	RadiusKm         float64
	MinVisualScore   float64
	Limit            int
}

type ItemMatchContext struct {
	ReporterID  string
	ItemType    string
	Title       string
	Description string
	ImageVector *string
	TextVector  *string
	Lat         float64
	Lng         float64
}

const haversineExpr = `
	(6371.0 * ACOS(LEAST(1.0, GREATEST(-1.0,
		COS(RADIANS(%s)) * COS(RADIANS(i.latitude)) * COS(RADIANS(i.longitude) - RADIANS(%s)) +
		SIN(RADIANS(%s)) * SIN(RADIANS(i.latitude))
	))))
`

func (r *ItemRepository) ListPublicItems(ctx context.Context, f PublicListFilter) ([]domain.PublicItem, int, error) {
	where := []string{"i.status = 'open'"}
	args := make([]any, 0, 8)
	argIdx := 1

	if f.Type != "" {
		where = append(where, fmt.Sprintf("i.type = $%d", argIdx))
		args = append(args, f.Type)
		argIdx++
	}
	if f.Category != "" {
		where = append(where, fmt.Sprintf("i.category = $%d", argIdx))
		args = append(args, f.Category)
		argIdx++
	}

	distSelect := "NULL::double precision AS distance_km"
	orderBy := "i.created_at DESC"
	if f.HasGeo {
		latP := fmt.Sprintf("$%d", argIdx)
		lngP := fmt.Sprintf("$%d", argIdx+1)
		radP := fmt.Sprintf("$%d", argIdx+2)
		distSQL := fmt.Sprintf(haversineExpr, latP, lngP, latP)
		distSelect = distSQL + " AS distance_km"
		where = append(where, fmt.Sprintf("%s <= %s", distSQL, radP))
		orderBy = "distance_km ASC, i.created_at DESC"
		args = append(args, f.Lat, f.Lng, f.RadiusKm)
		argIdx += 3
	}

	whereClause := strings.Join(where, " AND ")

	var total int
	countQ := fmt.Sprintf("SELECT COUNT(*) FROM items i WHERE %s", whereClause)
	if err := r.pool.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	offset := (f.Page - 1) * f.Limit
	limitP := fmt.Sprintf("$%d", argIdx)
	offsetP := fmt.Sprintf("$%d", argIdx+1)
	args = append(args, f.Limit, offset)

	listQ := fmt.Sprintf(`
		SELECT
			i.id, i.reporter_id, i.type, i.title, i.description, i.category,
			i.latitude, i.longitude, i.location_label, i.event_time,
			i.is_blurred, i.image_public_path, i.flag_count, i.status,
			i.created_at, i.updated_at,
			u.id, u.name, u.avatar_mood,
			%s
		FROM items i
		JOIN users u ON u.id = i.reporter_id
		WHERE %s
		ORDER BY %s
		LIMIT %s OFFSET %s
	`, distSelect, whereClause, orderBy, limitP, offsetP)

	rows, err := r.pool.Query(ctx, listQ, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]domain.PublicItem, 0)
	for rows.Next() {
		var p domain.PublicItem
		if err := rows.Scan(
			&p.ID, &p.ReporterID, &p.Type, &p.Title, &p.Description, &p.Category,
			&p.Latitude, &p.Longitude, &p.LocationLabel, &p.EventTime,
			&p.IsBlurred, &p.ImagePublicPath, &p.FlagCount, &p.Status,
			&p.CreatedAt, &p.UpdatedAt,
			&p.Reporter.ID, &p.Reporter.Name, &p.Reporter.AvatarMood,
			&p.DistanceKm,
		); err != nil {
			return nil, 0, err
		}
		attachPublicURL(&p.Item)
		out = append(out, p)
	}
	return out, total, rows.Err()
}

var indonesianStopwords = map[string]struct{}{
	"di": {}, "ke": {}, "yg": {}, "ya": {}, "ga": {}, "gk": {}, "no": {},
	"dari": {}, "yang": {}, "dan": {}, "atau": {}, "ada": {}, "ini": {}, "itu": {},
	"nya": {}, "dengan": {}, "untuk": {}, "pada": {}, "saat": {}, "saya": {}, "aku": {},
	"milik": {}, "barang": {}, "hilang": {}, "temuan": {}, "ditemukan": {}, "tertinggal": {},
	"jatuh": {}, "sekitar": {}, "dekat": {}, "deket": {}, "area": {}, "catatan": {},
	"lokasi": {}, "warna": {}, "dalam": {}, "sore": {}, "pagi": {}, "siang": {},
	"malam": {}, "hari": {}, "tadi": {}, "baru": {}, "saja": {}, "banget": {},
}

func extractSearchTokens(text string) []string {
	lower := strings.ToLower(text)
	var (
		tokens []string
		seen   = make(map[string]struct{})
		buf    strings.Builder
	)
	flush := func() {
		if buf.Len() == 0 {
			return
		}
		tok := buf.String()
		buf.Reset()
		if len(tok) < 2 {
			return
		}
		if _, stop := indonesianStopwords[tok]; stop {
			return
		}
		if _, dup := seen[tok]; dup {
			return
		}
		seen[tok] = struct{}{}
		tokens = append(tokens, tok)
	}
	for i := 0; i < len(lower); i++ {
		b := lower[i]
		if (b >= 'a' && b <= 'z') || (b >= '0' && b <= '9') {
			buf.WriteByte(b)
		} else {
			flush()
		}
	}
	flush()
	if len(tokens) > 8 {
		tokens = tokens[:8]
	}
	return tokens
}

// HybridSearch combines calibrated SigLIP 2 visual/cross-modal similarity with
// PostgreSQL word-boundary lexical matching (avoiding SigLIP's anisotropic
// text-to-text cone where unrelated Indonesian phrases score 0.85+):
//   - image <-> image (SigLIP 2): calibrated over [0.65, 0.95]
//   - text  <-> image (SigLIP 2 cross-modal): calibrated over [0.065, 0.20]
//   - text  <-> text (lexical word-prefix match on title & description)
func (r *ItemRepository) HybridSearch(ctx context.Context, p HybridSearchParams) ([]domain.PublicItem, error) {
	where := []string{"i.status = 'open'"}
	args := make([]any, 0, 12)
	argIdx := 1

	tokens := extractSearchTokens(p.QueryText)
	var lexExpr string
	if len(tokens) > 0 {
		tokP := fmt.Sprintf("$%d::text[]", argIdx)
		args = append(args, tokens)
		argIdx++
		lexExpr = fmt.Sprintf(`(
			SELECT COALESCE(AVG(
				CASE
					WHEN LOWER(i.title) ~ (CASE WHEN LENGTH(tok) <= 2 THEN '\m' || tok || '\M' ELSE '\m' || tok END) THEN 1.0
					WHEN LOWER(i.description) ~ (CASE WHEN LENGTH(tok) <= 2 THEN '\m' || tok || '\M' ELSE '\m' || tok END) THEN 0.75
					ELSE 0.0
				END
			), 0.0)
			FROM UNNEST(%s) AS tok
		)`, tokP)
	}

	var visualExpr string
	switch {
	case p.QueryImageVector != nil && lexExpr != "":
		imgP := fmt.Sprintf("$%d::vector", argIdx)
		args = append(args, *p.QueryImageVector)
		argIdx++
		visualExpr = fmt.Sprintf(`
			COALESCE(
				0.75 * CASE WHEN i.image_embedding IS NOT NULL
					THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (i.image_embedding <=> %s)) - 0.65) / 0.30))
					ELSE NULL END
				+ 0.25 * %s,
				0.55 * CASE WHEN i.text_embedding IS NOT NULL
					THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (i.text_embedding <=> %s)) - 0.065) / 0.135))
					ELSE NULL END
				+ 0.45 * %s,
				%s
			)
		`, imgP, lexExpr, imgP, lexExpr, lexExpr)
	case p.QueryImageVector != nil:
		imgP := fmt.Sprintf("$%d::vector", argIdx)
		args = append(args, *p.QueryImageVector)
		argIdx++
		visualExpr = fmt.Sprintf(`
			COALESCE(
				CASE WHEN i.image_embedding IS NOT NULL
					THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (i.image_embedding <=> %s)) - 0.65) / 0.30))
					ELSE NULL END,
				CASE WHEN i.text_embedding IS NOT NULL
					THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (i.text_embedding <=> %s)) - 0.065) / 0.135))
					ELSE NULL END,
				0.0
			)
		`, imgP, imgP)
	case p.QueryTextVector != nil && lexExpr != "":
		txtP := fmt.Sprintf("$%d::vector", argIdx)
		args = append(args, *p.QueryTextVector)
		argIdx++
		visualExpr = fmt.Sprintf(`
			COALESCE(
				0.55 * CASE WHEN i.image_embedding IS NOT NULL
					THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (i.image_embedding <=> %s)) - 0.065) / 0.135))
					ELSE NULL END
				+ 0.45 * %s,
				%s
			)
		`, txtP, lexExpr, lexExpr)
	case p.QueryTextVector != nil:
		txtP := fmt.Sprintf("$%d::vector", argIdx)
		args = append(args, *p.QueryTextVector)
		argIdx++
		visualExpr = fmt.Sprintf(`
			CASE WHEN i.image_embedding IS NOT NULL
				THEN GREATEST(0.0, LEAST(1.0, ((1.0 - (i.image_embedding <=> %s)) - 0.065) / 0.135))
				ELSE 0.0 END
		`, txtP)
	case lexExpr != "":
		visualExpr = lexExpr
	default:
		return make([]domain.PublicItem, 0), nil
	}

	if p.Type != "" {
		where = append(where, fmt.Sprintf("i.type = $%d", argIdx))
		args = append(args, p.Type)
		argIdx++
	}
	if p.Category != "" {
		where = append(where, fmt.Sprintf("i.category = $%d", argIdx))
		args = append(args, p.Category)
		argIdx++
	}

	var distExpr, geoExpr, finalExpr string
	if p.HasGeo {
		latP := fmt.Sprintf("$%d", argIdx)
		lngP := fmt.Sprintf("$%d", argIdx+1)
		radP := fmt.Sprintf("$%d", argIdx+2)
		distExpr = fmt.Sprintf(haversineExpr, latP, lngP, latP)
		where = append(where, fmt.Sprintf("%s <= %s", distExpr, radP))
		geoExpr = fmt.Sprintf("GREATEST(0.0, 1.0 - (distance_km / %s))", radP)
		finalExpr = "0.75 * visual_score + 0.17 * geo_score + 0.08 * time_score"
		args = append(args, p.Lat, p.Lng, p.RadiusKm)
		argIdx += 3
	} else {
		distExpr = "NULL::double precision"
		geoExpr = "NULL::double precision"
		finalExpr = "0.90 * visual_score + 0.10 * time_score"
	}

	minVisP := fmt.Sprintf("$%d", argIdx)
	limitP := fmt.Sprintf("$%d", argIdx+1)
	args = append(args, p.MinVisualScore, p.Limit)

	q := fmt.Sprintf(`
		WITH candidates AS (
			SELECT
				i.id, i.reporter_id, i.type, i.title, i.description, i.category,
				i.latitude, i.longitude, i.location_label, i.event_time,
				i.is_blurred, i.image_public_path, i.flag_count, i.status,
				i.created_at, i.updated_at,
				u.id AS u_id, u.name AS u_name, u.avatar_mood AS u_mood,
				(%s) AS visual_score,
				EXP(-GREATEST(0.0, EXTRACT(EPOCH FROM (NOW() - i.created_at))) / (86400.0 * 14.0)) AS time_score,
				%s AS distance_km
			FROM items i
			JOIN users u ON u.id = i.reporter_id
			WHERE %s
		),
		scored AS (
			SELECT
				*,
				%s AS geo_score
			FROM candidates
			WHERE visual_score >= %s
		)
		SELECT
			id, reporter_id, type, title, description, category,
			latitude, longitude, location_label, event_time,
			is_blurred, image_public_path, flag_count, status,
			created_at, updated_at,
			u_id, u_name, u_mood,
			distance_km, visual_score, geo_score,
			(%s) AS final_score
		FROM scored
		ORDER BY final_score DESC, created_at DESC
		LIMIT %s
	`, visualExpr, distExpr, strings.Join(where, " AND "), geoExpr, minVisP, finalExpr, limitP)

	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.PublicItem, 0)
	for rows.Next() {
		var item domain.PublicItem
		if err := rows.Scan(
			&item.ID, &item.ReporterID, &item.Type, &item.Title, &item.Description, &item.Category,
			&item.Latitude, &item.Longitude, &item.LocationLabel, &item.EventTime,
			&item.IsBlurred, &item.ImagePublicPath, &item.FlagCount, &item.Status,
			&item.CreatedAt, &item.UpdatedAt,
			&item.Reporter.ID, &item.Reporter.Name, &item.Reporter.AvatarMood,
			&item.DistanceKm, &item.VisualScore, &item.GeoScore, &item.FinalScore,
		); err != nil {
			return nil, err
		}
		attachPublicURL(&item.Item)
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *ItemRepository) GetItemDetail(ctx context.Context, itemID string, viewer *domain.User) (*domain.ItemDetail, error) {
	const itemQ = `
		SELECT
			i.id, i.reporter_id, i.type, i.title, i.description, i.category,
			i.latitude, i.longitude, i.location_label, i.event_time,
			i.is_blurred, i.image_public_path, i.flag_count, i.status,
			i.created_at, i.updated_at,
			u.id, u.name, u.avatar_mood
		FROM items i
		JOIN users u ON u.id = i.reporter_id
		WHERE i.id = $1
	`
	var detail domain.ItemDetail
	err := r.pool.QueryRow(ctx, itemQ, itemID).Scan(
		&detail.ID, &detail.ReporterID, &detail.Type, &detail.Title, &detail.Description, &detail.Category,
		&detail.Latitude, &detail.Longitude, &detail.LocationLabel, &detail.EventTime,
		&detail.IsBlurred, &detail.ImagePublicPath, &detail.FlagCount, &detail.Status,
		&detail.CreatedAt, &detail.UpdatedAt,
		&detail.Reporter.ID, &detail.Reporter.Name, &detail.Reporter.AvatarMood,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	attachPublicURL(&detail.Item)

	isOwner := viewer != nil && viewer.ID == detail.ReporterID
	isAdmin := viewer != nil && viewer.Role == "admin"
	detail.IsOwner = isOwner

	const qSQL = `
		SELECT id, question_text, expected_hint, sort_order
		FROM item_questions
		WHERE item_id = $1
		ORDER BY sort_order ASC
	`
	qRows, err := r.pool.Query(ctx, qSQL, itemID)
	if err != nil {
		return nil, err
	}
	defer qRows.Close()

	questions := make([]domain.ItemQuestion, 0)
	for qRows.Next() {
		var q domain.ItemQuestion
		var hint string
		if err := qRows.Scan(&q.ID, &q.QuestionText, &hint, &q.SortOrder); err != nil {
			return nil, err
		}
		if isOwner || isAdmin {
			q.ExpectedHint = hint
		}
		questions = append(questions, q)
	}
	if err := qRows.Err(); err != nil {
		return nil, err
	}
	detail.Questions = questions

	if viewer != nil {
		summary := &domain.MyClaimSummary{
			CanViewOriginalImage: isOwner || isAdmin,
		}
		const claimQ = `
			SELECT
				COUNT(*) AS attempts_used,
				(SELECT id FROM claims WHERE item_id = $1 AND claimant_id = $2 ORDER BY attempt_no DESC LIMIT 1),
				(SELECT status FROM claims WHERE item_id = $1 AND claimant_id = $2 ORDER BY attempt_no DESC LIMIT 1),
				EXISTS(SELECT 1 FROM claims WHERE item_id = $1 AND claimant_id = $2 AND status = 'approved')
			FROM claims
			WHERE item_id = $1 AND claimant_id = $2
		`
		var hasApproved bool
		if err := r.pool.QueryRow(ctx, claimQ, itemID, viewer.ID).Scan(
			&summary.AttemptsUsed,
			&summary.LatestClaimID,
			&summary.LatestClaimStatus,
			&hasApproved,
		); err != nil {
			return nil, err
		}
		if hasApproved {
			summary.CanViewOriginalImage = true
		}
		detail.MyClaimSummary = summary
	}

	return &detail, nil
}

func (r *ItemRepository) GetItemMatchContext(ctx context.Context, itemID string) (*ItemMatchContext, error) {
	const q = `
		SELECT reporter_id, type, title, description, image_embedding::text, text_embedding::text, latitude, longitude
		FROM items
		WHERE id = $1
	`
	var mc ItemMatchContext
	err := r.pool.QueryRow(ctx, q, itemID).Scan(
		&mc.ReporterID, &mc.ItemType, &mc.Title, &mc.Description,
		&mc.ImageVector, &mc.TextVector, &mc.Lat, &mc.Lng,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &mc, nil
}

func (r *ItemRepository) FlagItemTx(ctx context.Context, itemID, actorID, reason, ip string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var alreadyFlagged bool
	const checkQ = `
		SELECT EXISTS(
			SELECT 1 FROM audit_logs
			WHERE actor_id = $1 AND action = 'ITEM_FLAGGED' AND entity = 'item' AND entity_id = $2
		)
	`
	if err := tx.QueryRow(ctx, checkQ, actorID, itemID).Scan(&alreadyFlagged); err != nil {
		return err
	}
	if alreadyFlagged {
		return domain.ErrConflict("ALREADY_FLAGGED", "Kamu sudah pernah melaporkan konten ini")
	}

	const updateQ = `
		UPDATE items
		SET flag_count = flag_count + 1, last_flag_reason = $2, updated_at = NOW()
		WHERE id = $1
	`
	if _, err := tx.Exec(ctx, updateQ, itemID, reason); err != nil {
		return err
	}

	meta, _ := json.Marshal(map[string]string{"reason": reason})
	const auditQ = `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'ITEM_FLAGGED', 'item', $2, $3, $4)
	`
	if _, err := tx.Exec(ctx, auditQ, actorID, itemID, ip, meta); err != nil {
		return err
	}

	return tx.Commit(ctx)
}
