import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { DesktopTopNav } from './components/ui/DesktopTopNav'
import { MobileTabBar } from './components/ui/MobileTabBar'
import { ActivityPage } from './pages/ActivityPage'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { ExplorePage } from './pages/ExplorePage'
import { HandoverSuccessPage } from './pages/HandoverSuccessPage'
import { ItemDetailPage } from './pages/ItemDetailPage'
import { LoginPage } from './pages/LoginPage'
import { LostMatchesPage } from './pages/LostMatchesPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { ReportPage } from './pages/ReportPage'
import { ScannerPage } from './pages/ScannerPage'
import { SearchPage } from './pages/SearchPage'

function MainShell() {
  const { pathname } = useLocation()
  const isExplore = pathname === '/'

  return (
    <div className="min-h-dvh bg-bg-grouped pt-safe lg:pt-0">
      {!isExplore ? <DesktopTopNav /> : null}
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

export default function App() {
  return (
    <Routes>
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/report" element={<ReportPage />} />
      <Route path="/items/:id" element={<ItemDetailPage />} />
      <Route path="/items/:id/matches" element={<LostMatchesPage />} />
      <Route path="/scan" element={<ScannerPage />} />
      <Route path="/handover/success" element={<HandoverSuccessPage />} />
      <Route path="/admin" element={<AdminDashboardPage />} />

      <Route element={<MainShell />}>
        <Route index element={<ExploreGate />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
