package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"net/mail"
	"strings"
	"time"

	"github.com/myankoi/ktemu/backend/internal/domain"
	"github.com/myankoi/ktemu/backend/internal/repository"
	"golang.org/x/crypto/bcrypt"
)

type AuthService struct {
	repo       *repository.AuthRepository
	turnstile  *TurnstileVerifier
	sessionTTL time.Duration
}

type RegisterInput struct {
	Name           string
	Email          string
	Phone          string
	Password       string
	AvatarMood     string
	TurnstileToken string
	UserAgent      string
	IPAddress      string
}

type LoginInput struct {
	Email          string
	Password       string
	TurnstileToken string
	UserAgent      string
	IPAddress      string
}

type AuthResult struct {
	User      *domain.User
	RawToken  string
	ExpiresAt time.Time
}

func NewAuthService(repo *repository.AuthRepository, turnstile *TurnstileVerifier, sessionTTL time.Duration) *AuthService {
	return &AuthService{
		repo:       repo,
		turnstile:  turnstile,
		sessionTTL: sessionTTL,
	}
}

func HashSessionToken(rawToken string) string {
	sum := sha256.Sum256([]byte(rawToken))
	return hex.EncodeToString(sum[:])
}

func generateRawToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func (s *AuthService) Register(ctx context.Context, in RegisterInput) (*AuthResult, error) {
	if err := s.turnstile.Verify(ctx, in.TurnstileToken, in.IPAddress); err != nil {
		return nil, err
	}

	details := map[string]string{}
	name := strings.TrimSpace(in.Name)
	if len(name) < 2 || len(name) > 100 {
		details["name"] = "Nama harus 2 sampai 100 karakter"
	}

	email := strings.ToLower(strings.TrimSpace(in.Email))
	if _, err := mail.ParseAddress(email); err != nil || len(email) > 150 || !strings.Contains(email, ".") {
		details["email"] = "Format email tidak valid"
	}

	phone, ok := domain.NormalizePhone(in.Phone)
	if !ok {
		details["phone"] = "Masukkan nomor WhatsApp Indonesia yang valid (08xx / 628xx)"
	}

	if len(in.Password) < 8 || len(in.Password) > 72 {
		details["password"] = "Kata sandi harus 8 sampai 72 karakter"
	}

	mood := strings.TrimSpace(in.AvatarMood)
	if mood == "" {
		mood = "happy"
	}
	if !domain.IsValidMood(mood) {
		details["avatar_mood"] = "Pilihan mood tidak valid"
	}

	if len(details) > 0 {
		return nil, domain.ErrValidation("Periksa kembali data pendaftaranmu", details)
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), 12)
	if err != nil {
		return nil, domain.ErrInternal("Gagal memproses kata sandi")
	}

	user, err := s.repo.CreateUser(ctx, &domain.User{
		Name:         name,
		Email:        email,
		Phone:        phone,
		PasswordHash: string(hash),
		AvatarMood:   mood,
	})
	if err != nil {
		return nil, err
	}

	return s.issueSession(ctx, user, in.UserAgent, in.IPAddress, "USER_REGISTERED")
}

func (s *AuthService) Login(ctx context.Context, in LoginInput) (*AuthResult, error) {
	if err := s.turnstile.Verify(ctx, in.TurnstileToken, in.IPAddress); err != nil {
		return nil, err
	}

	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || in.Password == "" {
		return nil, domain.ErrValidation("Email dan kata sandi wajib diisi", nil)
	}

	user, err := s.repo.GetUserByEmail(ctx, email)
	if err != nil {
		return nil, domain.ErrInternal("Gagal memeriksa akun")
	}
	if user == nil || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(in.Password)) != nil {
		return nil, domain.ErrUnauthorized("Email atau kata sandi salah")
	}
	if !user.IsActive {
		return nil, domain.ErrForbidden("Akun kamu sedang dinonaktifkan oleh admin")
	}

	return s.issueSession(ctx, user, in.UserAgent, in.IPAddress, "USER_LOGIN")
}

func (s *AuthService) Logout(ctx context.Context, rawToken string, userID, ip string) error {
	if rawToken == "" {
		return nil
	}
	if err := s.repo.RevokeSession(ctx, HashSessionToken(rawToken)); err != nil {
		return domain.ErrInternal("Gagal keluar dari sesi")
	}
	s.repo.WriteAuditLog(ctx, &userID, "USER_LOGOUT", "session", nil, ip, nil)
	return nil
}

func (s *AuthService) AuthenticateSession(ctx context.Context, rawToken string) (*domain.User, error) {
	if rawToken == "" {
		return nil, nil
	}
	user, err := s.repo.GetActiveSessionUser(ctx, HashSessionToken(rawToken))
	if err != nil {
		return nil, err
	}
	if user == nil || !user.IsActive {
		return nil, nil
	}
	return user, nil
}

func (s *AuthService) GetStats(ctx context.Context, userID string) (domain.UserStats, error) {
	return s.repo.GetUserStats(ctx, userID)
}

func (s *AuthService) UpdateMood(ctx context.Context, userID, mood string) (*domain.User, error) {
	mood = strings.TrimSpace(mood)
	if !domain.IsValidMood(mood) {
		return nil, domain.ErrValidation("Pilihan mood tidak dikenali", map[string]string{
			"avatar_mood": "Pilih salah satu dari 9 ekspresi Temu",
		})
	}
	return s.repo.UpdateAvatarMood(ctx, userID, mood)
}

func (s *AuthService) issueSession(ctx context.Context, user *domain.User, userAgent, ip, auditAction string) (*AuthResult, error) {
	rawToken, err := generateRawToken()
	if err != nil {
		return nil, domain.ErrInternal("Gagal membuat sesi")
	}

	expiresAt := time.Now().Add(s.sessionTTL)
	if err := s.repo.CreateSession(ctx, HashSessionToken(rawToken), user.ID, userAgent, expiresAt); err != nil {
		return nil, domain.ErrInternal("Gagal menyimpan sesi")
	}

	s.repo.WriteAuditLog(ctx, &user.ID, auditAction, "user", &user.ID, ip, map[string]any{
		"email": user.Email,
	})

	return &AuthResult{
		User:      user,
		RawToken:  rawToken,
		ExpiresAt: expiresAt,
	}, nil
}
