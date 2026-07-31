import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { query, queryOne, withTransaction } from '@/db/pool.js'
import { badRequest, forbidden, notFound } from '@/lib/errors.js'
import { audit, auditIn } from '@/lib/audit.js'
import { atLeast, tenantOf } from '@/middleware/auth.js'
import { replayOrRecord, recordResult } from '@/middleware/idempotency.js'
import { addTimeline, notify, recomputeRole } from './roles.service.js'
import { token as randomToken } from '@/lib/ids.js'
import { hashToken } from '@/lib/password.js'
import { send, templates } from '@/email/index.js'

/** Everything that is not a single role: triggers, notifications, approvals, org. */
export async function workspaceRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', app.requireAuth)

  // --- organisation ---------------------------------------------------------
  app.get('/org', async (req) => {
    const { orgId } = tenantOf(req)
    const org = await queryOne(
      'SELECT id, name, industry, headcount, tenancy FROM organizations WHERE id = $1',
      [orgId],
      { orgId },
    )
    if (!org) throw notFound('That workspace')
    const units = await query(
      'SELECT id, name, head_name FROM business_units WHERE org_id = $1 AND deleted_at IS NULL ORDER BY name',
      [orgId],
      { orgId },
    )
    return { organization: org, businessUnits: units }
  })

  app.get('/org/members', async (req) => {
    const { orgId } = tenantOf(req)
    const rows = await query(
      `SELECT u.id, u.name, u.email, u.title, m.role, m.status
         FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.org_id = $1 AND m.deleted_at IS NULL ORDER BY u.name`,
      [orgId],
      { orgId },
    )
    return { members: rows }
  })

  app.post('/org/invitations', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    if (!atLeast(principal.role, 'admin')) throw forbidden('Only administrators can invite people.')
    const body = z
      .object({
        email: z.string().email().max(254),
        role: z.enum(['admin', 'manager', 'reviewer', 'viewer']),
      })
      .parse(req.body)

    const raw = randomToken(24)
    const row = await queryOne<{ id: string }>(
      `INSERT INTO invitations (org_id, email, role, token_hash, invited_by, expires_at)
       VALUES ($1,$2,$3,$4,$5, now() + interval '14 days') RETURNING id`,
      [orgId, body.email.toLowerCase(), body.role, hashToken(raw), principal.userId],
      { orgId },
    )

    const org = await queryOne<{ name: string }>('SELECT name FROM organizations WHERE id = $1', [orgId], { orgId })
    const message = templates.invitation(
      org?.name ?? 'your workspace',
      principal.label,
      `${req.headers.origin ?? ''}/accept-invite?token=${raw}`,
    )
    void send({ ...message, to: body.email.toLowerCase() })

    await audit({
      orgId,
      actorUserId: principal.userId,
      actorLabel: principal.label,
      action: 'invitation.sent',
      entityType: 'invitation',
      entityId: row!.id,
      after: { email: body.email, role: body.role },
      correlationId: req.correlationId,
    })
    return reply.status(201).send({ id: row!.id })
  })

  // --- triggers -------------------------------------------------------------
  app.get('/triggers', async (req) => {
    const { orgId } = tenantOf(req)
    const { status } = z
      .object({ status: z.enum(['open', 'resolved', 'deferred']).default('open') })
      .parse(req.query)
    const rows = await query(
      `SELECT t.id, t.role_id, t.title, t.note, t.severity, t.status, t.created_at, r.name AS role_name
         FROM triggers t JOIN roles r ON r.id = t.role_id
        WHERE t.org_id = $1 AND t.status = $2
        ORDER BY CASE t.severity WHEN 'bad' THEN 0 WHEN 'warn' THEN 1 ELSE 2 END, t.created_at DESC`,
      [orgId, status],
      { orgId },
    )
    return { triggers: rows }
  })

  app.post('/triggers/:id/defer', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params)
    const row = await queryOne<{ id: string }>(
      `UPDATE triggers SET status = 'deferred', resolved_by = $2, resolved_at = now()
        WHERE id = $1 AND org_id = $3 AND status = 'open' RETURNING id`,
      [id, principal.userId, orgId],
      { orgId },
    )
    if (!row) throw badRequest('That item is not open.')
    await audit({
      orgId,
      actorUserId: principal.userId,
      actorLabel: principal.label,
      action: 'trigger.deferred',
      entityType: 'trigger',
      entityId: id,
      correlationId: req.correlationId,
    })
    return reply.send({ id, status: 'deferred' })
  })

  // --- recommendations decision --------------------------------------------
  app.post('/recommendations/:id/decision', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params)
    const { decision } = z.object({ decision: z.enum(['accepted', 'dismissed']) }).parse(req.body)
    if (!atLeast(principal.role, 'manager')) throw forbidden('Only managers can decide on suggestions.')

    const { replayed, key } = await replayOrRecord(req, reply)
    if (replayed) return reply

    const result = await withTransaction(
      async (client) => {
        const { rows } = await client.query<{
          id: string
          role_id: string
          title: string
          rationale: string
          status: string
        }>(
          'SELECT id, role_id, title, rationale, status FROM recommendations WHERE id = $1 AND org_id = $2 FOR UPDATE',
          [id, orgId] as never[],
        )
        const rec = rows[0]
        if (!rec) throw notFound('That suggestion')
        if (rec.status !== 'open') throw badRequest('That suggestion has already been decided.')

        await client.query(
          'UPDATE recommendations SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1',
          [id, decision, principal.userId] as never[],
        )
        await addTimeline(client, orgId, rec.role_id, {
          kind: 'change',
          title: `${decision === 'accepted' ? 'Accepted' : 'Dismissed'}: ${rec.title}`,
          detail: rec.rationale,
          userId: principal.userId,
        })
        await auditIn(client, {
          orgId,
          actorUserId: principal.userId,
          actorLabel: principal.label,
          action: `recommendation.${decision}`,
          entityType: 'recommendation',
          entityId: id,
          before: { status: rec.status },
          after: { status: decision },
          correlationId: req.correlationId,
        })
        return { id, status: decision, roleId: rec.role_id }
      },
      { orgId },
    )

    await recordResult(key, 200, result)
    return reply.send(result)
  })

  // --- approvals ------------------------------------------------------------
  app.get('/approvals', async (req) => {
    const { orgId, principal } = tenantOf(req)
    const rows = await query(
      `SELECT a.id, a.role_id, a.title, a.status, a.requested_at, r.name AS role_name
         FROM approvals a JOIN roles r ON r.id = a.role_id
        WHERE a.org_id = $1 AND a.status = 'pending'
          AND (a.approver_id = $2 OR a.approver_id IS NULL)
        ORDER BY a.requested_at`,
      [orgId, principal.userId],
      { orgId },
    )
    return { approvals: rows }
  })

  app.post('/approvals/:id/decision', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params)
    const body = z
      .object({
        decision: z.enum(['approved', 'rejected']),
        note: z.string().trim().max(1000).optional(),
      })
      .parse(req.body)
    if (!atLeast(principal.role, 'manager')) throw forbidden('Only managers can decide approvals.')

    const { replayed, key } = await replayOrRecord(req, reply)
    if (replayed) return reply

    const result = await withTransaction(
      async (client) => {
        const { rows } = await client.query<{
          id: string
          role_id: string
          title: string
          status: string
          requested_by: string | null
          approver_id: string | null
        }>(
          'SELECT id, role_id, title, status, requested_by, approver_id FROM approvals WHERE id = $1 AND org_id = $2 FOR UPDATE',
          [id, orgId] as never[],
        )
        const approval = rows[0]
        if (!approval) throw notFound('That approval')
        if (approval.status !== 'pending') throw badRequest('That approval has already been decided.')

        // Separation of duties: whoever raised it cannot approve it.
        if (approval.requested_by && approval.requested_by === principal.userId) {
          throw forbidden('Someone other than the person who raised this needs to approve it.')
        }
        if (approval.approver_id && approval.approver_id !== principal.userId) {
          throw forbidden('This is waiting on a different approver.')
        }

        await client.query(
          'UPDATE approvals SET status = $2, note = $3, decided_at = now(), approver_id = $4 WHERE id = $1',
          [id, body.decision, body.note ?? null, principal.userId] as never[],
        )
        await addTimeline(client, orgId, approval.role_id, {
          kind: 'review',
          title: `${body.decision === 'approved' ? 'Approved' : 'Rejected'}: ${approval.title}`,
          detail: body.note ?? 'No note added.',
          userId: principal.userId,
        })
        await notify(client, orgId, {
          title: `Approval ${body.decision}`,
          body: approval.title,
          severity: body.decision === 'approved' ? 'info' : 'warn',
          link: `/roles/${approval.role_id}`,
        })
        await recomputeRole(client, orgId, approval.role_id)
        await auditIn(client, {
          orgId,
          actorUserId: principal.userId,
          actorLabel: principal.label,
          action: `approval.${body.decision}`,
          entityType: 'approval',
          entityId: id,
          before: { status: 'pending' },
          after: { status: body.decision, note: body.note },
          correlationId: req.correlationId,
        })
        return { id, status: body.decision, roleId: approval.role_id }
      },
      { orgId },
    )

    await recordResult(key, 200, result)
    return reply.send(result)
  })

  // --- notifications --------------------------------------------------------
  app.get('/notifications', async (req) => {
    const { orgId, principal } = tenantOf(req)
    const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50) }).parse(req.query)
    const rows = await query(
      `SELECT id, title, body, severity, link, read_at, created_at
         FROM notifications WHERE org_id = $1 AND user_id = $2
         ORDER BY created_at DESC LIMIT $3`,
      [orgId, principal.userId, limit],
      { orgId },
    )
    const unread = await queryOne<{ count: number }>(
      'SELECT count(*)::int AS count FROM notifications WHERE org_id = $1 AND user_id = $2 AND read_at IS NULL',
      [orgId, principal.userId],
      { orgId },
    )
    return { notifications: rows, unread: unread?.count ?? 0 }
  })

  app.post('/notifications/:id/read', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params)
    await query(
      'UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2 AND read_at IS NULL',
      [id, principal.userId],
      { orgId },
    )
    return reply.status(204).send()
  })

  app.post('/notifications/read-all', async (req, reply) => {
    const { orgId, principal } = tenantOf(req)
    await query(
      'UPDATE notifications SET read_at = now() WHERE org_id = $1 AND user_id = $2 AND read_at IS NULL',
      [orgId, principal.userId],
      { orgId },
    )
    return reply.status(204).send()
  })

  // --- safeguards (declined changes) ---------------------------------------
  app.get('/safeguards', async (req) => {
    const { orgId } = tenantOf(req)
    const { search } = z.object({ search: z.string().trim().max(120).optional() }).parse(req.query)
    const params: unknown[] = [orgId]
    let where = 'd.org_id = $1'
    if (search) {
      params.push(`%${search}%`)
      where += ` AND (d.attempt ILIKE $${params.length} OR d.rule_text ILIKE $${params.length})`
    }
    const rows = await query(
      `SELECT d.id, d.attempt, d.rule_code, d.rule_text, d.actor_label, d.created_at,
              r.name AS role_name
         FROM declined_changes d LEFT JOIN roles r ON r.id = d.role_id
        WHERE ${where} ORDER BY d.created_at DESC LIMIT 100`,
      params,
      { orgId },
    )
    return { declined: rows }
  })

  // --- search (command palette) --------------------------------------------
  app.get('/search', async (req) => {
    const { orgId } = tenantOf(req)
    const { q } = z.object({ q: z.string().trim().min(1).max(120) }).parse(req.query)
    const roles = await query(
      `SELECT id, name, health FROM roles
        WHERE org_id = $1 AND deleted_at IS NULL AND name ILIKE $2
        ORDER BY similarity(name, $3) DESC LIMIT 10`,
      [orgId, `%${q}%`, q],
      { orgId },
    )
    return { roles }
  })

  // --- audit trail ----------------------------------------------------------
  app.get('/audit', async (req) => {
    const { orgId, principal } = tenantOf(req)
    if (!atLeast(principal.role, 'admin')) throw forbidden('Only administrators can view the audit trail.')
    const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(200).default(100) }).parse(req.query)
    const rows = await query(
      `SELECT id, actor_label, action, entity_type, entity_id, correlation_id, created_at
         FROM audit_logs WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [orgId, limit],
      { orgId },
    )
    return { entries: rows }
  })
}
