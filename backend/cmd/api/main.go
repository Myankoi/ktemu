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
	echomw "github.com/labstack/echo/v4/middleware"
	"github.com/myankoi/ktemu/backend/internal/config"
	"github.com/myankoi/ktemu/backend/internal/db"
	"github.com/myankoi/ktemu/backend/internal/handler"
	appmw "github.com/myankoi/ktemu/backend/internal/middleware"
	"github.com/myankoi/ktemu/backend/internal/repository"
	"github.com/myankoi/ktemu/backend/internal/service"
)

func main() {
	cfg := config.Load()

	if err := db.RunMigrations(cfg.DatabaseURL); err != nil {
		log.Fatalf("migration failed: %v", err)
	}

	appCtx, appCancel := context.WithCancel(context.Background())
	defer appCancel()

	pool, err := db.NewPool(appCtx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("database connection failed: %v", err)
	}
	defer pool.Close()

	authRepo := repository.NewAuthRepository(pool)
	turnstile := service.NewTurnstileVerifier(cfg.TurnstileEnabled, cfg.TurnstileSecretKey)
	authService := service.NewAuthService(authRepo, turnstile, time.Duration(cfg.SessionTTLHours)*time.Hour)
	authMW := appmw.NewAuthMiddleware(authService, cfg.SessionCookieName)
	authHandler := handler.NewAuthHandler(authService, cfg.SessionCookieName, cfg.AppEnv == "production")

	imagePipeline, err := service.NewImagePipeline(cfg.StoragePrivateDir, cfg.StoragePublicDir, cfg.MaxUploadMB)
	if err != nil {
		log.Fatalf("storage init failed: %v", err)
	}
	embedClient := service.NewEmbedClient(cfg.EmbedServiceURL, cfg.EmbedDim)
	itemRepo := repository.NewItemRepository(pool)
	itemService := service.NewItemService(itemRepo, imagePipeline, embedClient)
	itemHandler := handler.NewItemHandler(itemService, cfg.MaxUploadMB)

	claimRepo := repository.NewClaimRepository(pool)
	claimService := service.NewClaimService(claimRepo, cfg.HandoverHMACSecret, time.Duration(cfg.HandoverTTLHours)*time.Hour)
	claimService.StartAutoExpireWorker(appCtx, 5*time.Minute)
	claimHandler := handler.NewClaimHandler(claimService)

	adminRepo := repository.NewAdminRepository(pool)
	adminService := service.NewAdminService(adminRepo)
	adminHandler := handler.NewAdminHandler(adminService)
	
	e := echo.New()
	e.HideBanner = true
	e.HTTPErrorHandler = handler.HTTPErrorHandler

	e.Use(echomw.Recover())
	e.Use(echomw.Logger())
	e.Use(echomw.Secure())
	e.Use(echomw.CORSWithConfig(echomw.CORSConfig{
		AllowOrigins:     []string{cfg.CORSAllowedOrigin},
		AllowMethods:     []string{http.MethodGet, http.MethodPost, http.MethodPatch, http.MethodDelete, http.MethodOptions},
		AllowHeaders:     []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept},
		AllowCredentials: true,
	}))
	e.Use(authMW.OptionalAuth)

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

		return handler.OK(c, map[string]any{
			"service": "ktemu-api",
			"db":      dbStatus,
			"embed":   embedStatus,
		})
	})

	authRateLimit := appmw.NewIPRateLimiter(appCtx, 10, 10)
	authGroup := e.Group("/api/auth")
	authGroup.POST("/register", authHandler.Register, authRateLimit)
	authGroup.POST("/login", authHandler.Login, authRateLimit)
	authGroup.POST("/logout", authHandler.Logout, authMW.RequireAuth)
	authGroup.GET("/me", authHandler.Me, authMW.RequireAuth)
	authGroup.PATCH("/me/mood", authHandler.UpdateMood, authMW.RequireAuth)

	publicUploads := e.Group("/uploads/public")
	publicUploads.Use(func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			c.Response().Header().Set("Cache-Control", "public, max-age=86400")
			return next(c)
		}
	})
	publicUploads.Static("", cfg.StoragePublicDir)

	itemCreateRateLimit := appmw.NewIPRateLimiter(appCtx, 5, 5)
	itemSearchRateLimit := appmw.NewIPRateLimiter(appCtx, 20, 20)
	itemsGroup := e.Group("/api/items")
	itemsGroup.GET("", itemHandler.ListPublic)
	itemsGroup.POST("/search", itemHandler.Search, itemSearchRateLimit)
	itemsGroup.POST("", itemHandler.Create, authMW.RequireAuth, itemCreateRateLimit)
	itemsGroup.GET("/me", itemHandler.ListMine, authMW.RequireAuth)
	itemsGroup.GET("/:id", itemHandler.Detail)
	itemsGroup.GET("/:id/matches", itemHandler.Matches, authMW.RequireAuth)
	itemsGroup.POST("/:id/flag", itemHandler.Flag, authMW.RequireAuth)
	itemsGroup.PATCH("/:id/status", itemHandler.UpdateStatus, authMW.RequireAuth)
	itemsGroup.GET("/:id/original-image", itemHandler.OriginalImage, authMW.RequireAuth)

	claimSubmitRateLimit := appmw.NewIPRateLimiter(appCtx, 10, 10)
	itemsGroup.POST("/:id/claims", claimHandler.SubmitClaim, authMW.RequireAuth, claimSubmitRateLimit)
	itemsGroup.GET("/:id/claims", claimHandler.ListByItem, authMW.RequireAuth)

	claimsGroup := e.Group("/api/claims", authMW.RequireAuth)
	claimsGroup.GET("/me", claimHandler.ListMine)
	claimsGroup.GET("/incoming", claimHandler.ListIncoming)
	claimsGroup.POST("/:id/review", claimHandler.Review)
	claimsGroup.POST("/:id/cancel", claimHandler.Cancel)
	claimsGroup.GET("/:id/ticket", claimHandler.GetTicket)

	handoverRateLimit := appmw.NewIPRateLimiter(appCtx, 5, 5)
	e.POST("/api/handover/verify", claimHandler.VerifyHandover, authMW.RequireAuth, handoverRateLimit)

	adminGroup := e.Group("/api/admin", authMW.RequireAdmin)
	adminGroup.GET("/stats", adminHandler.GetStats)
	adminGroup.GET("/items", adminHandler.ListItems)
	adminGroup.PATCH("/items/:id/archive", adminHandler.ArchiveItem)
	adminGroup.PATCH("/items/:id/restore", adminHandler.RestoreItem)
	adminGroup.PATCH("/items/:id/dismiss-flags", adminHandler.DismissFlags)
	adminGroup.GET("/users", adminHandler.ListUsers)
	adminGroup.PATCH("/users/:id/status", adminHandler.UpdateUserStatus)
	adminGroup.GET("/audit-logs", adminHandler.ListAuditLogs)
	adminGroup.GET("/audit-logs/export.csv", adminHandler.ExportAuditCSV)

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

	appCancel()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = e.Shutdown(shutdownCtx)
}
