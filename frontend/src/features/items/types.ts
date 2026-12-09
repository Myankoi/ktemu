export type ItemType = 'found' | 'lost'
export type ItemStatus = 'open' | 'claimed' | 'returned' | 'archived'

export type ItemCategory =
  | 'dokumen_ktp'
  | 'dompet_kartu'
  | 'elektronik'
  | 'kunci'
  | 'tas_ransel'
  | 'botol_tumbler'
  | 'aksesoris_pakaian'
  | 'lainnya'

export interface CategoryOption {
  value: ItemCategory
  label: string
  sensitive: boolean
}

export const CATEGORY_OPTIONS: CategoryOption[] = [
  { value: 'dompet_kartu', label: 'Dompet & Kartu', sensitive: true },
  { value: 'dokumen_ktp', label: 'Dokumen & Identitas', sensitive: true },
  { value: 'elektronik', label: 'Elektronik', sensitive: true },
  { value: 'kunci', label: 'Kunci', sensitive: false },
  { value: 'tas_ransel', label: 'Tas & Ransel', sensitive: false },
  { value: 'botol_tumbler', label: 'Botol & Tumbler', sensitive: false },
  { value: 'aksesoris_pakaian', label: 'Aksesoris & Pakaian', sensitive: false },
  { value: 'lainnya', label: 'Lainnya', sensitive: false },
]

export function getCategoryLabel(cat: string): string {
  return CATEGORY_OPTIONS.find((c) => c.value === cat)?.label ?? 'Lainnya'
}

export function isSensitiveCategory(cat: string): boolean {
  return CATEGORY_OPTIONS.find((c) => c.value === cat)?.sensitive ?? false
}

export interface ItemQuestion {
  id: string
  question_text: string
  expected_hint?: string
  sort_order: number
}

export interface Item {
  id: string
  reporter_id: string
  type: ItemType
  title: string
  description: string
  category: ItemCategory
  latitude: number
  longitude: number
  location_label: string
  event_time: string
  is_blurred: boolean
  image_public_url?: string
  flag_count: number
  status: ItemStatus
  pending_claims_count?: number
  questions?: ItemQuestion[]
  created_at: string
  updated_at: string
}

export interface ReporterPublic {
  id: string
  name: string
  avatar_mood: string
}

export interface PublicItem extends Item {
  reporter: ReporterPublic
  distance_km?: number
  visual_score?: number
  geo_score?: number
  final_score?: number
}

export interface MyClaimSummary {
  attempts_used: number
  latest_claim_id?: string
  latest_claim_status?: string
  can_view_original_image: boolean
}

export interface ItemDetail extends PublicItem {
  is_owner: boolean
  my_claim_summary?: MyClaimSummary
}

export function formatDistance(km?: number): string {
  if (km === undefined || km === null) return ''
  if (km < 1) return `${Math.max(10, Math.round(km * 1000))} m`
  return `${km.toFixed(1)} km`
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (diffSec < 60) return 'Baru saja'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins} menit lalu`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  return `${days} hari lalu`
}

