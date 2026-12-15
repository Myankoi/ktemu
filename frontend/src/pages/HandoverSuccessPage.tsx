import { Check, ShieldCheck, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { TemuMood } from '../components/ui/TemuMood'
import type { HandoverVerifyResult } from '../features/claims/types'

function formatWIBDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Baru saja'
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
  return `${formatted} WIB`
}

export function HandoverSuccessPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const handover = (
    location.state as { handover?: HandoverVerifyResult } | null
  )?.handover

  const [proofOpen, setProofOpen] = useState(false)
  const [sharedToast, setSharedToast] = useState(false)

  if (!handover) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-bg-grouped px-6 text-center">
        <TemuMood mood="ecstatic" size={84} className="mb-4" />
        <h1
          className="text-[22px] font-bold text-label-primary"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Serah Terima Tercatat
        </h1>
        <p className="mt-1.5 text-[14px] text-label-secondary">
          Lihat riwayat serah terima barang pada halaman Aktivitas.
        </p>
        <div className="mt-6 w-full max-w-[260px]">
          <Button variant="positive" onClick={() => navigate('/activity', { replace: true })}>
            Kembali ke Aktivitas
          </Button>
        </div>
      </div>
    )
  }

  const handleShareProof = () => {
    const summary = `Serah terima Ktemu sah: ${handover.item_title} diterima oleh ${handover.claimant.name} (Kode ${handover.short_code}) pada ${formatWIBDateTime(handover.verified_at)}.`
    if (navigator.share) {
      void navigator.share({ title: 'Bukti Serah Terima Ktemu', text: summary }).catch(() => {})
      return
    }
    void navigator.clipboard?.writeText(summary)
    setSharedToast(true)
    window.setTimeout(() => setSharedToast(false), 2200)
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-bg-grouped px-5 pt-[calc(env(safe-area-inset-top,0px)+32px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)]">
      <div>
        <div className="flex flex-col items-center text-center">
          <TemuMood mood="ecstatic" size={88} />
          <span className="mt-3 rounded-pill bg-jade-soft px-3.5 py-1 text-[13px] font-semibold text-jade-ink">
            +1 Barang Kembali
          </span>
          <h1
            className="mt-3 text-[28px] font-bold tracking-tight text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Terima Kasih, Orang Baik!
          </h1>
          <p className="mt-1.5 max-w-[300px] text-[14px] leading-relaxed text-label-secondary">
            Serah terima tercatat sah. Kontribusi Anda membantu menjaga rasa
            aman warga sekitar.
          </p>
        </div>

        <section className="mt-6 overflow-hidden rounded-[20px] bg-bg-card">
          <div className="flex items-center gap-3.5 p-4">
            <img
              src={`/api/items/${handover.item_id}/original-image`}
              alt={handover.item_title}
              onError={(e) => {
                e.currentTarget.style.display = 'none'
              }}
              className="h-14 w-14 shrink-0 rounded-[12px] bg-bg-fill object-cover"
            />
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-[16px] font-bold leading-snug text-label-primary">
                {handover.item_title}
              </h2>
              <p className="mt-0.5 text-[13px] font-medium text-jade-ink">
                Diterima oleh {handover.claimant.name}
              </p>
            </div>
          </div>

          <div className="divide-y-[0.5px] divide-separator border-t-[0.5px] border-separator text-[14px]">
            <div className="flex items-center justify-between gap-4 px-4 py-3.5">
              <span className="text-label-secondary">Lokasi</span>
              <span className="text-right font-semibold text-label-primary">
                {handover.location_label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3.5">
              <span className="text-label-secondary">Waktu Selesai</span>
              <span className="tabular-nums text-right font-semibold text-label-primary">
                {formatWIBDateTime(handover.verified_at)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setProofOpen(true)}
              className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left active:bg-bg-grouped"
            >
              <span className="text-label-secondary">Kode Bukti</span>
              <span className="font-mono font-bold text-label-primary underline decoration-separator underline-offset-4">
                {handover.short_code}
              </span>
            </button>
            <div className="flex items-center justify-between gap-4 px-4 py-3.5">
              <span className="text-label-secondary">Status Barang</span>
              <span className="font-bold text-jade-ink">Dikembalikan Sah</span>
            </div>
          </div>
        </section>

        {handover.auto_resolved_lost_title ? (
          <div className="mt-3.5 flex items-start gap-2.5 rounded-card bg-jade-soft px-4 py-3 text-[13px] leading-snug text-jade-ink">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Laporan kehilangan &ldquo;{handover.auto_resolved_lost_title}&rdquo; milik{' '}
              {handover.claimant.name} otomatis ditandai selesai.
            </span>
          </div>
        ) : null}

        <div className="mt-4 flex items-start gap-2.5 px-1 text-[13px] leading-relaxed text-label-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-jade" />
          <span>
            Foto asli dan kontak Anda tidak lagi dapat diakses oleh siapa pun.
          </span>
        </div>
      </div>

      <div className="mt-8 space-y-2.5">
        <Button variant="positive" onClick={() => navigate('/activity', { replace: true })}>
          Kembali ke Aktivitas
        </Button>
        <button
          type="button"
          onClick={() => setProofOpen(true)}
          className="flex h-[50px] w-full items-center justify-center rounded-pill bg-jade-soft text-[15px] font-semibold text-jade-ink active:scale-[0.98]"
        >
          Lihat Bukti Serah Terima
        </button>
      </div>

      {proofOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 backdrop-blur-[2px]"
          onClick={() => setProofOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-sheet bg-bg-card px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-obsidian-soft" />
            <h2 className="text-[20px] font-bold text-label-primary">
              Bukti Serah Terima Sah
            </h2>
            <p className="mt-1 text-[14px] text-label-secondary">
              Kode <span className="font-mono font-semibold">{handover.short_code}</span>{' '}
              tercatat permanen di log verifikasi sistem.
            </p>

            <div className="mt-4 space-y-3.5 rounded-[18px] bg-bg-grouped p-4">
              <ProofItem
                title="Tiket QR Sekali Pakai Tervalidasi"
                desc="Tanda tangan digital cocok dan langsung dinonaktifkan."
              />
              <ProofItem
                title="Status Barang Terkunci Selesai"
                desc="Laporan otomatis ditarik dari pencarian publik."
              />
              <ProofItem
                title="Privasi Kontak Dipulihkan"
                desc="Tautan WhatsApp dan foto asli ditutup kembali."
              />
            </div>

            {sharedToast ? (
              <div className="mt-3 rounded-control bg-obsidian px-3.5 py-2 text-center text-[13px] font-medium text-white">
                Ringkasan bukti serah terima disalin
              </div>
            ) : null}

            <div className="mt-5 space-y-2.5">
              <Button onClick={handleShareProof}>Bagikan Bukti Ringkas</Button>
              <Button variant="neutral" onClick={() => setProofOpen(false)}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ProofItem({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-jade-soft text-jade-ink">
        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
      </span>
      <div>
        <div className="text-[14px] font-bold text-label-primary">{title}</div>
        <p className="mt-0.5 text-[12px] leading-snug text-label-secondary">
          {desc}
        </p>
      </div>
    </div>
  )
}
