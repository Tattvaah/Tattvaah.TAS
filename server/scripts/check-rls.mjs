import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Fails the build if a table gains an org_id column without either a row-level
 * security policy or an explicit, documented exemption. Isolation should not be
 * something a future migration can quietly drop.
 */
const DIR = 'src/db/migrations'
const sql = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .map((f) => readFileSync(join(DIR, f), 'utf8'))
  .join('\n')

const EXEMPT = new Set(['sessions', 'jobs', 'idempotency_keys', 'feature_flags'])

const tenantTables = [...sql.matchAll(/CREATE TABLE (\w+)\s*\(([\s\S]*?)\n\);/g)]
  .filter((m) => /org_id\s+uuid/.test(m[2]))
  .map((m) => m[1])

const policyTables = new Set([
  ...[...sql.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]),
  ...[...sql.matchAll(/CREATE POLICY \w+ ON (\w+)/g)].map((m) => m[1]),
])

const gaps = tenantTables.filter((t) => !policyTables.has(t) && !EXEMPT.has(t))
const undocumented = [...EXEMPT].filter((t) => !new RegExp(`COMMENT ON TABLE ${t}`).test(sql))

if (gaps.length > 0) {
  console.error(`Tables with org_id but no RLS policy: ${gaps.join(', ')}`)
  process.exit(1)
}
if (undocumented.length > 0) {
  console.error(`Exempt tables missing a documented reason: ${undocumented.join(', ')}`)
  process.exit(1)
}
console.log(
  `RLS check passed — ${tenantTables.length - EXEMPT.size} tables isolated, ${EXEMPT.size} exempt with documented reasons.`,
)
