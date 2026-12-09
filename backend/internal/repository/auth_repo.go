package repository

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/myankoi/ktemu/backend/internal/domain"
)

type AuthRepository struct {
	pool *pgxpool.Pool
}

func NewAuthRepository(pool *pgxpool.Pool) *AuthRepository {
	return &AuthRepository{pool: pool}
}

func (r *AuthRepository) CreateUser(ctx context.Context, u *domain.User) (*domain.User, error) {
	const q = `
		INSERT INTO users (name, email, phone, password_hash, avatar_mood)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, name, email, phone, password_hash, avatar_mood, role, is_active, created_at
	`
	var out domain.User
	err := r.pool.QueryRow(ctx, q, u.Name, u.Email, u.Phone, u.PasswordHash, u.AvatarMood).Scan(
		&out.ID, &out.Name, &out.Email, &out.Phone, &out.PasswordHash,
		&out.AvatarMood, &out.Role, &out.IsActive, &out.CreatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, domain.ErrConflict("EMAIL_ALREADY_REGISTERED", "Email ini sudah terdaftar")
		}
		return nil, err
	}
	return &out, nil
}

func (r *AuthRepository) GetUserByEmail(ctx context.Context, email string) (*domain.User, error) {
	const q = `
		SELECT id, name, email, phone, password_hash, avatar_mood, role, is_active, created_at
		FROM users
		WHERE email = $1
	`
	var out domain.User
	err := r.pool.QueryRow(ctx, q, email).Scan(
		&out.ID, &out.Name, &out.Email, &out.Phone, &out.PasswordHash,
		&out.AvatarMood, &out.Role, &out.IsActive, &out.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *AuthRepository) UpdateAvatarMood(ctx context.Context, userID, mood string) (*domain.User, error) {
	const q = `
		UPDATE users
		SET avatar_mood = $2
		WHERE id = $1
		RETURNING id, name, email, phone, password_hash, avatar_mood, role, is_active, created_at
	`
	var out domain.User
	err := r.pool.QueryRow(ctx, q, userID, mood).Scan(
		&out.ID, &out.Name, &out.Email, &out.Phone, &out.PasswordHash,
		&out.AvatarMood, &out.Role, &out.IsActive, &out.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, domain.ErrNotFound("Pengguna tidak ditemukan")
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *AuthRepository) GetUserStats(ctx context.Context, userID string) (domain.UserStats, error) {
	const q = `
		SELECT
			(SELECT COUNT(*) FROM items WHERE reporter_id = $1 AND type = 'found') AS found_count,
			(SELECT COUNT(*) FROM items WHERE reporter_id = $1 AND type = 'lost') AS lost_count,
			(SELECT COUNT(*) FROM items WHERE reporter_id = $1 AND status = 'returned') AS returned_count,
			(SELECT COUNT(*) FROM claims WHERE claimant_id = $1 AND status IN ('pending', 'approved')) AS active_claims_count,
			(SELECT COUNT(*) FROM claims c JOIN items i ON i.id = c.item_id WHERE i.reporter_id = $1 AND c.status = 'pending') AS incoming_pending_count
	`
	var s domain.UserStats
	err := r.pool.QueryRow(ctx, q, userID).Scan(
		&s.FoundCount, &s.LostCount, &s.ReturnedCount,
		&s.ActiveClaimsCount, &s.IncomingPendingCount,
	)
	return s, err
}

func (r *AuthRepository) CreateSession(ctx context.Context, tokenHash, userID, userAgent string, expiresAt time.Time) error {
	const q = `
		INSERT INTO sessions (token_hash, user_id, user_agent, expires_at)
		VALUES ($1, $2, $3, $4)
	`
	_, err := r.pool.Exec(ctx, q, tokenHash, userID, userAgent, expiresAt)
	return err
}

func (r *AuthRepository) GetActiveSessionUser(ctx context.Context, tokenHash string) (*domain.User, error) {
	const q = `
		SELECT u.id, u.name, u.email, u.phone, u.password_hash, u.avatar_mood, u.role, u.is_active, u.created_at
		FROM sessions s
		JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = $1
		  AND s.revoked_at IS NULL
		  AND s.expires_at > NOW()
	`
	var out domain.User
	err := r.pool.QueryRow(ctx, q, tokenHash).Scan(
		&out.ID, &out.Name, &out.Email, &out.Phone, &out.PasswordHash,
		&out.AvatarMood, &out.Role, &out.IsActive, &out.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *AuthRepository) RevokeSession(ctx context.Context, tokenHash string) error {
	const q = `
		UPDATE sessions
		SET revoked_at = NOW()
		WHERE token_hash = $1 AND revoked_at IS NULL
	`
	_, err := r.pool.Exec(ctx, q, tokenHash)
	return err
}

func (r *AuthRepository) WriteAuditLog(ctx context.Context, actorID *string, action, entity string, entityID *string, ip string, metadata map[string]any) {
	metaBytes, _ := json.Marshal(metadata)
	if len(metaBytes) == 0 {
		metaBytes = []byte("{}")
	}
	const q = `
		INSERT INTO audit_logs (actor_id, action, entity, entity_id, ip_address, metadata)
		VALUES ($1, $2, $3, $4, $5, $6)
	`
	_, _ = r.pool.Exec(ctx, q, actorID, action, entity, entityID, ip, metaBytes)
}
