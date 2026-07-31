import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, useLocation } from 'react-router-dom'
import { App } from './App'
import { ThemeProvider } from './theme/ThemeProvider'
import { ToastProvider } from './contexts/ToastContext'
import { UpdateSheetProvider } from './contexts/UpdateSheetContext'
import { AuthProvider } from './auth/AuthContext'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import './index.css'

/** Wraps the app so a caught error clears when the person navigates away. */
function RoutedErrorBoundary() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary resetKey={pathname}>
      <App />
    </ErrorBoundary>
  )
}

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('Root element #root not found')

createRoot(rootEl).render(
  <StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <UpdateSheetProvider>
            <BrowserRouter>
              <RoutedErrorBoundary />
            </BrowserRouter>
          </UpdateSheetProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  </StrictMode>,
)
