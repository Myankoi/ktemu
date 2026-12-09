package middleware

import (
	"context"
	"sync"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/myankoi/ktemu/backend/internal/domain"
	"golang.org/x/time/rate"
)

type ipEntry struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

func NewIPRateLimiter(ctx context.Context, perMinute, burst int) echo.MiddlewareFunc {
	var (
		mu      sync.Mutex
		clients = make(map[string]*ipEntry)
		limit   = rate.Every(time.Minute / time.Duration(perMinute))
	)

	go func() {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				cutoff := time.Now().Add(-10 * time.Minute)
				mu.Lock()
				for ip, entry := range clients {
					if entry.lastSeen.Before(cutoff) {
						delete(clients, ip)
					}
				}
				mu.Unlock()
			}
		}
	}()

	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			ip := c.RealIP()

			mu.Lock()
			entry, exists := clients[ip]
			if !exists {
				entry = &ipEntry{limiter: rate.NewLimiter(limit, burst)}
				clients[ip] = entry
			}
			entry.lastSeen = time.Now()
			allowed := entry.limiter.Allow()
			mu.Unlock()

			if !allowed {
				return domain.ErrRateLimited("Terlalu banyak percobaan, tunggu sebentar lalu coba lagi")
			}
			return next(c)
		}
	}
}
