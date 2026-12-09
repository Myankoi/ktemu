import { ArrowRight, ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'

export function OnboardingPage() {
  const [step, setStep] = useState(0)
  const navigate = useNavigate()

  const finish = (target = '/') => {
    localStorage.setItem('ktemu_onboarded', '1')
    navigate(target, { replace: true })
  }

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-between overflow-hidden bg-dark-canvas text-white pt-safe pb-safe">
      <img
        src={`/onboarding/slide-${step + 1}.jpg`}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top"
      />

      <header className="relative z-10 flex h-14 items-center px-5 pt-2">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="inline-flex items-center gap-1 text-[15px] font-medium text-white active:opacity-70"
          >
            <ChevronLeft className="h-5 w-5" />
            <span>Kembali</span>
          </button>
        ) : null}
      </header>

      <footer className="relative z-10 px-6 pb-8">
        {step === 0 ? (
          <div className="mb-10">
            <h1
              className="text-[36px] leading-[1.12] font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Barang ilang?
              <br />
              Tenang,{' '}
              <span className="underline decoration-white decoration-[3px] underline-offset-[6px]">
                Ktemuin
              </span>{' '}
              aja.
            </h1>
            <p className="mt-4 max-w-[330px] text-[15px] leading-relaxed text-white/85">
              Pantau temuan warga sekitar dan laporan hilang di radius 10 km
              langsung dari peta.
            </p>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="mb-10">
            <h1
              className="text-[36px] leading-[1.12] font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Fotoin aja,
              <br />
              nggak usah bingung
              <br />
              kata kunci.
            </h1>
            <p className="mt-4 max-w-[330px] text-[15px] leading-relaxed text-white/75">
              Upload foto atau ketik seingetmu. Sistem langsung cariin barang
              yang paling mirip di sekitar.
            </p>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="mb-10">
            <h1
              className="text-[36px] leading-[1.12] font-bold tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Privasi aman,
              <br />
              serah terima
              <br />
              pakai QR.
            </h1>
            <p className="mt-4 max-w-[330px] text-[15px] leading-relaxed text-white/75">
              Nomor WhatsApp dan foto asli cuma kebuka setelah ciri rahasia
              disetujui penemu.
            </p>
          </div>
        ) : null}

        <div className="mb-6 flex items-center gap-2">
          {[0, 1, 2].map((idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Langkah ${idx + 1}`}
              onClick={() => setStep(idx)}
              className={[
                'h-[4px] rounded-full transition-all duration-200',
                idx === step ? 'w-7 bg-white' : 'w-2.5 bg-white/35',
              ].join(' ')}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-4">
          {step === 0 ? (
            <>
              <button
                type="button"
                onClick={() => finish('/login')}
                className="text-[14px] font-semibold text-white active:opacity-75"
              >
                Sudah punya akun? Masuk
              </button>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex h-12 items-center gap-2 rounded-control bg-obsidian px-6 text-[15px] font-semibold text-white active:scale-[0.98] transition-transform"
              >
                <span>Lanjut</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <button
                type="button"
                onClick={() => finish('/')}
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-white active:opacity-75"
              >
                <span>Lewati</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex h-12 items-center gap-2 rounded-control bg-white px-6 text-[15px] font-semibold text-obsidian active:scale-[0.98] transition-transform"
              >
                <span>Lanjut</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <button
                type="button"
                onClick={() => finish('/login')}
                className="text-[14px] font-semibold text-[#34D399] active:opacity-75"
              >
                Masuk / Daftar
              </button>
              <button
                type="button"
                onClick={() => finish('/')}
                className="inline-flex h-12 items-center gap-2 rounded-control bg-white px-6 text-[15px] font-semibold text-obsidian active:scale-[0.98] transition-transform"
              >
                <span>Jelajahi Peta</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          ) : null}
        </div>
      </footer>
    </div>
  )
}
