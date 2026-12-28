package repository

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/myankoi/ktemu/backend/internal/domain"
)

type AdminRepository struct {
	pool *pgxpool.Pool
}

func NewAdminRepository(pool *pgxpool.Pool) *AdminRepository {
	return &AdminRepository{pool: pool}
}

type AdminItemFilter struct {
	Status  string
	Flagged bool
	Type    string
	Page    int
	Limit   int
}

type AdminUserFilter struct {
	Filter string
	Page   int
	Limit  int
}

type AdminAuditFilter struct {
	Action string
	Group  string
	Page   int
	Limit  int
}

func (r *AdminRepository) GetStats(ctx context.Context) (*domain.AdminStats, error) {
	const q = `
		SELECT
			(SELECT COUNT(*) FROM items WHERE status = 'open'),
			(SELECT COUNT(*) FROM items WHERE created_at >= NOW() - INTERVAL '24 hours'),
			(SELECT COUNT(*) FROM items WHERE status = 'returned'),
			(SELECT COUNT(*) FROM items WHERE flag_count > 0 AND status <> 'archived'),
			(SELECT COUNT(*) FROM items WHERE status = 'archived'),
			(SELECT COUNT(*) FROM users),
			(SELECT COUNT(*) FROM users WHERE is_active = TRUE),
			(SELECT COUNT(*) FROM users WHERE is_active = FALSE),
			(SELECT COUNT(DISTINCT u.id) FROM users u
				LEFT JOIN items i ON i.reporter_id = u.id AND i.flag_count > 0 AND i.status <> 'archived'
				LEFT JOIN claims c ON c.claimant_id = u.id AND c.status = 'rejected'
				WHERE u.is_active = TRUE
				  AND (i.id IS NOT NULL OR (SELECT COUNT(*) FROM claims c2 WHERE c2.claimant_id = u.id AND c2.status = 'rejected') >= 2)
			)
	`
	var s domain.AdminStats
	if err := r.pool.QueryRow(ctx, q).Scan(
		&s.ActiveItemsCount,
		&s.TodayItemsCount,
		&s.ReturnedItemsCount,
		&s.FlaggedItemsCount,
		&s.ArchivedItemsCount,
		&s.TotalUsersCount,
		&s.ActiveUsersCount,
		&s.SuspendedUsersCount,
		&s.FlaggedUsersCount,
	); err != nil {
		return nil, err
	}
	s.TicketIntegrityPct = 100
	return &s, nil
}

