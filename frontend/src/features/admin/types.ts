export interface AdminStats {
  active_items_count: number
  today_items_count: number
  returned_items_count: number
  flagged_items_count: number
  archived_items_count: number
  ticket_integrity_pct: number
  total_users_count: number
  active_users_count: number
  suspended_users_count: number
  flagged_users_count: number
}

export interface AdminItem {
  id: string
  reporter_id: string
  reporter_name: string
  reporter_email: string
  type: 'found' | 'lost'
  title: string
  description: string
  category: string
  location_label: string
  is_blurred: boolean
  image_public_url?: string
  has_original_image: boolean
  flag_count: number
  last_flag_reason: string
  status: 'open' | 'claimed' | 'returned' | 'archived'
  created_at: string
  updated_at: string
}

export interface AdminUserRow {
  id: string
  name: string
  email: string
  phone: string
  avatar_mood: string
  role: 'user' | 'admin'
  is_active: boolean
  reports_count: number
  returned_count: number
  rejected_claims_count: number
  flagged_items_count: number
  created_at: string
}

export interface AuditLogEntry {
  id: string
  actor_id?: string
  actor_name: string
  actor_email?: string
  action: string
  entity: string
  entity_id?: string
  ip_address: string
  metadata: Record<string, unknown>
  created_at: string
}

export interface PaginationMeta {
  page: number
  limit: number
  total: number
}
