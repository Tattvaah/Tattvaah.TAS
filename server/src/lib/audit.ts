import type { Sql } from '@/db/pool.js'
import { query } from '@/db/pool.js'

export interface AuditEntry {
  orgId?: string | null
  actorUserId?: string | null
  actorLabel: string
  action: string
  entityType: string
  entityId?: string | null
  before?: unknown
  after?: unknown
  correlationId?: string | null
  ip?: string | null
  userAgent?: string | null
}

const SQL = `
  INSERT INTO audit_logs
    (org_id, actor_user_id, actor_label, action, entity_type, entity_id,
     before_state, after_state, correlation_id, ip, user_agent)
  VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
`

function params(e: AuditEntry): unknown[] {
  return [
    e.orgId ?? null,
    e.actorUserId ?? null,
    e.actorLabel,
    e.action,
    e.entityType,
    e.entityId ?? null,
    e.before === undefined ? null : JSON.stringify(e.before),
    e.after === undefined ? null : JSON.stringify(e.after),
    e.correlationId ?? null,
    e.ip ?? null,
    e.userAgent ?? null,
  ]
}

/** Writes inside the caller's transaction, so the record and the act commit together. */
export async function auditIn(client: Sql, entry: AuditEntry): Promise<void> {
  await client.query(SQL, params(entry) as never[])
}

export async function audit(entry: AuditEntry): Promise<void> {
  await query(SQL, params(entry), { orgId: entry.orgId ?? null })
}
