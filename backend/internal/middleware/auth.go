package middleware

import (
	"github.com/labstack/echo/v4"
	"github.com/myankoi/ktemu/backend/internal/domain"
	"github.com/myankoi/ktemu/backend/internal/service"
)

const (
	contextUserKey  = "ktemu_auth_user"
	contextTokenKey = "ktemu_raw_token"
)

type AuthMiddleware struct {
	authService *service.AuthService
	cookieName  string
}

func NewAuthMiddleware(authService *service.AuthService, cookieName string) *AuthMiddleware {
	return &AuthMiddleware{
		authService: authService,
		cookieName:  cookieName,
	}
}

func (m *AuthMiddleware) OptionalAuth(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		cookie, err := c.Cookie(m.cookieName)
		if err == nil && cookie.Value != "" {
			user, err := m.authService.AuthenticateSession(c.Request().Context(), cookie.Value)
			if err == nil && user != nil {
				c.Set(contextUserKey, user)
				c.Set(contextTokenKey, cookie.Value)
			}
		}
		return next(c)
	}
}

func (m *AuthMiddleware) RequireAuth(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		if CurrentUser(c) == nil {
			return domain.ErrUnauthorized("Silakan masuk terlebih dahulu")
		}
		return next(c)
	}
}

func (m *AuthMiddleware) RequireAdmin(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c echo.Context) error {
		user := CurrentUser(c)
		if user == nil {
			return domain.ErrUnauthorized("Silakan masuk terlebih dahulu")
		}
		if user.Role != "admin" {
			return domain.ErrForbidden("Akses khusus administrator")
		}
		return next(c)
	}
}

func CurrentUser(c echo.Context) *domain.User {
	u, ok := c.Get(contextUserKey).(*domain.User)
	if !ok {
		return nil
	}
	return u
}

func CurrentRawToken(c echo.Context) string {
	t, ok := c.Get(contextTokenKey).(string)
	if !ok {
		return ""
	}
	return t
}
