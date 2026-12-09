package handler

import (
	"net/http"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/myankoi/ktemu/backend/internal/domain"
	appmw "github.com/myankoi/ktemu/backend/internal/middleware"
	"github.com/myankoi/ktemu/backend/internal/service"
)

type AuthHandler struct {
	authService *service.AuthService
	cookieName  string
	isProd      bool
}

func NewAuthHandler(authService *service.AuthService, cookieName string, isProd bool) *AuthHandler {
	return &AuthHandler{
		authService: authService,
		cookieName:  cookieName,
		isProd:      isProd,
	}
}

type registerRequest struct {
	Name           string `json:"name"`
	Email          string `json:"email"`
	Phone          string `json:"phone"`
	Password       string `json:"password"`
	AvatarMood     string `json:"avatar_mood"`
	TurnstileToken string `json:"turnstile_token"`
}

type loginRequest struct {
	Email          string `json:"email"`
	Password       string `json:"password"`
	TurnstileToken string `json:"turnstile_token"`
}

type updateMoodRequest struct {
	AvatarMood string `json:"avatar_mood"`
}

func (h *AuthHandler) Register(c echo.Context) error {
	var req registerRequest
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format data pendaftaran tidak valid", nil)
	}

	res, err := h.authService.Register(c.Request().Context(), service.RegisterInput{
		Name:           req.Name,
		Email:          req.Email,
		Phone:          req.Phone,
		Password:       req.Password,
		AvatarMood:     req.AvatarMood,
		TurnstileToken: req.TurnstileToken,
		UserAgent:      c.Request().UserAgent(),
		IPAddress:      c.RealIP(),
	})
	if err != nil {
		return err
	}

	h.setSessionCookie(c, res.RawToken, res.ExpiresAt)
	return Created(c, map[string]any{"user": res.User})
}

func (h *AuthHandler) Login(c echo.Context) error {
	var req loginRequest
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format data masuk tidak valid", nil)
	}

	res, err := h.authService.Login(c.Request().Context(), service.LoginInput{
		Email:          req.Email,
		Password:       req.Password,
		TurnstileToken: req.TurnstileToken,
		UserAgent:      c.Request().UserAgent(),
		IPAddress:      c.RealIP(),
	})
	if err != nil {
		return err
	}

	h.setSessionCookie(c, res.RawToken, res.ExpiresAt)
	return OK(c, map[string]any{"user": res.User})
}

func (h *AuthHandler) Logout(c echo.Context) error {
	user := appmw.CurrentUser(c)
	rawToken := appmw.CurrentRawToken(c)

	if err := h.authService.Logout(c.Request().Context(), rawToken, user.ID, c.RealIP()); err != nil {
		return err
	}

	h.clearSessionCookie(c)
	return OK(c, map[string]any{"ok": true})
}

func (h *AuthHandler) Me(c echo.Context) error {
	user := appmw.CurrentUser(c)
	stats, err := h.authService.GetStats(c.Request().Context(), user.ID)
	if err != nil {
		return domain.ErrInternal("Gagal memuat ringkasan profil")
	}

	return OK(c, map[string]any{
		"user":  user,
		"stats": stats,
	})
}

func (h *AuthHandler) UpdateMood(c echo.Context) error {
	user := appmw.CurrentUser(c)
	var req updateMoodRequest
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format pilihan mood tidak valid", nil)
	}

	updated, err := h.authService.UpdateMood(c.Request().Context(), user.ID, req.AvatarMood)
	if err != nil {
		return err
	}

	return OK(c, map[string]any{"user": updated})
}

func (h *AuthHandler) setSessionCookie(c echo.Context, rawToken string, expiresAt time.Time) {
	c.SetCookie(&http.Cookie{
		Name:     h.cookieName,
		Value:    rawToken,
		Path:     "/",
		Expires:  expiresAt,
		MaxAge:   int(time.Until(expiresAt).Seconds()),
		HttpOnly: true,
		Secure:   h.isProd,
		SameSite: http.SameSiteLaxMode,
	})
}

func (h *AuthHandler) clearSessionCookie(c echo.Context) {
	c.SetCookie(&http.Cookie{
		Name:     h.cookieName,
		Value:    "",
		Path:     "/",
		Expires:  time.Unix(0, 0),
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   h.isProd,
		SameSite: http.SameSiteLaxMode,
	})
}
