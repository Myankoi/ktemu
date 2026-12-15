package domain

import "net/http"

type AppError struct {
	HTTPStatus int               `json:"-"`
	Code       string            `json:"code"`
	Message    string            `json:"message"`
	Details    map[string]string `json:"details,omitempty"`
}

func (e *AppError) Error() string {
	return e.Code + ": " + e.Message
}

func ErrValidation(message string, details map[string]string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusBadRequest,
		Code:       "VALIDATION_ERROR",
		Message:    message,
		Details:    details,
	}
}

func ErrUnauthorized(message string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusUnauthorized,
		Code:       "UNAUTHORIZED",
		Message:    message,
	}
}

func ErrForbidden(message string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusForbidden,
		Code:       "FORBIDDEN",
		Message:    message,
	}
}

func ErrNotFound(message string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusNotFound,
		Code:       "NOT_FOUND",
		Message:    message,
	}
}

func ErrConflict(code, message string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusConflict,
		Code:       code,
		Message:    message,
	}
}

func ErrGone(code, message string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusGone,
		Code:       code,
		Message:    message,
	}
}

func ErrRateLimited(message string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusTooManyRequests,
		Code:       "RATE_LIMITED",
		Message:    message,
	}
}

func ErrInternal(message string) *AppError {
	return &AppError{
		HTTPStatus: http.StatusInternalServerError,
		Code:       "INTERNAL_ERROR",
		Message:    message,
	}
}
