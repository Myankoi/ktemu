package domain

import (
	"fmt"
	"math"
	"strings"
	"time"
)

type Item struct {
	ID                 string         `json:"id"`
	ReporterID         string         `json:"reporter_id"`
	Type               string         `json:"type"`
	Title              string         `json:"title"`
	Description        string         `json:"description"`
	Category           string         `json:"category"`
	Latitude           float64        `json:"latitude"`
	Longitude          float64        `json:"longitude"`
	LocationLabel      string         `json:"location_label"`
	EventTime          time.Time      `json:"event_time"`
	IsBlurred          bool           `json:"is_blurred"`
	ImagePrivatePath   *string        `json:"-"`
	ImagePublicPath    *string        `json:"image_public_path,omitempty"`
	ImagePublicURL     *string        `json:"image_public_url,omitempty"`
	FlagCount          int            `json:"flag_count"`
	Status             string         `json:"status"`
	PendingClaimsCount int            `json:"pending_claims_count,omitempty"`
	Questions          []ItemQuestion `json:"questions,omitempty"`
	CreatedAt          time.Time      `json:"created_at"`
	UpdatedAt          time.Time      `json:"updated_at"`
}

type ItemQuestion struct {
	ID           string `json:"id"`
	ItemID       string `json:"item_id,omitempty"`
	QuestionText string `json:"question_text"`
	ExpectedHint string `json:"expected_hint,omitempty"`
	SortOrder    int    `json:"sort_order"`
}

var validCategories = map[string]string{
	"dokumen_ktp":       "Dokumen & Identitas",
	"dompet_kartu":      "Dompet & Kartu",
	"elektronik":        "Elektronik",
	"kunci":             "Kunci",
	"tas_ransel":        "Tas & Ransel",
	"botol_tumbler":     "Botol & Tumbler",
	"aksesoris_pakaian": "Aksesoris & Pakaian",
	"lainnya":           "Lainnya",
}

func IsValidCategory(cat string) bool {
	_, ok := validCategories[cat]
	return ok
}

func CategoryLabel(cat string) string {
	if lbl, ok := validCategories[cat]; ok {
		return lbl
	}
	return "Lainnya"
}

func IsSensitiveCategory(cat string) bool {
	return cat == "dokumen_ktp" || cat == "dompet_kartu" || cat == "elektronik"
}

func L2Normalize(vec []float32) []float32 {
	if len(vec) == 0 {
		return nil
	}
	var sum float64
	for _, v := range vec {
		sum += float64(v) * float64(v)
	}
	norm := math.Sqrt(sum)
	if norm == 0 {
		return vec
	}
	out := make([]float32, len(vec))
	for i, v := range vec {
		out[i] = float32(float64(v) / norm)
	}
	return out
}

// FuseVectors menggabungkan vektor foto dan teks (alpha=0.5) lalu L2-normalize.
func FuseVectors(imgVec, txtVec []float32, alpha float32) []float32 {
	if len(imgVec) == 0 {
		return L2Normalize(txtVec)
	}
	if len(txtVec) == 0 {
		return L2Normalize(imgVec)
	}
	n := len(imgVec)
	if len(txtVec) < n {
		n = len(txtVec)
	}
	fused := make([]float32, n)
	beta := 1 - alpha
	for i := 0; i < n; i++ {
		fused[i] = alpha*imgVec[i] + beta*txtVec[i]
	}
	return L2Normalize(fused)
}

func FormatVector(vec []float32) *string {
	if len(vec) == 0 {
		return nil
	}
	var b strings.Builder
	b.Grow(len(vec) * 11)
	b.WriteByte('[')
	for i, v := range vec {
		if i > 0 {
			b.WriteByte(',')
		}
		fmt.Fprintf(&b, "%.6f", v)
	}
	b.WriteByte(']')
	s := b.String()
	return &s
}
