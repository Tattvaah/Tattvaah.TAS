import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/store/db'
import { services } from '@/services/api'

describe('services', () => {
  beforeEach(() => {
    localStorage.clear()
    db.reset()
  })

  it('retiring a check removes it, records history and raises a notification', () => {
    const before = db.get().roles.find((r) => r.id === 'genai')!
    const slipping = before.checks.find((c) => c.trust === 'slipping')!
    const historyBefore = db.get().timeline.length

    services.retireCheck('genai', slipping.id)

    const after = db.get()
    expect(after.roles.find((r) => r.id === 'genai')!.checks).toHaveLength(before.checks.length - 1)
    expect(after.timeline.length).toBe(historyBefore + 1)
    expect(after.notifications[0].title).toBe('Hiring check retired')
  })

  it('recording a change resolves its trigger and stores the follow-up', () => {
    const trigger = db.get().triggers.find((t) => t.status === 'open')!
    services.recordChange({
      roleId: trigger.roleId,
      title: 'Fix the working conditions',
      detail: 'Prompted by a departure.',
      triggerId: trigger.id,
      followUpWeeks: 6,
      actor: 'Tester',
    })
    const after = db.get()
    expect(after.triggers.find((t) => t.id === trigger.id)!.status).toBe('resolved')
    expect(after.timeline[0].detail).toContain('6 weeks')
  })

  it('deciding an approval stamps a decision date and writes history', () => {
    const pending = db.get().approvals.find((a) => a.status === 'pending')!
    services.decideApproval(pending.id, 'approved', 'Agreed.')
    const after = db.get().approvals.find((a) => a.id === pending.id)!
    expect(after.status).toBe('approved')
    expect(after.decidedISO).toBeTruthy()
    expect(db.get().timeline[0].title).toContain('Approved')
  })

  it('accepting a recommendation is idempotent in effect', () => {
    const rec = db.get().recommendations.find((r) => r.status === 'open')!
    services.setRecommendationStatus(rec.id, 'accepted')
    services.setRecommendationStatus(rec.id, 'accepted')
    expect(db.get().recommendations.find((r) => r.id === rec.id)!.status).toBe('accepted')
  })

  it('marking all notifications read leaves none unread', () => {
    services.markAllNotificationsRead()
    expect(db.get().notifications.every((n) => n.read)).toBe(true)
  })

  it('adds a role that is safe to render before any history exists', () => {
    const id = services.addRole({ name: 'Platform Engineer', unitId: 'bu_pes', owner: 'A Manager' })
    const role = db.get().roles.find((r) => r.id === id)!
    expect(role.trend).toEqual([])
    expect(role.checks).toEqual([])
    expect(db.get().timeline.some((t) => t.roleId === id)).toBe(true)
  })

  it('ignores operations against unknown ids without throwing', () => {
    expect(() => services.retireCheck('nope', 'nope')).not.toThrow()
    expect(() => services.decideApproval('nope', 'approved', '')).not.toThrow()
    expect(() => services.setRecommendationStatus('nope', 'accepted')).not.toThrow()
  })
})
