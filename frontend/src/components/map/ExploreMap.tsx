import L from 'leaflet'
import { useEffect, useRef } from 'react'
import type { TemuMoodName } from '../../features/auth/types'
import type { PublicItem } from '../../features/items/types'

interface ExploreMapProps {
  userPos: [number, number]
  focusPos: [number, number]
  bottomOffsetPx: number
  items: PublicItem[]
  selectedId: string | null
  userMood: TemuMoodName
  onSelectItem: (item: PublicItem) => void
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function shortPinTitle(title: string): string {
  const words = title.trim().split(/\s+/).slice(0, 2).join(' ')
  return words.length > 16 ? `${words.slice(0, 15)}…` : words
}

function buildItemPinIcon(item: PublicItem, selected: boolean) {
  const isLost = item.type === 'lost'
  const label = escapeHtml(shortPinTitle(item.title))

  let bg = '#FFFFFF'
  let color = '#1C1C1E'
  let dot = '#0D9468'
  let prefix = ''

  if (selected) {
    bg = '#1C1C1E'
    color = '#FFFFFF'
    dot = isLost ? '#F59E0B' : '#0D9468'
    prefix = isLost ? 'Hilang ' : ''
  } else if (isLost) {
    bg = '#FEF3C7'
    color = '#B45309'
    dot = '#F59E0B'
    prefix = 'Hilang '
  } else if (item.is_blurred) {
    bg = '#0D9468'
    color = '#FFFFFF'
    dot = '#0D9468'
  }

  return L.divIcon({
    className: '',
    iconSize: [140, 44],
    iconAnchor: [70, 42],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="background:${bg};color:${color};font-family:var(--font-sans);font-size:12px;font-weight:700;padding:5px 10px;border-radius:10px;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,0.16);line-height:1.15;">
          ${prefix}${label}
        </div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:5px solid ${bg};margin-top:-0.5px;"></div>
        <div style="width:10px;height:10px;border-radius:999px;background:${dot};border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.25);margin-top:2px;"></div>
      </div>
    `,
  })
}

function buildUserMoodIcon(mood: TemuMoodName) {
  return L.divIcon({
    className: '',
    iconSize: [52, 52],
    iconAnchor: [26, 26],
    html: `
      <div style="width:52px;height:52px;border-radius:999px;background:rgba(13,148,104,0.16);border:1.5px solid rgba(13,148,104,0.35);display:flex;align-items:center;justify-content:center;">
        <img src="/mascots/temu-${mood}.svg" width="38" height="38" alt="" style="object-fit:contain;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.18));" />
      </div>
    `,
  })
}

function panWithBottomOffset(
  map: L.Map,
  target: [number, number],
  offsetY: number,
  animate: boolean,
) {
  const zoom = map.getZoom()
  const projected = map.project(L.latLng(target[0], target[1]), zoom)
  const shifted = map.unproject(L.point(projected.x, projected.y + offsetY), zoom)
  map.setView(shifted, zoom, { animate })
}

export function ExploreMap({
  userPos,
  focusPos,
  bottomOffsetPx,
  items,
  selectedId,
  userMood,
  onSelectItem,
}: ExploreMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const userMarkerRef = useRef<L.Marker | null>(null)
  const itemLayerRef = useRef<L.LayerGroup | null>(null)
  const onSelectRef = useRef(onSelectItem)
  onSelectRef.current = onSelectItem

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = L.map(containerRef.current, {
      center: focusPos,
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map)

    panWithBottomOffset(map, focusPos, bottomOffsetPx, false)

    const userMarker = L.marker(userPos, {
      icon: buildUserMoodIcon(userMood),
      interactive: false,
      zIndexOffset: 300,
    }).addTo(map)

    const layer = L.layerGroup().addTo(map)

    mapRef.current = map
    userMarkerRef.current = userMarker
    itemLayerRef.current = layer

    return () => {
      map.remove()
      mapRef.current = null
      userMarkerRef.current = null
      itemLayerRef.current = null
    }
  }, [])

  useEffect(() => {
    const userMarker = userMarkerRef.current
    if (!userMarker) return
    userMarker.setLatLng(userPos)
    userMarker.setIcon(buildUserMoodIcon(userMood))
  }, [userPos[0], userPos[1], userMood])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    panWithBottomOffset(map, focusPos, bottomOffsetPx, true)
  }, [focusPos[0], focusPos[1], bottomOffsetPx])

  useEffect(() => {
    const layer = itemLayerRef.current
    if (!layer) return
    layer.clearLayers()

    for (const item of items) {
      const marker = L.marker([item.latitude, item.longitude], {
        icon: buildItemPinIcon(item, item.id === selectedId),
        zIndexOffset: item.id === selectedId ? 500 : 100,
      })
      marker.on('click', () => onSelectRef.current(item))
      marker.addTo(layer)
    }
  }, [items, selectedId])

  return <div ref={containerRef} className="h-full w-full z-0" />
}
