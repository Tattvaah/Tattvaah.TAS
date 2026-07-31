import { Link, useParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { BackLink } from '@/components/ui/BackLink'
import { TrendChart } from '@/components/ui/TrendChart'
import { useStore } from '@/store/useStore'
import { cn } from '@/lib/cn'
import { NotFoundPage } from './NotFoundPage'
import type { Role } from '@/types'

const CAUSES: { key: Role['likelyCause']; label: string; note: string }[] = [
  { key: 'person', label: 'The people', note: 'unlikely' },
  { key: 'conditions', label: 'Working conditions', note: 'most likely' },
  { key: 'reading', label: 'What we expect', note: 'possible' },
]

export function TrendPage() {
  const { roleId } = useParams()
  const role = useStore((d) => d.roles.find((r) => r.id === roleId))

  if (!role) return <NotFoundPage />

  const answer =
    role.health === 'drifting'
      ? 'Results are slipping.'
      : role.health === 'watch'
        ? 'Results are holding.'
        : 'Results are steady.'
  const flat = role.trend.length ? new Array(role.trend.length).fill(role.trend[0]) : []

  return (
    <div>
      <BackLink to={`/roles/${role.id}`} label={role.name} />
      <PageHeader eyebrow="Performance" answer={answer} support={role.reason} />

      {role.trend.length > 0 ? (
        <>
          <TrendChart
            series={role.trend}
            prediction={flat}
            health={role.health}
            height={150}
            className="my-6"
            ariaLabel="Performance over the last twelve months compared with expectation"
          />
          <div className="mb-6 flex justify-between font-mono text-[10.5px] text-faint">
            {role.trendLabels.map((l, i) =>
              i % 2 === 0 ? <span key={l}>{l}</span> : <span key={l} className="hidden sm:inline">{l}</span>,
            )}
          </div>
        </>
      ) : (
        <p className="my-8 text-[14px] text-faint">
          Not enough history yet. The first read appears once we have a few weeks of results.
        </p>
      )}

      <h2 className="mb-2 text-[13px] font-semibold text-muted">Where the change is coming from</h2>
      <div className="grid grid-cols-3 gap-2">
        {CAUSES.map((c) => {
          const hit = c.key === role.likelyCause && role.health !== 'healthy'
          return (
            <div
              key={c.key}
              className={cn(
                'rounded-xl px-2.5 py-3.5 text-center',
                hit ? 'bg-bad-soft shadow-[inset_0_0_0_1px_var(--bad-line)]' : 'bg-surface-2',
              )}
            >
              <div className={cn('text-[13px] font-[550]', hit && 'text-bad')}>{c.label}</div>
              <div className="mt-1.5 text-[9.5px] font-medium uppercase tracking-wider text-faint">
                {hit ? 'most likely' : c.note}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-7 flex flex-wrap gap-2">
        <Link to="/inbox">
          <Button>
            Decide what to do <ChevronRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    </div>
  )
}
