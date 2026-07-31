import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/auth/AuthContext'

export function ForgotPasswordPage() {
  const { requestPasswordReset, resetPassword } = useAuth()
  const navigate = useNavigate()
  const [stage, setStage] = useState<'request' | 'reset'>('request')
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  async function request(e: FormEvent) {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrors({ email: 'Enter a valid email address.' })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const issued = await requestPasswordReset(email)
      setToken(issued)
      setStage('reset')
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong.' })
    } finally {
      setBusy(false)
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) {
      setErrors({ password: 'Use at least 8 characters.' })
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await resetPassword(token, password)
      navigate('/signin', { replace: true })
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'We could not reset your password.' })
    } finally {
      setBusy(false)
    }
  }

  if (stage === 'reset') {
    return (
      <AuthLayout
        eyebrow="Almost done"
        title="Choose a new password."
        subtitle="Your reset link is ready. With email delivery configured this arrives in your inbox; here it continues straight through."
      >
        <form onSubmit={reset} noValidate className="space-y-4">
          {errors.form && (
            <p role="alert" className="rounded-[11px] bg-bad-soft px-3.5 py-3 text-[13.5px] text-bad">
              {errors.form}
            </p>
          )}
          <Input label="Reset code" value={token} onChange={(e) => setToken(e.target.value)} hint="Pre-filled from your request." />
          <Input
            label="New password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            autoComplete="new-password"
          />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Saving…' : 'Save new password'}
          </Button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      eyebrow="Password"
      title="Reset your password."
      subtitle="Tell us the email on your account and we'll start the reset."
      footer={
        <Link to="/signin" className="font-[550] text-accent hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={request} noValidate className="space-y-4">
        {errors.form && (
          <p role="alert" className="rounded-[11px] bg-bad-soft px-3.5 py-3 text-[13.5px] text-bad">
            {errors.form}
          </p>
        )}
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          placeholder="you@company.com"
          autoComplete="email"
        />
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Starting…' : 'Continue'}
        </Button>
      </form>
    </AuthLayout>
  )
}
