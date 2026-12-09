package repository

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/myankoi/ktemu/backend/internal/domain"
)

type ItemRepository struct {
	pool *pgxpool.Pool
}

func NewItemRepository(pool *pgxpool.Pool) *ItemRepository {
	return &ItemRepository{pool: pool}
}

type CreateItemParams struct {
	Item          domain.Item
	ImageVec      *string
	TextVec       *string
	FusedVec      *string
	Questions     []domain.ItemQuestion
	IPAddress     string
	StrippedEXIF  bool
}

func (r *ItemRepository) CreateItemTx(ctx context.Context, p CreateItemParams) (*domain.Item, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const insertItemQ = `
		INSERT INTO items (
			reporter_id, type, title, description, category,
			latitude, longitude, location_label, event_time,
			is_blurred, image_private_path, image_public_path,
			image_embedding, text_embedding, fused_embedding
		)
		VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9,
			$10, $11, $12,
			$13::vector, $14::vector, $15::vector
		)
		RETURNING id, reporter_id, type, title, description, category,
		          latitude, longitude, location_label, event_time,
		          is_blurred, image_private_path, image_public_path,
		          flag_count, status, created_at, updated_at
	`

	var out domain.Item
	err = tx.QueryRow(ctx, insertItemQ,
		p.Item.ReporterID, p.Item.Type, p.Item.Title, p.Item.Description, p.Item.Category,
		p.Item.Latitude, p.Item.Longitude, p.Item.LocationLabel, p.Item.EventTime,
		p.Item.IsBlurred, p.Item.ImagePrivatePath, p.Item.ImagePublicPath,
		p.ImageVec, p.TextVec, p.FusedVec,
	).Scan(
		&out.ID, &out.ReporterID, &out.Type, &out.Title, &out.Description, &out.Category,
		&out.Latitude, &out.Longitude, &out.LocationLabel, &out.EventTime,
		&out.IsBlurred, &out.ImagePrivatePath, &out.ImagePublicPath,
		&out.FlagCount, &out.Status, &out.CreatedAt, &out.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	attachPublicURL(&out)

	if len(p.Questions) > 0 {
		const insertQuestionQ = `
			INSERT INTO item_questions (item_id, question_text, expected_hint, sort_order)
			VALUES ($1, $2, $3, $4)
			RETURNING id, item_id, question_text, expected_hint, sort_order
		`
		out.Questions = make([]domain.ItemQuestion, 0, len(p.Questions))
		for idx, q := range p.Questions {
			var saved domain.ItemQuestion
			err := tx.QueryRow(ctx, insertQuestionQ, out.ID, q.QuestionText, q.ExpectedHint, idx+1).Scan(
				&saved.ID, &saved.ItemID, &saved.QuestionText, &saved.ExpectedHint, &saved.SortOrder,
			)
			if err != nil {
				return nil, err
			}
			out.Questions = append(out.Questions, saved)
		}
	}

	meta, _ := json.Marshal(map[string]any{
		"type":       out.Type,
		"category":   out.Category,
		"is_blurred": out.IsBlurred,
	})
	const insertAuditQ = `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, $2, 'item', $3, $4, $5)
	`
	if _, err := tx.Exec(ctx, insertAuditQ, out.ReporterID, "ITEM_CREATED", out.ID, p.IPAddress, meta); err != nil {
		return nil, err
	}
	if p.StrippedEXIF {
		if _, err := tx.Exec(ctx, insertAuditQ, out.ReporterID, "EXIF_STRIPPED", out.ID, p.IPAddress, meta); err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *ItemRepository) ListByReporter(ctx context.Context, reporterID string) ([]domain.Item, error) {
	const q = `
		SELECT
			i.id, i.reporter_id, i.type, i.title, i.description, i.category,
			i.latitude, i.longitude, i.location_label, i.event_time,
			i.is_blurred, i.image_private_path, i.image_public_path,
			i.flag_count, i.status, i.created_at, i.updated_at,
			(SELECT COUNT(*) FROM claims c WHERE c.item_id = i.id AND c.status = 'pending') AS pending_claims_count
		FROM items i
		WHERE i.reporter_id = $1
		ORDER BY i.created_at DESC
	`
	rows, err := r.pool.Query(ctx, q, reporterID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]domain.Item, 0)
	for rows.Next() {
		var it domain.Item
		if err := rows.Scan(
			&it.ID, &it.ReporterID, &it.Type, &it.Title, &it.Description, &it.Category,
			&it.Latitude, &it.Longitude, &it.LocationLabel, &it.EventTime,
			&it.IsBlurred, &it.ImagePrivatePath, &it.ImagePublicPath,
			&it.FlagCount, &it.Status, &it.CreatedAt, &it.UpdatedAt,
			&it.PendingClaimsCount,
		); err != nil {
			return nil, err
		}
		attachPublicURL(&it)
		items = append(items, it)
	}
	return items, rows.Err()
}

func (r *ItemRepository) GetByID(ctx context.Context, itemID string) (*domain.Item, error) {
	const q = `
		SELECT
			id, reporter_id, type, title, description, category,
			latitude, longitude, location_label, event_time,
			is_blurred, image_private_path, image_public_path,
			flag_count, status, created_at, updated_at
		FROM items
		WHERE id = $1
	`
	var it domain.Item
	err := r.pool.QueryRow(ctx, q, itemID).Scan(
		&it.ID, &it.ReporterID, &it.Type, &it.Title, &it.Description, &it.Category,
		&it.Latitude, &it.Longitude, &it.LocationLabel, &it.EventTime,
		&it.IsBlurred, &it.ImagePrivatePath, &it.ImagePublicPath,
		&it.FlagCount, &it.Status, &it.CreatedAt, &it.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	attachPublicURL(&it)
	return &it, nil
}

func (r *ItemRepository) UpdateStatus(ctx context.Context, itemID, reporterID, newStatus string) (*domain.Item, error) {
	const q = `
		UPDATE items
		SET status = $3, updated_at = NOW()
		WHERE id = $1 AND reporter_id = $2 AND status IN ('open', 'archived')
		RETURNING id, reporter_id, type, title, description, category,
		          latitude, longitude, location_label, event_time,
		          is_blurred, image_private_path, image_public_path,
		          flag_count, status, created_at, updated_at
	`
	var it domain.Item
	err := r.pool.QueryRow(ctx, q, itemID, reporterID, newStatus).Scan(
		&it.ID, &it.ReporterID, &it.Type, &it.Title, &it.Description, &it.Category,
		&it.Latitude, &it.Longitude, &it.LocationLabel, &it.EventTime,
		&it.IsBlurred, &it.ImagePrivatePath, &it.ImagePublicPath,
		&it.FlagCount, &it.Status, &it.CreatedAt, &it.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	attachPublicURL(&it)
	return &it, nil
}

func (r *ItemRepository) HasApprovedOrCompletedClaim(ctx context.Context, itemID, claimantID string) (bool, error) {
	const q = `
		SELECT EXISTS(
			SELECT 1 FROM claims
			WHERE item_id = $1 AND claimant_id = $2 AND status IN ('approved', 'completed')
		)
	`
	var exists bool
	err := r.pool.QueryRow(ctx, q, itemID, claimantID).Scan(&exists)
	return exists, err
}

func attachPublicURL(it *domain.Item) {
	if it.ImagePublicPath != nil && *it.ImagePublicPath != "" {
		u := "/uploads/public/" + *it.ImagePublicPath
		it.ImagePublicURL = &u
	}
}
