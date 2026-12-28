package domain

import "time"

type AdminStats struct {
	ActiveItemsCount    int     `json:"active_items_count"`
	TodayItemsCount     int     `json:"today_items_count"`
	ReturnedItemsCount  int     `json:"returned_items_count"`
	FlaggedItemsCount   int     `json:"flagged_items_count"`
	ArchivedItemsCount  int     `json:"archived_items_count"`
	TicketIntegrityPct  float64 `json:"ticket_integrity_pct"`
	TotalUsersCount     int     `json:"total_users_count"`
	ActiveUsersCount    int     `json:"active_users_count"`
	SuspendedUsersCount int     `json:"suspended_users_count"`
	FlaggedUsersCount   int     `json:"flagged_users_count"`
}

type AdminItem struct {
	ID               string    `json:"id"`
	ReporterID       string    `json:"reporter_id"`
	ReporterName     string    `json:"reporter_name"`
	ReporterEmail    string    `json:"reporter_email"`
	Type             string    `json:"type"`
	Title            string    `json:"title"`
	Description      string    `json:"description"`
	Category         string    `json:"category"`
	LocationLabel    string    `json:"location_label"`
	IsBlurred        bool      `json:"is_blurred"`
	ImagePublicURL   *string   `json:"image_public_url,omitempty"`
	HasOriginalImage bool      `json:"has_original_image"`
	FlagCount        int       `json:"flag_count"`
	LastFlagReason   string    `json:"last_flag_reason"`
	Status           string    `json:"status"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

type AdminUserRow struct {
	ID                  string    `json:"id"`
	Name                string    `json:"name"`
	Email               string    `json:"email"`
	Phone               string    `json:"phone"`
	AvatarMood          string    `json:"avatar_mood"`
	Role                string    `json:"role"`
	IsActive            bool      `json:"is_active"`
	ReportsCount        int       `json:"reports_count"`
	ReturnedCount       int       `json:"returned_count"`
	RejectedClaimsCount int       `json:"rejected_claims_count"`
	FlaggedItemsCount   int       `json:"flagged_items_count"`
	CreatedAt           time.Time `json:"created_at"`
}

type AuditLogEntry struct {
	ID         string         `json:"id"`
	ActorID    *string        `json:"actor_id,omitempty"`
	ActorName  string         `json:"actor_name"`
	ActorEmail string         `json:"actor_email,omitempty"`
	Action     string         `json:"action"`
	Entity     string         `json:"entity"`
	EntityID   *string        `json:"entity_id,omitempty"`
	IPAddress  string         `json:"ip_address"`
	Metadata   map[string]any `json:"metadata"`
	CreatedAt  time.Time      `json:"created_at"`
}
