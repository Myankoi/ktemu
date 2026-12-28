import { Check, ChevronRight, Package, Shield, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { TemuMood } from '../components/ui/TemuMood'
import { useAuthMe, useLogout, useUpdateMood } from '../features/auth/hooks'
import { MOOD_OPTIONS, type TemuMoodName } from '../features/auth/types'
import { useMyItems } from '../features/items/hooks'
import type { Item } from '../features/items/types'

const QUICK_FALLBACK: TemuMoodName[] = [
  'happy',
  'cool',
  'detective',
  'panicked',
  'sleepy',
]

function getStatusBadge(item: Item): { label: string; cls: string } {
  if (item.status === 'returned') {
    return { label: 'Selesai', cls: 'bg-jade-soft text-jade-ink' }
  }
  if (item.status === 'claimed') {
    return { label: 'Diklaim', cls: 'bg-lost-soft text-lost-ink' }
  }
  if (item.status === 'archived') {
    return { label: 'Diarsip', cls: 'bg-bg-fill text-label-secondary' }
  }
  if (item.type === 'lost') {
    return { label: 'Hilang', cls: 'bg-lost-soft text-lost-ink' }
  }
  return { label: 'Aktif', cls: 'bg-jade-soft text-jade-ink' }
}

export function ProfilePage() {
  const { data: auth, isLoading } = useAuthMe()
  const { data: myItemsData } = useMyItems(Boolean(auth))
  const myItems = myItemsData?.items ?? []
  const updateMood = useUpdateMood()
  const logout = useLogout()
  const navigate = useNavigate()

  const [moodSheetOpen, setMoodSheetOpen] = useState(false)
  const [draftMood, setDraftMood] = useState<TemuMoodName>('happy')
  const [logoutModalOpen, setLogoutModalOpen] = useState(false)
  const [toastLabel, setToastLabel] = useState<string | null>(null)

  if (isLoading) {
    return (
      <div className="space-y-4 px-4 pt-6">
        <div className="h-44 animate-pulse rounded-card bg-bg-card" />
        <div className="h-28 animate-pulse rounded-card bg-bg-card" />
        <div className="h-40 animate-pulse rounded-card bg-bg-card" />
      </div>
    )
  }

  if (!auth) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 pt-5 pb-28 lg:max-w-lg lg:py-12">
        <h1
          className="text-[28px] font-bold tracking-tight text-label-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Profil
        </h1>

        <section className="rounded-card bg-bg-card px-5 py-7 text-center">
          <TemuMood mood="shy" size={86} className="mx-auto mb-4" />
          <h2
            className="text-[20px] font-bold tracking-tight text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Masuk ke Akun Ktemu
          </h2>
          <p className="mx-auto mt-2 max-w-[270px] text-[14px] leading-relaxed text-label-secondary">
            Simpan riwayat laporan, ajukan klaim barang, dan pilih mood avatarmu
            di peta sekitar.
          </p>

          <div className="mt-6 space-y-2.5">
            <Button onClick={() => navigate('/login')}>Masuk ke Akun</Button>
            <Button variant="tinted" onClick={() => navigate('/register')}>
              Daftar Akun Baru
            </Button>
          </div>
        </section>

        <section className="flex items-start gap-3 rounded-card bg-bg-card px-4 py-3.5">
          <Shield className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
          <p className="text-[13px] leading-relaxed text-label-secondary">
            Sebagai tamu, kamu tetap bisa menjelajahi peta temuan dan mencari
            barang kapan saja.
          </p>
        </section>
      </div>
    )
  }

  const { user, stats } = auth
  const totalReports = stats.found_count + stats.lost_count
  const validQrPct =
    totalReports > 0 ? Math.round((stats.returned_count / totalReports) * 100) : 0
  const currentMoodMeta =
    MOOD_OPTIONS.find((m) => m.value === user.avatar_mood) ?? MOOD_OPTIONS[0]

  const quickMoodValues: TemuMoodName[] = [
    user.avatar_mood,
    ...QUICK_FALLBACK.filter((m) => m !== user.avatar_mood),
  ].slice(0, 5)

  const commitMood = (mood: TemuMoodName, closeSheet = false) => {
    const label = MOOD_OPTIONS.find((m) => m.value === mood)?.label ?? mood
    updateMood.mutate(mood, {
      onSuccess: () => {
        if (closeSheet) setMoodSheetOpen(false)
        setToastLabel(label)
      },
    })
  }

  const openMoodSheet = () => {
    setDraftMood(user.avatar_mood)
    setMoodSheetOpen(true)
  }

  const handleConfirmLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        setLogoutModalOpen(false)
        navigate('/profile', { replace: true })
      },
    })
  }

  return (
      <div className="mx-auto max-w-md space-y-5 px-4 pt-5 pb-32 lg:max-w-[1120px] lg:px-6 lg:py-8">
      <header className="flex items-center justify-between">
        <h1
          className="text-[28px] font-bold tracking-tight text-label-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Profil
        </h1>
        {user.role === 'admin' ? (
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="inline-flex items-center gap-1.5 rounded-full bg-jade-soft px-3.5 py-1.5 text-[13px] font-semibold text-jade-ink active:scale-95 transition-transform"
          >
            <Shield className="h-4 w-4" />
            <span>Panel Admin</span>
          </button>
        ) : null}
      </header>

      <div className="space-y-5 lg:grid lg:grid-cols-[360px_1fr] lg:items-start lg:gap-6 lg:space-y-0">
      <div className="space-y-5">

      <section className="rounded-card bg-bg-card p-4">
        <div className="flex items-center gap-3.5 pb-4">
          <button
            type="button"
            onClick={openMoodSheet}
            aria-label="Ubah mood peta"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[16px] bg-jade-soft active:scale-95 transition-transform"
          >
            <TemuMood mood={user.avatar_mood} size={50} />
          </button>

          <div className="min-w-0 flex-1">
            <h2
              className="truncate text-[18px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {user.name}
            </h2>
            <p className="truncate text-[13px] text-label-secondary">
              {user.email}
            </p>
            <p className="mt-0.5 text-[13px] font-semibold text-jade-ink">
              Mood peta aktif: {currentMoodMeta.label}
            </p>
          </div>
        </div>

        <div className="h-[0.5px] bg-separator" />

        <div className="grid grid-cols-3 pt-3.5 text-center">
          <div>
            <div
              className="tabular-nums text-[20px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {totalReports}
            </div>
            <div className="text-[12px] text-label-secondary">Laporan</div>
          </div>
          <div>
            <div
              className="tabular-nums text-[20px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {stats.returned_count}
            </div>
            <div className="text-[12px] text-label-secondary">Kembali</div>
          </div>
          <div>
            <div
              className="tabular-nums text-[20px] font-bold text-jade"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {validQrPct}%
            </div>
            <div className="text-[12px] text-label-secondary">Valid QR</div>
          </div>
        </div>
      </section>

      <section className="lg:hidden">
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
            MOOD SAYA DI PETA
          </h2>
          <button
            type="button"
            onClick={openMoodSheet}
            className="text-[13px] font-semibold text-jade-ink active:opacity-70"
          >
            Semua (9)
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5 rounded-card bg-bg-card p-2.5">
          {quickMoodValues.map((moodKey) => {
            const meta =
              MOOD_OPTIONS.find((m) => m.value === moodKey) ?? MOOD_OPTIONS[0]
            const active = moodKey === user.avatar_mood
            return (
              <button
                key={moodKey}
                type="button"
                disabled={updateMood.isPending}
                onClick={() => commitMood(moodKey)}
                className={[
                  'flex flex-col items-center rounded-[12px] px-1 py-2.5 transition-transform active:scale-95',
                  active ? 'bg-jade-soft' : 'bg-transparent',
                ].join(' ')}
              >
                <TemuMood mood={moodKey} size={36} />
                <span
                  className={[
                    'mt-1 w-full truncate text-center text-[11px]',
                    active
                      ? 'font-semibold text-jade-ink'
                      : 'font-medium text-label-secondary',
                  ].join(' ')}
                >
                  {meta.label}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
            RIWAYAT LAPORAN
          </h2>
          {myItems.length > 0 ? (
            <span className="tabular-nums text-[12px] font-medium text-label-secondary">
              {myItems.length} total
            </span>
          ) : null}
        </div>

        {myItems.length === 0 ? (
          <div className="rounded-card bg-bg-card px-5 py-6 text-center">
            <h3
              className="text-[16px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Belum Ada Riwayat Laporan
            </h3>
            <p className="mx-auto mt-1.5 max-w-[270px] text-[13px] leading-relaxed text-label-secondary">
              Laporan temuan atau kehilangan barang yang kamu buat akan muncul
              di sini.
            </p>
            <div className="mt-4">
              <Button variant="tinted" onClick={() => navigate('/report')}>
                Buat Laporan Pertama
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
            {myItems.map((item) => {
              const badge = getStatusBadge(item)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    navigate(
                      item.type === 'lost'
                        ? `/items/${item.id}/matches`
                        : `/items/${item.id}`,
                    )
                  }
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-bg-fill"
                >
                  {item.image_public_url ? (
                    <img
                      src={item.image_public_url}
                      alt={item.title}
                      className="h-13 w-13 shrink-0 rounded-[12px] object-cover bg-bg-fill"
                    />
                  ) : (
                    <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-[12px] bg-bg-fill text-label-tertiary">
                      <Package className="h-5 w-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold text-label-primary">
                      {item.title}
                    </div>
                    <div className="truncate text-[13px] text-label-secondary">
                      {item.type === 'found' ? 'Temuan' : 'Hilang'},{' '}
                      {item.location_label}
                    </div>
                    {item.type === 'lost' && item.status === 'open' ? (
                      <div className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-jade-ink">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Cek kecocokan otomatis</span>
                      </div>
                    ) : null}
                  </div>

                  <span
                    className={`shrink-0 rounded-[8px] px-2.5 py-1 text-[12px] font-semibold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-label-tertiary" />
                </button>
              )
            })}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={() => setLogoutModalOpen(true)}
        className="flex h-12 w-full items-center justify-center rounded-card bg-bg-card text-[15px] font-semibold text-danger-ink active:opacity-80 lg:bg-danger-soft"
      >
        Keluar dari Akun
      </button>
      </div>

      <section className="hidden rounded-[22px] bg-bg-card p-6 lg:block">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              className="text-[20px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Mood Saya di Peta
            </h2>
            <p className="mt-1 text-[13px] text-label-secondary">
              Pilih ekspresi karakter Temu yang tampil pada pin lokasi Anda di peta.
            </p>
          </div>
          <span className="shrink-0 rounded-pill bg-jade-soft px-3 py-1 text-[12px] font-semibold text-jade-ink">
            Aktif: {currentMoodMeta.label}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3.5">
          {MOOD_OPTIONS.map((option) => {
            const active = option.value === user.avatar_mood
            return (
              <button
                key={option.value}
                type="button"
                disabled={updateMood.isPending}
                onClick={() => commitMood(option.value)}
                className={[
                  'flex flex-col items-center rounded-[16px] px-3 py-5 text-center transition-all hover:opacity-95 active:scale-[0.98]',
                  active ? 'bg-jade-soft' : 'bg-bg-grouped',
                ].join(' ')}
              >
                <TemuMood mood={option.value} size={52} />
                <span
                  className={[
                    'mt-2 text-[14px] font-semibold',
                    active ? 'text-jade-ink' : 'text-label-primary',
                  ].join(' ')}
                >
                  {option.label}
                </span>
                <span
                  className={[
                    'mt-0.5 text-[11px]',
                    active ? 'text-jade-ink/80' : 'text-label-secondary',
                  ].join(' ')}
                >
                  {option.caption}
                </span>
              </button>
            )
          })}
        </div>
      </section>
      </div>

      {toastLabel ? (
        <div className="fixed inset-x-0 bottom-[86px] z-30 mx-auto max-w-md px-4">
          <div className="flex items-center justify-between rounded-[14px] bg-obsidian px-4 py-3 text-[13px] text-white shadow-lg">
            <div className="flex items-center gap-2.5">
              <Check className="h-4 w-4 text-[#34D399]" strokeWidth={2.6} />
              <span>Mood peta diubah ke {toastLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastLabel(null)}
              className="font-semibold text-[#34D399] active:opacity-70"
            >
              Tutup
            </button>
          </div>
        </div>
      ) : null}

      {moodSheetOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
          onClick={() => setMoodSheetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-sheet bg-bg-card px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-obsidian-soft" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  className="text-[19px] font-bold text-label-primary"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Pilih Mood Saya di Peta
                </h2>
                <p className="mt-0.5 text-[13px] text-label-secondary">
                  Tampil sebagai avatarmu di peta eksplorasi sekitar.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setMoodSheetOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bg-fill text-label-secondary active:opacity-70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {MOOD_OPTIONS.map((option) => {
                const selected = option.value === draftMood
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDraftMood(option.value)}
                    className={[
                      'flex flex-col items-center rounded-card px-2 py-3 text-center transition-transform active:scale-95',
                      selected ? 'bg-jade-soft' : 'bg-bg-grouped',
                    ].join(' ')}
                  >
                    <TemuMood mood={option.value} size={46} />
                    <span
                      className={[
                        'mt-1.5 text-[13px] font-semibold',
                        selected ? 'text-jade-ink' : 'text-label-primary',
                      ].join(' ')}
                    >
                      {option.label}
                    </span>
                    <span
                      className={[
                        'text-[11px]',
                        selected ? 'text-jade-ink' : 'text-label-secondary',
                      ].join(' ')}
                    >
                      {option.caption}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="mt-5">
              <Button
                loading={updateMood.isPending}
                onClick={() => commitMood(draftMood, true)}
              >
                Simpan Mood
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {logoutModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-6 backdrop-blur-[2px]"
          onClick={() => setLogoutModalOpen(false)}
        >
          <div
            className="w-full max-w-[330px] rounded-sheet bg-bg-card p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <TemuMood mood="thinking" size={68} className="mx-auto mb-3" />
            <h2
              className="text-[19px] font-bold text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Keluar dari Akun?
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-label-secondary">
              Sesi aktif akan ditutup dari perangkat ini. Laporan dan tiket QR
              milikmu tetap tersimpan aman.
            </p>
            <div className="mt-5 space-y-2.5">
              <Button
                variant="destructive"
                loading={logout.isPending}
                onClick={handleConfirmLogout}
              >
                Ya, Keluar
              </Button>
              <Button
                variant="neutral"
                onClick={() => setLogoutModalOpen(false)}
              >
                Batal
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
