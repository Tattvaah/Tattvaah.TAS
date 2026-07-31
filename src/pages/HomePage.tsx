import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Pill } from '@/components/ui/Pill'
import { Button } from '@/components/ui/Button'
import { TrendChart } from '@/components/ui/TrendChart'
import { SearchInput } from '@/components/ui/SearchInput'
import { Segmented } from '@/components/ui/Segmented'
import { EmptyState } from '@/components/ui/EmptyState'
import { FirstRunCard } from '@/components/FirstRunCard'
import { useStore } from '@/store/useStore'
import { useAuth } from '@/auth/AuthContext'
import type { Health, Role } from '@/types'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'attention', label: 'Needs attention' },
  { value: 'healthy', label: 'Healthy' },
]

const rank: Record<Health, number> = { drifting: 0, watch: 1, healthy: 2 }

export function HomePage() {
  const roles = useStore((d) => d.roles)
  const triggers = useStore((d) => d.triggers.filter((t) => t.status === 'open'))
  const { user } = useAuth()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...roles]
      .filter((r) => (q ? r.name.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q) : true))
      .filter((r) =>
        filter === 'attention' ? r.health !== 'healthy' : filter === 'healthy' ? r.health === 'healthy' : true,
      )
      .sort((a, b) => rank[a.health] - rank[b.health])
  }, [roles, query, filter])

  const needsAttention = roles.filter((r) => r.health !== 'healthy')
  const primary = visible.find((r) => r.health === 'drifting') ?? visible[0]
  const others = visible.filter((r) => r.id !== primary?.id)

  const greeting = user ? user.name.split(' ')[0] : ''
  const answer =
    needsAttention.length === 0
      ? 'Everything is steady.'
      : needsAttention.length === 1
        ? 'One role needs you.'
        : `${needsAttention.length} roles need you.`

  const drifting = roles.find((r) => r.health === 'drifting')

  return (
    <div>
      <PageHeader
        eyebrow={greeting ? `Good to see you, ${greeting}` : 'Today'}
        answer={answer}
        support={
          drifting
            ? `Your ${drifting.name} role is drifting because working conditions changed. Your other roles are steady.`
            : 'Nothing needs your attention today. We are still watching in the background.'
        }
      />

      <FirstRunCard />

      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="sm:max-w-[280px]">
          <SearchInput value={query} onChange={setQuery} placeholder="Search roles" label="Search roles" />
        </div>
        <Segmented options={FILTERS} value={filter} onChange={setFilter} ariaLabel="Filter roles" />
        {triggers.length > 0 && (
          <Link to="/inbox" className="text-[13px] font-[550] text-accent hover:underline sm:ml-auto">
            {triggers.length} waiting for you
          </Link>
        )}
      </div>

      {visible.length === 0 && (
        <div className="mt-8">
          <EmptyState
            title={query ? 'No roles match that search' : 'No roles yet'}
            description={
              query ? 'Try a different word, or clear the search.' : 'Add the first role you want to keep aligned.'
            }
            action={
              query ? (
                <Button variant="ghost" onClick={() => setQuery('')}>
                  Clear search
                </Button>
              ) : (
                <Link to="/roles/new">
                  <Button>Add a role</Button>
                </Link>
              )
            }
          />
        </div>
      )}

      {primary && (
        <div className="mt-6">
          <PrimaryRoleCard role={primary} />
          <div className="mt-3.5 flex flex-col">
            {others.map((r) => (
              <QuietRoleRow key={r.id} role={r} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function PrimaryRoleCard({ role }: { role: Role }) {
  const label = role.health === 'drifting' ? 'Drifting' : role.health === 'watch' ? 'Watch' : 'Healthy'
  const edge = role.health === 'drifting' ? 'bg-bad' : role.health === 'watch' ? 'bg-warn' : 'bg-ok'
  return (
    <article className="relative overflow-hidden rounded-[20px] bg-surface p-[22px] shadow-card">
      <span className={`absolute inset-y-0 left-0 w-[3px] rounded-r-sm ${edge}`} />
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[18px] font-semibold tracking-tight">{role.name}</h2>
        <Pill health={role.health} emphasis>
          {label}
        </Pill>
      </div>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{role.summary}</p>
      {role.trend.length > 0 && (
        <TrendChart
          series={role.trend}
          health={role.health}
          height={44}
          className="my-4"
          ariaLabel={`Performance trend for ${role.name}: ${label}`}
        />
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to={`/roles/${role.id}/trend`}>
          <Button>
            See what changed <ChevronRight className="h-4 w-4" />
          </Button>
        </Link>
        <Link to={`/roles/${role.id}`}>
          <Button variant="ghost">Open role</Button>
        </Link>
      </div>
    </article>
  )
}

function QuietRoleRow({ role }: { role: Role }) {
  const label = role.health === 'watch' ? 'Watch' : role.health === 'drifting' ? 'Drifting' : 'Healthy'
  return (
    <Link
      to={`/roles/${role.id}`}
      className="flex items-center gap-3.5 border-t border-line -mx-2 rounded-lg px-2 py-4 transition-colors hover:bg-surface-2"
    >
      <span
        className={role.health === 'healthy' ? 'min-w-0 flex-1 font-medium text-muted' : 'min-w-0 flex-1 font-[550]'}
        style={{ fontSize: '15.5px', letterSpacing: '-0.01em' }}
      >
        {role.name}
      </span>
      <span className="hidden flex-[2] text-[13.5px] leading-snug text-faint sm:block">{role.summary}</span>
      <Pill health={role.health}>{label}</Pill>
      <ChevronRight className="h-[17px] w-[17px] text-faint opacity-70" />
    </Link>
  )
}
