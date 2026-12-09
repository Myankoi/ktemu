package config

import (
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	AppEnv             string
	APIPort            string
	CORSAllowedOrigin  string
	DatabaseURL        string
	SessionCookieName  string
	SessionTTLHours    int
	HandoverHMACSecret string
	HandoverTTLHours   int
	TurnstileEnabled   bool
	TurnstileSecretKey string
	StoragePrivateDir  string
	StoragePublicDir   string
	MaxUploadMB        int64
	EmbedServiceURL    string
	EmbedDim           int
}

func Load() Config {
	_ = godotenv.Load("../.env", ".env")

	return Config{
		AppEnv:             getEnv("APP_ENV", "development"),
		APIPort:            getEnv("API_PORT", "8080"),
		CORSAllowedOrigin:  getEnv("CORS_ALLOWED_ORIGIN", "http://localhost:5173"),
		DatabaseURL:        getEnv("DATABASE_URL", "postgres://ktemu:ktemu_dev_secret@127.0.0.1:5433/ktemu_db?sslmode=disable"),
		SessionCookieName:  getEnv("SESSION_COOKIE_NAME", "ktemu_session"),
		SessionTTLHours:    getEnvInt("SESSION_TTL_HOURS", 168),
		HandoverHMACSecret: getEnv("HANDOVER_HMAC_SECRET", "dev-hmac-secret-change-in-prod"),
		HandoverTTLHours:   getEnvInt("HANDOVER_TTL_HOURS", 48),
		TurnstileEnabled:   getEnvBool("TURNSTILE_ENABLED", false),
		TurnstileSecretKey: getEnv("TURNSTILE_SECRET_KEY", ""),
		StoragePrivateDir:  getEnv("STORAGE_PRIVATE_DIR", "../storage/private"),
		StoragePublicDir:   getEnv("STORAGE_PUBLIC_DIR", "../storage/public_blur"),
		MaxUploadMB:        int64(getEnvInt("MAX_UPLOAD_MB", 5)),
		EmbedServiceURL:    getEnv("EMBED_SERVICE_URL", "http://127.0.0.1:8001"),
		EmbedDim:           getEnvInt("EMBED_DIM", 768),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func getEnvBool(key string, fallback bool) bool {
	if v := os.Getenv(key); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return fallback
}
