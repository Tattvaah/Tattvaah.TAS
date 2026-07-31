import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function ProtectedRoute() {
  const { user, ready } = useAuth()
  const location = useLocation()

  if (!ready) {
    return (
      <div className="grid min-h-[100dvh] place-items-center" role="status" aria-live="polite">
        <span className="text-[13px] text-faint">Signing you in…</span>
      </div>
    )
  }
  if (!user) return <Navigate to="/signin" replace state={{ from: location.pathname }} />
  return <Outlet />
}
