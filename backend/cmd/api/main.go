package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"github.com/myankoi/ktemu/backend/internal/config"
	"github.com/myankoi/ktemu/backend/internal/db"
)

func main() {
	cfg := config.Load()

	if err := db.RunMigrations(cfg.DatabaseURL); err != nil {
		log.Fatalf("migration failed: %v", err)
	}

	ctx := context.Background()
	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("database connection failed: %v", err)
	}
	defer pool.Close()

	e := echo.New()
	e.HideBanner = true

	e.Use(middleware.Recover())
	e.Use(middleware.Logger())
	e.Use(middleware.Secure())
	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOrigins:     []string{cfg.CORSAllowedOrigin},
		AllowMethods:     []string{http.MethodGet, http.MethodPost, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowHeaders:     []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept},
		AllowCredentials: true,
	}))

	httpClient := &http.Client{Timeout: 3 * time.Second}

	e.GET("/api/health", func(c echo.Context) error {
		dbStatus := "ok"
		if err := pool.Ping(c.Request().Context()); err != nil {
			dbStatus = "unreachable"
		}

		embedStatus := "ok"
		resp, err := httpClient.Get(cfg.EmbedServiceURL + "/health")
		if err != nil || resp.StatusCode != http.StatusOK {
			embedStatus = "unreachable"
		}
		if resp != nil {
			resp.Body.Close()
		}

		return c.JSON(http.StatusOK, map[string]any{
			"data": map[string]any{
				"service": "ktemu-api",
				"db":      dbStatus,
				"embed":   embedStatus,
			},
		})
	})

	go func() {
		addr := ":" + cfg.APIPort
		log.Printf("ktemu-api listening on %s", addr)
		if err := e.Start(addr); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = e.Shutdown(shutdownCtx)
}
