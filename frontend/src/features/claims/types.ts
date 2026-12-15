export interface ClaimAnswer {
  question_id: string
  question_text: string
  expected_hint?: string
  answer_text: string
  sort_order: number
}

export interface ClaimItemSummary {
  id: string
  title: string
  category: string
  location_label: string
  status: 'open' | 'claimed' | 'returned' | 'archived'
  is_blurred: boolean
  image_public_url?: string
}

export interface ClaimParty {
  id: string
  name: string
  avatar_mood: string
}

export interface HandoverTicketSummary {
  id: string
  short_code: string
  expires_at: string
  used_at?: string
}

export type ClaimStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'completed'
  | 'expired'
  | 'cancelled'

export interface ClaimDetail {
  id: string
  item_id: string
  claimant_id: string
  attempt_no: number
  status: ClaimStatus
  meetup_note?: string
  review_note?: string
  created_at: string
  reviewed_at?: string
  item: ClaimItemSummary
  finder?: ClaimParty
  claimant?: ClaimParty
  answers?: ClaimAnswer[]
  ticket?: HandoverTicketSummary
  finder_wa_url?: string
}

export interface ClaimTicketResponse {
  ticket: HandoverTicketSummary
  qr_payload: string
  item_id: string
  item_title: string
  location_label: string
  meetup_note?: string
  finder: ClaimParty
  finder_wa_url: string
}

export interface HandoverVerifyResult {
  ticket_id: string
  claim_id: string
  item_id: string
  item_title: string
  short_code: string
  method: 'qr' | 'short_code'
  verified_at: string
  claimant: ClaimParty
  finder: ClaimParty
  location_label: string
  auto_resolved_lost_title?: string
}

export function formatTicketCountdown(
  expiresAtIso: string,
  nowMs: number,
): { text: string; expired: boolean } {
  const diffMs = new Date(expiresAtIso).getTime() - nowMs
  if (diffMs <= 0) {
    return { text: 'Kedaluwarsa', expired: true }
  }
  const totalMinutes = Math.floor(diffMs / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours <= 0) {
    return { text: `${Math.max(1, mins)}m`, expired: false }
  }
  return { text: `${hours}j ${mins}m`, expired: false }
}
