package handler

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/myankoi/ktemu/backend/internal/domain"
	appmw "github.com/myankoi/ktemu/backend/internal/middleware"
	"github.com/myankoi/ktemu/backend/internal/service"
)

type ItemHandler struct {
	itemService *service.ItemService
	maxUploadMB int64
}

func NewItemHandler(itemService *service.ItemService, maxUploadMB int64) *ItemHandler {
	return &ItemHandler{
		itemService: itemService,
		maxUploadMB: maxUploadMB,
	}
}

func (h *ItemHandler) Create(c echo.Context) error {
	user := appmw.CurrentUser(c)

	maxBodyBytes := (h.maxUploadMB + 2) * 1024 * 1024
	c.Request().Body = http.MaxBytesReader(c.Response(), c.Request().Body, maxBodyBytes)
	if err := c.Request().ParseMultipartForm(maxBodyBytes); err != nil {
		return &domain.AppError{
			HTTPStatus: http.StatusRequestEntityTooLarge,
			Code:       "FILE_TOO_LARGE",
			Message:    "Ukuran berkas melebihi batas maksimal unggahan",
		}
	}

	lat, errLat := strconv.ParseFloat(strings.TrimSpace(c.FormValue("latitude")), 64)
	lng, errLng := strconv.ParseFloat(strings.TrimSpace(c.FormValue("longitude")), 64)
	if errLat != nil || errLng != nil {
		return domain.ErrValidation("Koordinat lokasi tidak valid", map[string]string{
			"location": "tentukan titik lokasi pada peta",
		})
	}

	var eventTime time.Time
	if rawTime := strings.TrimSpace(c.FormValue("event_time")); rawTime != "" {
		parsed, err := time.Parse(time.RFC3339, rawTime)
		if err != nil {
			return domain.ErrValidation("Format waktu kejadian tidak valid", map[string]string{
				"event_time": "gunakan format waktu yang valid",
			})
		}
		eventTime = parsed
	}

	isBlurred := strings.EqualFold(strings.TrimSpace(c.FormValue("is_blurred")), "true")

	var questions []service.QuestionInput
	if rawQuestions := strings.TrimSpace(c.FormValue("questions")); rawQuestions != "" {
		if err := json.Unmarshal([]byte(rawQuestions), &questions); err != nil {
			return domain.ErrValidation("Format pertanyaan verifikasi tidak valid", map[string]string{
				"questions": "format JSON tidak valid",
			})
		}
	}

	var imageBytes []byte
	fileHeader, err := c.FormFile("image")
	if err == nil && fileHeader != nil {
		f, openErr := fileHeader.Open()
		if openErr != nil {
			return domain.ErrValidation("Gagal membaca berkas foto", map[string]string{"image": "gagal dibaca"})
		}
		defer f.Close()

		limit := h.maxUploadMB*1024*1024 + 1
		imageBytes, err = io.ReadAll(io.LimitReader(f, limit))
		if err != nil {
			return domain.ErrValidation("Gagal membaca isi foto", map[string]string{"image": "gagal dibaca"})
		}
	}

	item, err := h.itemService.CreateItem(c.Request().Context(), service.CreateItemInput{
		ReporterID:    user.ID,
		Type:          c.FormValue("type"),
		Title:         c.FormValue("title"),
		Description:   c.FormValue("description"),
		Category:      c.FormValue("category"),
		Latitude:      lat,
		Longitude:     lng,
		LocationLabel: c.FormValue("location_label"),
		EventTime:     eventTime,
		IsBlurred:     isBlurred,
		ImageBytes:    imageBytes,
		Questions:     questions,
		IPAddress:     c.RealIP(),
	})
	if err != nil {
		return err
	}

	return Created(c, map[string]any{"item": item})
}

func (h *ItemHandler) ListMine(c echo.Context) error {
	user := appmw.CurrentUser(c)
	items, err := h.itemService.ListMyItems(c.Request().Context(), user.ID)
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"items": items})
}

func (h *ItemHandler) UpdateStatus(c echo.Context) error {
	user := appmw.CurrentUser(c)
	var req struct {
		Status string `json:"status"`
	}
	if err := c.Bind(&req); err != nil {
		return domain.ErrValidation("Format permintaan tidak valid", nil)
	}

	updated, err := h.itemService.UpdateStatus(c.Request().Context(), c.Param("id"), user.ID, req.Status)
	if err != nil {
		return err
	}
	return OK(c, map[string]any{"item": updated})
}

func (h *ItemHandler) OriginalImage(c echo.Context) error {
	user := appmw.CurrentUser(c)
	filePath, err := h.itemService.ResolveAuthorizedOriginalImage(c.Request().Context(), c.Param("id"), user)
	if err != nil {
		return err
	}
	c.Response().Header().Set("Cache-Control", "private, no-store")
	return c.File(filePath)
}
