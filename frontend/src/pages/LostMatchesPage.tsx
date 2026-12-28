import { ChevronLeft, ChevronRight, Lock, Package, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '../components/ui/Button'
import { DesktopTopNav } from '../components/ui/DesktopTopNav'
import { TemuMood } from '../components/ui/TemuMood'
import {
  useItemDetail,
  useLostMatches,
  useUpdateItemStatus,
} from '../features/items/hooks'
import {
  formatDistance,
  formatRelativeTime,
} from '../features/items/types'

export function LostMatchesPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [manageOpen, setManageOpen] = useState(false)

  const { data: itemData, isLoading: itemLoading } = useItemDetail(id)
  const {
    data: matchData,
    isLoading: matchLoading,
    isFetching: matchFetching,
    refetch,
  } = useLostMatches(id, itemData?.item.type === 'lost')
  const updateStatus = useUpdateItemStatus()

  if (itemLoading) {
    return (
      <div className="mx-auto min-h-dvh max-w-md space-y-4 bg-bg-grouped px-4 pt-safe">
        <div className="mt-6 h-24 animate-pulse rounded-card bg-bg-card" />
        <div className="h-40 animate-pulse rounded-card bg-bg-card" />
      </div>
    )
  }

  const lostItem = itemData?.item
  if (!lostItem) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-bg-grouped px-6 text-center">
        <TemuMood mood="thinking" size={76} className="mb-3" />
        <h1 className="text-[18px] font-bold text-label-primary">
          Laporan tidak ditemukan
        </h1>
        <div className="mt-5 w-full max-w-[220px]">
          <Button onClick={() => navigate('/profile')}>Kembali ke Profil</Button>
        </div>
      </div>
    )
  }

  const matches = matchData?.items ?? []
  const statusBadge =
    lostItem.status === 'returned'
      ? { label: 'Selesai', cls: 'bg-jade-soft text-jade-ink' }
      : lostItem.status === 'archived'
        ? { label: 'Diarsip', cls: 'bg-bg-fill text-label-secondary' }
        : { label: 'Hilang', cls: 'bg-lost-soft text-lost-ink' }

  return (
    <div className="min-h-dvh bg-bg-grouped">
      <DesktopTopNav />
      <div className="mx-auto max-w-md px-4 pt-safe pb-10 lg:max-w-3xl lg:py-8">
      <header className="flex h-14 items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-0.5 text-[15px] font-medium text-jade-ink"
        >
          <ChevronLeft className="h-5 w-5" />
          <span>Kembali</span>
        </button>
        <h1
          className="text-[17px] font-bold text-label-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Laporan Hilang
        </h1>
        {lostItem.status !== 'returned' ? (
          <button
            type="button"
            onClick={() => setManageOpen(true)}
            className="text-[15px] font-semibold text-jade-ink"
          >
            Kelola
          </button>
        ) : (
          <span className="w-12" />
        )}
      </header>

      <div className="mt-2 space-y-4">
        <section className="flex items-center gap-3 rounded-card bg-bg-card p-3.5">
          {lostItem.image_public_url ? (
            <img
              src={lostItem.image_public_url}
              alt={lostItem.title}
              className="h-14 w-14 shrink-0 rounded-[12px] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px] bg-bg-fill text-label-tertiary">
              <Package className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[16px] font-bold text-label-primary">
              {lostItem.title}
            </div>
            <div className="truncate text-[13px] text-label-secondary">
              {lostItem.location_label}, {formatRelativeTime(lostItem.created_at)}
            </div>
          </div>
          <span
            className={`shrink-0 rounded-[8px] px-2.5 py-1 text-[12px] font-semibold ${statusBadge.cls}`}
          >
            {statusBadge.label}
          </span>
        </section>

        <section className="rounded-card bg-bg-card p-4">
          <div className="flex items-center gap-3.5">
            <TemuMood mood="detective" size={56} className="shrink-0" />
            <div>
              <h2
                className="tabular-nums text-[17px] font-bold text-label-primary"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {matchLoading || matchFetching
                  ? 'Memindai temuan sekitar...'
                  : `${matches.length} Temuan Serupa Ditemukan`}
              </h2>
              <p className="mt-0.5 text-[13px] leading-snug text-label-secondary">
                Dicocokkan lewat foto dan ciri dalam radius 25 km dari titik
                hilang.
              </p>
            </div>
          </div>
          <div className="mt-4">
            <Button
              variant="tinted"
              loading={matchFetching}
              onClick={() => void refetch()}
            >
              Cari Kecocokan Sekarang
            </Button>
          </div>
        </section>

        <section>
          <h3 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
            KANDIDAT TEMUAN TERDEKAT
          </h3>

          {matchLoading ? (
            <div className="space-y-2.5">
              <div className="h-20 animate-pulse rounded-card bg-bg-card" />
              <div className="h-20 animate-pulse rounded-card bg-bg-card" />
            </div>
          ) : matches.length === 0 ? (
            <div className="rounded-card bg-bg-card px-5 py-6 text-center">
              <p className="text-[14px] font-semibold text-label-primary">
                Belum ada kandidat temuan yang cocok
              </p>
              <p className="mt-1 text-[13px] text-label-secondary">
                Laporanmu tetap aktif di peta. Tekan tombol di atas kapan saja
                untuk memindai laporan baru.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
              {matches.map((cand) => {
                const pct = Math.round((cand.final_score ?? 0) * 100)
                const dist = formatDistance(cand.distance_km)
                return (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() =>
                      navigate(`/items/${cand.id}`, { state: { matchPct: pct } })
                    }
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-bg-fill"
                  >
                    {cand.image_public_url ? (
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px] bg-bg-fill">
                        <img
                          src={cand.image_public_url}
                          alt={cand.title}
                          className="h-full w-full object-cover"
                        />
                        {cand.is_blurred ? (
                          <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-obsidian/80 text-white">
                            <Lock className="h-3 w-3" />
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold text-label-primary">
                        {cand.title}
                      </div>
                      <div className="tabular-nums truncate text-[13px] text-label-secondary">
                        {cand.location_label}
                        {dist ? `, ${dist} dari titik hilang` : ''}
                      </div>
                    </div>

                    <span className="tabular-nums shrink-0 rounded-[8px] bg-jade-soft px-2.5 py-1 text-[13px] font-bold text-jade-ink">
                      {pct}%
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-label-tertiary" />
                  </button>
                )
              })}
            </div>
          )}

          <p className="mt-2.5 px-1 text-[12px] leading-relaxed text-label-secondary">
            Foto kandidat temuan disamarkan untuk mencegah klaim tebak-tebakan.
          </p>
        </section>
      </div>

      {manageOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
          onClick={() => setManageOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-sheet bg-bg-card px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-obsidian-soft" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-label-primary">
                Kelola Laporan Hilang
              </h2>
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-bg-fill text-label-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <Button
                variant={lostItem.status === 'open' ? 'destructive' : 'positive'}
                loading={updateStatus.isPending}
                onClick={() =>
                  updateStatus.mutate(
                    {
                      id: lostItem.id,
                      status: lostItem.status === 'open' ? 'archived' : 'open',
                    },
                    { onSuccess: () => setManageOpen(false) },
                  )
                }
              >
                {lostItem.status === 'open'
                  ? 'Tandai Sudah Ketemu / Arsipkan'
                  : 'Aktifkan Kembali di Peta'}
              </Button>
              <Button variant="neutral" onClick={() => setManageOpen(false)}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      </div>
    </div>
  )
}
