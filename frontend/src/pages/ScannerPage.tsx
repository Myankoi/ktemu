import { Html5Qrcode } from 'html5-qrcode'
import { AlertTriangle, Loader2, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { TemuMood } from '../components/ui/TemuMood'
import { useVerifyHandover } from '../features/claims/hooks'
import { ApiError } from '../lib/api'

type ScannerMode = 'camera' | 'denied' | 'manual'

interface ScannerLocationState {
  itemTitle?: string
  claimantName?: string
  itemId?: string
}

const READER_ELEMENT_ID = 'ktemu-qr-reader'

export function ScannerPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const navState = (location.state as ScannerLocationState | null) ?? null

  const verifyMut = useVerifyHandover()

  const [mode, setMode] = useState<ScannerMode>('camera')
  const [cameraRetryKey, setCameraRetryKey] = useState(0)
  const [manualCode, setManualCode] = useState('')
  const [scanError, setScanError] = useState<{
    badge: string
    title: string
    message: string
  } | null>(null)
  const [torchOn, setTorchOn] = useState(false)
  const [torchAvailable, setTorchAvailable] = useState(false)

  const scannerRef = useRef<Html5Qrcode | null>(null)
  const verifyingRef = useRef(false)
  const scanErrorRef = useRef(false)

  const stopCamera = useCallback(async () => {
    const inst = scannerRef.current
    scannerRef.current = null
    setTorchOn(false)
    setTorchAvailable(false)
    if (!inst) return
    try {
      if (inst.isScanning) {
        await inst.stop()
      }
      inst.clear()
    } catch {
      // Ignore cleanup errors when stream already stopped
    }
  }, [])

  const handleDecodedQR = useCallback(
    (decodedText: string) => {
      if (verifyingRef.current || scanErrorRef.current) return
      verifyingRef.current = true
      verifyMut.mutate(
        { qr_payload: decodedText },
        {
          onSuccess: (res) => {
            void stopCamera()
            navigate('/handover/success', {
              replace: true,
              state: { handover: res.handover },
            })
          },
          onError: (err) => {
            verifyingRef.current = false
            scanErrorRef.current = true
            const apiErr = err instanceof ApiError ? err : null
            const title =
              apiErr?.code === 'TICKET_EXPIRED'
                ? 'Tiket QR Sudah Kedaluwarsa'
                : apiErr?.code === 'TICKET_ALREADY_USED'
                  ? 'Tiket QR Sudah Digunakan'
                  : 'QR Tidak Dapat Diverifikasi'
            setScanError({
              badge: 'Kode QR Tidak Valid',
              title,
              message:
                apiErr?.message ??
                'Pastikan QR berasal dari Ktemu Pass milik pengklaim barang ini.',
            })
          },
        },
      )
    },
    [navigate, stopCamera, verifyMut],
  )

  useEffect(() => {
    if (mode !== 'camera') {
      void stopCamera()
      return
    }

    let cancelled = false
    const scanner = new Html5Qrcode(READER_ELEMENT_ID, { verbose: false })
    scannerRef.current = scanner

    void scanner
      .start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1,
        },
        (decodedText) => {
          if (!cancelled) handleDecodedQR(decodedText)
        },
        () => {},
      )
      .then(() => {
        if (cancelled) {
          void scanner
            .stop()
            .then(() => scanner.clear())
            .catch(() => {})
          return
        }
        try {
          const caps = scanner.getRunningTrackCameraCapabilities()
          setTorchAvailable(caps.torchFeature().isSupported())
        } catch {
          setTorchAvailable(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          scannerRef.current = null
          setMode('denied')
        }
      })

    return () => {
      cancelled = true
      void stopCamera()
    }
  }, [mode, cameraRetryKey, handleDecodedQR, stopCamera])

  const handleToggleTorch = () => {
    const inst = scannerRef.current
    if (!inst || !torchAvailable) return
    const next = !torchOn
    try {
      const caps = inst.getRunningTrackCameraCapabilities()
      void caps
        .torchFeature()
        .apply(next)
        .then(() => setTorchOn(next))
        .catch(() => {})
    } catch {
      // Torch unsupported on this track
    }
  }

  const handleRetryScan = () => {
    scanErrorRef.current = false
    setScanError(null)
  }

  const handleSubmitManual = () => {
    const trimmed = manualCode.trim()
    if (trimmed.length < 8) return
    setScanError(null)
    verifyMut.mutate(
      { short_code: trimmed },
      {
        onSuccess: (res) => {
          navigate('/handover/success', {
            replace: true,
            state: { handover: res.handover },
          })
        },
        onError: (err) => {
          const msg =
            err instanceof ApiError
              ? err.message
              : 'Kode tiket tidak valid atau sudah kedaluwarsa'
          setScanError({
            badge: 'Kode Tidak Valid',
            title: 'Verifikasi Gagal',
            message: msg,
          })
        },
      },
    )
  }

  const contextLabel =
    navState?.itemTitle && navState?.claimantName
      ? `${navState.itemTitle}, ${navState.claimantName}`
      : navState?.itemTitle || 'Pindai Ktemu Pass milik pengklaim'

  const bracketColor = scanError ? 'border-[#EF4444]' : 'border-white'

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-[#121214] text-white pt-safe pb-[calc(env(safe-area-inset-bottom,0px)+20px)]">
      <header className="relative z-20 flex items-center justify-between px-4 pt-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Tutup pemindai"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>

        <h1
          className="text-[17px] font-bold tracking-tight text-white"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Pindai Tiket QR
        </h1>

        {mode === 'camera' ? (
          <button
            type="button"
            onClick={handleToggleTorch}
            disabled={!torchAvailable}
            aria-label="Lampu kilat"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
              torchOn
                ? 'bg-jade text-white'
                : 'bg-white/15 text-white disabled:opacity-40'
            }`}
          >
            <Zap className="h-4 w-4" />
          </button>
        ) : (
          <div className="w-10" />
        )}
      </header>

      <div className="relative z-20 mt-3 flex justify-center px-4">
        <span className="max-w-full truncate rounded-pill bg-white/12 px-4 py-1.5 text-[13px] font-medium text-white/90">
          {contextLabel}
        </span>
      </div>

      {mode === 'camera' ? (
        <div className="flex flex-1 flex-col justify-between px-4 pt-6">
          <div className="relative mx-auto flex w-full max-w-[280px] flex-1 flex-col items-center justify-center">
            <div className="relative h-[256px] w-[256px] overflow-hidden rounded-[24px] bg-black/70">
              <div
                id={READER_ELEMENT_ID}
                className="h-full w-full [&>video]:h-full [&>video]:w-full [&>video]:object-cover"
              />

              <div className="pointer-events-none absolute inset-4">
                <span
                  className={`absolute top-0 left-0 h-9 w-9 rounded-tl-[12px] border-t-[3.5px] border-l-[3.5px] ${bracketColor}`}
                />
                <span
                  className={`absolute top-0 right-0 h-9 w-9 rounded-tr-[12px] border-t-[3.5px] border-r-[3.5px] ${bracketColor}`}
                />
                <span
                  className={`absolute bottom-0 left-0 h-9 w-9 rounded-bl-[12px] border-b-[3.5px] border-l-[3.5px] ${bracketColor}`}
                />
                <span
                  className={`absolute right-0 bottom-0 h-9 w-9 rounded-br-[12px] border-r-[3.5px] border-b-[3.5px] ${bracketColor}`}
                />

                {!scanError ? (
                  <div className="absolute inset-x-3 top-1/2 h-[2.5px] -translate-y-1/2 rounded-full bg-jade shadow-[0_0_12px_#0D9468]" />
                ) : null}
              </div>

              {verifyMut.isPending ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 backdrop-blur-[2px]">
                  <Loader2 className="h-8 w-8 animate-spin text-jade" />
                  <p className="mt-2.5 text-[13px] font-semibold text-white">
                    Memverifikasi tiket...
                  </p>
                </div>
              ) : null}
            </div>

            {scanError ? (
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-pill bg-[#DC2626] px-4 py-1.5 text-[13px] font-semibold text-white">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{scanError.badge}</span>
              </div>
            ) : null}
          </div>

          <div className="mt-6 rounded-[24px] bg-[#1C1C1E] p-5">
            {scanError ? (
              <>
                <div className="flex items-start gap-3.5">
                  <TemuMood mood="panicked" size={44} className="shrink-0" />
                  <div>
                    <h2 className="text-[16px] font-bold text-[#F87171]">
                      {scanError.title}
                    </h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-white/70">
                      {scanError.message}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  <button
                    type="button"
                    onClick={handleRetryScan}
                    className="flex h-12 w-full items-center justify-center rounded-pill bg-white text-[15px] font-semibold text-obsidian active:scale-[0.98]"
                  >
                    Pindai Ulang
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleRetryScan()
                      setMode('manual')
                    }}
                    className="flex h-12 w-full items-center justify-center rounded-pill bg-[#2C2C2E] text-[15px] font-semibold text-white active:scale-[0.98]"
                  >
                    Masukkan Kode Manual
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3.5">
                  <TemuMood mood="radar" size={44} className="shrink-0" />
                  <div>
                    <h2 className="text-[16px] font-bold text-white">
                      Arahkan ke Tiket Pemilik
                    </h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-white/70">
                      Status barang otomatis selesai begitu kode QR
                      terverifikasi.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className="mt-4 flex h-12 w-full items-center justify-center rounded-pill bg-[#2C2C2E] text-[15px] font-semibold text-white active:scale-[0.98]"
                >
                  Masukkan Kode Manual
                </button>
              </>
            )}
          </div>
        </div>
      ) : mode === 'denied' ? (
        <div className="flex flex-1 items-center px-4">
          <div className="w-full rounded-[24px] bg-[#1C1C1E] p-6 text-center">
            <TemuMood mood="thinking" size={64} className="mx-auto mb-3.5" />
            <h2 className="text-[19px] font-bold text-white">
              Izin Kamera Belum Aktif
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-white/65">
              Browser memblokir kamera atau kamera tidak tersedia. Izinkan
              akses kamera untuk memindai QR, atau ketik kode tiket secara
              manual.
            </p>
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setMode('camera')
                  setCameraRetryKey((k) => k + 1)
                }}
                className="flex h-12 w-full items-center justify-center rounded-pill bg-jade text-[15px] font-semibold text-white active:scale-[0.98]"
              >
                Izinkan Akses Kamera
              </button>
              <button
                type="button"
                onClick={() => setMode('manual')}
                className="flex h-12 w-full items-center justify-center rounded-pill bg-[#2C2C2E] text-[15px] font-semibold text-white active:scale-[0.98]"
              >
                Ketik Kode Tiket Manual
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center px-4">
          <div className="w-full rounded-[24px] bg-[#1C1C1E] p-6">
            <h2 className="text-[20px] font-bold text-white">
              Masukkan Kode Tiket Manual
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-white/65">
              Minta pengklaim membacakan kode tiket yang tertera di layar Ktemu
              Pass mereka.
            </p>

            <div className="mt-5 rounded-[14px] bg-[#2C2C2E] p-3.5">
              <label
                htmlFor="manual-ticket-code"
                className="block text-[11px] font-bold tracking-wider text-jade uppercase"
              >
                Kode Tiket Serah Terima
              </label>
              <input
                id="manual-ticket-code"
                type="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                value={manualCode}
                onChange={(e) => {
                  setManualCode(e.target.value.toUpperCase())
                  if (scanError) setScanError(null)
                }}
                placeholder="KTM-8421-9F4A"
                className="mt-1.5 w-full bg-transparent font-mono text-[20px] font-bold tracking-wider text-white outline-none placeholder:text-white/30"
              />
            </div>

            {scanError ? (
              <div className="mt-3 rounded-control bg-[#7F1D1D]/60 px-3.5 py-2.5 text-[13px] text-[#FCA5A5]">
                {scanError.message}
              </div>
            ) : null}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={manualCode.trim().length < 8 || verifyMut.isPending}
                onClick={handleSubmitManual}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-pill bg-jade text-[15px] font-semibold text-white active:scale-[0.98] disabled:opacity-45"
              >
                {verifyMut.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : (
                  <span>Verifikasi Kode Tiket</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setScanError(null)
                  setMode('camera')
                }}
                className="flex h-12 w-full items-center justify-center rounded-pill bg-[#2C2C2E] text-[15px] font-semibold text-white active:scale-[0.98]"
              >
                Kembali ke Kamera QR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
