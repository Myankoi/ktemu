export type TemuMoodName =
  | 'happy'
  | 'cool'
  | 'detective'
  | 'panicked'
  | 'radar'
  | 'shy'
  | 'thinking'
  | 'sleepy'
  | 'ecstatic'

export interface MoodOption {
  value: TemuMoodName
  label: string
  caption: string
}

export const MOOD_OPTIONS: MoodOption[] = [
  { value: 'happy', label: 'Happy', caption: 'Ramah' },
  { value: 'cool', label: 'Cool', caption: 'Santai' },
  { value: 'detective', label: 'Detective', caption: 'Mencari' },
  { value: 'panicked', label: 'Panicked', caption: 'Butuh Bantu' },
  { value: 'radar', label: 'Radar', caption: 'Aktif' },
  { value: 'shy', label: 'Shy', caption: 'Jaga Privasi' },
  { value: 'thinking', label: 'Thinking', caption: 'Penasaran' },
  { value: 'sleepy', label: 'Sleepy', caption: 'Istirahat' },
  { value: 'ecstatic', label: 'Ecstatic', caption: 'Ketemu!' },
]


export interface User {
  id: string
  name: string
  email: string
  phone: string
  avatar_mood: TemuMoodName
  role: 'user' | 'admin'
  is_active: boolean
  created_at: string
}

export interface UserStats {
  found_count: number
  lost_count: number
  returned_count: number
  active_claims_count: number
  incoming_pending_count: number
}

export interface AuthMeResponse {
  user: User
  stats: UserStats
}
