import {
  Camera,
  ChevronRight,
  Compass,
  Lock,
  MapPin,
  Plus,
  Search,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ExploreMap } from '../components/map/ExploreMap'
import { Button } from '../components/ui/Button'
import { TemuMood } from '../components/ui/TemuMood'
import { useAuthMe } from '../features/auth/hooks'
import { usePublicItems } from '../features/items/hooks'
import {
  CATEGORY_OPTIONS,
  formatDistance,
  getCategoryLabel,
  type ItemCategory,
  type ItemType,
} from '../features/items/types'
import { useUserLocation } from '../lib/location'

const RADIUS_OPTIONS = [2, 10, 25, 50]

export function ExplorePage() {
  const { data: auth } = useAuthMe()
  const navigate = useNavigate()
  const loc = useUserLocation()

  const [radiusKm, setRadiusKm] = useState(10)
  const [typeFilter, setTypeFilter] = useState<'' | ItemType>('')
  const [categoryFilter, setCategoryFilter] = useState<'' | ItemCategory>('')
  const [withPhotoOnly, setWithPhotoOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedCoords, setSelectedCoords] = useState<[number, number] | null>(
    null,
  )
  const [sheetMinimized, setSheetMinimized] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)

  const userPos = loc.coords
  const focusPos = selectedCoords ?? userPos

  const { data, isLoading } = usePublicItems({
    type: typeFilter,
    category: categoryFilter,
    lat: userPos[0],
    lng: userPos[1],
    radius_km: radiusKm,
  })

  const rawItems = data?.items ?? []
  const items = withPhotoOnly
    ? rawItems.filter((it) => Boolean(it.image_public_url))
    : rawItems

  const foundCount = rawItems.filter((it) => it.type === 'found').length
  const selectedItem = items.find((it) => it.id === selectedId) ?? null
  const activityBadge =
    (auth?.stats.incoming_pending_count ?? 0) +
    (auth?.stats.active_claims_count ?? 0)

  const handleLocateMe = () => {
    setSelectedId(null)
    setSelectedCoords(null)
    loc.refresh()
  }

  return (
    <div className="relative mx-auto h-dvh w-full max-w-md overflow-hidden bg-bg-grouped lg:max-w-none">
      <div className="absolute inset-0 z-0 isolate">
        <ExploreMap
          userPos={userPos}
          focusPos={focusPos}
          bottomOffsetPx={
            typeof window !== 'undefined' && window.innerWidth >= 1024
              ? 0
              : sheetMinimized
                ? 60
                : Math.round(window.innerHeight * 0.24)
          }
          items={items}
          selectedId={selectedId}
          userMood={auth?.user.avatar_mood ?? 'radar'}
          onSelectItem={(item) => {
            setSelectedId(item.id)
            setSelectedCoords([item.latitude, item.longitude])
            setSheetMinimized(false)
          }}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] lg:left-[420px] lg:pt-5 lg:pr-5">
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-[14px] bg-frosted px-3.5 py-2.5 text-[14px] font-semibold text-label-primary shadow-[0_6px_20px_rgba(0,0,0,0.10)] backdrop-blur-xl active:scale-95 transition-transform"
        >
          <MapPin className="h-4 w-4 text-jade" />
          <span className="tabular-nums">
            {loc.label}, {radiusKm} km
          </span>
        </button>

        <div className="pointer-events-auto flex items-start gap-2.5">
          <div className="hidden items-center gap-2 rounded-pill bg-frosted px-3.5 py-2 shadow-[0_6px_20px_rgba(0,0,0,0.10)] backdrop-blur-xl lg:flex">
            {auth?.user.role === 'admin' ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-jade-ink hover:opacity-80"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Admin</span>
                </button>
                <span className="h-4 w-[1px] bg-separator" />
              </>
            ) : null}
            <button
              type="button"
              onClick={() => navigate('/activity')}
              className="text-[13px] font-semibold text-jade-ink hover:opacity-80"
            >
              {activityBadge > 0 ? `Aktivitas (${activityBadge})` : 'Aktivitas'}
            </button>
            <span className="h-4 w-[1px] bg-separator" />
            <button
              type="button"
              onClick={() => navigate(auth ? '/profile' : '/login')}
              className="inline-flex items-center gap-2 text-[13px] font-semibold text-label-primary hover:opacity-80"
            >
              <span>{auth ? auth.user.name : 'Masuk'}</span>
              {auth ? <TemuMood mood={auth.user.avatar_mood} size={24} /> : null}
            </button>
          </div>

          <div className="flex flex-col overflow-hidden rounded-[14px] bg-frosted shadow-[0_6px_20px_rgba(0,0,0,0.10)] backdrop-blur-xl divide-y-[0.5px] divide-separator">
            <button
              type="button"
              aria-label="Pusatkan ke lokasi saya"
              onClick={handleLocateMe}
              className="flex h-11 w-11 items-center justify-center text-jade active:bg-bg-fill"
            >
              <Compass className={`h-5 w-5 ${loc.loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              aria-label="Filter peta"
              onClick={() => setFilterOpen(true)}
              className="flex h-11 w-11 items-center justify-center text-label-primary active:bg-bg-fill"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <section
        className={[
          'absolute inset-x-0 bottom-0 z-30 flex flex-col rounded-t-sheet bg-bg-grouped/95 shadow-[0_-8px_32px_rgba(0,0,0,0.10)] backdrop-blur-xl transition-all duration-300',
          'lg:inset-y-4 lg:left-4 lg:right-auto lg:w-[392px] lg:rounded-[24px] lg:shadow-[0_12px_36px_rgba(0,0,0,0.12)]',
          sheetMinimized ? 'h-[195px] lg:h-auto' : 'h-[56dvh] lg:h-auto',
        ].join(' ')}
      >
        <button
          type="button"
          aria-label="Ubah tinggi panel"
          onClick={() => setSheetMinimized((v) => !v)}
          className="flex w-full justify-center pt-2.5 pb-2 lg:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-obsidian-soft" />
        </button>

        <div className="hidden items-center justify-between px-4 pt-4 pb-3 lg:flex">
          <span
            className="text-[22px] font-bold tracking-tight text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ktemu
          </span>
          <button
            type="button"
            onClick={() => navigate('/report')}
            className="inline-flex items-center gap-1.5 rounded-pill bg-obsidian px-3.5 py-2 text-[13px] font-semibold text-white hover:opacity-90 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>Lapor Barang</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-28 lg:pb-5">
          <div className="mb-3 flex items-center gap-2 rounded-[14px] bg-bg-card px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="flex flex-1 items-center gap-2.5 text-left text-[14px] text-label-secondary"
            >
              <Search className="h-4 w-4 shrink-0 text-label-tertiary" />
              <span className="truncate">
                Cari temuan (ketik atau tempel foto)
              </span>
            </button>
            <button
              type="button"
              aria-label="Cari dengan foto"
              onClick={() => navigate('/search?photo=1')}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-jade-soft text-jade-ink active:opacity-80"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-3.5 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {[
              { key: 'all', label: 'Semua', active: typeFilter === '' && !withPhotoOnly },
              { key: 'found', label: 'Temuan', active: typeFilter === 'found' },
              { key: 'lost', label: 'Kehilangan', active: typeFilter === 'lost' },
              { key: 'photo', label: 'Dengan Foto', active: withPhotoOnly },
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  if (chip.key === 'all') {
                    setTypeFilter('')
                    setWithPhotoOnly(false)
                  } else if (chip.key === 'found') {
                    setTypeFilter('found')
                  } else if (chip.key === 'lost') {
                    setTypeFilter('lost')
                  } else {
                    setWithPhotoOnly((v) => !v)
                  }
                }}
                className={[
                  'shrink-0 rounded-[10px] px-3.5 py-2 text-[13px] font-semibold transition-colors',
                  chip.active
                    ? 'bg-obsidian text-white'
                    : 'bg-bg-card text-label-primary',
                ].join(' ')}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="mb-2 flex items-center justify-between px-0.5">
            <h2
              className="tabular-nums text-[17px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {items.length} Laporan Sekitar
            </h2>
            <button
              type="button"
              onClick={() => setTypeFilter(typeFilter === 'found' ? '' : 'found')}
              className="tabular-nums text-[13px] font-semibold text-jade-ink"
            >
              {foundCount} temuan di area &gt;
            </button>
          </div>

          {isLoading ? (
            <div className="space-y-2.5">
              <div className="h-20 animate-pulse rounded-card bg-bg-card" />
              <div className="h-20 animate-pulse rounded-card bg-bg-card" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-card bg-bg-card px-5 py-6 text-center">
              <TemuMood mood="thinking" size={64} className="mx-auto mb-2" />
              <div className="text-[15px] font-bold text-label-primary">
                Belum ada laporan di radius {radiusKm} km
              </div>
              <p className="mt-1 text-[13px] text-label-secondary">
                Coba perluas radius pencarian atau buat laporan baru.
              </p>
              <div className="mt-4">
                <Button
                  variant="tinted"
                  onClick={() => setRadiusKm(radiusKm < 50 ? 50 : 10)}
                >
                  Perluas Radius ke 50 km
                </Button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
              {items.map((item) => {
                const dist = formatDistance(item.distance_km)
                const isSelected = item.id === selectedId
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(`/items/${item.id}`)}
                    className={[
                      'flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors active:bg-bg-fill',
                      isSelected ? 'bg-jade-soft/45' : '',
                    ].join(' ')}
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
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[15px] font-semibold text-label-primary">
                          {item.title}
                        </span>
                        <span
                          className={[
                            'shrink-0 rounded-[8px] px-2.5 py-0.5 text-[11px] font-semibold',
                            item.type === 'found'
                              ? 'bg-jade-soft text-jade-ink'
                              : 'bg-lost-soft text-lost-ink',
                          ].join(' ')}
                        >
                          {item.type === 'found' ? 'Temuan' : 'Hilang'}
                        </span>
                      </div>

                      {!item.image_public_url ? (
                        <p className="mt-0.5 truncate text-[12px] text-label-secondary">
                          Ciri: {item.description}
                        </p>
                      ) : null}

                      <div className="tabular-nums mt-0.5 truncate text-[12px] text-label-tertiary">
                        {!item.image_public_url
                          ? `Tanpa foto, ${getCategoryLabel(item.category)}, `
                          : ''}
                        {item.location_label}
                        {dist ? `, ${dist}` : ''}
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-label-tertiary" />
                  </button>
                )
              })}
            </div>
          )}

          <div className="mt-4 hidden items-center gap-3 rounded-card bg-bg-card p-3.5 lg:flex">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-jade-soft text-jade-ink">
              <Search className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold text-label-primary">
                Belum menemukan yang cocok?
              </div>
              <p className="text-[12px] leading-snug text-label-secondary">
                Buat laporan hilang agar sistem mencocokkan temuan baru otomatis.
              </p>
            </div>
          </div>
        </div>
      </section>

      {selectedItem ? (
        <div className="pointer-events-auto fixed bottom-6 left-[440px] right-24 z-30 hidden justify-center lg:flex">
          <div className="flex w-full max-w-[460px] items-center gap-3.5 rounded-[20px] bg-bg-card p-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.14)]">
            {selectedItem.image_public_url ? (
              <img
                src={selectedItem.image_public_url}
                alt={selectedItem.title}
                className="h-16 w-16 shrink-0 rounded-[12px] bg-bg-fill object-cover"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <span
                className={`inline-block rounded-[8px] px-2.5 py-0.5 text-[11px] font-semibold ${
                  selectedItem.type === 'found'
                    ? 'bg-jade-soft text-jade-ink'
                    : 'bg-lost-soft text-lost-ink'
                }`}
              >
                {selectedItem.type === 'found'
                  ? selectedItem.is_blurred
                    ? 'Temuan, Foto Disamarkan'
                    : 'Temuan'
                  : 'Laporan Hilang'}
              </span>
              <div className="mt-1 truncate text-[15px] font-bold text-label-primary">
                {selectedItem.title}
              </div>
              <div className="truncate text-[12px] text-label-secondary">
                {selectedItem.location_label}
                {formatDistance(selectedItem.distance_km)
                  ? `, ${formatDistance(selectedItem.distance_km)}`
                  : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/items/${selectedItem.id}`)}
              className="shrink-0 rounded-pill bg-obsidian px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
            >
              {selectedItem.type === 'found' ? 'Klaim' : 'Lihat'}
            </button>
          </div>
        </div>
      ) : null}

      {filterOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
          onClick={() => setFilterOpen(false)}
        >
          <div
            className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-sheet bg-bg-grouped px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-obsidian-soft" />
            <div className="mb-4 flex items-center justify-between">
              <h2
                className="text-[19px] font-bold text-label-primary"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Filter Eksplorasi
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setRadiusKm(10)
                    setCategoryFilter('')
                    setTypeFilter('')
                    setWithPhotoOnly(false)
                  }}
                  className="text-[14px] font-semibold text-jade-ink"
                >
                  Reset
                </button>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => setFilterOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-bg-card text-label-secondary"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="mb-2 text-[13px] font-semibold text-label-secondary">
                  Radius Area Peta
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {RADIUS_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRadiusKm(r)}
                      className={[
                        'tabular-nums h-10 rounded-control text-[14px] font-semibold',
                        radiusKm === r
                          ? 'bg-obsidian text-white'
                          : 'bg-bg-card text-label-primary',
                      ].join(' ')}
                    >
                      {r} km
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[13px] font-semibold text-label-secondary">
                  Kategori Barang
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('')}
                    className={[
                      'rounded-control px-3.5 py-2 text-[13px] font-semibold',
                      categoryFilter === ''
                        ? 'bg-obsidian text-white'
                        : 'bg-bg-card text-label-primary',
                    ].join(' ')}
                  >
                    Semua Kategori
                  </button>
                  {CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setCategoryFilter(cat.value)}
                      className={[
                        'rounded-control px-3.5 py-2 text-[13px] font-semibold',
                        categoryFilter === cat.value
                          ? 'bg-obsidian text-white'
                          : 'bg-bg-card text-label-primary',
                      ].join(' ')}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-card bg-bg-card px-4 py-3.5">
                <div>
                  <div className="text-[14px] font-semibold text-label-primary">
                    Hanya laporan dengan foto
                  </div>
                  <div className="text-[12px] text-label-secondary">
                    Sembunyikan laporan yang cuma deskripsi teks
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={withPhotoOnly}
                  onClick={() => setWithPhotoOnly((v) => !v)}
                  className={[
                    'relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors',
                    withPhotoOnly ? 'bg-jade' : 'bg-[#D1D1D6]',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'block h-[26px] w-[26px] rounded-full bg-white shadow-sm transition-transform',
                      withPhotoOnly ? 'translate-x-[22px]' : 'translate-x-[2px]',
                    ].join(' ')}
                  />
                </button>
              </div>

              <Button onClick={() => setFilterOpen(false)}>
                Terapkan Filter ({items.length} Laporan)
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
