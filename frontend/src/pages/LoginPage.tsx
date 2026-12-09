import { ArrowRight, ChevronLeft, Eye, EyeOff } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Button } from '../components/ui/Button'
import { TemuMood } from '../components/ui/TemuMood'
import { useLogin } from '../features/auth/hooks'
import { ApiError } from '../lib/api'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const login = useLogin()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo =
    (location.state as { from?: string } | null)?.from ?? '/profile'

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    login.mutate(
      { email, password },
      {
        onSuccess: () => {
          localStorage.setItem('ktemu_onboarded', '1')
          navigate(redirectTo, { replace: true })
        },
      },
    )
  }

  const errorMessage =
    login.error instanceof ApiError
      ? login.error.message
      : login.error
        ? 'Gagal masuk ke akun, silakan coba lagi'
        : null

  return (
    <div className="mx-auto min-h-dvh max-w-md bg-bg-grouped px-4 pt-safe pb-safe">
      <header className="pt-4 pb-8">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-0.5 text-[15px] font-medium text-jade-ink active:opacity-70"
        >
          <ChevronLeft className="h-5 w-5" />
          <span>Kembali</span>
        </button>
      </header>

      <div className="mb-6">
        <div className="flex items-center gap-3">
          <h1
            className="text-[28px] font-bold tracking-tight text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Masuk ke Ktemu
          </h1>
          <TemuMood mood="cool" size={58} className="shrink-0" />
        </div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-label-secondary">
          Lanjutin pantau temuan sekitar atau cek tiket QR serah terima kamu.
        </p>
      </div>

      {errorMessage ? (
        <div className="mb-4 rounded-control bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger-ink">
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-4 rounded-card bg-bg-card p-4">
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
              className="h-12 w-full rounded-control border border-[#D1D1D6] bg-bg-card px-3.5 text-[15px] text-label-primary outline-none transition-colors focus:border-obsidian focus:ring-2 focus:ring-obsidian/10 placeholder:text-label-tertiary"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-label-primary">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="h-12 w-full rounded-control border border-[#D1D1D6] bg-bg-card pl-3.5 pr-11 text-[15px] text-label-primary outline-none transition-colors focus:border-obsidian focus:ring-2 focus:ring-obsidian/10 placeholder:text-label-tertiary"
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
          </div>
        </div>

        <Button type="submit" loading={login.isPending}>
          <span>Masuk</span>
          <ArrowRight className="h-4 w-4" />
        </Button>

        <div className="flex items-center gap-3 py-1">
          <div className="h-[0.5px] flex-1 bg-separator" />
          <span className="text-[13px] text-label-secondary">atau</span>
          <div className="h-[0.5px] flex-1 bg-separator" />
        </div>

        <Button
          type="button"
          variant="tinted"
          onClick={() => {
            localStorage.setItem('ktemu_onboarded', '1')
            navigate('/')
          }}
        >
          Jelajahi sebagai Tamu
        </Button>

        <p className="pt-2 pb-8 text-center text-[14px] text-label-secondary">
          Belum punya akun?{' '}
          <Link to="/register" className="font-semibold text-jade-ink">
            Daftar sekarang
          </Link>
        </p>
      </form>
    </div>
  )
}
