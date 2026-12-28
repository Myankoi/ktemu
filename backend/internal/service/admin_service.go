package service

import (
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/microcosm-cc/bluemonday"
	"github.com/myankoi/ktemu/backend/internal/domain"
	"github.com/myankoi/ktemu/backend/internal/repository"
)

type AdminService struct {
	repo      *repository.AdminRepository
	sanitizer *bluemonday.Policy
}

func NewAdminService(repo *repository.AdminRepository) *AdminService {
	return &AdminService{
		repo:      repo,
		sanitizer: bluemonday.StrictPolicy(),
	}
}

func (s *AdminService) GetStats(ctx context.Context) (*domain.AdminStats, error) {
	stats, err := s.repo.GetStats(ctx)
	if err != nil {
		return nil, domain.ErrInternal("Gagal memuat ringkasan statistik admin")
	}
	return stats, nil
}

func (s *AdminService) ListItems(ctx context.Context, status, itemType string, flagged bool, page, limit int) ([]domain.AdminItem, int, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	if status != "" && status != "open" && status != "claimed" && status != "returned" && status != "archived" {
		return nil, 0, domain.ErrValidation("Filter status laporan tidak valid", nil)
	}
	if itemType != "" && itemType != "found" && itemType != "lost" {
		return nil, 0, domain.ErrValidation("Filter tipe laporan tidak valid", nil)
	}

	items, total, err := s.repo.ListItems(ctx, repository.AdminItemFilter{
		Status:  status,
		Flagged: flagged,
		Type:    itemType,
		Page:    page,
		Limit:   limit,
	})
	if err != nil {
		return nil, 0, domain.ErrInternal("Gagal memuat daftar moderasi laporan")
	}
	return items, total, nil
}

func (s *AdminService) ArchiveItem(ctx context.Context, itemID, adminID, rawReason, ip string) (*domain.AdminItem, error) {
	if _, err := uuid.Parse(itemID); err != nil {
		return nil, domain.ErrNotFound("Laporan tidak ditemukan")
	}
	reason := strings.TrimSpace(s.sanitizer.Sanitize(rawReason))
	if len(reason) < 3 || len(reason) > 240 {
		return nil, domain.ErrValidation("Alasan pengarsipan wajib diisi 3 hingga 240 karakter", map[string]string{
			"reason": "wajib diisi minimal 3 karakter",
		})
	}
	return s.repo.ArchiveItemTx(ctx, itemID, adminID, reason, ip)
}

func (s *AdminService) RestoreItem(ctx context.Context, itemID, adminID, rawReason, ip string) (*domain.AdminItem, error) {
	if _, err := uuid.Parse(itemID); err != nil {
		return nil, domain.ErrNotFound("Laporan tidak ditemukan")
	}
	reason := strings.TrimSpace(s.sanitizer.Sanitize(rawReason))
	if reason == "" {
		reason = "Dipulihkan oleh moderator"
	}
	return s.repo.RestoreItemTx(ctx, itemID, adminID, reason, ip)
}

func (s *AdminService) DismissFlags(ctx context.Context, itemID, adminID, rawReason, ip string) (*domain.AdminItem, error) {
	if _, err := uuid.Parse(itemID); err != nil {
		return nil, domain.ErrNotFound("Laporan tidak ditemukan")
	}
	reason := strings.TrimSpace(s.sanitizer.Sanitize(rawReason))
	if reason == "" {
		reason = "Laporan valid, penandaan dibersihkan moderator"
	}
	return s.repo.DismissFlagsTx(ctx, itemID, adminID, reason, ip)
}

func (s *AdminService) ListUsers(ctx context.Context, filter string, page, limit int) ([]domain.AdminUserRow, int, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	if filter != "" && filter != "all" && filter != "flagged" && filter != "inactive" {
		return nil, 0, domain.ErrValidation("Filter pengguna tidak valid", nil)
	}
	users, total, err := s.repo.ListUsers(ctx, repository.AdminUserFilter{
		Filter: filter,
		Page:   page,
		Limit:  limit,
	})
	if err != nil {
		return nil, 0, domain.ErrInternal("Gagal memuat daftar pengguna")
	}
	return users, total, nil
}

func (s *AdminService) UpdateUserStatus(ctx context.Context, targetID, adminID string, isActive bool, rawReason, ip string) (*domain.AdminUserRow, error) {
	if _, err := uuid.Parse(targetID); err != nil {
		return nil, domain.ErrNotFound("Pengguna tidak ditemukan")
	}
	reason := strings.TrimSpace(s.sanitizer.Sanitize(rawReason))
	if !isActive && len(reason) < 3 {
		reason = "Pelanggaran kebijakan platform"
	}
	return s.repo.UpdateUserStatusTx(ctx, targetID, adminID, isActive, reason, ip)
}

func (s *AdminService) ListAuditLogs(ctx context.Context, action, group string, page, limit int) ([]domain.AuditLogEntry, int, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 25
	}
	entries, total, err := s.repo.ListAuditLogs(ctx, repository.AdminAuditFilter{
		Action: strings.TrimSpace(action),
		Group:  strings.TrimSpace(group),
		Page:   page,
		Limit:  limit,
	})
	if err != nil {
		return nil, 0, domain.ErrInternal("Gagal memuat log audit keamanan")
	}
	return entries, total, nil
}

func (s *AdminService) ExportAuditCSV(ctx context.Context, action, group string) ([]byte, error) {
	entries, _, err := s.repo.ListAuditLogs(ctx, repository.AdminAuditFilter{
		Action: strings.TrimSpace(action),
		Group:  strings.TrimSpace(group),
		Page:   1,
		Limit:  2000,
	})
	if err != nil {
		return nil, domain.ErrInternal("Gagal mengekspor log audit")
	}

	var buf bytes.Buffer
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"timestamp_wib", "action", "actor_name", "actor_email", "entity", "entity_id", "ip_address", "metadata"})

	wib := time.FixedZone("WIB", 7*3600)
	for _, e := range entries {
		entityID := ""
		if e.EntityID != nil {
			entityID = *e.EntityID
		}
		metaBytes, _ := json.Marshal(e.Metadata)
		_ = w.Write([]string{
			e.CreatedAt.In(wib).Format("2006-01-02 15:04:05"),
			sanitizeCSVCell(e.Action),
			sanitizeCSVCell(e.ActorName),
			sanitizeCSVCell(e.ActorEmail),
			sanitizeCSVCell(e.Entity),
			sanitizeCSVCell(entityID),
			sanitizeCSVCell(e.IPAddress),
			sanitizeCSVCell(string(metaBytes)),
		})
	}
	w.Flush()
	if err := w.Error(); err != nil {
		return nil, domain.ErrInternal("Gagal menyusun berkas CSV")
	}
	return buf.Bytes(), nil
}

func sanitizeCSVCell(v string) string {
	if v == "" {
		return ""
	}
	switch v[0] {
	case '=', '+', '-', '@', '\t', '\r':
		return "'" + v
	default:
		return v
	}
}
