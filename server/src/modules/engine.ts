/**
 * The TAS engine.
 *
 * Pure functions, deliberately: given the same inputs it always produces the
 * same health, the same cause and the same recommendations, and each result
 * carries the numbers it was derived from. Nothing here guesses, and nothing
 * here calls a model — so every conclusion the product shows can be explained
 * and reproduced months later.
 */

export type Health = 'healthy' | 'watch' | 'drifting'
export type Cause = 'person' | 'conditions' | 'reading'

export interface SignalPoint {
  measuredOn: string
  observed: number
  expected: number
}

export interface CheckAccuracy {
  checkId: string
  question: string
  graded: number
  correct: number
  accuracyPct: number | null
  reliable: boolean | null
}

export interface HealthAssessment {
  health: Health
  /** Mean shortfall against expectation over the recent window, 0..1. */
  gap: number
  /** Positive means the gap is widening. */
  trendPerPeriod: number
  likelyCause: Cause | null
  summary: string
  reason: string
  basis: Record<string, number | string | null>
}

/** Below this, movement is treated as noise rather than signal. */
export const NOISE_FLOOR = 0.03
const WATCH_GAP = 0.06
const DRIFT_GAP = 0.12
const RECENT_WINDOW = 6
/** A check needs this many graded outcomes before it can be called unreliable. */
export const MIN_SAMPLE_FOR_JUDGEMENT = 5
const RELIABLE_ACCURACY = 70

function mean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((a, b) => a + b, 0) / values.length
}

/** Least-squares slope; how fast the gap is opening per period. */
function slope(values: number[]): number {
  const n = values.length
  if (n < 2) return 0
  const xMean = (n - 1) / 2
  const yMean = mean(values)
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * ((values[i] ?? 0) - yMean)
    den += (i - xMean) ** 2
  }
  return den === 0 ? 0 : num / den
}

export function assessHealth(input: {
  signals: SignalPoint[]
  checks: CheckAccuracy[]
  openFixConstraints: number
  recentExits: number
  demandsChangedRecently: boolean
}): HealthAssessment {
  const { signals, checks, openFixConstraints, recentExits, demandsChangedRecently } = input

  if (signals.length === 0) {
    return {
      health: 'watch',
      gap: 0,
      trendPerPeriod: 0,
      likelyCause: null,
      summary: 'Just added — we are still learning what this role needs.',
      reason:
        'There is not enough history yet to say how this role is performing. Health appears once we have seen a few weeks of results.',
      basis: { signalCount: 0 },
    }
  }

  const ordered = [...signals].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn))
  const recent = ordered.slice(-RECENT_WINDOW)
  const gaps = recent.map((s) => Math.max(0, s.expected - s.observed))
  const gap = mean(gaps)
  const trendPerPeriod = slope(gaps)

  let health: Health = 'healthy'
  if (gap >= DRIFT_GAP) health = 'drifting'
  else if (gap >= WATCH_GAP || (gap > NOISE_FLOOR && trendPerPeriod > NOISE_FLOOR / 2)) {
    health = 'watch'
  }

  // Which of the three explanations the evidence favours.
  const unreliable = checks.filter((c) => c.reliable === false).length
  let likelyCause: Cause | null = null
  if (health !== 'healthy') {
    if (openFixConstraints > 0 || recentExits > 0) likelyCause = 'conditions'
    else if (demandsChangedRecently) likelyCause = 'reading'
    else if (unreliable > 0) likelyCause = 'reading'
    else likelyCause = 'person'
  }

  const summary =
    health === 'drifting'
      ? 'Results are slipping below what this role should produce.'
      : health === 'watch'
        ? 'Holding, but worth keeping an eye on.'
        : 'Aligned — the people we pick are performing as expected.'

  const reason =
    health === 'healthy'
      ? 'What the business needs from this role has been stable, and hiring has matched it closely.'
      : likelyCause === 'conditions'
        ? 'The likely cause is a change in working conditions rather than the people in the role.'
        : likelyCause === 'reading'
          ? 'The likely cause is that what we expect from this role has moved on from what the business now needs.'
          : 'The evidence does not point at working conditions or a change in the work, which leaves the fit of the people in the role.'

  return {
    health,
    gap: Number(gap.toFixed(4)),
    trendPerPeriod: Number(trendPerPeriod.toFixed(4)),
    likelyCause,
    summary,
    reason,
    basis: {
      periods: recent.length,
      meanGap: Number(gap.toFixed(4)),
      slope: Number(trendPerPeriod.toFixed(4)),
      openFixConstraints,
      recentExits,
      unreliableChecks: unreliable,
    },
  }
}

