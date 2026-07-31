import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/PageHeader'
import { Pill } from '@/components/ui/Pill'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { TrendChart } from '@/components/ui/TrendChart'
import { Dialog } from '@/components/ui/Dialog'
import { RowList } from '@/components/RowList'
import { BackLink } from '@/components/ui/BackLink'
import { StatusLabel } from '@/components/ui/StatusLabel'
import { useStore } from '@/store/useStore'
import { services } from '@/services/api'
import { useToast } from '@/contexts/ToastContext'
import { byNewest, timeAgo } from '@/lib/format'
import { NotFoundPage } from './NotFoundPage'

export function HiringPage() {
  const { roleId } = useParams()
  const role = useStore((d) => d.roles.find((r) => r.id === roleId))
  const decisions = useStore((d) => d.decisions.filter((x) => x.roleId === roleId).sort(byNewest('decidedISO')))
  const [retireId, setRetireId] = useState<string | null>(null)
  const toast = useToast()

  if (!role) return <NotFoundPage />

  const reliable = role.checks.filter((c) => c.trust === 'trusted').length
  const unreliable = role.checks.filter((c) => c.trust === 'slipping')
  const target = role.checks.find((c) => c.id === retireId)

  const answer =
    unreliable.length === 0
      ? 'You can trust your hiring.'
      : `${reliable} of ${role.checks.length} checks are still reliable.`

  const graded = decisions.filter((d) => d.performedStrong !== null)
  const correct = graded.filter((d) => d.predictedStrong === d.performedStrong).length

  return (
    <div>
      <BackLink to={`/roles/${role.id}`} label={role.name} />
      <PageHeader
        eyebrow="Hiring"
        answer={answer}
        support="Every hiring decision is a prediction about how someone will perform. We compare each one with what actually happened, so you know which parts of your process to rely on."
      />

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <span className="font-mono text-[34px] font-medium leading-none tracking-tight text-warn">
          {role.hiringAccuracy}%
        </span>
        <span className="pb-1 text-[14px] text-faint">of our predictions held true</span>
        <span className="ml-auto pb-1">
          <Pill health={role.hiringAccuracy >= 85 ? 'healthy' : 'watch'} emphasis>
            {role.hiringAccuracy >= 85 ? 'Reliable' : 'Reduced'}
          </Pill>
        </span>
      </div>

      {role.hiringActual.length > 0 && (
        <>
          <TrendChart
            series={role.hiringActual}
            prediction={role.hiringPredicted}
            color="var(--warn)"
            height={96}
            className="my-4"
            ariaLabel="Hiring accuracy: what we expected against what happened"
          />
          <p className="mb-8 text-xs text-faint">
            Solid line = what we expected · dashed = what happened. The gap is what we learn from.
          </p>
        </>
      )}

      <RowList
        title="Your hiring checks"
        empty="No checks defined yet."
        rows={role.checks.map((h) => ({
          key: h.id,
          dot: h.trust === 'trusted' ? 'ok' : 'warn',
          title: h.question,
          note: `${h.note} · ${h.accuracy}% match across ${h.sampleSize} hires`,
          right:
            h.trust === 'slipping' ? (
              <Button variant="ghost" className="h-[34px] px-3 text-[13px]" onClick={() => setRetireId(h.id)}>
                Retire
              </Button>
            ) : (
              <Badge tone="ok">Reliable</Badge>
            ),
        }))}
      />

      <div className="mt-9">
        <RowList
          title={`Recent decisions — ${correct} of ${graded.length} turned out as expected`}
          empty="No hiring decisions recorded yet."
          rows={decisions.map((d) => ({
            key: d.id,
            dot:
              d.performedStrong === null
                ? 'none'
                : d.predictedStrong === d.performedStrong
                  ? 'ok'
                  : 'warn',
            title: `${d.candidate} — ${d.decision === 'hired' ? 'Hired' : 'Declined'}`,
            note: `${d.note} · ${timeAgo(d.decidedISO)}`,
            right: (
              <StatusLabel
                tone={
                  d.performedStrong === null
                    ? 'neutral'
                    : d.predictedStrong === d.performedStrong
                      ? 'ok'
                      : 'warn'
                }
              >
                {d.performedStrong === null
                  ? 'too early'
                  : d.predictedStrong === d.performedStrong
                    ? 'as expected'
                    : 'missed'}
              </StatusLabel>
            ),
          }))}
        />
      </div>

      <Dialog
        open={target != null}
        onClose={() => setRetireId(null)}
        title="Retire this check?"
        description={
          target
            ? `“${target.question}” has matched real performance ${target.accuracy}% of the time across ${target.sampleSize} hires. Retiring it removes it from your hiring process and records the change.`
            : ''
        }
        footer={
          <>
            <Button
              className="flex-1"
              onClick={() => {
                if (roleId && retireId) services.retireCheck(roleId, retireId)
                setRetireId(null)
                toast.show('Check retired — recorded in the role history')
              }}
            >
              Retire it
            </Button>
            <Button variant="ghost" className="flex-1" onClick={() => setRetireId(null)}>
              Keep it
            </Button>
          </>
        }
      />
    </div>
  )
}