func (r *AdminRepository) ListItems(ctx context.Context, f AdminItemFilter) ([]domain.AdminItem, int, error) {
	where := []string{"1=1"}
	args := make([]any, 0, 6)
	argIdx := 1

	if f.Status != "" {
		where = append(where, fmt.Sprintf("i.status = $%d", argIdx))
		args = append(args, f.Status)
		argIdx++
	}
	if f.Flagged {
		where = append(where, "i.flag_count > 0 AND i.status <> 'archived'")
	}
	if f.Type != "" {
		where = append(where, fmt.Sprintf("i.type = $%d", argIdx))
		args = append(args, f.Type)
		argIdx++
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
			i.id, i.reporter_id, u.name, u.email,
			i.type, i.title, i.description, i.category, i.location_label,
			i.is_blurred, i.image_public_path, (i.image_private_path IS NOT NULL AND i.image_private_path <> ''),
			i.flag_count, i.last_flag_reason, i.status, i.created_at, i.updated_at
		FROM items i
		JOIN users u ON u.id = i.reporter_id
		WHERE %s
		ORDER BY
			CASE WHEN i.flag_count > 0 AND i.status <> 'archived' THEN 0 ELSE 1 END,
			i.flag_count DESC,
			i.created_at DESC
		LIMIT %s OFFSET %s
	`, whereClause, limitP, offsetP)

	rows, err := r.pool.Query(ctx, listQ, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]domain.AdminItem, 0)
	for rows.Next() {
		var (
			it      domain.AdminItem
			pubPath *string
		)
		if err := rows.Scan(
			&it.ID, &it.ReporterID, &it.ReporterName, &it.ReporterEmail,
			&it.Type, &it.Title, &it.Description, &it.Category, &it.LocationLabel,
			&it.IsBlurred, &pubPath, &it.HasOriginalImage,
			&it.FlagCount, &it.LastFlagReason, &it.Status, &it.CreatedAt, &it.UpdatedAt,
		); err != nil {
			return nil, 0, err
		}
		it.ImagePublicURL = buildPublicImageURL(pubPath)
		out = append(out, it)
	}
	return out, total, rows.Err()
}

func (r *AdminRepository) ArchiveItemTx(ctx context.Context, itemID, adminID, reason, ip string) (*domain.AdminItem, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var currentStatus string
	if err := tx.QueryRow(ctx, `SELECT status FROM items WHERE id = $1 FOR UPDATE`, itemID).Scan(&currentStatus); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrNotFound("Laporan tidak ditemukan")
		}
		return nil, err
	}
	if currentStatus == "returned" {
		return nil, domain.ErrConflict("ITEM_ALREADY_RETURNED", "Laporan yang sudah dikembalikan sah tidak dapat diarsipkan")
	}

	if _, err := tx.Exec(ctx, `
		UPDATE items
		SET status = 'archived', updated_at = NOW()
		WHERE id = $1
	`, itemID); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE claims
		SET status = 'cancelled',
		    review_note = 'Laporan diarsipkan oleh moderator',
		    reviewed_at = COALESCE(reviewed_at, NOW())
		WHERE item_id = $1 AND status IN ('pending', 'approved')
	`, itemID); err != nil {
		return nil, err
	}

	meta, _ := json.Marshal(map[string]any{"reason": reason, "prev_status": currentStatus})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'ITEM_ARCHIVED_ADMIN', 'item', $2, $3, $4)
	`, adminID, itemID, ip, meta); err != nil {
		return nil, err
	}

	updated, err := scanAdminItem(ctx, tx, itemID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return updated, nil
}

func (r *AdminRepository) RestoreItemTx(ctx context.Context, itemID, adminID, reason, ip string) (*domain.AdminItem, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var currentStatus string
	if err := tx.QueryRow(ctx, `SELECT status FROM items WHERE id = $1 FOR UPDATE`, itemID).Scan(&currentStatus); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrNotFound("Laporan tidak ditemukan")
		}
		return nil, err
	}
	if currentStatus != "archived" {
		return nil, domain.ErrConflict("ITEM_NOT_ARCHIVED", "Hanya laporan berstatus arsip yang dapat dipulihkan")
	}

	if _, err := tx.Exec(ctx, `
		UPDATE items
		SET status = 'open', flag_count = 0, last_flag_reason = '', updated_at = NOW()
		WHERE id = $1
	`, itemID); err != nil {
		return nil, err
	}

	meta, _ := json.Marshal(map[string]any{"reason": reason})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'ITEM_RESTORED_ADMIN', 'item', $2, $3, $4)
	`, adminID, itemID, ip, meta); err != nil {
		return nil, err
	}

	updated, err := scanAdminItem(ctx, tx, itemID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return updated, nil
}

