import { ApiError, apiRequest } from '../../lib/api'
import type { AuthMeResponse, TemuMoodName, User } from './types'

export interface RegisterPayload {
  name: string
  email: string
  phone: string
  password: string
  avatar_mood?: TemuMoodName
  turnstile_token?: string
}

export interface LoginPayload {
  email: string
  password: string
  turnstile_token?: string
}

export async function fetchAuthMe(): Promise<AuthMeResponse | null> {
  try {
    return await apiRequest<AuthMeResponse>('/api/auth/me')
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null
    }
    throw err
  }
}

export function registerAccount(payload: RegisterPayload) {
  return apiRequest<{ user: User }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function loginAccount(payload: LoginPayload) {
  return apiRequest<{ user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function logoutAccount() {
  return apiRequest<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  })
}

export function updateAvatarMood(avatarMood: TemuMoodName) {
  return apiRequest<{ user: User }>('/api/auth/me/mood', {
    method: 'PATCH',
    body: JSON.stringify({ avatar_mood: avatarMood }),
  })
}
