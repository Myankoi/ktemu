import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  cancelClaim,
  fetchClaimTicket,
  fetchIncomingClaims,
  fetchMyClaims,
  reviewClaim,
  submitClaim,
  verifyHandover,
} from './api'

export function useMyClaims(enabled = true) {
  return useQuery({
    queryKey: ['claims', 'me'],
    queryFn: fetchMyClaims,
    enabled,
  })
}

export function useIncomingClaims(enabled = true, itemId?: string) {
  return useQuery({
    queryKey: ['claims', 'incoming', itemId ?? 'all'],
    queryFn: () => fetchIncomingClaims(itemId),
    enabled,
  })
}

export function useClaimTicket(claimId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['claims', 'ticket', claimId],
    queryFn: () => fetchClaimTicket(claimId!),
    enabled: Boolean(claimId) && enabled,
    retry: false,
  })
}

export function useSubmitClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: submitClaim,
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['items', 'detail', vars.itemId] })
      void qc.invalidateQueries({ queryKey: ['claims', 'me'] })
    },
  })
}

export function useReviewClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: reviewClaim,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['claims', 'incoming'] })
      void qc.invalidateQueries({ queryKey: ['items'] })
    },
  })
}

export function useCancelClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ claimId, reason }: { claimId: string; reason?: string }) =>
      cancelClaim(claimId, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['claims'] })
      void qc.invalidateQueries({ queryKey: ['items'] })
    },
  })
}

export function useVerifyHandover() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: verifyHandover,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['claims'] })
      void qc.invalidateQueries({ queryKey: ['items'] })
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] })
    },
  })
}
