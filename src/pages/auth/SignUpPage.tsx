import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/auth/AuthContext'

export function SignUpPage() {
  const { signUp, user, ready } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  if (ready && user) return <Navigate to="/" replace />

  function set(key: keyof typeof form) {
    return (e: ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (form.name.trim().length < 2) next.name = 'Enter your full name.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (form.password.length < 8) next.password = 'Use at least 8 characters.'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    setBusy(true)
    try {
      await signUp(form)
      navigate('/', { replace: true })
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'We could not create your account.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="Get started"
      title="Create your account."
      subtitle="You'll start with one role and add more as you go."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/signin" className="font-[550] text-accent hover:underline">
            Sign in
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
        <Input label="Full name" value={form.name} onChange={set('name')} error={errors.name} placeholder="Arjun Menon" autoComplete="name" />
        <Input label="Work email" type="email" value={form.email} onChange={set('email')} error={errors.email} placeholder="you@company.com" autoComplete="email" />
        <Input
          label="Password"
          type="password"
          value={form.password}
          onChange={set('password')}
          error={errors.password}
          hint="At least 8 characters."
          autoComplete="new-password"
        />
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