func (r *AdminRepository) DismissFlagsTx(ctx context.Context, itemID, adminID, reason, ip string) (*domain.AdminItem, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var flagCount int
	if err := tx.QueryRow(ctx, `SELECT flag_count FROM items WHERE id = $1 FOR UPDATE`, itemID).Scan(&flagCount); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrNotFound("Laporan tidak ditemukan")
		}
		return nil, err
	}

	if _, err := tx.Exec(ctx, `
		UPDATE items
		SET flag_count = 0, last_flag_reason = '', updated_at = NOW()
		WHERE id = $1
	`, itemID); err != nil {
		return nil, err
	}

	meta, _ := json.Marshal(map[string]any{"cleared_flags": flagCount, "reason": reason})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, 'ITEM_FLAG_DISMISSED_ADMIN', 'item', $2, $3, $4)
	`, adminID, itemID, ip, meta); err != nil {
		return nil, err
	}

	updated, err := scanAdminItem(ctx, tx, itemID)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return updated, nil
}

func scanAdminItem(ctx context.Context, tx pgx.Tx, itemID string) (*domain.AdminItem, error) {
	const q = `
		SELECT
			i.id, i.reporter_id, u.name, u.email,
			i.type, i.title, i.description, i.category, i.location_label,
			i.is_blurred, i.image_public_path, (i.image_private_path IS NOT NULL AND i.image_private_path <> ''),
			i.flag_count, i.last_flag_reason, i.status, i.created_at, i.updated_at
		FROM items i
		JOIN users u ON u.id = i.reporter_id
		WHERE i.id = $1
	`
	var (
		it      domain.AdminItem
		pubPath *string
	)
	if err := tx.QueryRow(ctx, q, itemID).Scan(
		&it.ID, &it.ReporterID, &it.ReporterName, &it.ReporterEmail,
		&it.Type, &it.Title, &it.Description, &it.Category, &it.LocationLabel,
		&it.IsBlurred, &pubPath, &it.HasOriginalImage,
		&it.FlagCount, &it.LastFlagReason, &it.Status, &it.CreatedAt, &it.UpdatedAt,
	); err != nil {
		return nil, err
	}
	it.ImagePublicURL = buildPublicImageURL(pubPath)
	return &it, nil
}

func (r *AdminRepository) ListUsers(ctx context.Context, f AdminUserFilter) ([]domain.AdminUserRow, int, error) {
	const baseCTE = `
		WITH user_stats AS (
			SELECT
				u.id, u.name, u.email, u.phone, u.avatar_mood, u.role, u.is_active, u.created_at,
				(SELECT COUNT(*) FROM items i WHERE i.reporter_id = u.id) AS reports_count,
				(SELECT COUNT(*) FROM items i WHERE i.reporter_id = u.id AND i.status = 'returned') AS returned_count,
				(SELECT COUNT(*) FROM claims c WHERE c.claimant_id = u.id AND c.status = 'rejected') AS rejected_claims_count,
				(SELECT COUNT(*) FROM items i WHERE i.reporter_id = u.id AND i.flag_count > 0 AND i.status <> 'archived') AS flagged_items_count
			FROM users u
		)
	`

	whereClause := "1=1"
	switch f.Filter {
	case "inactive":
		whereClause = "is_active = FALSE"
	case "flagged":
		whereClause = "is_active = TRUE AND (flagged_items_count > 0 OR rejected_claims_count >= 2)"
	}

	var total int
	countQ := fmt.Sprintf("%s SELECT COUNT(*) FROM user_stats WHERE %s", baseCTE, whereClause)
	if err := r.pool.QueryRow(ctx, countQ).Scan(&total); err != nil {
		return nil, 0, err
	}

	offset := (f.Page - 1) * f.Limit
	listQ := fmt.Sprintf(`
		%s
		SELECT
			id, name, email, phone, avatar_mood, role, is_active,
			reports_count, returned_count, rejected_claims_count, flagged_items_count, created_at
		FROM user_stats
		WHERE %s
		ORDER BY
			CASE WHEN is_active = FALSE THEN 0
			     WHEN flagged_items_count > 0 OR rejected_claims_count >= 2 THEN 1
			     ELSE 2 END,
			created_at DESC
		LIMIT $1 OFFSET $2
	`, baseCTE, whereClause)

	rows, err := r.pool.Query(ctx, listQ, f.Limit, offset)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]domain.AdminUserRow, 0)
	for rows.Next() {
		var u domain.AdminUserRow
		if err := rows.Scan(
			&u.ID, &u.Name, &u.Email, &u.Phone, &u.AvatarMood, &u.Role, &u.IsActive,
			&u.ReportsCount, &u.ReturnedCount, &u.RejectedClaimsCount, &u.FlaggedItemsCount, &u.CreatedAt,
		); err != nil {
			return nil, 0, err
		}
		out = append(out, u)
	}
	return out, total, rows.Err()
}

func (r *AdminRepository) UpdateUserStatusTx(ctx context.Context, targetID, adminID string, isActive bool, reason, ip string) (*domain.AdminUserRow, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var targetRole string
	if err := tx.QueryRow(ctx, `SELECT role FROM users WHERE id = $1 FOR UPDATE`, targetID).Scan(&targetRole); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, domain.ErrNotFound("Pengguna tidak ditemukan")
		}
		return nil, err
	}
	if targetID == adminID && !isActive {
		return nil, domain.ErrValidation("Kamu tidak dapat menonaktifkan akun admin milik sendiri", nil)
	}
	if targetRole == "admin" && !isActive {
		return nil, domain.ErrForbidden("Akun administrator lain tidak dapat ditangguhkan")
	}

	if _, err := tx.Exec(ctx, `UPDATE users SET is_active = $2 WHERE id = $1`, targetID, isActive); err != nil {
		return nil, err
	}
	if !isActive {
		if _, err := tx.Exec(ctx, `
			UPDATE sessions
			SET revoked_at = NOW()
			WHERE user_id = $1 AND revoked_at IS NULL
		`, targetID); err != nil {
			return nil, err
		}
	}

	action := "USER_REACTIVATED_ADMIN"
	if !isActive {
		action = "USER_SUSPENDED_ADMIN"
	}
	meta, _ := json.Marshal(map[string]any{"is_active": isActive, "reason": reason})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, $2, 'user', $3, $4, $5)
	`, adminID, action, targetID, ip, meta); err != nil {
		return nil, err
	}

	var out domain.AdminUserRow
	const selQ = `
		SELECT
			u.id, u.name, u.email, u.phone, u.avatar_mood, u.role, u.is_active,
			(SELECT COUNT(*) FROM items i WHERE i.reporter_id = u.id),
			(SELECT COUNT(*) FROM items i WHERE i.reporter_id = u.id AND i.status = 'returned'),
			(SELECT COUNT(*) FROM claims c WHERE c.claimant_id = u.id AND c.status = 'rejected'),
			(SELECT COUNT(*) FROM items i WHERE i.reporter_id = u.id AND i.flag_count > 0 AND i.status <> 'archived'),
			u.created_at
		FROM users u
		WHERE u.id = $1
	`
	if err := tx.QueryRow(ctx, selQ, targetID).Scan(
		&out.ID, &out.Name, &out.Email, &out.Phone, &out.AvatarMood, &out.Role, &out.IsActive,
		&out.ReportsCount, &out.ReturnedCount, &out.RejectedClaimsCount, &out.FlaggedItemsCount, &out.CreatedAt,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *AdminRepository) ListAuditLogs(ctx context.Context, f AdminAuditFilter) ([]domain.AuditLogEntry, int, error) {
	where, args := buildAuditWhere(f)
	whereClause := strings.Join(where, " AND ")

	var total int
	countQ := fmt.Sprintf("SELECT COUNT(*) FROM audit_logs al WHERE %s", whereClause)
	if err := r.pool.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	offset := (f.Page - 1) * f.Limit
	argIdx := len(args) + 1
	args = append(args, f.Limit, offset)

	listQ := fmt.Sprintf(`
		SELECT
			al.id, al.actor_id, COALESCE(u.name, 'Sistem'), COALESCE(u.email, ''),
			al.action, al.entity, al.entity_id, al.ip_address, al.metadata, al.created_at
		FROM audit_logs al
		LEFT JOIN users u ON u.id = al.actor_id
		WHERE %s
		ORDER BY al.created_at DESC
		LIMIT $%d OFFSET $%d
	`, whereClause, argIdx, argIdx+1)

	rows, err := r.pool.Query(ctx, listQ, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]domain.AuditLogEntry, 0)
	for rows.Next() {
		var (
			e       domain.AuditLogEntry
			metaRaw []byte
		)
		if err := rows.Scan(
			&e.ID, &e.ActorID, &e.ActorName, &e.ActorEmail,
			&e.Action, &e.Entity, &e.EntityID, &e.IPAddress, &metaRaw, &e.CreatedAt,
		); err != nil {
			return nil, 0, err
		}
		e.Metadata = make(map[string]any)
		if len(metaRaw) > 0 {
			_ = json.Unmarshal(metaRaw, &e.Metadata)
		}
		out = append(out, e)
	}
	return out, total, rows.Err()
}

