import { apiRequest } from '../../lib/api'
import type {
  ClaimDetail,
  ClaimTicketResponse,
  HandoverVerifyResult,
} from './types'

export interface SubmitClaimPayload {
  itemId: string
  answers: Array<{ question_id: string; answer_text: string }>
}

export function submitClaim({ itemId, answers }: SubmitClaimPayload) {
  return apiRequest<{ claim: ClaimDetail }>(`/api/items/${itemId}/claims`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  })
}

export function fetchMyClaims() {
  return apiRequest<{ claims: ClaimDetail[] }>('/api/claims/me')
}

export function fetchIncomingClaims(itemId?: string) {
  const qs = itemId ? `?item_id=${encodeURIComponent(itemId)}` : ''
  return apiRequest<{ claims: ClaimDetail[] }>(`/api/claims/incoming${qs}`)
}

export interface ReviewClaimPayload {
  claimId: string
  decision: 'approved' | 'rejected'
  meetup_note?: string
  review_note?: string
}

export function reviewClaim({ claimId, ...body }: ReviewClaimPayload) {
  return apiRequest<{ claim: ClaimDetail }>(`/api/claims/${claimId}/review`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function cancelClaim(claimId: string, reason?: string) {
  return apiRequest<{ cancelled: boolean }>(`/api/claims/${claimId}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason: reason ?? '' }),
  })
}

export function fetchClaimTicket(claimId: string) {
  return apiRequest<ClaimTicketResponse>(`/api/claims/${claimId}/ticket`)
}

export interface VerifyHandoverPayload {
  qr_payload?: string
  short_code?: string
}

export function verifyHandover(body: VerifyHandoverPayload) {
  return apiRequest<{ handover: HandoverVerifyResult }>(
    '/api/handover/verify',
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  )
}
