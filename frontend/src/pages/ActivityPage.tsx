import {
  AlertTriangle,
  Check,
  Copy,
  Lock,
  MapPin,
  Package,
  QrCode,
  Sparkles,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { TemuMood } from '../components/ui/TemuMood'
import { useAuthMe } from '../features/auth/hooks'
import {
  useCancelClaim,
  useClaimTicket,
  useIncomingClaims,
  useMyClaims,
  useReviewClaim,
} from '../features/claims/hooks'
import {
  formatTicketCountdown,
  type ClaimDetail,
} from '../features/claims/types'
import { useMyItems } from '../features/items/hooks'
import { formatRelativeTime } from '../features/items/types'
import { ApiError } from '../lib/api'

type TabKey = 'mine' | 'incoming'

export function ActivityPage() {
  const navigate = useNavigate()
  const { data: auth, isLoading: authLoading } = useAuthMe()
  const isAuthed = Boolean(auth?.user)

  const [tab, setTab] = useState<TabKey>('mine')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [cancelTarget, setCancelTarget] = useState<ClaimDetail | null>(null)
  const [approveTarget, setApproveTarget] = useState<ClaimDetail | null>(null)
  const [rejectTarget, setRejectTarget] = useState<ClaimDetail | null>(null)
  const [meetupNote, setMeetupNote] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const myClaimsQ = useMyClaims(isAuthed)
  const incomingClaimsQ = useIncomingClaims(isAuthed)
  const myItemsQ = useMyItems(isAuthed)
  const reviewMut = useReviewClaim()
  const cancelMut = useCancelClaim()

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(id)
  }, [toast])

  if (authLoading) {
    return (
      <div className="space-y-4 px-4 pt-6 pb-28">
        <div className="h-8 w-36 animate-pulse rounded-control bg-bg-fill" />
        <div className="h-11 animate-pulse rounded-control bg-bg-fill" />
        <div className="h-64 animate-pulse rounded-card bg-bg-card" />
      </div>
    )
  }

  if (!isAuthed) {
    return (
      <div className="mx-auto max-w-md px-4 pt-6 pb-28 lg:max-w-lg lg:py-12">
        <h1
          className="text-[28px] font-bold tracking-tight text-label-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Aktivitas
        </h1>
        <div className="mt-6 rounded-card bg-bg-card px-6 py-10 text-center">
          <TemuMood mood="detective" size={76} className="mx-auto mb-4" />
          <h2 className="text-[18px] font-bold text-label-primary">
            Masuk untuk Pantau Klaim &amp; Tiket QR
          </h2>
          <p className="mt-1.5 text-[14px] leading-relaxed text-label-secondary">
            Tiket Ktemu Pass, titik pertemuan, dan klaim masuk dari warga
            muncul otomatis di sini.
          </p>
          <div className="mt-6">
            <Button onClick={() => navigate('/login')}>Masuk ke Akun</Button>
          </div>
        </div>
      </div>
    )
  }

  const myClaims = myClaimsQ.data?.claims ?? []
  const incomingClaims = incomingClaimsQ.data?.claims ?? []
  const openLostItems = (myItemsQ.data?.items ?? []).filter(
    (item) => item.type === 'lost' && item.status === 'open',
  )

  const activeTicketCount = myClaims.filter((c) => c.status === 'approved').length
  const pendingMyCount = myClaims.filter((c) => c.status === 'pending').length
  const expiredMyCount = myClaims.filter((c) => c.status === 'expired').length
  const actionableIncomingCount = incomingClaims.filter(
    (c) => c.status === 'pending' || c.status === 'approved',
  ).length

  const handleConfirmApprove = () => {
    if (!approveTarget || meetupNote.trim().length < 5) return
    reviewMut.mutate(
      {
        claimId: approveTarget.id,
        decision: 'approved',
        meetup_note: meetupNote.trim(),
      },
      {
        onSuccess: () => {
          setApproveTarget(null)
          setMeetupNote('')
          setToast('Tiket QR 48 jam berhasil diterbitkan')
        },
      },
    )
  }

  const handleConfirmReject = () => {
    if (!rejectTarget) return
    reviewMut.mutate(
      { claimId: rejectTarget.id, decision: 'rejected' },
      {
        onSuccess: () => {
          setRejectTarget(null)
          setToast('Klaim telah ditolak')
        },
      },
    )
  }

  const handleConfirmCancel = () => {
    if (!cancelTarget) return
    cancelMut.mutate(
      { claimId: cancelTarget.id },
      {
        onSuccess: () => {
          setCancelTarget(null)
          setToast('Tiket dibatalkan dan barang kembali terbuka')
        },
      },
    )
  }

  const reviewErr =
    reviewMut.error instanceof ApiError ? reviewMut.error.message : null
  const cancelErr =
    cancelMut.error instanceof ApiError ? cancelMut.error.message : null

  return (
    <div className="mx-auto max-w-md px-4 pt-5 pb-28 lg:max-w-[1120px] lg:px-6 lg:py-8">
      <div className="lg:flex lg:items-center lg:justify-between lg:gap-4">
        <header className="flex items-center justify-between gap-2">
          <h1
            className="text-[28px] font-bold tracking-tight text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Aktivitas
          </h1>

          {tab === 'incoming' ? (
            <button
              type="button"
              onClick={() => navigate('/scan')}
              className="inline-flex items-center gap-1.5 rounded-pill bg-jade-soft px-3.5 py-2 text-[13px] font-semibold text-jade-ink active:scale-[0.98]"
            >
              <QrCode className="h-4 w-4" />
              <span>Pindai QR</span>
            </button>
          ) : activeTicketCount > 0 ? (
            <span className="rounded-pill bg-jade-soft px-3 py-1.5 text-[12px] font-semibold text-jade-ink">
              {activeTicketCount} Tiket Aktif
            </span>
          ) : pendingMyCount > 0 ? (
            <span className="rounded-pill bg-lost-soft px-3 py-1.5 text-[12px] font-semibold text-lost-ink">
              {pendingMyCount} Menunggu
            </span>
          ) : expiredMyCount > 0 ? (
            <span className="rounded-pill bg-bg-fill px-3 py-1.5 text-[12px] font-semibold text-label-secondary">
              Kedaluwarsa
            </span>
          ) : openLostItems.length > 0 ? (
            <span className="rounded-pill bg-lost-soft px-3 py-1.5 text-[12px] font-semibold text-lost-ink">
              {openLostItems.length} Laporan Hilang
            </span>
          ) : null}
        </header>

        <div className="mt-4 grid grid-cols-2 rounded-[12px] bg-bg-fill p-1 lg:mt-0 lg:w-[320px]">
        <button
          type="button"
          onClick={() => setTab('mine')}
          className={`h-9 rounded-[9px] text-[14px] font-semibold transition ${
            tab === 'mine'
              ? 'bg-bg-card text-label-primary shadow-sm'
              : 'text-label-secondary'
          }`}
        >
          Klaim Saya
        </button>
        <button
          type="button"
          onClick={() => setTab('incoming')}
          className={`h-9 rounded-[9px] text-[14px] font-semibold transition ${
            tab === 'incoming'
              ? 'bg-bg-card text-label-primary shadow-sm'
              : 'text-label-secondary'
          }`}
        >
          {actionableIncomingCount > 0
            ? `Klaim Masuk (${actionableIncomingCount})`
            : 'Klaim Masuk'}
        </button>
      </div>
      </div>

      {toast ? (
        <div className="mt-3 rounded-control bg-obsidian px-4 py-2.5 text-center text-[13px] font-medium text-white">
          {toast}
        </div>
      ) : null}

      <div className="mt-4 space-y-4 lg:mt-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        {tab === 'mine' ? (
          <>
            {openLostItems.length > 0 ? (
              <section className="space-y-2.5">
                <h2 className="px-1 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
                  PENCOCOKAN OTOMATIS AKTIF
                </h2>
                {openLostItems.map((lost) => (
                  <div
                    key={lost.id}
                    className="rounded-card bg-bg-card p-4"
                  >
                    <div className="flex items-center gap-3">
                      {lost.image_public_url ? (
                        <img
                          src={lost.image_public_url}
                          alt={lost.title}
                          className="h-13 w-13 shrink-0 rounded-[12px] bg-bg-fill object-cover"
                        />
                      ) : (
                        <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-[12px] bg-bg-fill text-label-tertiary">
                          <Package className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[16px] font-bold text-label-primary">
                          {lost.title}
                        </div>
                        <p className="mt-0.5 truncate text-[13px] text-label-secondary">
                          {lost.location_label}, {formatRelativeTime(lost.created_at)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-[8px] bg-lost-soft px-2.5 py-1 text-[12px] font-semibold text-lost-ink">
                        Hilang
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/items/${lost.id}/matches`)}
                      className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-pill bg-jade-soft text-[14px] font-semibold text-jade-ink active:scale-[0.98]"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Lihat Kecocokan Otomatis</span>
                    </button>
                  </div>
                ))}
              </section>
            ) : null}

            {myClaimsQ.isLoading ? (
              <div className="h-64 animate-pulse rounded-card bg-bg-card" />
            ) : myClaims.length === 0 ? (
              openLostItems.length > 0 ? (
                <div className="rounded-card bg-bg-card px-5 py-6 text-center">
                  <h2 className="text-[16px] font-bold text-label-primary">
                    Belum Ada Tiket atau Klaim
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-label-secondary">
                    Buka kecocokan otomatis di atas atau cari barang temuan,
                    lalu ajukan klaim agar tiket QR serah terima muncul di sini.
                  </p>
                  <div className="mt-4">
                    <Button
                      variant="neutral"
                      onClick={() => navigate('/search')}
                    >
                      Cari Barang di Pencarian
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-card bg-bg-card px-6 py-10 text-center">
                  <TemuMood mood="happy" size={76} className="mx-auto mb-4" />
                  <h2 className="text-[18px] font-bold text-label-primary">
                    Belum Ada Tiket atau Klaim
                  </h2>
                  <p className="mt-1.5 text-[14px] leading-relaxed text-label-secondary">
                    Ajukan klaim pada barang temuan yang sesuai agar tiket QR
                    serah terima dan kontak penemu muncul di sini.
                  </p>
                  <div className="mt-6 space-y-2.5">
                    <Button onClick={() => navigate('/search')}>
                      Cari Barang Hilang
                    </Button>
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      className="flex h-[50px] w-full items-center justify-center rounded-pill bg-jade-soft text-[15px] font-semibold text-jade-ink active:scale-[0.98]"
                    >
                      Buka Eksplorasi Peta
                    </button>
                  </div>
                </div>
              )
            ) : (
              myClaims.map((claim) => (
                <MyClaimCard
                  key={claim.id}
                  claim={claim}
                  nowMs={nowMs}
                  onOpenItem={() => navigate(`/items/${claim.item_id}`)}
                  onCancel={() => {
                    cancelMut.reset()
                    setCancelTarget(claim)
                  }}
                  onSearchMore={() => navigate('/search')}
                  onCopied={() => setToast('Kode serah terima disalin')}
                />
              ))
            )}
          </>
        ) : incomingClaimsQ.isLoading ? (
          <div className="h-64 animate-pulse rounded-card bg-bg-card" />
        ) : incomingClaims.length === 0 ? (
          <div className="rounded-card bg-bg-card px-6 py-10 text-center">
            <TemuMood mood="sleepy" size={76} className="mx-auto mb-4" />
            <h2 className="text-[18px] font-bold text-label-primary">
              Belum Ada Klaim Masuk
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-label-secondary">
              Saat warga mengajukan klaim atas barang yang kamu temukan,
              jawaban ciri rahasia akan muncul di sini untuk kamu tinjau.
            </p>
            <div className="mt-6">
              <Button onClick={() => navigate('/report')}>
                Laporkan Barang Temuan
              </Button>
            </div>
          </div>
        ) : (
          incomingClaims.map((claim) => (
            <IncomingClaimCard
              key={claim.id}
              claim={claim}
              nowMs={nowMs}
              onApprove={() => {
                setMeetupNote('')
                reviewMut.reset()
                setApproveTarget(claim)
              }}
              onReject={() => {
                reviewMut.reset()
                setRejectTarget(claim)
              }}
              onScan={() =>
                navigate('/scan', {
                  state: {
                    itemTitle: claim.item.title,
                    claimantName: claim.claimant?.name ?? '',
                    itemId: claim.item_id,
                  },
                })
              }
              onCancel={() => {
                cancelMut.reset()
                setCancelTarget(claim)
              }}
            />
          ))
        )}
      </div>

      {cancelTarget ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 px-5 backdrop-blur-[2px]"
          onClick={() => setCancelTarget(null)}
        >
          <div
            className="w-full max-w-[340px] rounded-[24px] bg-bg-card p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <TemuMood mood="thinking" size={64} className="mx-auto mb-3" />
            <h2 className="text-[19px] font-bold text-label-primary">
              Batalkan Tiket Serah Terima?
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-label-secondary">
              Tiket QR langsung hangus dan barang kembali berstatus terbuka
              agar pemilik sebenarnya bisa mengklaim.
            </p>
            {cancelErr ? (
              <div className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-[12px] text-danger-ink">
                {cancelErr}
              </div>
            ) : null}
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={cancelMut.isPending}
                onClick={handleConfirmCancel}
                className="flex h-12 w-full items-center justify-center rounded-pill bg-danger-soft text-[15px] font-semibold text-danger-ink active:scale-[0.98] disabled:opacity-50"
              >
                {cancelMut.isPending ? 'Membatalkan...' : 'Ya, Batalkan Tiket'}
              </button>
              <Button variant="neutral" onClick={() => setCancelTarget(null)}>
                Kembali
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {approveTarget ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
          onClick={() => setApproveTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-t-sheet bg-bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-obsidian-soft" />
            <h2 className="text-[20px] font-bold text-label-primary">
              Setujui Klaim {approveTarget.claimant?.name ?? 'Pengklaim'}
            </h2>
            <p className="mt-1 text-[14px] text-label-secondary">
              Isi titik temu di tempat umum yang ramai agar serah terima aman.
            </p>

            <div className="mt-4 rounded-card bg-bg-grouped p-3.5">
              <label className="block text-[11px] font-bold tracking-wider text-jade-ink uppercase">
                Catatan Titik Temu Publik (Wajib)
              </label>
              <textarea
                rows={3}
                value={meetupNote}
                onChange={(e) => setMeetupNote(e.target.value)}
                placeholder="Contoh: Pintu B MRT Dukuh Atas dekat Alfa Express, jam 17:30 WIB"
                className="mt-2 w-full resize-none bg-transparent text-[15px] text-label-primary outline-none placeholder:text-label-tertiary"
              />
            </div>

            <div className="mt-3 flex items-start gap-2 text-[12px] text-label-secondary">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-jade" />
              <span>
                Saran tempat aman: pos satpam stasiun, lobby kampus, atau
                minimarket.
              </span>
            </div>

            {reviewErr ? (
              <div className="mt-3 rounded-control bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger-ink">
                {reviewErr}
              </div>
            ) : null}

            <div className="mt-5 space-y-2.5">
              <Button
                variant="positive"
                disabled={meetupNote.trim().length < 5}
                loading={reviewMut.isPending}
                onClick={handleConfirmApprove}
              >
                Terbitkan Tiket QR 48 Jam
              </Button>
              <Button variant="neutral" onClick={() => setApproveTarget(null)}>
                Batal
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {rejectTarget ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 px-5 backdrop-blur-[2px]"
          onClick={() => setRejectTarget(null)}
        >
          <div
            className="w-full max-w-[340px] rounded-[24px] bg-bg-card p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <TemuMood mood="shy" size={64} className="mx-auto mb-3" />
            <h2 className="text-[19px] font-bold text-label-primary">
              Tolak Klaim {rejectTarget.claimant?.name ?? 'Pengklaim'}?
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-label-secondary">
              Jawaban ciri rahasia yang tidak sesuai akan ditolak. Status
              barang tetap terbuka dan pengklaim masih memiliki sisa
              kesempatan.
            </p>
            {reviewErr ? (
              <div className="mt-3 rounded-control bg-danger-soft px-3 py-2 text-[12px] text-danger-ink">
                {reviewErr}
              </div>
            ) : null}
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={reviewMut.isPending}
                onClick={handleConfirmReject}
                className="flex h-12 w-full items-center justify-center rounded-pill bg-danger-soft text-[15px] font-semibold text-danger-ink active:scale-[0.98] disabled:opacity-50"
              >
                {reviewMut.isPending ? 'Memproses...' : 'Ya, Tolak Klaim Ini'}
              </button>
              <Button variant="neutral" onClick={() => setRejectTarget(null)}>
                Kembali
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MyClaimCard({
  claim,
  nowMs,
  onOpenItem,
  onCancel,
  onSearchMore,
  onCopied,
}: {
  claim: ClaimDetail
  nowMs: number
  onOpenItem: () => void
  onCancel: () => void
  onSearchMore: () => void
  onCopied: () => void
}) {
  const [copied, setCopied] = useState(false)
  const isApproved = claim.status === 'approved'
  const ticketQ = useClaimTicket(claim.id, isApproved)

  if (isApproved) {
    const expiresAt =
      ticketQ.data?.ticket.expires_at ?? claim.ticket?.expires_at ?? ''
    const countdown = expiresAt
      ? formatTicketCountdown(expiresAt, nowMs)
      : { text: '48j 0m', expired: false }
    const shortCode =
      ticketQ.data?.ticket.short_code ?? claim.ticket?.short_code ?? ''
    const waUrl = ticketQ.data?.finder_wa_url ?? claim.finder_wa_url

    const handleCopyCode = () => {
      if (!shortCode) return
      void navigator.clipboard?.writeText(shortCode)
      setCopied(true)
      onCopied()
      window.setTimeout(() => setCopied(false), 1800)
    }

    return (
      <div className="space-y-3">
        <div className="overflow-hidden rounded-[22px] bg-bg-card shadow-sm">
          <div className="flex items-center justify-between bg-jade px-4 py-3 text-white">
            <span className="text-[15px] font-bold">Ktemu Pass</span>
            <span className="tabular-nums text-[13px] font-semibold">
              {countdown.expired ? 'Kedaluwarsa' : `Berlaku ${countdown.text}`}
            </span>
          </div>

          <div className="p-4">
            <div className="flex items-center gap-3">
              <ItemThumb
                src={`/api/items/${claim.item_id}/original-image`}
                fallbackSrc={claim.item.image_public_url}
                alt={claim.item.title}
                locked={false}
              />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[16px] font-bold text-label-primary">
                  {claim.item.title}
                </h3>
                <p className="mt-0.5 text-[13px] font-medium text-jade-ink">
                  Penemu: {claim.finder?.name ?? 'Penemu'}, foto asli terbuka
                </p>
              </div>
            </div>

            <div className="my-4 h-[0.5px] bg-separator" />

            <div>
              <div className="text-[11px] font-bold tracking-wider text-label-secondary uppercase">
                Titik Temu
              </div>
              <p className="mt-1 text-[15px] leading-snug font-medium text-label-primary">
                {claim.meetup_note || claim.item.location_label}
              </p>
            </div>

            <div className="mt-4 flex flex-col items-center rounded-[16px] bg-bg-grouped px-4 py-5">
              {ticketQ.isLoading ? (
                <div className="h-[196px] w-[196px] animate-pulse rounded-[16px] bg-bg-fill" />
              ) : ticketQ.data?.qr_payload ? (
                <div className="rounded-[18px] bg-white p-3.5 shadow-sm">
                  <QRCodeSVG
                    value={ticketQ.data.qr_payload}
                    size={168}
                    level="M"
                    fgColor="#1C1C1E"
                  />
                </div>
              ) : (
                <p className="py-8 text-[13px] text-danger-ink">
                  Tiket sudah tidak aktif atau kedaluwarsa.
                </p>
              )}

              {shortCode ? (
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-pill bg-bg-card px-3.5 py-1.5 font-mono text-[13px] font-semibold tracking-wider text-label-primary shadow-xs"
                >
                  <span>{shortCode}</span>
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-jade" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-label-tertiary" />
                  )}
                </button>
              ) : null}

              <p className="mt-2.5 text-center text-[12px] text-label-secondary">
                Tunjukkan QR ini ke penemu saat bertemu
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-2.5">
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="flex h-[50px] flex-1 items-center justify-center rounded-pill bg-jade text-[15px] font-semibold text-white active:scale-[0.98]"
            >
              Hubungi WhatsApp
            </a>
          ) : null}
          <button
            type="button"
            onClick={onCancel}
            className="flex h-[50px] items-center justify-center rounded-pill bg-danger-soft px-5 text-[15px] font-semibold text-danger-ink active:scale-[0.98]"
          >
            Batalkan
          </button>
        </div>
      </div>
    )
  }

  if (claim.status === 'pending') {
    return (
      <div className="space-y-3">
        <div className="rounded-card bg-bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <ItemThumb
                src={claim.item.image_public_url}
                alt={claim.item.title}
                locked={claim.item.is_blurred}
              />
              <div className="min-w-0">
                <h3 className="line-clamp-2 text-[16px] font-bold leading-snug text-label-primary">
                  {claim.item.title}
                </h3>
                <p className="mt-0.5 text-[12px] text-label-secondary">
                  Dikirim {formatRelativeTime(claim.created_at)}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-[8px] bg-lost-soft px-2.5 py-1 text-[12px] font-semibold text-lost-ink">
              Menunggu
            </span>
          </div>

          <div className="my-3.5 h-[0.5px] bg-separator" />

          <div className="rounded-control bg-bg-grouped p-3.5">
            <div className="text-[11px] font-bold tracking-wider text-label-secondary uppercase">
              Jawaban Ciri Rahasia Anda
            </div>
            <div className="mt-1.5 space-y-1.5">
              {(claim.answers ?? []).map((ans) => (
                <p
                  key={ans.question_id}
                  className="text-[14px] font-medium text-label-primary"
                >
                  {ans.answer_text}
                </p>
              ))}
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 text-[12px] text-label-secondary">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Foto asli dan tautan WhatsApp terbuka otomatis setelah penemu
              menyetujui klaim.
            </span>
          </div>

          <div className="mt-3.5">
            <Button variant="neutral" onClick={onOpenItem}>
              Lihat Detail Barang
            </Button>
          </div>
        </div>

        {claim.attempt_no === 1 ? (
          <div className="flex items-center gap-3 rounded-card bg-bg-card px-4 py-3.5">
            <TemuMood mood="detective" size={40} className="shrink-0" />
            <p className="text-[12px] leading-relaxed text-label-secondary">
              Penemu sedang memeriksa kecocokan jawaban Anda. Anda punya 1
              kesempatan cadangan bila klaim perlu diperbaiki.
            </p>
          </div>
        ) : null}
      </div>
    )
  }

  if (claim.status === 'expired') {
    return (
      <div className="space-y-3">
        <div className="overflow-hidden rounded-[22px] bg-bg-card">
          <div className="flex items-center justify-between bg-[#636366] px-4 py-3 text-white">
            <span className="text-[15px] font-bold">Ktemu Pass</span>
            <span className="text-[13px] font-medium">Melewati batas 48 jam</span>
          </div>
          <div className="p-4">
            <div className="flex items-center gap-3">
              <ItemThumb
                src={claim.item.image_public_url}
                alt={claim.item.title}
                locked={claim.item.is_blurred}
              />
              <div className="min-w-0">
                <h3 className="truncate text-[16px] font-bold text-label-primary">
                  {claim.item.title}
                </h3>
                <p className="mt-0.5 text-[12px] text-label-secondary">
                  Akses foto asli dan kontak penemu ditutup kembali
                </p>
              </div>
            </div>

            <div className="mt-3.5 flex items-start gap-2 rounded-control bg-danger-soft p-3 text-[13px] leading-relaxed text-danger-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                QR tidak dipindai dalam 48 jam. Tiket hangus dan status barang
                otomatis kembali terbuka untuk pemilik lain.
              </span>
            </div>

            <div className="mt-4 flex flex-col items-center rounded-[16px] bg-bg-grouped py-6 opacity-50">
              <QrCode className="h-20 w-20 text-label-tertiary" />
              <p className="mt-2 text-[12px] font-medium text-label-secondary">
                Kode QR sudah tidak berlaku
              </p>
            </div>
          </div>
        </div>
        <Button onClick={onSearchMore}>Cari Barang Lainnya</Button>
      </div>
    )
  }

  const badge =
    claim.status === 'completed'
      ? { label: 'Selesai', cls: 'bg-jade-soft text-jade-ink' }
      : claim.status === 'rejected'
        ? { label: 'Ditolak', cls: 'bg-danger-soft text-danger-ink' }
        : { label: 'Dibatalkan', cls: 'bg-bg-fill text-label-secondary' }

  return (
    <div className="rounded-card bg-bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ItemThumb
            src={claim.item.image_public_url}
            alt={claim.item.title}
            locked={claim.status !== 'completed' && claim.item.is_blurred}
          />
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-bold text-label-primary">
              {claim.item.title}
            </h3>
            <p className="mt-0.5 text-[12px] text-label-secondary">
              Percobaan ke-{claim.attempt_no}, {formatRelativeTime(claim.created_at)}
            </p>
          </div>
        </div>
        <span className={`shrink-0 rounded-[8px] px-2.5 py-1 text-[12px] font-semibold ${badge.cls}`}>
          {badge.label}
        </span>
      </div>
      {claim.review_note ? (
        <p className="mt-2.5 text-[13px] text-label-secondary">
          {claim.review_note}
        </p>
      ) : null}
      {claim.status === 'rejected' && claim.attempt_no < 2 ? (
        <div className="mt-3">
          <Button variant="neutral" onClick={onOpenItem}>
            Coba Klaim Lagi (Sisa 1 Kesempatan)
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function IncomingClaimCard({
  claim,
  nowMs,
  onApprove,
  onReject,
  onScan,
  onCancel,
}: {
  claim: ClaimDetail
  nowMs: number
  onApprove: () => void
  onReject: () => void
  onScan: () => void
  onCancel: () => void
}) {
  if (claim.status === 'pending') {
    return (
      <div className="space-y-3">
        <div className="overflow-hidden rounded-card bg-bg-card">
          <div className="flex items-center gap-3 p-4">
            <ItemThumb
              src={`/api/items/${claim.item_id}/original-image`}
              fallbackSrc={claim.item.image_public_url}
              alt={claim.item.title}
              locked={false}
            />
            <div className="min-w-0">
              <h3 className="truncate text-[16px] font-bold text-label-primary">
                {claim.item.title}
              </h3>
              <p className="mt-0.5 text-[13px] text-label-secondary">
                Pengklaim: {claim.claimant?.name ?? 'Warga'},{' '}
                {formatRelativeTime(claim.created_at)}
              </p>
            </div>
          </div>

          <div className="divide-y-[0.5px] divide-separator border-t-[0.5px] border-separator">
            {(claim.answers ?? []).map((ans, idx) => (
              <div key={ans.question_id} className="p-4">
                <div className="text-[13px] text-label-secondary">
                  {idx + 1}. {ans.question_text}
                </div>
                <p className="mt-1.5 text-[15px] font-bold leading-snug text-label-primary">
                  {ans.answer_text}
                </p>
                {ans.expected_hint ? (
                  <div className="mt-2.5 rounded-[10px] bg-jade-soft px-3 py-2 text-[13px]">
                    <span className="font-bold text-jade-ink">Kunci Anda: </span>
                    <span className="text-label-primary">{ans.expected_hint}</span>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onReject}
            className="flex h-[50px] w-28 shrink-0 items-center justify-center rounded-pill bg-danger-soft text-[15px] font-semibold text-danger-ink active:scale-[0.98]"
          >
            Tolak
          </button>
          <Button variant="positive" onClick={onApprove}>
            Setujui &amp; Atur Titik Temu
          </Button>
        </div>

        <p className="px-0.5 text-[12px] leading-relaxed text-label-secondary">
          Dengan menyetujui, Anda membuka foto asli dan WhatsApp khusus kepada{' '}
          {claim.claimant?.name ?? 'pengklaim'} serta menerbitkan Tiket QR 48
          jam.
        </p>
      </div>
    )
  }

  if (claim.status === 'approved') {
    const countdown = claim.ticket?.expires_at
      ? formatTicketCountdown(claim.ticket.expires_at, nowMs)
      : { text: '48j 0m', expired: false }

    return (
      <div className="space-y-3">
        <div className="rounded-card bg-bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <ItemThumb
                src={`/api/items/${claim.item_id}/original-image`}
                fallbackSrc={claim.item.image_public_url}
                alt={claim.item.title}
                locked={false}
              />
              <div className="min-w-0">
                <h3 className="line-clamp-2 text-[16px] font-bold leading-snug text-label-primary">
                  {claim.item.title}
                </h3>
                <p className="mt-0.5 text-[13px] text-label-secondary">
                  Pengklaim: {claim.claimant?.name ?? 'Warga'}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-[8px] bg-jade-soft px-2.5 py-1 text-[12px] font-semibold text-jade-ink">
              Tiket Aktif
            </span>
          </div>

          <div className="my-3.5 h-[0.5px] bg-separator" />

          <div className="rounded-[12px] bg-jade-soft/75 p-3.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-wider text-jade-ink uppercase">
              <span>Titik Temu Terjadwal</span>
              <span className="tabular-nums normal-case">
                {countdown.expired ? 'Kedaluwarsa' : `Sisa ${countdown.text}`}
              </span>
            </div>
            <p className="mt-1.5 text-[14px] font-semibold leading-snug text-label-primary">
              {claim.meetup_note || claim.item.location_label}
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            <Button onClick={onScan}>
              <QrCode className="h-4 w-4" />
              <span>Pindai QR Serah Terima</span>
            </Button>
            <button
              type="button"
              onClick={onCancel}
              className="flex h-11 w-full items-center justify-center rounded-pill bg-bg-grouped text-[14px] font-semibold text-label-secondary active:scale-[0.98]"
            >
              Batalkan Tiket
            </button>
          </div>
        </div>

        <p className="px-0.5 text-[12px] leading-relaxed text-label-secondary">
          Saat bertemu langsung, pindai kode QR pada Ktemu Pass milik pengklaim
          untuk menyelesaikan serah terima secara sah.
        </p>
      </div>
    )
  }

  const badge =
    claim.status === 'completed'
      ? { label: 'Selesai', cls: 'bg-jade-soft text-jade-ink' }
      : claim.status === 'rejected'
        ? { label: 'Ditolak', cls: 'bg-danger-soft text-danger-ink' }
        : claim.status === 'expired'
          ? { label: 'Kedaluwarsa', cls: 'bg-bg-fill text-label-secondary' }
          : { label: 'Dibatalkan', cls: 'bg-bg-fill text-label-secondary' }

  return (
    <div className="rounded-card bg-bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ItemThumb
            src={`/api/items/${claim.item_id}/original-image`}
            fallbackSrc={claim.item.image_public_url}
            alt={claim.item.title}
            locked={false}
          />
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-bold text-label-primary">
              {claim.item.title}
            </h3>
            <p className="mt-0.5 text-[12px] text-label-secondary">
              Pengklaim: {claim.claimant?.name ?? 'Warga'},{' '}
              {formatRelativeTime(claim.created_at)}
            </p>
          </div>
        </div>
        <span className={`shrink-0 rounded-[8px] px-2.5 py-1 text-[12px] font-semibold ${badge.cls}`}>
          {badge.label}
        </span>
      </div>
    </div>
  )
}

function ItemThumb({
  src,
  fallbackSrc,
  alt,
  locked,
}: {
  src?: string
  fallbackSrc?: string
  alt: string
  locked: boolean
}) {
  const [imgSrc, setImgSrc] = useState(src || fallbackSrc)

  useEffect(() => {
    setImgSrc(src || fallbackSrc)
  }, [src, fallbackSrc])

  return (
    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px] bg-bg-fill">
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={alt}
          onError={() => {
            if (fallbackSrc && imgSrc !== fallbackSrc) setImgSrc(fallbackSrc)
          }}
          className="h-full w-full object-cover"
        />
      ) : null}
      {locked ? (
        <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-obsidian/75 text-white">
          <Lock className="h-2.5 w-2.5" />
        </span>
      ) : null}
    </div>
  )
}
