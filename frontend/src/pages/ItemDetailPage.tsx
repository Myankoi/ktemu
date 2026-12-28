import {
  AlertTriangle,
  ChevronLeft,
  Eye,
  Flag,
  Lock,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { LocationPinPicker } from '../components/map/LocationPinPicker'
import { Button } from '../components/ui/Button'
import { DesktopTopNav } from '../components/ui/DesktopTopNav'
import { TemuMood } from '../components/ui/TemuMood'
import { useAuthMe } from '../features/auth/hooks'
import { useSubmitClaim } from '../features/claims/hooks'
import {
  useFlagItem,
  useItemDetail,
  useUpdateItemStatus,
} from '../features/items/hooks'
import {
  formatRelativeTime,
  getCategoryLabel,
} from '../features/items/types'
import { ApiError } from '../lib/api'

export function ItemDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const matchPct = (location.state as { matchPct?: number } | null)?.matchPct

  const { data: auth } = useAuthMe()
  const { data, isLoading, isError } = useItemDetail(id)
  const updateStatus = useUpdateItemStatus()
  const flagMut = useFlagItem()
  const submitClaimMut = useSubmitClaim()

  const [showOriginal, setShowOriginal] = useState(false)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [flagOpen, setFlagOpen] = useState(false)
  const [flagReason, setFlagReason] = useState('')
  const [flagSuccess, setFlagSuccess] = useState(false)

  if (isLoading) {
    return (
      <div className="mx-auto min-h-dvh max-w-md bg-bg-grouped">
        <div className="h-64 animate-pulse bg-bg-fill" />
        <div className="space-y-4 p-4">
          <div className="h-24 animate-pulse rounded-card bg-bg-card" />
          <div className="h-44 animate-pulse rounded-card bg-bg-card" />
        </div>
      </div>
    )
  }

  if (isError || !data?.item) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-bg-grouped px-6 text-center">
        <TemuMood mood="thinking" size={80} className="mb-4" />
        <h1 className="text-[20px] font-bold text-label-primary">
          Laporan tidak ditemukan
        </h1>
        <p className="mt-1.5 text-[14px] text-label-secondary">
          Barang mungkin sudah diarsipkan atau tautannya tidak valid.
        </p>
        <div className="mt-6 w-full max-w-[240px]">
          <Button onClick={() => navigate('/')}>Kembali ke Peta</Button>
        </div>
      </div>
    )
  }

  const item = data.item
  const canViewOriginal = Boolean(item.my_claim_summary?.can_view_original_image)
  const attemptsUsed = item.my_claim_summary?.attempts_used ?? 0
  const attemptsLeft = Math.max(0, 2 - attemptsUsed)
  const latestClaimStatus = item.my_claim_summary?.latest_claim_status
  const allQuestionsAnswered =
    (item.questions ?? []).length > 0 &&
    (item.questions ?? []).every((q) => (answers[q.id] ?? '').trim().length >= 2)
  const submitClaimErr =
    submitClaimMut.error instanceof ApiError
      ? submitClaimMut.error.message
      : null

  const handleSubmitClaim = () => {
    if (!allQuestionsAnswered) return
    submitClaimMut.mutate({
      itemId: item.id,
      answers: (item.questions ?? []).map((q) => ({
        question_id: q.id,
        answer_text: (answers[q.id] ?? '').trim(),
      })),
    })
  }

  const heroSrc =
    showOriginal && canViewOriginal
      ? `/api/items/${item.id}/original-image`
      : item.image_public_url

  const handleFlagSubmit = () => {
    if (flagReason.trim().length < 3) return
    flagMut.mutate(
      { id: item.id, reason: flagReason.trim() },
      {
        onSuccess: () => {
          setFlagSuccess(true)
          setFlagOpen(false)
          setFlagReason('')
        },
      },
    )
  }

  const flagErr =
    flagMut.error instanceof ApiError ? flagMut.error.message : null

  if (item.type === 'lost') {
    return (
      <div className="min-h-dvh bg-bg-grouped">
        <DesktopTopNav />
        <div className="mx-auto max-w-md px-4 pt-safe pb-10 lg:max-w-2xl lg:py-8">
        <header className="flex h-14 items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Kembali"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-bg-card text-label-primary"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <h1
            className="text-[17px] font-bold text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Detail Kehilangan
          </h1>
          {!item.is_owner && auth ? (
            <button
              type="button"
              onClick={() => setFlagOpen(true)}
              aria-label="Laporkan konten"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-bg-card text-label-secondary"
            >
              <Flag className="h-4 w-4" />
            </button>
          ) : (
            <div className="w-9" />
          )}
        </header>

        <div className="mt-2 space-y-4">
          {item.image_public_url ? (
            <div className="overflow-hidden rounded-card bg-bg-card">
              <img
                src={item.image_public_url}
                alt={item.title}
                className="h-52 w-full object-cover"
              />
            </div>
          ) : null}

          <section className="rounded-card bg-bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[8px] bg-lost-soft px-2.5 py-1 text-[12px] font-semibold text-lost-ink">
                Hilang
              </span>
              {!item.image_public_url ? (
                <span className="rounded-[8px] bg-bg-fill px-2.5 py-1 text-[12px] font-medium text-label-secondary">
                  Tanpa foto referensi
                </span>
              ) : null}
              <span className="text-[12px] text-label-tertiary">
                {formatRelativeTime(item.created_at)}
              </span>
            </div>

            <h2
              className="mt-2.5 text-[22px] font-bold tracking-tight text-label-primary"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {item.title}
            </h2>
            <p className="mt-1 text-[13px] text-label-secondary">
              Kategori: {getCategoryLabel(item.category)}, Pelapor:{' '}
              {item.reporter.name}
            </p>
          </section>

          <section className="space-y-4 rounded-card bg-bg-card p-4">
            <div>
              <h3 className="text-[13px] font-semibold text-label-secondary">
                Ciri Khusus dari Pemilik
              </h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-label-primary">
                {item.description}
              </p>
            </div>

            <div className="h-[0.5px] bg-separator" />

            <div>
              <h3 className="mb-2 text-[13px] font-semibold text-label-secondary">
                Area Terakhir Terlihat
              </h3>
              <div className="overflow-hidden rounded-[12px]">
                <LocationPinPicker
                  lat={item.latitude}
                  lng={item.longitude}
                  mode="lost"
                  onChange={() => {}}
                />
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-label-primary">
                <MapPin className="h-4 w-4 text-lost" />
                <span>{item.location_label}</span>
              </div>
            </div>
          </section>

          {item.is_owner ? (
            <div className="space-y-2.5">
              <Button onClick={() => navigate(`/items/${item.id}/matches`)}>
                <Sparkles className="h-4 w-4" />
                <span>Cari Kecocokan Otomatis</span>
              </Button>
              {item.status === 'open' || item.status === 'archived' ? (
                <Button
                  variant="neutral"
                  loading={updateStatus.isPending}
                  onClick={() =>
                    updateStatus.mutate({
                      id: item.id,
                      status: item.status === 'open' ? 'archived' : 'open',
                    })
                  }
                >
                  {item.status === 'open'
                    ? 'Arsipkan Laporan'
                    : 'Aktifkan Kembali'}
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-card bg-bg-card p-4">
                <TemuMood mood="detective" size={44} className="shrink-0" />
                <div>
                  <div className="text-[14px] font-bold text-label-primary">
                    Menemukan barang dengan ciri ini?
                  </div>
                  <p className="mt-0.5 text-[12px] leading-snug text-label-secondary">
                    Buat laporan temuan supaya pemilik langsung mendapat
                    pencocokan otomatis dan verifikasi aman.
                  </p>
                </div>
              </div>
              <Button
                onClick={() =>
                  navigate('/report', {
                    state: {
                      respondToLost: {
                        id: item.id,
                        title: item.title,
                        category: item.category,
                        locationLabel: item.location_label,
                      },
                    },
                  })
                }
              >
                Saya Menemukan Barang Ini
              </Button>
            </>
          )}
        </div>

        {flagOpen ? (
          <FlagModal
            reason={flagReason}
            setReason={setFlagReason}
            loading={flagMut.isPending}
            error={flagErr}
            onClose={() => setFlagOpen(false)}
            onSubmit={handleFlagSubmit}
          />
        ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-bg-grouped">
      <DesktopTopNav />
      <div className="mx-auto max-w-md pb-10 lg:max-w-3xl lg:px-6 lg:py-8">
      <div className="relative h-64 w-full overflow-hidden bg-bg-fill lg:h-80 lg:rounded-[24px]">
        {heroSrc ? (
          <img
            src={heroSrc}
            alt={item.title}
            className="h-full w-full object-cover"
          />
        ) : null}

        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+12px)]">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Kembali"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-frosted text-label-primary shadow-sm backdrop-blur-md"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          {!item.is_owner && auth ? (
            <button
              type="button"
              onClick={() => setFlagOpen(true)}
              aria-label="Laporkan konten"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-frosted text-label-primary shadow-sm backdrop-blur-md"
            >
              <Flag className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="absolute inset-x-4 bottom-8 flex items-center justify-between gap-2">
          {item.is_blurred && !showOriginal ? (
            <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-obsidian/80 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-md">
              <Lock className="h-3.5 w-3.5" />
              <span>Foto disamarkan untuk privasi</span>
            </span>
          ) : (
            <span />
          )}

          {canViewOriginal && item.is_blurred ? (
            <button
              type="button"
              onClick={() => setShowOriginal((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-bg-card/95 px-3 py-1.5 text-[12px] font-semibold text-label-primary shadow-sm"
            >
              <Eye className="h-3.5 w-3.5 text-jade" />
              <span>{showOriginal ? 'Tutup Foto Asli' : 'Lihat Foto Asli'}</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="relative -mt-5 rounded-t-sheet bg-bg-grouped px-4 pt-5 space-y-5 lg:mt-5 lg:rounded-none lg:px-0 lg:pt-0">
        {flagSuccess ? (
          <div className="rounded-control bg-jade-soft px-4 py-3 text-[13px] font-medium text-jade-ink">
            Laporan spam telah dikirim untuk ditinjau moderator.
          </div>
        ) : null}

        <div>
          <div className="flex items-center gap-2.5">
            <span className="tabular-nums rounded-[8px] bg-jade-soft px-2.5 py-1 text-[12px] font-semibold text-jade-ink">
              {matchPct ? `Temuan ${matchPct}%` : 'Temuan'}
            </span>
            <span className="text-[13px] text-label-secondary">
              {formatRelativeTime(item.created_at)}
            </span>
          </div>

          <h1
            className="mt-2 text-[23px] font-bold tracking-tight text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {item.title}
          </h1>
          <p className="mt-1 text-[13px] text-label-secondary">
            Area {item.location_label}, Penemu: {item.reporter.name}
          </p>
          <p className="mt-3 rounded-card bg-bg-card p-3.5 text-[14px] leading-relaxed text-label-primary">
            {item.description}
          </p>
        </div>

        {item.is_owner ? (
          <section className="space-y-3 rounded-card bg-bg-card p-4">
            <h2 className="text-[15px] font-bold text-label-primary">
              Laporan Temuan Milikmu
            </h2>
            <p className="text-[13px] text-label-secondary">
              Status saat ini:{' '}
              <strong className="text-label-primary">{item.status}</strong>.
              Klaim masuk dari warga akan muncul di tab Aktivitas.
            </p>
            <Button variant="positive" onClick={() => navigate('/activity')}>
              Lihat Klaim Masuk
            </Button>
            {item.status === 'open' || item.status === 'archived' ? (
              <Button
                variant="neutral"
                loading={updateStatus.isPending}
                onClick={() =>
                  updateStatus.mutate({
                    id: item.id,
                    status: item.status === 'open' ? 'archived' : 'open',
                  })
                }
              >
                {item.status === 'open'
                  ? 'Arsipkan Laporan'
                  : 'Buka Kembali di Peta'}
              </Button>
            ) : null}
          </section>
        ) : !auth ? (
          <section className="rounded-card bg-bg-card p-5 text-center">
            <TemuMood mood="shy" size={64} className="mx-auto mb-3" />
            <h2 className="text-[17px] font-bold text-label-primary">
              Masuk untuk Mengajukan Klaim
            </h2>
            <p className="mt-1 text-[13px] text-label-secondary">
              Jawab pertanyaan ciri rahasia dari penemu untuk membuka kontak
              WhatsApp dan tiket QR.
            </p>
            <div className="mt-4">
              <Button
                onClick={() =>
                  navigate('/login', { state: { from: `/items/${item.id}` } })
                }
              >
                Masuk ke Akun
              </Button>
            </div>
          </section>
        ) : latestClaimStatus === 'pending' ? (
          <section className="space-y-3">
            <div className="rounded-card bg-bg-card p-4">
              <div className="flex items-start gap-3.5">
                <TemuMood mood="happy" size={52} className="shrink-0" />
                <div>
                  <h2 className="text-[16px] font-bold leading-snug text-label-primary">
                    Klaim sedang ditinjau penemu
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-label-secondary">
                    Jawabanmu sudah dikirim ke {item.reporter.name}. Kamu akan
                    menerima tiket QR dan akses foto asli jika disetujui.
                  </p>
                </div>
              </div>
              <div className="mt-3.5 flex flex-wrap gap-2">
                <span className="rounded-[8px] bg-lost-soft px-3 py-1.5 text-[12px] font-semibold text-lost-ink">
                  Menunggu Review
                </span>
                <span className="tabular-nums rounded-[8px] bg-jade-soft px-3 py-1.5 text-[12px] font-semibold text-jade-ink">
                  Sisa {attemptsLeft} kesempatan
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/activity')}
              className="flex h-[50px] w-full items-center justify-center rounded-pill bg-jade-soft text-[15px] font-semibold text-jade-ink active:scale-[0.98]"
            >
              Pantau Status di Aktivitas
            </button>
          </section>
        ) : latestClaimStatus === 'approved' ? (
          <section className="space-y-3">
            <div className="rounded-card bg-bg-card p-4">
              <div className="flex items-start gap-3.5">
                <TemuMood mood="ecstatic" size={52} className="shrink-0" />
                <div>
                  <h2 className="text-[16px] font-bold leading-snug text-label-primary">
                    Klaim disetujui penemu!
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-label-secondary">
                    Foto asli kini terbuka dan tiket QR serah terima 48 jam
                    sudah siap di Ktemu Pass.
                  </p>
                </div>
              </div>
            </div>

            <Button variant="positive" onClick={() => navigate('/activity')}>
              Buka Ktemu Pass (Tiket QR)
            </Button>
          </section>
        ) : attemptsLeft === 0 ? (
          <section className="space-y-3">
            <div className="rounded-card bg-bg-card p-4">
              <div className="inline-flex items-center gap-1.5 rounded-[8px] bg-danger-soft px-3 py-1 text-[12px] font-semibold text-danger-ink">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Batas 2x percobaan klaim habis</span>
              </div>
              <div className="mt-3.5 flex items-start gap-3.5">
                <TemuMood mood="shy" size={52} className="shrink-0" />
                <div>
                  <h2 className="text-[16px] font-bold leading-snug text-label-primary">
                    Pengajuan klaim dikunci
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-label-secondary">
                    Kedua jawabanmu tidak sesuai dengan catatan penemu. Demi
                    keamanan pemilik asli, kamu tidak bisa mengirim klaim lagi
                    pada barang ini.
                  </p>
                </div>
              </div>
            </div>

            <Button disabled>Klaim Terkunci (0 Kesempatan)</Button>
            <button
              type="button"
              onClick={() => navigate('/report')}
              className="flex h-[50px] w-full items-center justify-center rounded-pill bg-jade-soft text-[15px] font-semibold text-jade-ink active:scale-[0.98]"
            >
              Buat Laporan Kehilangan Sendiri
            </button>
          </section>
        ) : item.status !== 'open' ? (
          <section className="rounded-card bg-bg-card p-4 text-center">
            <p className="text-[14px] font-semibold text-label-primary">
              {item.status === 'returned'
                ? 'Barang ini sudah kembali ke pemiliknya'
                : 'Barang sedang dalam proses serah terima'}
            </p>
            <p className="mt-1 text-[13px] text-label-secondary">
              Pengajuan klaim baru sementara ditutup.
            </p>
          </section>
        ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-[15px] font-bold text-label-primary">
                Verifikasi Kepemilikan
              </h2>
              <span className="tabular-nums text-[13px] font-semibold text-lost-ink">
                Sisa {attemptsLeft} kesempatan
              </span>
            </div>

            <div className="overflow-hidden rounded-card bg-bg-card divide-y-[0.5px] divide-separator">
              {(item.questions ?? []).map((q, idx) => (
                <div key={q.id} className="p-4">
                  <label className="block text-[14px] font-semibold text-label-primary">
                    {idx + 1}. {q.question_text}
                  </label>
                  <input
                    type="text"
                    value={answers[q.id] ?? ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Tulis jawabanmu di sini..."
                    className="mt-2.5 h-11 w-full rounded-control bg-bg-grouped px-3.5 text-[14px] text-label-primary outline-none placeholder:text-label-tertiary"
                  />
                </div>
              ))}
            </div>

            <p className="px-0.5 text-[12px] leading-relaxed text-label-secondary">
              Jawaban hanya dibaca penemu. Kontak WhatsApp baru terbuka setelah
              klaim disetujui.
            </p>

            {submitClaimErr ? (
              <div className="rounded-control bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger-ink">
                {submitClaimErr}
              </div>
            ) : null}

            <Button
              disabled={!allQuestionsAnswered}
              loading={submitClaimMut.isPending}
              onClick={handleSubmitClaim}
            >
              Kirim Jawaban Klaim
            </Button>
          </section>
        )}
      </div>

      {flagOpen ? (
        <FlagModal
          reason={flagReason}
          setReason={setFlagReason}
          loading={flagMut.isPending}
          error={flagErr}
          onClose={() => setFlagOpen(false)}
          onSubmit={handleFlagSubmit}
        />
      ) : null}
      </div>
    </div>
  )
}

function FlagModal({
  reason,
  setReason,
  loading,
  error,
  onClose,
  onSubmit,
}: {
  reason: string
  setReason: (v: string) => void
  loading: boolean
  error: string | null
  onClose: () => void
  onSubmit: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-sheet bg-bg-card px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-obsidian-soft" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-label-primary">
            Tandai Laporan Bermasalah
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-bg-fill text-label-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div className="mb-3 rounded-control bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger-ink">
            {error}
          </div>
        ) : null}

        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Contoh: foto tidak relevan, iklan spam, atau data pribadi terlihat jelas"
          className="w-full rounded-control bg-bg-grouped p-3.5 text-[14px] text-label-primary outline-none placeholder:text-label-tertiary"
        />

        <div className="mt-4 space-y-2">
          <Button
            variant="destructive"
            disabled={reason.trim().length < 3}
            loading={loading}
            onClick={onSubmit}
          >
            Kirim Laporan Spam
          </Button>
          <Button variant="neutral" onClick={onClose}>
            Batal
          </Button>
        </div>
      </div>
    </div>
  )
}
