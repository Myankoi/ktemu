package handler

import (
	"errors"
	"net/http"

	"github.com/labstack/echo/v4"
	"github.com/myankoi/ktemu/backend/internal/domain"
)

type DataEnvelope struct {
	Data any `json:"data"`
	Meta any `json:"meta,omitempty"`
}

type ErrorEnvelope struct {
	Error *domain.AppError `json:"error"`
}

func OK(c echo.Context, data any) error {
	return c.JSON(http.StatusOK, DataEnvelope{Data: data})
}

func Created(c echo.Context, data any) error {
	return c.JSON(http.StatusCreated, DataEnvelope{Data: data})
}

func OKMeta(c echo.Context, data any, meta any) error {
	return c.JSON(http.StatusOK, DataEnvelope{Data: data, Meta: meta})
}

func HTTPErrorHandler(err error, c echo.Context) {
	if c.Response().Committed {
		return
	}

	var appErr *domain.AppError
	if errors.As(err, &appErr) {
		_ = c.JSON(appErr.HTTPStatus, ErrorEnvelope{Error: appErr})
		return
	}

	var echoErr *echo.HTTPError
	if errors.As(err, &echoErr) {
		code := "HTTP_ERROR"
		msg := "Permintaan tidak dapat diproses"
		switch echoErr.Code {
		case http.StatusBadRequest:
			code = "VALIDATION_ERROR"
			msg = "Format permintaan tidak valid"
		case http.StatusNotFound:
			code = "NOT_FOUND"
			msg = "Endpoint tidak ditemukan"
		case http.StatusMethodNotAllowed:
			code = "METHOD_NOT_ALLOWED"
			msg = "Metode HTTP tidak diizinkan"
		case http.StatusRequestEntityTooLarge:
			code = "FILE_TOO_LARGE"
			msg = "Ukuran berkas melebihi batas maksimal"
		}
		_ = c.JSON(echoErr.Code, ErrorEnvelope{
			Error: &domain.AppError{
				HTTPStatus: echoErr.Code,
				Code:       code,
				Message:    msg,
			},
		})
		return
	}

	c.Logger().Errorf("unhandled error: %v", err)
	_ = c.JSON(http.StatusInternalServerError, ErrorEnvelope{
		Error: domain.ErrInternal("Terjadi kesalahan pada server"),
	})
}
