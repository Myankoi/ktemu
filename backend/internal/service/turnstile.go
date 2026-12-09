package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/myankoi/ktemu/backend/internal/domain"
)

type TurnstileVerifier struct {
	enabled   bool
	secretKey string
	client    *http.Client
}

func NewTurnstileVerifier(enabled bool, secretKey string) *TurnstileVerifier {
	return &TurnstileVerifier{
		enabled:   enabled,
		secretKey: secretKey,
		client:    &http.Client{Timeout: 4 * time.Second},
	}
}

func (v *TurnstileVerifier) Verify(ctx context.Context, token, remoteIP string) error {
	if !v.enabled {
		return nil
	}
	token = strings.TrimSpace(token)
	if token == "" {
		return domain.ErrValidation("Verifikasi keamanan wajib diselesaikan", map[string]string{
			"turnstile_token": "wajib diisi",
		})
	}

	form := url.Values{}
	form.Set("secret", v.secretKey)
	form.Set("response", token)
	if remoteIP != "" {
		form.Set("remoteip", remoteIP)
	}

	req, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		"https://challenges.cloudflare.com/turnstile/v0/siteverify",
		strings.NewReader(form.Encode()),
	)
	if err != nil {
		return domain.ErrInternal("Gagal memverifikasi keamanan")
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := v.client.Do(req)
	if err != nil {
		return domain.ErrInternal("Layanan verifikasi keamanan sedang tidak tersedia")
	}
	defer resp.Body.Close()

	var body struct {
		Success bool `json:"success"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil || !body.Success {
		return domain.ErrValidation("Verifikasi keamanan tidak valid, silakan coba lagi", map[string]string{
			"turnstile_token": "tidak valid",
		})
	}
	return nil
}
