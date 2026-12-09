import { apiRequest } from '../../lib/api'
import type { Item, ItemCategory, ItemDetail, ItemType, PublicItem } from './types'

export interface CreateItemPayload {
  type: ItemType
  title: string
  description: string
  category: ItemCategory
  latitude: number
  longitude: number
  location_label: string
  event_time?: string
  is_blurred: boolean
  image?: File | null
  questions?: Array<{ question_text: string; expected_hint: string }>
}

export interface PublicItemsQuery {
  type?: '' | ItemType
  category?: '' | ItemCategory
  lat?: number
  lng?: number
  radius_km?: number
}

export interface SearchItemsPayload {
  query?: string
  image?: File | null
  type?: 'found' | 'lost' | 'all'
  category?: '' | ItemCategory
  lat?: number
  lng?: number
  radius_km?: number
}

export function createItem(payload: CreateItemPayload) {
  const form = new FormData()
  form.append('type', payload.type)
  form.append('title', payload.title)
  form.append('description', payload.description)
  form.append('category', payload.category)
  form.append('latitude', String(payload.latitude))
  form.append('longitude', String(payload.longitude))
  form.append('location_label', payload.location_label)
  form.append('is_blurred', String(payload.is_blurred))

  if (payload.event_time) {
    form.append('event_time', payload.event_time)
  }
  if (payload.image) {
    form.append('image', payload.image)
  }
  if (payload.questions && payload.questions.length > 0) {
    form.append('questions', JSON.stringify(payload.questions))
  }

  return apiRequest<{ item: Item }>('/api/items', {
    method: 'POST',
    body: form,
  })
}

export function fetchMyItems() {
  return apiRequest<{ items: Item[] }>('/api/items/me')
}

export function updateItemStatus(itemId: string, status: 'open' | 'archived') {
  return apiRequest<{ item: Item }>(`/api/items/${itemId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function fetchPublicItems(params: PublicItemsQuery) {
  const qs = new URLSearchParams()
  if (params.type) qs.set('type', params.type)
  if (params.category) qs.set('category', params.category)
  if (params.lat !== undefined && params.lng !== undefined) {
    qs.set('lat', String(params.lat))
    qs.set('lng', String(params.lng))
  }
  if (params.radius_km) qs.set('radius_km', String(params.radius_km))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<{ items: PublicItem[] }>(`/api/items${suffix}`)
}

export function searchItems(payload: SearchItemsPayload) {
  const form = new FormData()
  if (payload.query?.trim()) form.append('query', payload.query.trim())
  if (payload.image) form.append('image', payload.image)
  if (payload.type) form.append('type', payload.type)
  if (payload.category) form.append('category', payload.category)
  if (payload.lat !== undefined && payload.lng !== undefined) {
    form.append('lat', String(payload.lat))
    form.append('lng', String(payload.lng))
  }
  if (payload.radius_km) form.append('radius_km', String(payload.radius_km))

  return apiRequest<{ items: PublicItem[] }>('/api/items/search', {
    method: 'POST',
    body: form,
  })
}

export function fetchItemDetail(itemId: string) {
  return apiRequest<{ item: ItemDetail }>(`/api/items/${itemId}`)
}

export function fetchLostMatches(itemId: string) {
  return apiRequest<{ items: PublicItem[] }>(`/api/items/${itemId}/matches`)
}

export function flagItem(itemId: string, reason: string) {
  return apiRequest<{ ok: boolean }>(`/api/items/${itemId}/flag`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

