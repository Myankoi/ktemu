package domain

import (
	"fmt"
	"net/url"
	"strconv"
	"time"
)

type ClaimAnswer struct {
	QuestionID   string `json:"question_id"`
	QuestionText string `json:"question_text"`
	ExpectedHint string `json:"expected_hint,omitempty"`
	AnswerText   string `json:"answer_text"`
	SortOrder    int    `json:"sort_order"`
}

type ClaimItemSummary struct {
	ID             string  `json:"id"`
	Title          string  `json:"title"`
	Category       string  `json:"category"`
	LocationLabel  string  `json:"location_label"`
	Status         string  `json:"status"`
	IsBlurred      bool    `json:"is_blurred"`
	ImagePublicURL *string `json:"image_public_url,omitempty"`
}

type ClaimParty struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	AvatarMood string `json:"avatar_mood"`
}

type HandoverTicketSummary struct {
	ID        string     `json:"id"`
	ShortCode string     `json:"short_code"`
	ExpiresAt time.Time  `json:"expires_at"`
	UsedAt    *time.Time `json:"used_at,omitempty"`
}

type ClaimDetail struct {
	ID          string                 `json:"id"`
	ItemID      string                 `json:"item_id"`
	ClaimantID  string                 `json:"claimant_id"`
	AttemptNo   int                    `json:"attempt_no"`
	Status      string                 `json:"status"`
	MeetupNote  *string                `json:"meetup_note,omitempty"`
	ReviewNote  *string                `json:"review_note,omitempty"`
	CreatedAt   time.Time              `json:"created_at"`
	ReviewedAt  *time.Time             `json:"reviewed_at,omitempty"`
	Item        ClaimItemSummary       `json:"item"`
	Finder      *ClaimParty            `json:"finder,omitempty"`
	Claimant    *ClaimParty            `json:"claimant,omitempty"`
	Answers     []ClaimAnswer          `json:"answers,omitempty"`
	Ticket      *HandoverTicketSummary `json:"ticket,omitempty"`
	FinderWAURL *string                `json:"finder_wa_url,omitempty"`
}

type TicketQRPayload struct {
	Version   int    `json:"v"`
	TicketID  string `json:"tid"`
	ClaimID   string `json:"cid"`
	ItemID    string `json:"iid"`
	ShortCode string `json:"code"`
	Nonce     string `json:"nonce"`
	ExpiresAt int64  `json:"exp"`
	Signature string `json:"sig"`
}

type ClaimTicketResponse struct {
	Ticket        HandoverTicketSummary `json:"ticket"`
	QRPayload     string                `json:"qr_payload"`
	ItemID        string                `json:"item_id"`
	ItemTitle     string                `json:"item_title"`
	LocationLabel string                `json:"location_label"`
	MeetupNote    *string               `json:"meetup_note,omitempty"`
	Finder        ClaimParty            `json:"finder"`
	FinderWAURL   string                `json:"finder_wa_url"`
}

type HandoverVerifyResult struct {
	TicketID              string     `json:"ticket_id"`
	ClaimID               string     `json:"claim_id"`
	ItemID                string     `json:"item_id"`
	ItemTitle             string     `json:"item_title"`
	ShortCode             string     `json:"short_code"`
	Method                string     `json:"method"`
	VerifiedAt            time.Time  `json:"verified_at"`
	Claimant              ClaimParty `json:"claimant"`
	Finder                ClaimParty `json:"finder"`
	LocationName          string     `json:"location_label"`
	AutoResolvedLostTitle *string    `json:"auto_resolved_lost_title,omitempty"`
}

func CanonicalTicketMessage(ticketID, claimID, itemID, shortCode, nonce string, expiresAtUnix int64) string {
	return "v1|" + ticketID + "|" + claimID + "|" + itemID + "|" + shortCode + "|" + nonce + "|" + strconv.FormatInt(expiresAtUnix, 10)
}

func BuildWhatsAppURL(phone, itemTitle string) string {
	msg := fmt.Sprintf("Halo, klaim saya di Ktemu untuk barang \"%s\" sudah disetujui. Kapan dan di mana kita bisa ketemuan untuk serah terima?", itemTitle)
	return "https://wa.me/" + phone + "?text=" + url.QueryEscape(msg)
}
