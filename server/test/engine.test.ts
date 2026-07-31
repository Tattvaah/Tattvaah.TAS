import { describe, expect, it } from 'vitest'
import {
  assessHealth,
  gradeCheck,
  recommend,
  signalGate,
  MIN_SAMPLE_FOR_JUDGEMENT,
} from '../src/modules/engine.js'

const flat = (n: number, observed: number, expected = 0.8) =>
  Array.from({ length: n }, (_, i) => ({
    measuredOn: `2026-${String(i + 1).padStart(2, '0')}-01`,
    observed,
    expected,
  }))

describe('assessHealth', () => {
  it('says it is still learning when there is no history', () => {
    const a = assessHealth({
      signals: [],
      checks: [],
      openFixConstraints: 0,
      recentExits: 0,
      demandsChangedRecently: false,
    })
    expect(a.health).toBe('watch')
    expect(a.likelyCause).toBeNull()
    expect(a.basis.signalCount).toBe(0)
  })

  it('is healthy when results meet expectation', () => {
    const a = assessHealth({
      signals: flat(8, 0.81),
      checks: [],
      openFixConstraints: 0,
      recentExits: 0,
      demandsChangedRecently: false,
    })
    expect(a.health).toBe('healthy')
    expect(a.likelyCause).toBeNull()
  })

  it('is drifting when the shortfall is sustained', () => {
    const a = assessHealth({
      signals: flat(8, 0.6),
      checks: [],
      openFixConstraints: 0,
      recentExits: 0,
      demandsChangedRecently: false,
    })
    expect(a.health).toBe('drifting')
    expect(a.gap).toBeGreaterThan(0.12)
  })

  it('blames conditions when an unresolved obstacle exists', () => {
    const a = assessHealth({
      signals: flat(8, 0.6),
      checks: [],
      openFixConstraints: 2,
      recentExits: 1,
      demandsChangedRecently: false,
    })
    expect(a.likelyCause).toBe('conditions')
  })

  it('blames the reading when the work recently changed', () => {
    const a = assessHealth({
      signals: flat(8, 0.6),
      checks: [],
      openFixConstraints: 0,
      recentExits: 0,
      demandsChangedRecently: true,
    })
    expect(a.likelyCause).toBe('reading')
  })

  it('ignores movement inside the noise floor', () => {
    const a = assessHealth({
      signals: flat(8, 0.79),
      checks: [],
      openFixConstraints: 0,
      recentExits: 0,
      demandsChangedRecently: false,
    })
    expect(a.health).toBe('healthy')
  })

  it('is deterministic — same input, same output', () => {
    const input = {
      signals: flat(8, 0.65),
      checks: [],
      openFixConstraints: 1,
      recentExits: 0,
      demandsChangedRecently: false,
    }
    expect(assessHealth(input)).toEqual(assessHealth(input))
  })
})

describe('gradeCheck', () => {
  it('withholds judgement below the minimum sample', () => {
    const decisions = Array.from({ length: MIN_SAMPLE_FOR_JUDGEMENT - 1 }, () => ({
      predictedStrong: true,
      performedStrong: false,
    }))
    const graded = gradeCheck('c1', 'Q', decisions)
    expect(graded.accuracyPct).toBe(0)
    expect(graded.reliable).toBeNull()
  })

  it('calls a check unreliable once there is enough evidence', () => {
    const decisions = [
      ...Array.from({ length: 4 }, () => ({ predictedStrong: true, performedStrong: false })),
      ...Array.from({ length: 2 }, () => ({ predictedStrong: true, performedStrong: true })),
    ]
    const graded = gradeCheck('c1', 'Q', decisions)
    expect(graded.graded).toBe(6)
    expect(graded.reliable).toBe(false)
  })

  it('ignores outcomes that have not landed yet', () => {
    const graded = gradeCheck('c1', 'Q', [
      { predictedStrong: true, performedStrong: null },
      { predictedStrong: true, performedStrong: true },
    ])
    expect(graded.graded).toBe(1)
    expect(graded.accuracyPct).toBe(100)
  })
})

describe('recommend', () => {
  it('suggests retiring a proven-unreliable check, with its numbers', () => {
    const assessment = assessHealth({
      signals: flat(8, 0.6),
      checks: [],
      openFixConstraints: 0,
      recentExits: 0,
      demandsChangedRecently: false,
    })
    const out = recommend({
      assessment,
      checks: [
        { checkId: 'c1', question: 'System design', graded: 9, correct: 4, accuracyPct: 44, reliable: false },
      ],
      fixConstraints: [],
      recentExits: 0,
    })
    const retire = out.find((r) => r.key.startsWith('retire-check'))
    expect(retire).toBeDefined()
    expect(retire!.rationale).toContain('44%')
    expect(retire!.basis).toMatchObject({ accuracyPct: 44, graded: 9 })
  })

  it('does not suggest retiring a check that has not been judged', () => {
    const assessment = assessHealth({
      signals: flat(8, 0.6),
      checks: [],
      openFixConstraints: 0,
      recentExits: 0,
      demandsChangedRecently: false,
    })
    const out = recommend({
      assessment,
      checks: [
        { checkId: 'c1', question: 'New check', graded: 2, correct: 1, accuracyPct: 50, reliable: null },
      ],
      fixConstraints: [],
      recentExits: 0,
    })
    expect(out.some((r) => r.key.startsWith('retire-check'))).toBe(false)
  })
})

describe('signalGate', () => {
  it('passes a well-evidenced, consequential change', () => {
    expect(
      signalGate({ independentSources: 3, affectsOutcome: true, magnitude: 0.2, isEvidenced: true }),
    ).toEqual({ passed: true, failures: [] })
  })

  it('refuses a single opinion', () => {
    const r = signalGate({
      independentSources: 1,
      affectsOutcome: true,
      magnitude: 0.2,
      isEvidenced: true,
    })
    expect(r.passed).toBe(false)
    expect(r.failures[0]!.code).toBe('insufficient_sources')
  })

  it('refuses movement inside normal variation', () => {
    const r = signalGate({
      independentSources: 5,
      affectsOutcome: true,
      magnitude: 0.01,
      isEvidenced: true,
    })
    expect(r.passed).toBe(false)
    expect(r.failures.some((f) => f.code === 'below_threshold')).toBe(true)
  })

  it('reports every reason, not just the first', () => {
    const r = signalGate({
      independentSources: 0,
      affectsOutcome: false,
      magnitude: 0,
      isEvidenced: false,
    })
    expect(r.failures).toHaveLength(4)
  })
})
