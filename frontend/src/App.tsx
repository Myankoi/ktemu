import { Navigate, Outlet, Route, Routes } from 'react-router'
import { MobileTabBar } from './components/ui/MobileTabBar'
import { TemuMood } from './components/ui/TemuMood'
import { ExplorePage } from './pages/ExplorePage'
import { ItemDetailPage } from './pages/ItemDetailPage'
import { LoginPage } from './pages/LoginPage'
import { LostMatchesPage } from './pages/LostMatchesPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { ReportPage } from './pages/ReportPage'
import { SearchPage } from './pages/SearchPage'

function MainShell() {
  return (
    <div className="mx-auto min-h-dvh max-w-md bg-bg-grouped pt-safe">
      <Outlet />
      <MobileTabBar />
    </div>
  )
}

function ExploreGate() {
  if (!localStorage.getItem('ktemu_onboarded')) {
    return <Navigate to="/onboarding" replace />
  }
  return <ExplorePage />
}

function ActivityPlaceholder() {
  return (
    <div className="flex min-h-[75dvh] flex-col items-center justify-center px-6 text-center">
      <TemuMood mood="detective" size={84} className="mb-4" />
      <h1
        className="text-[20px] font-bold text-label-primary"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Aktivitas &amp; Tiket QR
      </h1>
      <p className="mt-2 max-w-[280px] text-[14px] text-label-secondary">
        Klaim masuk, verifikasi ciri rahasia, dan pemindai tiket QR akan aktif
        di Slice 4.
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
      <Route path="/report" element={<ReportPage />} />
      <Route path="/items/:id" element={<ItemDetailPage />} />
      <Route path="/items/:id/matches" element={<LostMatchesPage />} />

      <Route element={<MainShell />}>
        <Route index element={<ExploreGate />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/activity" element={<ActivityPlaceholder />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
