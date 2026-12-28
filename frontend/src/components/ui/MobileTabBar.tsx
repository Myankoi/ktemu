import { Compass, CreditCard, Plus, Search, User } from 'lucide-react'
import { NavLink } from 'react-router'
import { useAuthMe } from '../../features/auth/hooks'

export function MobileTabBar() {
  const { data: auth } = useAuthMe()
  const activityBadge =
    (auth?.stats.incoming_pending_count ?? 0) +
    (auth?.stats.active_claims_count ?? 0)

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    [
      'flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors',
      isActive ? 'text-obsidian font-semibold' : 'text-label-secondary',
    ].join(' ')

  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-3.5 pb-[calc(env(safe-area-inset-bottom,0px)+10px)] lg:hidden"
    >
      <div className="flex items-center rounded-[22px] bg-bg-card/95 px-2 py-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.08)] backdrop-blur-xl">
        <NavLink to="/" end className={tabClass}>
          <Compass className="h-[20px] w-[20px]" strokeWidth={1.9} />
          <span>Eksplorasi</span>
        </NavLink>

        <NavLink to="/search" className={tabClass}>
          <Search className="h-[20px] w-[20px]" strokeWidth={1.9} />
          <span>Cari</span>
        </NavLink>

        <NavLink
          to="/report"
          className="mx-1 flex h-[54px] w-[66px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[14px] bg-obsidian text-white active:scale-95 transition-transform"
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} />
          <span className="text-[11px] font-semibold leading-none">Lapor</span>
        </NavLink>

        <NavLink to="/activity" className={tabClass}>
          <div className="relative">
            <CreditCard className="h-[20px] w-[20px]" strokeWidth={1.9} />
            {activityBadge > 0 ? (
              <span className="tabular-nums absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                {activityBadge > 9 ? '9+' : activityBadge}
              </span>
            ) : null}
          </div>
          <span>Aktivitas</span>
        </NavLink>

        <NavLink to="/profile" className={tabClass}>
          <User className="h-[20px] w-[20px]" strokeWidth={1.9} />
          <span>Profil</span>
        </NavLink>
      </div>
    </nav>
  )
}
