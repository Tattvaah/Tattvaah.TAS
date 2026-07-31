import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { PageSkeleton } from './components/ui/PageSkeleton'
import { SignInPage } from './pages/auth/SignInPage'

/**
 * Sign-in loads eagerly because it is the first paint for a signed-out visitor.
 * Everything else is split, so the initial bundle stays small.
 */
const SignUpPage = lazy(() => import('./pages/auth/SignUpPage').then((m) => ({ default: m.SignUpPage })))
const ForgotPasswordPage = lazy(() =>
  import('./pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
)
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })))
const RolePage = lazy(() => import('./pages/RolePage').then((m) => ({ default: m.RolePage })))
const TrendPage = lazy(() => import('./pages/TrendPage').then((m) => ({ default: m.TrendPage })))
const HiringPage = lazy(() => import('./pages/HiringPage').then((m) => ({ default: m.HiringPage })))
const InboxPage = lazy(() => import('./pages/InboxPage').then((m) => ({ default: m.InboxPage })))
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
)
const DeclinedPage = lazy(() => import('./pages/DeclinedPage').then((m) => ({ default: m.DeclinedPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const NewRolePage = lazy(() => import('./pages/NewRolePage').then((m) => ({ default: m.NewRolePage })))
const ExplainerPage = lazy(() => import('./pages/ExplainerPage').then((m) => ({ default: m.ExplainerPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))



export function App() {
  return (
    <Suspense fallback={<div className="px-5 py-8 sm:px-[30px] lg:px-12"><PageSkeleton /></div>}>
      <Routes>
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/roles/new" element={<NewRolePage />} />
            <Route path="/roles/:roleId" element={<RolePage />} />
            <Route path="/roles/:roleId/trend" element={<TrendPage />} />
            <Route path="/roles/:roleId/hiring" element={<HiringPage />} />
            <Route path="/inbox" element={<InboxPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/declined" element={<DeclinedPage />} />
            <Route path="/learn" element={<ExplainerPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/onboarding" element={<Navigate to="/learn" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}
