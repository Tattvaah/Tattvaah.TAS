import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/layout/PageHeader'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/store/useStore'
import { services } from '@/services/api'
import { useToast } from '@/contexts/ToastContext'
import { useAuth } from '@/auth/AuthContext'

export function NewRolePage() {
  const org = useStore((d) => d.org)
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [name, setName] = useState('')
  const [unitId, setUnitId] = useState(org.units[0]?.id ?? '')
  const [owner, setOwner] = useState(user?.name ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (name.trim().length < 3) next.name = 'Give the role a clear name.'
    if (owner.trim().length < 2) next.owner = 'Who will own this role?'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    const id = services.addRole({ name: name.trim(), unitId, owner: owner.trim() })
    toast.show(`${name.trim()} added — we will start watching it`)
    navigate(`/roles/${id}`)
  }

  return (
    <div>
      <PageHeader
        eyebrow="Getting started"
        answer="Add a role."
        support="Pick one role that repeats, and hurts when it's wrong. We'll start learning what the work actually needs."
      />

      <form onSubmit={submit} noValidate className="mt-7 max-w-[420px] space-y-4">
        <Input
          label="Role name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          placeholder="Senior GenAI Engineer"
        />
        <Select
          label="Part of the business"
          value={unitId}
          onChange={(e) => setUnitId(e.target.value)}
          options={org.units.map((u) => ({ value: u.id, label: u.name }))}
        />
        <Input
          label="Who owns it"
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
          error={errors.owner}
          hint="Usually the manager closest to the work."
        />
        <div className="flex gap-2.5 pt-1">
          <Button type="submit">Add role</Button>
          <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  )
}
