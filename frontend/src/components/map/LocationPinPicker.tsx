import L from 'leaflet'
import { useEffect, useRef } from 'react'
import type { ItemType } from '../../features/items/types'

interface LocationPinPickerProps {
  lat: number
  lng: number
  mode: ItemType
  onChange: (lat: number, lng: number) => void
}

function createPinIcon(mode: ItemType) {
  const bg = mode === 'found' ? '#0D9468' : '#F59E0B'
  return L.divIcon({
    className: '',
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div style="width:30px;height:30px;border-radius:999px;background:${bg};border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(0,0,0,0.22);display:flex;align-items:center;justify-content:center;">
          <div style="width:8px;height:8px;border-radius:999px;background:#FFFFFF;"></div>
        </div>
        <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${bg};margin-top:-2px;"></div>
      </div>
    `,
  })
}

export function LocationPinPicker({
  lat,
  lng,
  mode,
  onChange,
}: LocationPinPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const circleRef = useRef<L.Circle | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: 16,
      zoomControl: false,
      attributionControl: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)

    const color = mode === 'found' ? '#0D9468' : '#F59E0B'
    const circle = L.circle([lat, lng], {
      radius: mode === 'found' ? 90 : 200,
      color,
      weight: 1.5,
      fillColor: color,
      fillOpacity: 0.16,
    }).addTo(map)

    const marker = L.marker([lat, lng], {
      draggable: true,
      icon: createPinIcon(mode),
    }).addTo(map)

    marker.on('dragend', () => {
      const pos = marker.getLatLng()
      circle.setLatLng(pos)
      onChangeRef.current(pos.lat, pos.lng)
    })

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng)
      circle.setLatLng(e.latlng)
      onChangeRef.current(e.latlng.lat, e.latlng.lng)
    })

    mapRef.current = map
    markerRef.current = marker
    circleRef.current = circle

    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
      circleRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const marker = markerRef.current
    const circle = circleRef.current
    if (!map || !marker || !circle) return

    const cur = marker.getLatLng()
    if (Math.abs(cur.lat - lat) > 0.00001 || Math.abs(cur.lng - lng) > 0.00001) {
      marker.setLatLng([lat, lng])
      circle.setLatLng([lat, lng])
      map.panTo([lat, lng], { animate: true })
    }

    const color = mode === 'found' ? '#0D9468' : '#F59E0B'
    marker.setIcon(createPinIcon(mode))
    circle.setRadius(mode === 'found' ? 90 : 200)
    circle.setStyle({ color, fillColor: color })
  }, [lat, lng, mode])

  return (
    <div className="relative h-48 w-full overflow-hidden bg-bg-fill">
      <div ref={containerRef} className="h-full w-full z-0" />
      <div className="pointer-events-none absolute right-2.5 bottom-2.5 z-[400] rounded-full bg-frosted px-3 py-1 text-[11px] font-semibold text-label-primary shadow-sm backdrop-blur-md">
        {mode === 'found' ? 'Geser pin di peta' : 'Area estimasi radius 200 m'}
      </div>
    </div>
  )
}
