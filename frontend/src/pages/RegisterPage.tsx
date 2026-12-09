import { ArrowRight, ChevronLeft, Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { useRegister } from '../features/auth/hooks'
import { ApiError } from '../lib/api'

export function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const register = useRegister()
  const navigate = useNavigate()

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    register.mutate(
      { name, email, phone, password, avatar_mood: 'happy' },
      {
        onSuccess: () => {
          localStorage.setItem('ktemu_onboarded', '1')
          navigate('/profile', { replace: true })
        },
      },
    )
  }

  const apiErr = register.error instanceof ApiError ? register.error : null
  const fieldErr = apiErr?.details ?? {}

  const inputCls =
    'h-12 w-full rounded-control border border-[#D1D1D6] bg-bg-card px-3.5 text-[15px] text-label-primary outline-none transition-colors focus:border-obsidian focus:ring-2 focus:ring-obsidian/10 placeholder:text-label-tertiary'

  return (
    <div className="mx-auto min-h-dvh max-w-md bg-bg-grouped px-4 pt-safe pb-safe">
      <header className="pt-4 pb-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-0.5 text-[15px] font-medium text-jade-ink active:opacity-70"
        >
          <ChevronLeft className="h-5 w-5" />
          <span>Kembali</span>
        </button>
      </header>

      <h1
        className="mb-5 text-[28px] font-bold tracking-tight text-label-primary"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Buat Akun Ktemu
      </h1>

      {apiErr ? (
        <div className="mb-4 rounded-control bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger-ink">
          {apiErr.message}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5 pb-10">
        <section>
          <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
            IDENTITAS DIRI
          </h2>
          <div className="space-y-3.5 rounded-card bg-bg-card p-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-label-primary">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nadia Pratama"
                className={inputCls}
              />
              {fieldErr.name ? (
                <p className="mt-1 text-[12px] text-danger-ink">{fieldErr.name}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-label-primary">
                Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nadia.pratama@gmail.com"
                className={inputCls}
              />
              {fieldErr.email ? (
                <p className="mt-1 text-[12px] text-danger-ink">{fieldErr.email}</p>
              ) : null}
            </div>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
            KONTAK SERAH TERIMA
          </h2>
          <div className="rounded-card bg-bg-card p-4">
            <label className="mb-1.5 block text-[13px] font-semibold text-label-primary">
              Nomor WhatsApp
            </label>
            <input
              type="tel"
              required
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812-3456-7890"
              className={inputCls}
            />
            {fieldErr.phone ? (
              <p className="mt-1 text-[12px] text-danger-ink">{fieldErr.phone}</p>
            ) : null}
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-label-secondary">
            KEAMANAN AKUN
          </h2>
          <div className="rounded-card bg-bg-card p-4">
            <label className="mb-1.5 block text-[13px] font-semibold text-label-primary">
              Kata Sandi (minimal 8 karakter)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                className={`${inputCls} pr-11`}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-label-secondary active:opacity-60"
              >
                {showPassword ? (
                  <EyeOff className="h-5 w-5" />
                ) : (
                  <Eye className="h-5 w-5" />
                )}
              </button>
            </div>
            {fieldErr.password ? (
              <p className="mt-1 text-[12px] text-danger-ink">
                {fieldErr.password}
              </p>
            ) : null}
          </div>
        </section>

        <Button type="submit" loading={register.isPending}>
          <span>Daftar &amp; Mulai</span>
          <ArrowRight className="h-4 w-4" />
        </Button>

        <p className="text-center text-[14px] text-label-secondary">
          Sudah punya akun?{' '}
          <Link to="/login" className="font-semibold text-jade-ink">
            Masuk
          </Link>
        </p>
      </form>
    </div>
  )
}
