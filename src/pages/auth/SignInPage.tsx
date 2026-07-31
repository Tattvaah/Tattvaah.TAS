import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { DEMO_EMAIL, DEMO_PASSWORD, useAuth } from '@/auth/AuthContext'

export function SignInPage() {
  const { signIn, user, ready } = useAuth()
  const navigate = useNavigate()
  const location = useLocation() as { state?: { from?: string } }
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  if (ready && user) return <Navigate to={location.state?.from ?? '/'} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (!email.trim()) next.email = 'Enter your email address.'
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'That does not look like an email address.'
    if (!password) next.password = 'Enter your password.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      await signIn(email, password)
      navigate(location.state?.from ?? '/', { replace: true })
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'We could not sign you in.' })
    } finally {
      setBusy(false)
    }
  }

  function useDemo() {
    setEmail(DEMO_EMAIL)
    setPassword(DEMO_PASSWORD)
    setErrors({})
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in."
      subtitle="Your roles are where you left them."
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="font-[550] text-accent hover:underline">
            Create an account
          </Link>
          .
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {errors.form && (
          <p role="alert" className="rounded-[11px] bg-bad-soft px-3.5 py-3 text-[13.5px] text-bad">
            {errors.form}
          </p>
        )}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          placeholder="you@company.com"
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          placeholder="••••••••"
        />
        <div className="flex items-center justify-between">
          <Link to="/forgot-password" className="text-[13px] font-[550] text-accent hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className="mt-6 rounded-[12px] bg-surface-2 p-4">
        <p className="text-[13px] font-[550]">Exploring for the first time?</p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          Use the demonstration workspace — a real organisation with eighteen months of history.
        </p>
        <Button variant="ghost" onClick={useDemo} className="mt-3 h-[38px] w-full text-[13px]">
          Fill demo credentials
        </Button>
      </div>
    </AuthLayout>
  )
}
