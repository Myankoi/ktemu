package domain

import (
	"strings"
	"time"
	"unicode"
)

type User struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Email        string    `json:"email"`
	Phone        string    `json:"phone"`
	PasswordHash string    `json:"-"`
	AvatarMood   string    `json:"avatar_mood"`
	Role         string    `json:"role"`
	IsActive     bool      `json:"is_active"`
	CreatedAt    time.Time `json:"created_at"`
}

type UserStats struct {
	FoundCount           int `json:"found_count"`
	LostCount            int `json:"lost_count"`
	ReturnedCount        int `json:"returned_count"`
	ActiveClaimsCount    int `json:"active_claims_count"`
	IncomingPendingCount int `json:"incoming_pending_count"`
}

type Session struct {
	TokenHash string
	UserID    string
	UserAgent string
	ExpiresAt time.Time
	RevokedAt *time.Time
	CreatedAt time.Time
}

var validMoods = map[string]struct{}{
	"happy":     {},
	"cool":      {},
	"detective": {},
	"panicked":  {},
	"radar":     {},
	"shy":       {},
	"thinking":  {},
	"sleepy":    {},
	"ecstatic":  {},
}

func IsValidMood(mood string) bool {
	_, ok := validMoods[mood]
	return ok
}

func NormalizePhone(raw string) (string, bool) {
	var b strings.Builder
	for _, r := range raw {
		if unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	digits := b.String()

	switch {
	case strings.HasPrefix(digits, "08"):
		digits = "62" + digits[1:]
	case strings.HasPrefix(digits, "8"):
		digits = "62" + digits
	}

	if !strings.HasPrefix(digits, "628") || len(digits) < 10 || len(digits) > 15 {
		return "", false
	}
	return digits, true
}
