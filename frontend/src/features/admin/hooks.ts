import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  archiveAdminItem,
  dismissAdminItemFlags,
  fetchAdminAuditLogs,
  fetchAdminItems,
  fetchAdminStats,
  fetchAdminUsers,
  restoreAdminItem,
  updateAdminUserStatus,
} from './api'

export function useAdminStats(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: fetchAdminStats,
    enabled,
  })
}

export function useAdminItems(
  params: { status?: string; flagged?: boolean; page?: number; limit?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: ['admin', 'items', params],
    queryFn: () => fetchAdminItems(params),
    enabled,
  })
}

export function useAdminUsers(
  params: { filter?: 'all' | 'flagged' | 'inactive'; page?: number; limit?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: ['admin', 'users', params],
    queryFn: () => fetchAdminUsers(params),
    enabled,
  })
}

export function useAdminAuditLogs(
  params: { group?: string; page?: number; limit?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: ['admin', 'audit-logs', params],
    queryFn: () => fetchAdminAuditLogs(params),
    enabled,
  })
}

export function useArchiveAdminItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason: string }) =>
      archiveAdminItem(itemId, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] })
      void qc.invalidateQueries({ queryKey: ['items'] })
    },
  })
}

export function useRestoreAdminItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason?: string }) =>
      restoreAdminItem(itemId, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] })
      void qc.invalidateQueries({ queryKey: ['items'] })
    },
  })
}

export function useDismissAdminItemFlags() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, reason }: { itemId: string; reason?: string }) =>
      dismissAdminItemFlags(itemId, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useUpdateAdminUserStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      userId,
      isActive,
      reason,
    }: {
      userId: string
      isActive: boolean
      reason: string
    }) => updateAdminUserStatus(userId, isActive, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}
