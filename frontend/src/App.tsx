import { Navigate, Outlet, Route, Routes, useNavigate } from 'react-router'
import { Button } from './components/ui/Button'
import { MobileTabBar } from './components/ui/MobileTabBar'
import { TemuMood } from './components/ui/TemuMood'
import { useAuthMe } from './features/auth/hooks'
import { LoginPage } from './pages/LoginPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'

function MainShell() {
  return (
    <div className="mx-auto min-h-dvh max-w-md bg-bg-grouped pt-safe">
      <Outlet />
      <MobileTabBar />
    </div>
  )
}

function ExploreShell() {
  const { data: auth } = useAuthMe()
  const navigate = useNavigate()

  if (!localStorage.getItem('ktemu_onboarded')) {
    return <Navigate to="/onboarding" replace />
  }

  return (
    <div className="flex min-h-[78dvh] flex-col items-center justify-center px-6 text-center">
      <TemuMood mood={auth?.user.avatar_mood ?? 'radar'} size={88} className="mb-4" />
      <h1
        className="text-[22px] font-bold tracking-tight text-label-primary"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {auth ? `Halo, ${auth.user.name}` : 'Peta Eksplorasi Ktemu'}
      </h1>
      <p className="mt-2 max-w-[290px] text-[14px] leading-relaxed text-label-secondary">
        Peta temuan dan pencarian foto siap kita rakit pada tahap berikutnya.
      </p>
      <div className="mt-6 w-full max-w-[260px]">
        <Button onClick={() => navigate('/profile')}>
          {auth ? 'Ganti Mood di Profil' : 'Masuk atau Daftar'}
        </Button>
      </div>
    </div>
  )
}

function ComingSoonTab({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="flex min-h-[75dvh] flex-col items-center justify-center px-6 text-center">
      <TemuMood mood="detective" size={84} className="mb-4" />
      <h1
        className="text-[20px] font-bold text-label-primary"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {title}
      </h1>
      <p className="mt-2 max-w-[280px] text-[14px] text-label-secondary">
        {description}
      </p>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<MainShell />}>
        <Route index element={<ExploreShell />} />
        <Route
          path="/search"
          element={
            <ComingSoonTab
              title="Cari Barang"
              description="Pencarian foto dan deskripsi bahasa sehari-hari hadir di Slice 3."
            />
          }
        />
        <Route
          path="/report"
          element={
            <ComingSoonTab
              title="Lapor Barang"
              description="Alur unggah foto aman dan pin lokasi hadir di Slice 2."
            />
          }
        />
        <Route
          path="/activity"
          element={
            <ComingSoonTab
              title="Aktivitas & Tiket QR"
              description="Klaim masuk, verifikasi ciri rahasia, dan tiket QR hadir di Slice 4."
            />
          }
        />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