export function gradeCheck(
  checkId: string,
  question: string,
  decisions: { predictedStrong: boolean; performedStrong: boolean | null }[],
): CheckAccuracy {
  const graded = decisions.filter((d) => d.performedStrong !== null)
  const correct = graded.filter((d) => d.predictedStrong === d.performedStrong).length
  if (graded.length === 0) {
    return { checkId, question, graded: 0, correct: 0, accuracyPct: null, reliable: null }
  }
  const accuracyPct = Math.round((correct / graded.length) * 100)
  const reliable =
    graded.length < MIN_SAMPLE_FOR_JUDGEMENT ? null : accuracyPct >= RELIABLE_ACCURACY
  return { checkId, question, graded: graded.length, correct, accuracyPct, reliable }
}

export interface EngineRecommendation {
  key: string
  title: string
  rationale: string
  impact: 'high' | 'medium' | 'low'
  basis: Record<string, unknown>
}

/** Derived strictly from the numbers above — never from a model. */
export function recommend(input: {
  assessment: HealthAssessment
  checks: CheckAccuracy[]
  fixConstraints: { id: string; text: string }[]
  recentExits: number
}): EngineRecommendation[] {
  const out: EngineRecommendation[] = []

  for (const check of input.checks) {
    if (check.reliable === false) {
      out.push({
        key: `retire-check:${check.checkId}`,
        title: `Retire the check “${check.question}”`,
        rationale: `It has matched real performance ${check.accuracyPct}% of the time across ${check.graded} hires, which is no better than guessing. Keeping it means selecting for the wrong strengths.`,
        impact: 'high',
        basis: { checkId: check.checkId, accuracyPct: check.accuracyPct, graded: check.graded },
      })
    }
  }

  if (input.assessment.likelyCause === 'conditions') {
    for (const c of input.fixConstraints) {
      out.push({
        key: `fix-constraint:${c.id}`,
        title: `Resolve: ${c.text}`,
        rationale: `Results are below expectation and this is an unresolved obstacle in the role${
          input.recentExits > 0 ? ', in a period that has already cost you people' : ''
        }. Removing it addresses the likely cause rather than the symptom.`,
        impact: input.recentExits > 0 ? 'high' : 'medium',
        basis: {
          constraintId: c.id,
          meanGap: input.assessment.gap,
          recentExits: input.recentExits,
        },
      })
    }
  }

  if (input.assessment.likelyCause === 'reading') {
    out.push({
      key: 'rereview-demands',
      title: 'Review what the business needs from this role',
      rationale:
        'Results are separating from expectation without an obvious obstacle, which usually means the work has moved on from how the role is described.',
      impact: 'medium',
      basis: { meanGap: input.assessment.gap, slope: input.assessment.trendPerPeriod },
    })
  }

  return out
}

/** The four questions a change must pass before the system will apply it. */
export interface SignalGateInput {
  independentSources: number
  affectsOutcome: boolean
  magnitude: number
  isEvidenced: boolean
}

export interface SignalGateResult {
  passed: boolean
  failures: { code: string; message: string }[]
}

export function signalGate(input: SignalGateInput): SignalGateResult {
  const failures: { code: string; message: string }[] = []
  if (!input.isEvidenced) {
    failures.push({
      code: 'not_evidenced',
      message: 'This is not backed by anything we can point at.',
    })
  }
  if (input.independentSources < 3) {
    failures.push({
      code: 'insufficient_sources',
      message:
        'A change needs three independent observations. This has been kept for the next review instead.',
    })
  }
  if (!input.affectsOutcome) {
    failures.push({
      code: 'not_consequential',
      message: 'This does not affect what the role produces.',
    })
  }
  if (input.magnitude < NOISE_FLOOR) {
    failures.push({
      code: 'below_threshold',
      message: 'This is within normal week-to-week variation.',
    })
  }
  return { passed: failures.length === 0, failures }
}
