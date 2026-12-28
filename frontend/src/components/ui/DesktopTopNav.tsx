import { Plus, Shield } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { useAuthMe } from '../../features/auth/hooks'

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'KT'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function DesktopTopNav() {
  const navigate = useNavigate()
  const { data: auth } = useAuthMe()
  const user = auth?.user
  const activityBadge =
    (auth?.stats.incoming_pending_count ?? 0) +
    (auth?.stats.active_claims_count ?? 0)

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    [
      'inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-[14px] font-semibold transition-colors',
      isActive
        ? 'bg-obsidian text-white'
        : 'text-label-secondary hover:text-label-primary',
    ].join(' ')

  return (
    <header className="sticky top-0 z-40 hidden h-16 w-full border-b-[0.5px] border-separator bg-bg-card lg:block">
      <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between px-6">
        <div className="flex items-center gap-7">
          <NavLink
            to="/"
            className="text-[22px] font-bold tracking-tight text-label-primary"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ktemu
          </NavLink>

          <nav aria-label="Navigasi desktop" className="flex items-center gap-1">
            <NavLink to="/" end className={linkClass}>
              Eksplorasi
            </NavLink>
            <NavLink to="/search" className={linkClass}>
              Cari
            </NavLink>
            <NavLink to="/report" className={linkClass}>
              <Plus className="h-4 w-4" />
              <span>Lapor</span>
            </NavLink>
            <NavLink to="/activity" className={linkClass}>
              <span>Aktivitas</span>
              {activityBadge > 0 ? (
                <span className="tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-white">
                  {activityBadge > 9 ? '9+' : activityBadge}
                </span>
              ) : null}
            </NavLink>
            <NavLink to="/profile" className={linkClass}>
              Profil
            </NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {user?.role === 'admin' ? (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="inline-flex items-center gap-1.5 rounded-pill bg-jade-soft px-3.5 py-2 text-[13px] font-semibold text-jade-ink hover:opacity-90"
            >
              <Shield className="h-4 w-4" />
              <span>Admin Moderasi</span>
            </button>
          ) : null}

          {user ? (
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="inline-flex items-center gap-2.5 rounded-pill py-1 pl-2 pr-1 hover:bg-bg-grouped"
            >
              <span className="text-[14px] font-medium text-label-secondary">
                {user.name}
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-jade text-[13px] font-bold text-white">
                {getInitials(user.name)}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="rounded-pill bg-obsidian px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
            >
              Masuk
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
