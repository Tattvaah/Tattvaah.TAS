import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { query, queryOne, withTransaction } from '@/db/pool.js'
import { badRequest, conflict, declined, notFound } from '@/lib/errors.js'
import { auditIn, audit } from '@/lib/audit.js'
import { tenantOf, atLeast } from '@/middleware/auth.js'
import { replayOrRecord, recordResult } from '@/middleware/idempotency.js'
import {
  addTimeline,
  assertVersion,
  getRole,
  hiringChecks,
  listRoles,
  notify,
  overallAccuracy,
  recomputeRole,
  snapshotVersion,
} from './roles.service.js'
import { MIN_SAMPLE_FOR_JUDGEMENT, signalGate } from './engine.js'

const listQuery = z.object({
  search: z.string().trim().max(120).optional(),
  health: z.enum(['healthy', 'watch', 'drifting']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
})

const roleId = z.object({ roleId: z.string().uuid('That role reference is not valid.') })

export async function roleRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.requireAuth)

  // --- list -----------------------------------------------------------------
  app.get('/', async (req) => {
    const { orgId } = tenantOf(req)
    const q = listQuery.parse(req.query)
    const { items, total } = await listRoles(orgId, q)
    return { roles: items, total, limit: q.limit, offset: q.offset }
  })

  // --- create ---------------------------------------------------------------
  app.post('/', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    if (!atLeast(principal.role, 'manager')) throw badRequest('Only managers can add roles.')

    const body = z
      .object({
        name: z.string().trim().min(3, 'Give the role a clear name.').max(160),
        businessUnitId: z.string().uuid().optional(),
        ownerName: z.string().trim().min(2).max(120),
        openings: z.number().int().min(0).max(999).optional(),
      })
      .parse(req.body)

    const duplicate = await queryOne<{ id: string }>(
      'SELECT id FROM roles WHERE org_id = $1 AND lower(name) = lower($2) AND deleted_at IS NULL',
      [orgId, body.name],
      { orgId },
    )
    if (duplicate) throw conflict('A role with that name already exists.')

    const created = await withTransaction(
      async (client) => {
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO roles (org_id, business_unit_id, name, owner_name, owner_user_id, openings, seats, health, summary, reason)
           VALUES ($1,$2,$3,$4,$5,$6,0,'watch',$7,$8) RETURNING id`,
          [
            orgId,
            body.businessUnitId ?? null,
            body.name,
            body.ownerName,
            principal.userId,
            body.openings ?? 0,
            'Just added — we are still learning what this role needs.',
            'There is not enough history yet to say how this role is performing.',
          ] as never[],
        )
        const id = rows[0]!.id
        await addTimeline(client, orgId, id, {
          kind: 'business',
          title: `${body.name} added`,
          detail: `Owned by ${body.ownerName}. We will start watching how the work changes.`,
          userId: principal.userId,
        })
        await snapshotVersion(client, orgId, id, 'Role created', principal.userId)
        await auditIn(client, {
          orgId,
          actorUserId: principal.userId,
          actorLabel: principal.label,
          action: 'role.created',
          entityType: 'role',
          entityId: id,
          after: body,
          correlationId: req.correlationId,
        })
        return id
      },
      { orgId },
    )

    return reply.status(201).send(await getRole(orgId, created))
  })

  // --- read -----------------------------------------------------------------
  app.get('/:roleId', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    return getRole(orgId, id)
  })

  // --- timeline / evidence / documents / reviews ----------------------------
  app.get('/:roleId/timeline', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }).parse(req.query)
    const rows = await query(
      `SELECT id, kind, title, detail, occurred_at
         FROM timeline_events WHERE role_id = $1 ORDER BY occurred_at DESC LIMIT $2`,
      [id, limit],
      { orgId },
    )
    return { events: rows }
  })

  app.get('/:roleId/evidence', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const rows = await query(
      `SELECT id, source, summary, confidence, outcome_confirmed, observed_at
         FROM evidence WHERE role_id = $1 AND deleted_at IS NULL ORDER BY observed_at DESC`,
      [id],
      { orgId },
    )
    return { evidence: rows }
  })

  app.get('/:roleId/documents', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const rows = await query(
      `SELECT id, name, kind, summary, scan_status, created_at
         FROM role_documents WHERE role_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC`,
      [id],
      { orgId },
    )
    return { documents: rows }
  })

  app.get('/:roleId/reviews', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const rows = await query(
      `SELECT id, reviewer_name, outcome, note, reviewed_at
         FROM role_reviews WHERE role_id = $1 ORDER BY reviewed_at DESC`,
      [id],
      { orgId },
    )
    return { reviews: rows }
  })

  // --- recommendations ------------------------------------------------------
  app.get('/:roleId/recommendations', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const rows = await query(
      `SELECT id, title, rationale, impact, status, origin, basis, created_at
         FROM recommendations WHERE role_id = $1
         ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,
                  CASE impact WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
                  created_at DESC`,
      [id],
      { orgId },
    )
    return { recommendations: rows }
  })

  // --- approvals ------------------------------------------------------------
  app.get('/:roleId/approvals', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const rows = await query(
      `SELECT a.id, a.title, a.detail, a.status, a.note, a.requested_at, a.decided_at,
              ru.name AS requested_by_name, au.name AS approver_name,
              a.requested_by, a.approver_id
         FROM approvals a
         LEFT JOIN users ru ON ru.id = a.requested_by
         LEFT JOIN users au ON au.id = a.approver_id
        WHERE a.role_id = $1
        ORDER BY CASE a.status WHEN 'pending' THEN 0 ELSE 1 END, a.requested_at DESC`,
      [id],
      { orgId },
    )
    return { approvals: rows }
  })

  // --- hiring ---------------------------------------------------------------
  app.get('/:roleId/hiring', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const role = await queryOne<{ name: string }>(
      'SELECT name FROM roles WHERE id = $1 AND deleted_at IS NULL',
      [id],
      { orgId },
    )
    if (!role) throw notFound('That role')

    const checks = await hiringChecks(orgId, id)
    const decisions = await query(
      `SELECT id, candidate_ref, decision, predicted_strong, performed_strong, note, decided_at
         FROM hiring_decisions WHERE role_id = $1 ORDER BY decided_at DESC LIMIT 100`,
      [id],
      { orgId },
    )
    const series = await query<{ measured_on: Date; observed: number; expected: number }>(
      'SELECT measured_on, observed, expected FROM role_signals WHERE role_id = $1 ORDER BY measured_on',
      [id],
      { orgId },
    )

    return {
      roleName: role.name,
      accuracyPct: overallAccuracy(checks),
      checks,
      decisions,
      predicted: series.map((s) => Number(s.expected)),
      actual: series.map((s) => Number(s.observed)),
    }
  })

  /**
   * Retiring a check is refused unless enough outcomes exist to justify it —
   * the product will not let someone remove a check on a hunch.
   */
  app.post('/:roleId/checks/:checkId/retire', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    const params = z
      .object({ roleId: z.string().uuid(), checkId: z.string().uuid() })
      .parse(req.params)
    if (!atLeast(principal.role, 'manager')) throw badRequest('Only managers can change hiring checks.')

    const { replayed, key } = await replayOrRecord(req, reply)
    if (replayed) return reply

    const body = z.object({ reason: z.string().trim().max(500).optional() }).parse(req.body ?? {})

    const result = await withTransaction(
      async (client) => {
        await assertVersion(client, params.roleId, undefined)

        const checks = await hiringChecks(orgId, params.roleId)
        const target = checks.find((c) => c.checkId === params.checkId)
        if (!target) throw notFound('That hiring check')

        if (target.graded < MIN_SAMPLE_FOR_JUDGEMENT) {
          // Recorded, so the attempt and the reason are both visible.
          await client.query(
            `INSERT INTO declined_changes (org_id, role_id, attempt, rule_code, rule_text, actor_id, actor_label)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [
              orgId,
              params.roleId,
              `Retire the check "${target.question}"`,
              'insufficient_outcomes',
              `A check can only be retired once at least ${MIN_SAMPLE_FOR_JUDGEMENT} hires have a recorded outcome. This one has ${target.graded}.`,
              principal.userId,
              principal.label,
            ] as never[],
          )
          throw declined(
            `This check has only ${target.graded} graded outcomes. It needs at least ${MIN_SAMPLE_FOR_JUDGEMENT} before we can say it is unreliable.`,
            'insufficient_outcomes',
          )
        }

        await snapshotVersion(client, orgId, params.roleId, 'Hiring check retired', principal.userId)
        await client.query(
          `UPDATE hiring_checks SET retired_at = now(), retired_by = $2, retire_reason = $3
            WHERE id = $1 AND retired_at IS NULL`,
          [params.checkId, principal.userId, body.reason ?? null] as never[],
        )
        await addTimeline(client, orgId, params.roleId, {
          kind: 'change',
          title: `Retired a hiring check: ${target.question}`,
          detail: `It matched real performance ${target.accuracyPct}% of the time across ${target.graded} hires.`,
          userId: principal.userId,
        })
        await notify(client, orgId, {
          title: 'Hiring check retired',
          body: `${target.question} is no longer used.`,
          severity: 'info',
          link: `/roles/${params.roleId}/hiring`,
        })
        await recomputeRole(client, orgId, params.roleId)
        await auditIn(client, {
          orgId,
          actorUserId: principal.userId,
          actorLabel: principal.label,
          action: 'hiring_check.retired',
          entityType: 'hiring_check',
          entityId: params.checkId,
          before: target,
          correlationId: req.correlationId,
        })
        return { retired: params.checkId }
      },
      { orgId },
    )

    await recordResult(key, 200, result)
    return reply.send(result)
  })

  // --- record a change (the guided flow) ------------------------------------
  app.post('/:roleId/changes', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const body = z
      .object({
        title: z.string().trim().min(3).max(200),
        detail: z.string().trim().max(2000).optional(),
        triggerId: z.string().uuid().optional(),
        followUpWeeks: z.number().int().min(1).max(52),
        independentSources: z.number().int().min(0).max(50).default(3),
        affectsOutcome: z.boolean().default(true),
        magnitude: z.number().min(0).max(1).default(0.1),
        isEvidenced: z.boolean().default(true),
        expectedVersion: z.number().int().optional(),
      })
      .parse(req.body)

    const { replayed, key } = await replayOrRecord(req, reply)
    if (replayed) return reply

    const gate = signalGate({
      independentSources: body.independentSources,
      affectsOutcome: body.affectsOutcome,
      magnitude: body.magnitude,
      isEvidenced: body.isEvidenced,
    })

    const result = await withTransaction(
      async (client) => {
        await assertVersion(client, id, body.expectedVersion)

        if (!gate.passed) {
          const first = gate.failures[0]!
          await client.query(
            `INSERT INTO declined_changes (org_id, role_id, attempt, rule_code, rule_text, actor_id, actor_label)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [orgId, id, body.title, first.code, first.message, principal.userId, principal.label] as never[],
          )
          await auditIn(client, {
            orgId,
            actorUserId: principal.userId,
            actorLabel: principal.label,
            action: 'change.declined',
            entityType: 'role',
            entityId: id,
            after: { title: body.title, failures: gate.failures },
            correlationId: req.correlationId,
          })
          throw declined(first.message, first.code)
        }

        await snapshotVersion(client, orgId, id, body.title, principal.userId)

        if (body.triggerId) {
          await client.query(
            `UPDATE triggers SET status = 'resolved', resolved_by = $2, resolved_at = now()
              WHERE id = $1 AND org_id = $3 AND status = 'open'`,
            [body.triggerId, principal.userId, orgId] as never[],
          )
        }

        await addTimeline(client, orgId, id, {
          kind: 'change',
          title: body.title,
          detail: `${body.detail ?? ''} Follow-up in ${body.followUpWeeks} weeks.`.trim(),
          userId: principal.userId,
        })

        // The follow-up is a real scheduled job, not a note.
        await client.query(
          `INSERT INTO jobs (queue, kind, payload, org_id, run_at, correlation_id)
           VALUES ('default','change.follow_up',$1,$2, now() + ($3 || ' weeks')::interval, $4)`,
          [
            JSON.stringify({ roleId: id, title: body.title }),
            orgId,
            String(body.followUpWeeks),
            req.correlationId,
          ] as never[],
        )

        await notify(client, orgId, {
          title: 'Change recorded',
          body: `${body.title} — we will check the outcome in ${body.followUpWeeks} weeks.`,
          severity: 'info',
          link: `/roles/${id}`,
        })
        await recomputeRole(client, orgId, id)
        await auditIn(client, {
          orgId,
          actorUserId: principal.userId,
          actorLabel: principal.label,
          action: 'change.recorded',
          entityType: 'role',
          entityId: id,
          after: body,
          correlationId: req.correlationId,
        })
        return { recorded: true, followUpWeeks: body.followUpWeeks }
      },
      { orgId },
    )

    await recordResult(key, 201, result)
    return reply.status(201).send(result)
  })

  // --- comments -------------------------------------------------------------
  app.get('/:roleId/comments', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const rows = await query(
      `SELECT c.id, c.body, c.created_at, u.name AS author_name
         FROM comments c LEFT JOIN users u ON u.id = c.author_id
        WHERE c.role_id = $1 AND c.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT 200`,
      [id],
      { orgId },
    )
    return { comments: rows }
  })

  app.post('/:roleId/comments', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const { body } = z.object({ body: z.string().trim().min(1).max(4000) }).parse(req.body)
    const row = await queryOne<{ id: string }>(
      'INSERT INTO comments (org_id, role_id, author_id, body) VALUES ($1,$2,$3,$4) RETURNING id',
      [orgId, id, principal.userId, body],
      { orgId },
    )
    await audit({
      orgId,
      actorUserId: principal.userId,
      actorLabel: principal.label,
      action: 'comment.created',
      entityType: 'comment',
      entityId: row!.id,
      correlationId: req.correlationId,
    })
    return reply.status(201).send({ id: row!.id })
  })

  // --- version history ------------------------------------------------------
  app.get('/:roleId/versions', async (req) => {
    const { orgId } = tenantOf(req)
    const { roleId: id } = roleId.parse(req.params)
    const rows = await query(
      `SELECT v.version, v.reason, v.created_at, u.name AS created_by_name
         FROM role_versions v LEFT JOIN users u ON u.id = v.created_by
        WHERE v.role_id = $1 ORDER BY v.version DESC`,
      [id],
      { orgId },
    )
    return { versions: rows }
  })
}
