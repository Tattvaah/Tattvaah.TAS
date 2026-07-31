import { query, withTransaction } from '@/db/pool.js'
import { logger } from '@/lib/logger.js'
import { register, enqueue, type Job } from './queue.js'
import { addTimeline, notify, recomputeRole } from '@/modules/roles.service.js'
import { send, templates } from '@/email/index.js'

/**
 * Background work. Each handler is idempotent, because a job may run twice if a
 * worker dies between doing the work and marking it done.
 */

register('change.follow_up', async (job: Job) => {
  const { roleId, title } = job.payload as { roleId: string; title: string }
  const orgId = job.org_id
  if (!orgId) return

  await withTransaction(
    async (client) => {
      const { rows } = await client.query<{ id: string; name: string }>(
        'SELECT id, name FROM roles WHERE id = $1 AND deleted_at IS NULL',
        [roleId] as never[],
      )
      const role = rows[0]
      if (!role) return

      await client.query(
        `INSERT INTO triggers (org_id, role_id, title, note, severity, dedupe_key)
         VALUES ($1,$2,$3,$4,'info',$5)
         ON CONFLICT DO NOTHING`,
        [
          orgId,
          roleId,
          `Did this work? ${title}`,
          'The follow-up date has arrived — compare what happened with what you expected.',
          `follow_up:${job.id}`,
        ] as never[],
      )
      await notify(client, orgId, {
        title: 'A change is due for review',
        body: `${title} — for ${role.name}.`,
        severity: 'info',
        link: `/roles/${roleId}`,
      })
    },
    { orgId },
  )
})

register('role.recompute', async (job: Job) => {
  const { roleId } = job.payload as { roleId: string }
  if (!job.org_id) return
  await withTransaction(
    async (client) => {
      await recomputeRole(client, job.org_id!, roleId)
    },
    { orgId: job.org_id },
  )
})

register('email.send', async (job: Job) => {
  const { to, subject, html, text } = job.payload as {
    to: string
    subject: string
    html: string
    text: string
  }
  const result = await send({ to, subject, html, text })
  if (result.error) throw new Error(result.error)
})

register('digest.weekly', async (job: Job) => {
  const orgId = job.org_id
  if (!orgId) return
  const members = await query<{ id: string; name: string; email: string }>(
    `SELECT u.id, u.name, u.email FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.org_id = $1 AND m.deleted_at IS NULL AND m.status = 'active'
        AND m.role IN ('owner','admin','manager')`,
    [orgId],
    { orgId },
  )
  const roles = await query<{ name: string; health: string }>(
    "SELECT name, health FROM roles WHERE org_id = $1 AND deleted_at IS NULL AND health <> 'healthy'",
    [orgId],
    { orgId },
  )
  if (roles.length === 0) return

  const lines = roles.map((r) => `${r.name} — ${r.health === 'drifting' ? 'drifting' : 'worth watching'}`)
  for (const member of members) {
    const message = templates.digest(member.name, lines, '/')
    await enqueue({
      kind: 'email.send',
      orgId,
      payload: { to: member.email, subject: message.subject, html: message.html, text: message.text },
      idempotencyKey: `digest:${orgId}:${member.id}:${new Date().toISOString().slice(0, 10)}`,
    })
  }
})

/** Housekeeping: expired sessions, spent tokens, replay records. */
register('maintenance.cleanup', async () => {
  const results = await Promise.all([
    query("DELETE FROM sessions WHERE expires_at < now() - interval '30 days' RETURNING id"),
    query("DELETE FROM refresh_tokens WHERE expires_at < now() - interval '30 days' RETURNING id"),
    query('DELETE FROM password_resets WHERE expires_at < now() RETURNING id'),
    query('DELETE FROM email_verifications WHERE expires_at < now() RETURNING id'),
    query('DELETE FROM idempotency_keys WHERE expires_at < now() RETURNING key'),
    query("DELETE FROM jobs WHERE status = 'done' AND completed_at < now() - interval '7 days' RETURNING id"),
  ])
  logger.info({ removed: results.map((r) => r.length) }, 'cleanup complete')
})

/** Re-reads every role so health does not go stale between edits. */
register('maintenance.reassess', async () => {
  const orgs = await query<{ id: string }>('SELECT id FROM organizations WHERE deleted_at IS NULL')
  for (const org of orgs) {
    const roles = await query<{ id: string }>(
      'SELECT id FROM roles WHERE org_id = $1 AND deleted_at IS NULL',
      [org.id],
      { orgId: org.id },
    )
    for (const role of roles) {
      await enqueue({
        kind: 'role.recompute',
        orgId: org.id,
        payload: { roleId: role.id },
        idempotencyKey: `recompute:${role.id}:${new Date().toISOString().slice(0, 13)}`,
      })
    }
  }
})

/** Raises attention items when a role has been quiet too long. */
register('maintenance.rhythm', async () => {
  const stale = await query<{ id: string; org_id: string; name: string }>(
    `SELECT id, org_id, name FROM roles
      WHERE deleted_at IS NULL AND last_checked_at < now() - interval '90 days'`,
  )
  for (const role of stale) {
    await withTransaction(
      async (client) => {
        await client.query(
          `INSERT INTO triggers (org_id, role_id, title, note, severity, dedupe_key)
           VALUES ($1,$2,$3,$4,'warn',$5) ON CONFLICT DO NOTHING`,
          [
            role.org_id,
            role.id,
            'This role has not been reviewed in a while',
            'A quarter has passed without a look at whether it still matches the work.',
            `rhythm:${role.id}:${new Date().toISOString().slice(0, 7)}`,
          ] as never[],
        )
        await addTimeline(client, role.org_id, role.id, {
          kind: 'detection',
          title: 'Review overdue',
          detail: 'No review recorded in the last quarter.',
        })
      },
      { orgId: role.org_id },
    )
  }
})
