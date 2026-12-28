package handler

import (
	"net/http"
	"strconv"

	"github.com/labstack/echo/v4"
	"github.com/myankoi/ktemu/backend/internal/domain"
	appmw "github.com/myankoi/ktemu/backend/internal/middleware"
	"github.com/myankoi/ktemu/backend/internal/service"
)

type AdminHandler struct {
	svc *service.AdminService
}

func NewAdminHandler(svc *service.AdminService) *AdminHandler {
	return &AdminHandler{svc: svc}
}

func (h *AdminHandler) GetStats(c echo.Context) error {
	stats, err := h.svc.GetStats(c.Request().Context())
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"stats": stats})
}

func (h *AdminHandler) ListItems(c echo.Context) error {
	status := c.QueryParam("status")
	itemType := c.QueryParam("type")
	flagged := c.QueryParam("flagged") == "true"
	page := queryInt(c, "page", 1)
	limit := queryInt(c, "limit", 25)

	items, total, err := h.svc.ListItems(c.Request().Context(), status, itemType, flagged, page, limit)
	if err != nil {
		return err
	}
	return OKMeta(c, map[string]any{"items": items}, map[string]any{
		"page":  page,
		"limit": limit,
		"total": total,
	})
}

type moderateItemRequest struct {
	Reason string `json:"reason"`
}

func (h *AdminHandler) ArchiveItem(c echo.Context) error {
	admin := appmw.CurrentUser(c)
	var req moderateItemRequest
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format alasan moderasi tidak valid", nil)
	}
	item, err := h.svc.ArchiveItem(c.Request().Context(), c.Param("id"), admin.ID, req.Reason, c.RealIP())
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"item": item})
}

func (h *AdminHandler) RestoreItem(c echo.Context) error {
	admin := appmw.CurrentUser(c)
	var req moderateItemRequest
	_ = c.Bind(&req)
	item, err := h.svc.RestoreItem(c.Request().Context(), c.Param("id"), admin.ID, req.Reason, c.RealIP())
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"item": item})
}

func (h *AdminHandler) DismissFlags(c echo.Context) error {
	admin := appmw.CurrentUser(c)
	var req moderateItemRequest
	_ = c.Bind(&req)
	item, err := h.svc.DismissFlags(c.Request().Context(), c.Param("id"), admin.ID, req.Reason, c.RealIP())
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"item": item})
}

func (h *AdminHandler) ListUsers(c echo.Context) error {
	filter := c.QueryParam("filter")
	if c.QueryParam("is_active") == "false" {
		filter = "inactive"
	}
	page := queryInt(c, "page", 1)
	limit := queryInt(c, "limit", 25)

	users, total, err := h.svc.ListUsers(c.Request().Context(), filter, page, limit)
	if err != nil {
		return err
	}
	return OKMeta(c, map[string]any{"users": users}, map[string]any{
		"page":  page,
		"limit": limit,
		"total": total,
	})
}

type updateUserStatusRequest struct {
	IsActive bool   `json:"is_active"`
	Reason   string `json:"reason"`
}

func (h *AdminHandler) UpdateUserStatus(c echo.Context) error {
	admin := appmw.CurrentUser(c)
	var req updateUserStatusRequest
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format perubahan status pengguna tidak valid", nil)
	}
	user, err := h.svc.UpdateUserStatus(c.Request().Context(), c.Param("id"), admin.ID, req.IsActive, req.Reason, c.RealIP())
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"user": user})
}

func (h *AdminHandler) ListAuditLogs(c echo.Context) error {
	action := c.QueryParam("action")
	group := c.QueryParam("group")
	page := queryInt(c, "page", 1)
	limit := queryInt(c, "limit", 25)

	logs, total, err := h.svc.ListAuditLogs(c.Request().Context(), action, group, page, limit)
	if err != nil {
		return err
	}
	return OKMeta(c, map[string]any{"audit_logs": logs}, map[string]any{
		"page":  page,
		"limit": limit,
		"total": total,
	})
}

func (h *AdminHandler) ExportAuditCSV(c echo.Context) error {
	action := c.QueryParam("action")
	group := c.QueryParam("group")
	data, err := h.svc.ExportAuditCSV(c.Request().Context(), action, group)
	if err != nil {
		return err
	}
	c.Response().Header().Set("Content-Disposition", `attachment; filename="ktemu-audit-logs.csv"`)
	c.Response().Header().Set("Cache-Control", "no-store")
	return c.Blob(http.StatusOK, "text/csv; charset=utf-8", data)
}

func queryInt(c echo.Context, key string, fallback int) int {
	raw := c.QueryParam(key)
	if raw == "" {
		return fallback
	}
	v, err := strconv.Atoi(raw)
	if err != nil || v < 1 {
		return fallback
	}
	return v
}
