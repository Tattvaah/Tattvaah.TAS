import { useEffect, useState } from 'react'
import { Check, ChevronRight, Link2, ShieldCheck, X } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { useUpdateSheet } from '@/contexts/UpdateSheetContext'
import { useToast } from '@/contexts/ToastContext'
import { services } from '@/services/api'
import { useAuth } from '@/auth/AuthContext'

const CHECKS = [
  ['It’s backed by more than one observation', 'Otherwise it stays a note, not a change'],
  ['It affects what this role produces', 'Small things are recorded but not acted on'],
  ['It’s bigger than normal week-to-week noise', 'We only act on real movement'],
  ['It came from an independent source', 'Not one person’s impression'],
]

const OPTIONS = [
  ['Fix the working conditions', 'Addresses the likely cause rather than the symptom'],
  ['Revisit what the business needs', 'If the work itself has moved on'],
  ['Change how we hire for this role', 'If the checks are selecting the wrong strengths'],
]

const FOLLOW_UPS = [2, 6, 12]

export function UpdateSheet() {
  const { isOpen, target, close } = useUpdateSheet()
  const toast = useToast()
  const { user } = useAuth()
  const [step, setStep] = useState(0)
  const [checked, setChecked] = useState([true, true, true, true])
  const [option, setOption] = useState(0)
  const [followUp, setFollowUp] = useState(1)

  useEffect(() => {
    if (isOpen) {
      setStep(0)
      setChecked([true, true, true, true])
      setOption(0)
      setFollowUp(1)
    }
  }, [isOpen])

  if (!target) return null

  const passes = checked.filter(Boolean).length
  const canAct = passes >= 3
  const steps = ['What happened', 'Is it worth acting on', 'What it affects', 'Decide', 'Follow up']
  const last = step === steps.length - 1

  function finish() {
    if (!target) return
    services.recordChange({
      roleId: target.roleId,
      title: OPTIONS[option][0],
      detail: `Prompted by: ${target.title}.`,
      triggerId: target.triggerId,
      followUpWeeks: FOLLOW_UPS[followUp],
      actor: user?.name ?? 'Unknown',
    })
    close()
    toast.show(`Recorded — we'll check the outcome in ${FOLLOW_UPS[followUp]} weeks`)
  }

  return (
    <Sheet open={isOpen} onClose={close} label="Make a change">
      <div className="mx-auto mt-3 h-1 w-9 rounded-full bg-line-strong" />
      <div className="flex items-center gap-3 px-5 pb-3.5 pt-1.5">
        <h2 className="flex-1 text-sm font-semibold">Make a change</h2>
        <button
          onClick={close}
          aria-label="Close"
          className="grid h-[34px] w-[34px] place-items-center rounded-[10px] text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex gap-1.5 px-5 pb-1.5 pt-2">
        {steps.map((_, i) => (
          <span
            key={i}
            className={cn('h-[3px] flex-1 rounded-full', i < step ? 'bg-ok' : i === step ? 'bg-pine' : 'bg-line')}
          />
        ))}
      </div>

      <div className="overflow-y-auto px-5 pb-4 pt-3.5">
        <div className="font-mono text-[11px] uppercase tracking-wider text-faint">
          Step {step + 1} · {steps[step]}
        </div>

        {step === 0 && (
          <>
            <div className="mb-1.5 mt-2 text-[21px] font-semibold tracking-tight">{target.title}</div>
            <p className="mb-4 text-[14.5px] leading-relaxed text-muted">
              Everything is recorded — including changes you decide not to make.
            </p>
            <div className="flex items-center gap-3 py-3.5 text-[14px]">
              <Link2 className="h-4 w-4 flex-none text-faint" />
              This affects the role and how you hire for it.
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="mb-1.5 mt-2 text-[21px] font-semibold tracking-tight">Is this worth acting on?</div>
            <p className="mb-4 text-[14.5px] leading-relaxed text-muted">
              Untick anything that isn&apos;t true. Three or more keeps it moving.
            </p>
            {CHECKS.map(([label, why], i) => (
              <button
                key={label}
                onClick={() => setChecked((c) => c.map((v, j) => (i === j ? !v : v)))}
                className="flex w-full items-center gap-3 border-t border-line py-3.5 text-left first:border-t-0"
              >
                <span
                  className={cn(
                    'grid h-[22px] w-[22px] flex-none place-items-center rounded-md',
                    checked[i] ? 'bg-ok text-white' : 'bg-surface-2 text-transparent',
                  )}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                </span>
                <span className="text-[14px]">
                  {label}
                  <span className="mt-0.5 block text-[12px] text-faint">{why}</span>
                </span>
              </button>
            ))}
            {!canAct && (
              <p className="mt-4 rounded-[11px] bg-warn-soft px-3.5 py-3 text-[13px] text-warn">
                With fewer than three, this stays a note on the role instead of a change.
              </p>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <div className="mb-1.5 mt-2 text-[21px] font-semibold tracking-tight">What this affects</div>
            <p className="mb-4 text-[14.5px] leading-relaxed text-muted">
              Nothing changes quietly — here is everything this touches.
            </p>
            {['What the business needs from this role', 'What’s getting in the way', 'How you hire for it'].map((x) => (
              <div key={x} className="flex items-center gap-3 border-t border-line py-3.5 text-[14px] first:border-t-0">
                <Link2 className="h-4 w-4 flex-none text-faint" />
                {x}
              </div>
            ))}
          </>
        )}

        {step === 3 && (
          <>
            <div className="mb-1.5 mt-2 text-[21px] font-semibold tracking-tight">What should we do?</div>
            <p className="mb-4 text-[14.5px] leading-relaxed text-muted">
              Because this matters, someone other than you confirms it.
            </p>
            {OPTIONS.map(([t, s], i) => (
              <button
                key={t}
                onClick={() => setOption(i)}
                className={cn(
                  'mb-2.5 block w-full rounded-xl bg-surface-2 p-4 text-left transition-shadow',
                  option === i && 'shadow-[inset_0_0_0_1.5px_var(--pine)]',
                )}
              >
                <div className="text-[14.5px] font-[550]">{t}</div>
                <div className="mt-1 text-[13px] leading-snug text-faint">{s}</div>
              </button>
            ))}
            <div className="mt-1.5 flex gap-2.5 rounded-xl bg-surface-2 p-3.5 text-[13px] leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-accent" />
              You raised this, so it goes to another owner to confirm. Whoever spots something doesn&apos;t
              approve it alone.
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div className="mb-1.5 mt-2 text-[21px] font-semibold tracking-tight">When will we know it worked?</div>
            <p className="mb-4 text-[14.5px] leading-relaxed text-muted">
              Every change gets a follow-up date. A change never checked is just a guess.
            </p>
            <div className="flex flex-wrap gap-2">
              {FOLLOW_UPS.map((w, i) => (
                <button
                  key={w}
                  onClick={() => setFollowUp(i)}
                  className={cn(
                    'rounded-[11px] bg-surface-2 px-3.5 py-2.5 font-mono text-xs text-muted transition',
                    followUp === i && 'text-accent shadow-[inset_0_0_0_1.5px_var(--pine)]',
                  )}
                >
                  {w} weeks
                </button>
              ))}
            </div>
            <p className="mt-3.5 text-[13px] leading-relaxed text-faint">
              We&apos;ll bring this back in {FOLLOW_UPS[followUp]} weeks and compare what happened with what you
              expected.
            </p>
          </>
        )}
      </div>

      <div className="flex gap-2.5 border-t border-line px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3.5">
        {step > 0 && (
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} className="flex-none">
            Back
          </Button>
        )}
        <Button onClick={() => (last ? finish() : setStep((s) => s + 1))} className="flex-1">
          {last ? 'Record change' : 'Continue'}
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </Sheet>
  )
}
