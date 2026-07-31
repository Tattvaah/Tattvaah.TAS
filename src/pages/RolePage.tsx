import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight, FileText, ThumbsDown, ThumbsUp } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Pill } from '@/components/ui/Pill'
import { Chip } from '@/components/ui/Chip'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { TrendChart } from '@/components/ui/TrendChart'
import { Segmented } from '@/components/ui/Segmented'
import { Dialog } from '@/components/ui/Dialog'
import { RowList } from '@/components/RowList'
import { StatusLabel } from '@/components/ui/StatusLabel'
import { useStore } from '@/store/useStore'
import { services } from '@/services/api'
import { useToast } from '@/contexts/ToastContext'
import { byNewest, timeAgo } from '@/lib/format'
import { NotFoundPage } from './NotFoundPage'
import type { ConstraintStatus } from '@/types'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'needs', label: 'What the business needs' },
  { value: 'way', label: "What's in the way" },
  { value: 'hiring', label: 'Hiring' },
  { value: 'history', label: 'History' },
]

const statusLabel: Record<ConstraintStatus, string> = {
  fix: 'Fix proposed',
  watching: 'Watching',
  kept: 'Working well',
}

export function RolePage() {
  const { roleId } = useParams()
  const role = useStore((d) => d.roles.find((r) => r.id === roleId))
  const insights = useStore((d) => d.insights.filter((i) => i.roleId === roleId))
  const recommendations = useStore((d) => d.recommendations.filter((r) => r.roleId === roleId))
  const approvals = useStore((d) => d.approvals.filter((a) => a.roleId === roleId))
  const timeline = useStore((d) => d.timeline.filter((t) => t.roleId === roleId).sort(byNewest('whenISO')))
  const evidence = useStore((d) => d.evidence.filter((e) => e.roleId === roleId).sort(byNewest('whenISO')))
  const documents = useStore((d) => d.documents.filter((x) => x.roleId === roleId).sort(byNewest('addedISO')))
  const reviews = useStore((d) => d.reviews.filter((r) => r.roleId === roleId).sort(byNewest('whenISO')))
  const [tab, setTab] = useState('overview')
  const [approvalId, setApprovalId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const toast = useToast()

  if (!role) return <NotFoundPage />

  const label = role.health === 'drifting' ? 'Drifting' : role.health === 'watch' ? 'Watch' : 'Healthy'
  const answer =
    role.health === 'drifting'
      ? 'This role is drifting.'
      : role.health === 'watch'
        ? 'This role is holding steady.'
        : 'This role is healthy.'
  const pendingApproval = approvals.find((a) => a.id === approvalId)

  return (
    <div>
      <PageHeader eyebrow={role.name} answer={answer} support={role.reason} />

      <div className="my-[22px]">
        <Segmented options={TABS} value={tab} onChange={setTab} ariaLabel="Role sections" />
      </div>

      {tab === 'overview' && (
        <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview" className="space-y-8">
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <Pill health={role.health} emphasis>
                {label}
              </Pill>
              <span className="font-mono text-[11px] text-faint">
                checked {timeAgo(role.lastCheckedISO)} · {role.seats} people · {role.openings} open
              </span>
            </div>
            {role.trend.length > 0 && (
              <TrendChart
                series={role.trend}
                health={role.health}
                height={46}
                className="mb-4"
                ariaLabel="Performance trend"
              />
            )}
            <Link to={`/roles/${role.id}/trend`}>
              <Button>
                See the full picture <ChevronRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          {role.demands.length === 0 && (
            <section className="rounded-[16px] bg-surface-2 p-5">
              <h2 className="text-[15px] font-[550]">We&apos;re still learning this role</h2>
              <p className="mt-2 max-w-[54ch] text-[14px] leading-relaxed text-muted">
                Health, hiring confidence and suggestions appear once we have seen a few weeks of
                how the work actually happens. Nothing is needed from you in the meantime.
              </p>
            </section>
          )}

          {insights.length > 0 && (
            <section>
              <h2 className="mb-3 text-[13px] font-semibold text-muted">What we think is happening</h2>
              <div className="space-y-3">
                {insights.map((i) => (
                  <div key={i.id} className="rounded-[14px] bg-surface p-4 shadow-sm2">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-[14.5px] font-[550]">{i.title}</h3>
                      <Chip confidence={i.confidence} />
                    </div>
                    <p className="mt-2 text-[14px] leading-relaxed text-muted">{i.body}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {recommendations.filter((r) => r.status === 'open').length > 0 && (
            <section>
              <h2 className="mb-3 text-[13px] font-semibold text-muted">What we suggest</h2>
              <div className="space-y-3">
                {recommendations
                  .filter((r) => r.status === 'open')
                  .map((r) => (
                    <div key={r.id} className="rounded-[14px] bg-surface p-4 shadow-sm2">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-[14.5px] font-[550]">{r.title}</h3>
                        <Badge tone={r.impact === 'high' ? 'warn' : 'neutral'}>{r.impact} impact</Badge>
                      </div>
                      <p className="mt-2 text-[14px] leading-relaxed text-muted">{r.rationale}</p>
                      <div className="mt-3.5 flex gap-2">
                        <Button
                          className="h-[36px] px-3.5 text-[13px]"
                          onClick={() => {
                            services.setRecommendationStatus(r.id, 'accepted')
                            toast.show('Accepted — added to this role’s history')
                          }}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" /> Accept
                        </Button>
                        <Button
                          variant="ghost"
                          className="h-[36px] px-3.5 text-[13px]"
                          onClick={() => {
                            services.setRecommendationStatus(r.id, 'dismissed')
                            toast.show('Dismissed — we will not raise it again')
                          }}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" /> Not now
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            </section>
          )}

          <RowList
            title="Approvals"
            empty="No approvals for this role."
            rows={approvals.map((a) => ({
              key: a.id,
              dot: a.status === 'pending' ? 'warn' : a.status === 'approved' ? 'ok' : 'bad',
              title: a.title,
              note:
                a.status === 'pending'
                  ? `${a.requestedBy} → ${a.approver} · requested ${timeAgo(a.requestedISO)}`
                  : `${a.status === 'approved' ? 'Approved' : 'Rejected'} by ${a.approver} · ${timeAgo(a.decidedISO ?? a.requestedISO)}`,
              right:
                a.status === 'pending' ? (
                  <Button
                    variant="ghost"
                    className="h-[34px] px-3 text-[13px]"
                    onClick={() => {
                      setApprovalId(a.id)
                      setNote('')
                    }}
                  >
                    Decide
                  </Button>
                ) : (
                  <span className="font-mono text-[10px] uppercase tracking-wide text-faint">{a.status}</span>
                ),
            }))}
          />

          <RowList
            title="Who owns this role"
            rows={[
              { key: 'owner', title: role.owner, note: 'Role owner', dot: 'none' },
              ...role.stakeholders.map((s, i) => ({
                key: `s${i}`,
                title: s,
                note: 'Stakeholder',
                dot: 'none' as const,
              })),
            ]}
          />
        </div>
      )}

      {tab === 'needs' && (
        <div role="tabpanel" id="panel-needs" aria-labelledby="tab-needs"><RowList
          title="What the business needs from this role"
          empty="We are still learning what this role needs."
          rows={role.demands.map((d) => ({
            key: d.id,
            dot: d.confidence === 'high' ? 'ok' : 'none',
            title: d.text,
            note: `${d.note} · added ${timeAgo(d.addedISO)}`,
            right: <Chip confidence={d.confidence} />,
          }))}
        /></div>
      )}

      {tab === 'way' && (
        <div role="tabpanel" id="panel-way" aria-labelledby="tab-way"><RowList
          title="What's getting in the way"
          empty="Nothing is blocking this role right now."
          rows={role.constraints.map((c) => ({
            key: c.id,
            dot: c.status === 'kept' ? 'ok' : 'warn',
            title: c.text,
            note: `${c.note} · owned by ${c.owner}`,
            right: (
              <StatusLabel tone={c.status === 'kept' ? 'ok' : 'warn'}>
                {statusLabel[c.status]}
              </StatusLabel>
            ),
          }))}
        /></div>
      )}

      {tab === 'hiring' && (
        <div role="tabpanel" id="panel-hiring" aria-labelledby="tab-hiring">
          <RowList
            title="How we check people"
            empty="No hiring checks yet for this role."
            rows={role.checks.map((h) => ({
              key: h.id,
              dot: h.trust === 'trusted' ? 'ok' : 'warn',
              title: h.question,
              note: `${h.note} · ${h.accuracy}% match across ${h.sampleSize} hires`,
              right: (
                <StatusLabel tone={h.trust === 'trusted' ? 'ok' : 'warn'}>
                  {h.trust === 'trusted' ? 'Reliable' : 'Unreliable'}
                </StatusLabel>
              ),
            }))}
          />
          <div className="mt-5">
            <Link to={`/roles/${role.id}/hiring`}>
              <Button variant="ghost">
                Open hiring <ChevronRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div role="tabpanel" id="panel-history" aria-labelledby="tab-history" className="space-y-9">
          <section>
            <h2 className="mb-3 text-[13px] font-semibold text-muted">What happened, and when</h2>
            {timeline.length === 0 && (
              <p className="py-4 text-[14px] text-faint">Nothing has happened yet.</p>
            )}
            <ol className="relative">
              {timeline.map((t) => (
                <li key={t.id} className="relative border-l border-line pb-6 pl-6 last:pb-0">
                  <span className="absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full bg-line-strong" />
                  <div className="font-mono text-[10.5px] uppercase tracking-wider text-faint">
                    {new Date(t.whenISO).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                  </div>
                  <div className="mt-1 text-[14.5px] font-[550]">{t.title}</div>
                  <p className="mt-1 max-w-[58ch] text-[13.5px] leading-relaxed text-muted">{t.detail}</p>
                </li>
              ))}
            </ol>
          </section>

          <RowList
            title="What we based this on"
            empty="No supporting information recorded yet."
            rows={evidence.map((e) => ({
              key: e.id,
              dot: e.outcomeConfirmed ? 'ok' : 'none',
              title: e.summary,
              note: `${e.source} · ${timeAgo(e.whenISO)}${e.outcomeConfirmed ? ' · confirmed by what happened next' : ''}`,
              right: <Chip confidence={e.confidence} />,
            }))}
          />

          <RowList
            title="Reviews"
            empty="No reviews yet."
            rows={reviews.map((r) => ({
              key: r.id,
              dot: 'none',
              title: r.outcome,
              note: `${r.note} — ${r.reviewer}, ${timeAgo(r.whenISO)}`,
            }))}
          />

          <RowList
            title="Documents"
            empty="No documents attached."
            rows={documents.map((d) => ({
              key: d.id,
              dot: 'none',
              title: d.name,
              note: `${d.summary} · ${d.addedBy}, ${timeAgo(d.addedISO)}`,
              right: <FileText className="h-4 w-4 text-faint" />,
            }))}
          />
        </div>
      )}

      <Dialog
        open={pendingApproval != null}
        onClose={() => setApprovalId(null)}
        title={pendingApproval?.title ?? ''}
        description={`Requested by ${pendingApproval?.requestedBy}. Your decision is recorded in this role's history.`}
        footer={
          <>
            <Button
              className="flex-1"
              onClick={() => {
                if (approvalId) services.decideApproval(approvalId, 'approved', note)
                setApprovalId(null)
                toast.show('Approved — recorded in the role history')
              }}
            >
              Approve
            </Button>
            <Button
              variant="ghost"
              className="flex-1"
              onClick={() => {
                if (approvalId) services.decideApproval(approvalId, 'rejected', note)
                setApprovalId(null)
                toast.show('Rejected — recorded in the role history')
              }}
            >
              Reject
            </Button>
          </>
        }
      >
        <label className="mb-1.5 block text-[13px] font-[550]">Add a note (optional)</label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder="Why you decided this way"
          className="w-full rounded-[11px] bg-surface-2 p-3 text-[14px] shadow-[inset_0_0_0_1px_var(--line-strong)] placeholder:text-faint focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--pine)]"
        />
      </Dialog>
    </div>
  )
}
