import {
  Camera,
  ChevronRight,
  Lock,
  MapPin,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { TemuMood } from '../components/ui/TemuMood'
import { useSearchItems } from '../features/items/hooks'
import {
  CATEGORY_OPTIONS,
  formatDistance,
  type ItemCategory,
} from '../features/items/types'
import { useUserLocation } from '../lib/location'

const RECENT_KEY = 'ktemu_recent_searches'
const RADIUS_CYCLE = [2, 10, 25, 50]

function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    const arr = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function SearchPage() {
  const navigate = useNavigate()
  const loc = useUserLocation()
  const searchMut = useSearchItems()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [query, setQuery] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState<'found' | 'all' | 'lost'>('found')
  const [radiusKm, setRadiusKm] = useState(10)
  const [hasSearched, setHasSearched] = useState(false)
  const [recents, setRecents] = useState<string[]>(loadRecents)

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview)
    }
  }, [photoPreview])

  const saveRecent = (q: string) => {
    const clean = q.trim()
    if (!clean) return
    const next = [clean, ...recents.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 5)
    setRecents(next)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  }

  const runSearch = (overrides?: {
    query?: string
    image?: File | null
    type?: 'found' | 'all' | 'lost'
    category?: '' | ItemCategory
    radiusKm?: number
  }) => {
    const nextQuery = overrides?.query ?? query
    const nextImage = overrides && 'image' in overrides ? overrides.image : photoFile
    const nextType = overrides?.type ?? typeFilter
    const nextRadius = overrides?.radiusKm ?? radiusKm
    const nextCat = overrides?.category ?? ''

    if (!nextQuery.trim() && !nextImage && !nextCat) return
    if (nextQuery.trim()) saveRecent(nextQuery)

    setHasSearched(true)
    searchMut.mutate({
      query: nextQuery.trim() || (nextCat ? CATEGORY_OPTIONS.find((c) => c.value === nextCat)?.label : ''),
      image: nextImage,
      type: nextType,
      category: nextCat,
      lat: loc.lat,
      lng: loc.lng,
      radius_km: nextRadius,
    })
  }

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    runSearch()
  }

  const handlePhotoPicked = (file: File | undefined) => {
    if (!file) return
    if (photoPreview) URL.revokeObjectURL(photoPreview)
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
    runSearch({ image: file })
  }

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview)
    setPhotoFile(null)
    setPhotoPreview(null)
    if (query.trim()) {
      runSearch({ image: null })
    } else {
      setHasSearched(false)
    }
  }

  const cycleRadius = () => {
    if (!loc.isRealGPS) {
      loc.refresh()
    }
    const idx = RADIUS_CYCLE.indexOf(radiusKm)
    const next = RADIUS_CYCLE[(idx + 1) % RADIUS_CYCLE.length]
    setRadiusKm(next)
    if (hasSearched) runSearch({ radiusKm: next })
  }

  const results = searchMut.data?.items ?? []

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pt-5 pb-32 lg:max-w-[1120px] lg:px-6 lg:py-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handlePhotoPicked(e.target.files?.[0])}
      />

      <header className="flex items-center justify-between gap-2">
        <h1
          className="text-[28px] font-bold tracking-tight text-label-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Cari Barang
        </h1>
        <button
          type="button"
          onClick={cycleRadius}
          className="inline-flex items-center gap-1.5 rounded-full bg-bg-card px-3.5 py-2 text-[13px] font-semibold text-label-primary active:scale-95 transition-transform"
        >
          <MapPin className="h-3.5 w-3.5 text-jade" />
          <span className="tabular-nums">
            {loc.label}, {radiusKm} km
          </span>
        </button>
      </header>

      <form
        onSubmit={handleFormSubmit}
        className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator"
      >
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-label-tertiary" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik ciri atau tempel foto..."
            className="min-w-0 flex-1 bg-transparent text-[15px] text-label-primary outline-none placeholder:text-label-tertiary"
          />
          {query ? (
            <button
              type="button"
              aria-label="Hapus kata kunci"
              onClick={() => {
                setQuery('')
                if (!photoFile) setHasSearched(false)
              }}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-bg-fill text-label-secondary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Pilih foto referensi"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-jade-soft text-jade-ink active:opacity-80"
          >
            <Camera className="h-4 w-4" />
          </button>
        </div>

        {photoPreview ? (
          <div className="flex items-center gap-3 px-3.5 py-2.5">
            <img
              src={photoPreview}
              alt="Foto referensi"
              className="h-11 w-11 shrink-0 rounded-[10px] object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-label-primary">
                Foto referensi aktif
              </div>
              <div className="text-[12px] font-medium text-jade-ink">
                {query.trim()
                  ? 'Pencocokan fusi foto dan teks aktif'
                  : 'Pencocokan visual dari foto aktif'}
              </div>
            </div>
            <button
              type="button"
              aria-label="Hapus foto referensi"
              onClick={clearPhoto}
              className="p-1 text-label-secondary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </form>

      {!hasSearched ? (
        <div className="space-y-5">
          <section className="rounded-card bg-bg-card p-4">
            <div className="flex items-center gap-3.5">
              <TemuMood mood="detective" size={56} className="shrink-0" />
              <div>
                <h2
                  className="text-[16px] font-bold text-label-primary"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Cocokkan lewat foto barang
                </h2>
                <p className="mt-0.5 text-[13px] leading-snug text-label-secondary">
                  Unggah foto barang atau gambar mirip untuk mencocokkan dengan
                  temuan tersimpan.
                </p>
              </div>
            </div>
            <div className="mt-4">
              <Button
                variant="tinted"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="h-4 w-4" />
                <span>Pilih Foto dari Galeri atau Kamera</span>
              </Button>
            </div>
          </section>

          {recents.length > 0 ? (
            <section>
              <div className="mb-2 flex items-center justify-between px-1">
                <h2 className="text-[13px] font-semibold text-label-secondary">
                  Pencarian Terakhir
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setRecents([])
                    localStorage.removeItem(RECENT_KEY)
                  }}
                  className="text-[13px] font-semibold text-jade-ink"
                >
                  Hapus
                </button>
              </div>
              <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
                {recents.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setQuery(item)
                      runSearch({ query: item })
                    }}
                    className="flex w-full items-center justify-between px-4 py-3 text-left active:bg-bg-fill"
                  >
                    <div className="flex items-center gap-3">
                      <Search className="h-4 w-4 text-label-tertiary" />
                      <span className="text-[15px] text-label-primary">
                        {item}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-label-tertiary" />
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <section>
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-label-secondary">
              Kategori Temuan
            </h2>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => {
                    setQuery(cat.label)
                    runSearch({ query: cat.label, category: cat.value })
                  }}
                  className="rounded-control bg-bg-card px-3.5 py-2.5 text-[14px] font-medium text-label-primary active:bg-bg-fill"
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-0.5">
            {(
              [
                { key: 'found', label: 'Temuan' },
                { key: 'all', label: 'Semua' },
                { key: 'lost', label: 'Kehilangan' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.key)
                  runSearch({ type: tab.key })
                }}
                className={[
                  'shrink-0 rounded-[10px] px-3.5 py-2 text-[13px] font-semibold',
                  typeFilter === tab.key
                    ? 'bg-obsidian text-white'
                    : 'bg-bg-card text-label-primary',
                ].join(' ')}
              >
                {tab.label}
              </button>
            ))}
            <button
              type="button"
              onClick={cycleRadius}
              className="tabular-nums shrink-0 rounded-[10px] bg-bg-card px-3.5 py-2 text-[13px] font-semibold text-label-primary"
            >
              {radiusKm} km
            </button>
          </div>

          {searchMut.isPending ? (
            <div className="rounded-card bg-bg-card px-5 py-8 text-center">
              <TemuMood mood="radar" size={68} className="mx-auto mb-3 animate-pulse" />
              <div className="text-[16px] font-bold text-label-primary">
                Memindai ciri visual barang...
              </div>
              <p className="mt-1 text-[13px] text-label-secondary">
                Mencocokkan dengan laporan di radius {radiusKm} km.
              </p>
            </div>
          ) : searchMut.isError ? (
            <div className="rounded-card bg-bg-card px-5 py-7 text-center">
              <TemuMood mood="thinking" size={68} className="mx-auto mb-3" />
              <div className="text-[16px] font-bold text-label-primary">
                Pencarian gagal dimuat
              </div>
              <p className="mt-1 text-[13px] text-label-secondary">
                Periksa koneksi lalu coba pindai ulang.
              </p>
              <div className="mt-4">
                <Button variant="tinted" onClick={() => runSearch()}>
                  Coba Lagi
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-0.5">
                <h2
                  className="tabular-nums text-[17px] font-bold text-label-primary"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {results.length} Temuan Cocok
                </h2>
                <span className="text-[13px] font-semibold text-jade-ink">
                  Kemiripan tertinggi
                </span>
              </div>

              {results.length === 0 ? (
                <div className="rounded-card bg-bg-card px-5 py-7 text-center">
                  <TemuMood mood="thinking" size={68} className="mx-auto mb-3" />
                  <div className="text-[16px] font-bold text-label-primary">
                    Belum ada yang mirip di {radiusKm} km
                  </div>
                  <p className="mt-1 text-[13px] text-label-secondary">
                    Coba perluas radius atau gunakan kata kunci warna dan bentuk
                    barang.
                  </p>
                </div>
              ) : (
                <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
                  {results.map((item) => {
                    const scorePct = Math.round((item.final_score ?? 0) * 100)
                    const dist = formatDistance(item.distance_km)
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          navigate(`/items/${item.id}`, {
                            state: { matchPct: scorePct },
                          })
                        }
                        className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-bg-fill"
                      >
                        {item.image_public_url ? (
                          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px] bg-bg-fill">
                            <img
                              src={item.image_public_url}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                            {item.is_blurred ? (
                              <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-obsidian/80 text-white">
                                <Lock className="h-3 w-3" />
                              </span>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-semibold text-label-primary">
                            {item.title}
                          </div>
                          <div className="tabular-nums truncate text-[13px] text-label-secondary">
                            {item.location_label}
                            {dist ? `, ${dist}` : ''}
                          </div>
                          {item.is_blurred ? (
                            <div className="truncate text-[12px] text-label-tertiary">
                              Foto disamarkan, perlu verifikasi
                            </div>
                          ) : null}
                        </div>

                        <span className="tabular-nums shrink-0 rounded-[8px] bg-jade-soft px-2.5 py-1 text-[13px] font-bold text-jade-ink">
                          {scorePct}%
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-label-tertiary" />
                      </button>
                    )
                  })}
                </div>
              )}

              <section className="rounded-card bg-bg-card p-4">
                <h3
                  className="text-[16px] font-bold text-label-primary"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Barangmu belum ada di hasil atas?
                </h3>
                <p className="mt-1 text-[13px] leading-relaxed text-label-secondary">
                  Buat laporan kehilangan agar penemu sekitar dan pencocokan
                  otomatis membantu mencari.
                </p>
                <div className="mt-3.5">
                  <Button variant="tinted" onClick={() => navigate('/report')}>
                    Buat Laporan Kehilangan
                  </Button>
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </div>
  )
}
