import { useEffect, useSyncExternalStore } from 'react'

export interface UserLocationState {
  lat: number
  lng: number
  label: string
  resolved: boolean
  isRealGPS: boolean
  loading: boolean
}

const STORAGE_KEY = 'ktemu_user_location_v1'
const CACHE_TTL_MS = 10 * 60 * 1000
const FALLBACK_LAT = -6.2008
const FALLBACK_LNG = 106.8228

interface CachedGeo {
  lat: number
  lng: number
  label: string
  isRealGPS: boolean
  updatedAt: number
}

function loadInitialState(): UserLocationState {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CachedGeo>
      if (
        typeof parsed.lat === 'number' &&
        typeof parsed.lng === 'number' &&
        typeof parsed.updatedAt === 'number' &&
        Date.now() - parsed.updatedAt < CACHE_TTL_MS
      ) {
        return {
          lat: parsed.lat,
          lng: parsed.lng,
          label: typeof parsed.label === 'string' ? parsed.label : 'Sekitarmu',
          resolved: true,
          isRealGPS: Boolean(parsed.isRealGPS),
          loading: false,
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return {
    lat: FALLBACK_LAT,
    lng: FALLBACK_LNG,
    label: 'Mencari lokasi...',
    resolved: false,
    isRealGPS: false,
    loading: false,
  }
}

let state: UserLocationState = loadInitialState()
let inFlight = false
const listeners = new Set<() => void>()

function emit() {
  for (const fn of listeners) fn()
}

function setState(next: UserLocationState) {
  state = next
  emit()
}

function persist(lat: number, lng: number, label: string, isRealGPS: boolean) {
  try {
    const payload: CachedGeo = {
      lat,
      lng,
      label,
      isRealGPS,
      updatedAt: Date.now(),
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors
  }
}

export function requestUserLocation(force = false): void {
  if (inFlight) return
  if (!force && state.resolved && state.isRealGPS) return

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    setState({
      lat: FALLBACK_LAT,
      lng: FALLBACK_LNG,
      label: 'Jakarta',
      resolved: true,
      isRealGPS: false,
      loading: false,
    })
    return
  }

  inFlight = true
  setState({
    ...state,
    loading: true,
    label: state.isRealGPS ? state.label : 'Mencari lokasi...',
  })

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      inFlight = false
      const lat = pos.coords.latitude
      const lng = pos.coords.longitude
      persist(lat, lng, 'Sekitarmu', true)
      setState({
        lat,
        lng,
        label: 'Sekitarmu',
        resolved: true,
        isRealGPS: true,
        loading: false,
      })
    },
    () => {
      inFlight = false
      if (state.isRealGPS) {
        setState({ ...state, loading: false })
        return
      }
      setState({
        lat: FALLBACK_LAT,
        lng: FALLBACK_LNG,
        label: 'Jakarta',
        resolved: true,
        isRealGPS: false,
        loading: false,
      })
    },
    {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: force ? 0 : 120_000,
    },
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return state
}

export function useUserLocation() {
  const loc = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    if (!loc.resolved) {
      requestUserLocation(false)
    }
  }, [loc.resolved])

  return {
    ...loc,
    coords: [loc.lat, loc.lng] as [number, number],
    refresh: () => requestUserLocation(true),
  }
}
