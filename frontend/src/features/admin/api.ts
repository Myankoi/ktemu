import { apiRequest } from '../../lib/api'
import type {
  AdminItem,
  AdminStats,
  AdminUserRow,
  AuditLogEntry,
  PaginationMeta,
} from './types'

async function fetchWithMeta<T>(path: string): Promise<{ data: T; meta: PaginationMeta }> {
  const res = await fetch(path, { credentials: 'include' })
  const text = await res.text()
  const parsed = text
    ? (JSON.parse(text) as { data?: T; meta?: PaginationMeta; error?: { message?: string } })
    : {}
  if (!res.ok) {
    throw new Error(parsed.error?.message ?? 'Gagal memuat data admin')
  }
  return {
    data: parsed.data as T,
    meta: parsed.meta ?? { page: 1, limit: 25, total: 0 },
  }
}

export function fetchAdminStats() {
  return apiRequest<{ stats: AdminStats }>('/api/admin/stats')
}

export function fetchAdminItems(params: {
  status?: string
  flagged?: boolean
  page?: number
  limit?: number
}) {
  const qs = new URLSearchParams()
  if (params.status) qs.set('status', params.status)
  if (params.flagged) qs.set('flagged', 'true')
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return fetchWithMeta<{ items: AdminItem[] }>(`/api/admin/items${suffix}`)
}

export function archiveAdminItem(itemId: string, reason: string) {
  return apiRequest<{ item: AdminItem }>(`/api/admin/items/${itemId}/archive`, {
    method: 'PATCH',
    body: JSON.stringify({ reason }),
  })
}

export function restoreAdminItem(itemId: string, reason?: string) {
  return apiRequest<{ item: AdminItem }>(`/api/admin/items/${itemId}/restore`, {
    method: 'PATCH',
    body: JSON.stringify({ reason: reason ?? '' }),
  })
}

export function dismissAdminItemFlags(itemId: string, reason?: string) {
  return apiRequest<{ item: AdminItem }>(`/api/admin/items/${itemId}/dismiss-flags`, {
    method: 'PATCH',
    body: JSON.stringify({ reason: reason ?? '' }),
  })
}

export function fetchAdminUsers(params: {
  filter?: 'all' | 'flagged' | 'inactive'
  page?: number
  limit?: number
}) {
  const qs = new URLSearchParams()
  if (params.filter && params.filter !== 'all') qs.set('filter', params.filter)
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return fetchWithMeta<{ users: AdminUserRow[] }>(`/api/admin/users${suffix}`)
}

export function updateAdminUserStatus(userId: string, isActive: boolean, reason: string) {
  return apiRequest<{ user: AdminUserRow }>(`/api/admin/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active: isActive, reason }),
  })
}

export function fetchAdminAuditLogs(params: {
  group?: string
  page?: number
  limit?: number
}) {
  const qs = new URLSearchParams()
  if (params.group && params.group !== 'all') qs.set('group', params.group)
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return fetchWithMeta<{ audit_logs: AuditLogEntry[] }>(`/api/admin/audit-logs${suffix}`)
}

export function getAdminAuditExportURL(group?: string): string {
  if (!group || group === 'all') return '/api/admin/audit-logs/export.csv'
  return `/api/admin/audit-logs/export.csv?group=${encodeURIComponent(group)}`
}
