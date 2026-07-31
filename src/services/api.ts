import { db } from '@/store/db'

/**
 * Application services. Every function performs a real read or mutation against
 * the store, so actions persist across reloads. This module is the single
 * boundary a server implementation replaces.
 */

function nowISO() {
  return new Date().toISOString()
}
function id(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`
}

export const services = {
  markNotificationRead(notificationId: string): void {
    db.update((draft) => {
      const n = draft.notifications.find((x) => x.id === notificationId)
      if (n) n.read = true
      return draft
    })
  },

  markAllNotificationsRead(): void {
    db.update((draft) => {
      draft.notifications.forEach((n) => (n.read = true))
      return draft
    })
  },

  resolveTrigger(triggerId: string, status: 'resolved' | 'deferred'): void {
    db.update((draft) => {
      const t = draft.triggers.find((x) => x.id === triggerId)
      if (t) t.status = status
      return draft
    })
  },

  /** Records a completed change: updates the trigger, timeline and notifications. */
  recordChange(input: {
    roleId: string
    title: string
    detail: string
    triggerId?: string
    followUpWeeks: number
    actor: string
  }): void {
    db.update((draft) => {
      if (input.triggerId) {
        const t = draft.triggers.find((x) => x.id === input.triggerId)
        if (t) t.status = 'resolved'
      }
      draft.timeline.unshift({
        id: id('tl'),
        roleId: input.roleId,
        whenISO: nowISO(),
        kind: 'change',
        title: input.title,
        detail: `${input.detail} Follow-up in ${input.followUpWeeks} weeks.`,
      })
      draft.notifications.unshift({
        id: id('n'),
        title: 'Change recorded',
        body: `${input.title} — we will check the outcome in ${input.followUpWeeks} weeks.`,
        whenISO: nowISO(),
        read: false,
        severity: 'info',
        link: `/roles/${input.roleId}`,
      })
      return draft
    })
  },

  setRecommendationStatus(recId: string, status: 'accepted' | 'dismissed'): void {
    db.update((draft) => {
      const r = draft.recommendations.find((x) => x.id === recId)
      if (!r) return draft
      r.status = status
      draft.timeline.unshift({
        id: id('tl'),
        roleId: r.roleId,
        whenISO: nowISO(),
        kind: 'change',
        title: status === 'accepted' ? `Accepted: ${r.title}` : `Dismissed: ${r.title}`,
        detail: r.rationale,
      })
      return draft
    })
  },

  decideApproval(approvalId: string, status: 'approved' | 'rejected', note: string): void {
    db.update((draft) => {
      const a = draft.approvals.find((x) => x.id === approvalId)
      if (!a) return draft
      a.status = status
      a.decidedISO = nowISO()
      a.note = note
      draft.timeline.unshift({
        id: id('tl'),
        roleId: a.roleId,
        whenISO: nowISO(),
        kind: 'review',
        title: `${status === 'approved' ? 'Approved' : 'Rejected'}: ${a.title}`,
        detail: note || 'No note added.',
      })
      return draft
    })
  },

  retireCheck(roleId: string, checkId: string): void {
    db.update((draft) => {
      const role = draft.roles.find((r) => r.id === roleId)
      if (!role) return draft
      const check = role.checks.find((c) => c.id === checkId)
      if (!check) return draft
      role.checks = role.checks.filter((c) => c.id !== checkId)
      draft.timeline.unshift({
        id: id('tl'),
        roleId,
        whenISO: nowISO(),
        kind: 'change',
        title: `Retired a hiring check: ${check.question}`,
        detail: `It stopped matching real performance (${check.accuracy}% across ${check.sampleSize} hires).`,
      })
      draft.notifications.unshift({
        id: id('n'),
        title: 'Hiring check retired',
        body: `${check.question} is no longer used for ${role.name}.`,
        whenISO: nowISO(),
        read: false,
        severity: 'info',
        link: `/roles/${roleId}/hiring`,
      })
      return draft
    })
  },

  addRole(input: { name: string; unitId: string; owner: string }): string {
    const roleId = id('role')
    db.update((draft) => {
      draft.roles.push({
        id: roleId,
        orgId: draft.org.id,
        unitId: input.unitId,
        name: input.name,
        health: 'watch',
        summary: 'Just added — we are still learning what this role needs.',
        reason:
          'This role was added recently. Once we have gathered enough about how the work actually happens, its health will appear here.',
        owner: input.owner,
        stakeholders: [],
        openings: 0,
        seats: 1,
        lastCheckedISO: nowISO(),
        trend: [],
        trendLabels: [],
        likelyCause: 'reading',
        hiringAccuracy: 0,
        hiringPredicted: [],
        hiringActual: [],
        demands: [],
        constraints: [],
        checks: [],
      })
      draft.timeline.unshift({
        id: id('tl'),
        roleId,
        whenISO: nowISO(),
        kind: 'business',
        title: `${input.name} added`,
        detail: `Owned by ${input.owner}. We will start watching how the work changes.`,
      })
      return draft
    })
    return roleId
  },

  resetDemo(): void {
    db.reset()
  },
}