func buildAuditWhere(f AdminAuditFilter) ([]string, []any) {
	where := []string{"1=1"}
	args := make([]any, 0, 2)
	if f.Action != "" {
		where = append(where, "al.action = $1")
		args = append(args, f.Action)
		return where, args
	}

	switch f.Group {
	case "qr":
		where = append(where, "al.action IN ('TICKET_ISSUED', 'HANDOVER_VERIFIED', 'TICKET_AUTO_EXPIRED', 'LOST_ITEM_AUTO_RESOLVED')")
	case "claims":
		where = append(where, "al.action IN ('CLAIM_SUBMITTED', 'CLAIM_APPROVED', 'CLAIM_REJECTED', 'CLAIM_CANCELLED', 'CLAIM_ATTEMPT_LIMIT')")
	case "moderation":
		where = append(where, "al.action IN ('ITEM_FLAGGED', 'ITEM_ARCHIVED_ADMIN', 'ITEM_RESTORED_ADMIN', 'ITEM_FLAG_DISMISSED_ADMIN', 'USER_SUSPENDED_ADMIN', 'USER_REACTIVATED_ADMIN')")
	case "uploads":
		where = append(where, "al.action IN ('ITEM_CREATED', 'EXIF_STRIPPED')")
	}
	return where, args
}
