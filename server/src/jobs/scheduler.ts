import { enqueue } from './queue.js'
import { query } from '@/db/pool.js'
import { logger } from '@/lib/logger.js'

/**
 * Periodic work. Every enqueue carries an idempotency key derived from the
 * period, so several instances scheduling at once still produce one job.
 */

interface Schedule {
  kind: string
  everyMs: number
  perOrg: boolean
  /** Bucket that makes the idempotency key unique per period. */
  bucket: () => string
}

const hourBucket = () => new Date().toISOString().slice(0, 13)
const dayBucket = () => new Date().toISOString().slice(0, 10)

const SCHEDULES: Schedule[] = [
  { kind: 'maintenance.cleanup', everyMs: 60 * 60 * 1000, perOrg: false, bucket: hourBucket },
  { kind: 'maintenance.reassess', everyMs: 6 * 60 * 60 * 1000, perOrg: false, bucket: hourBucket },
  { kind: 'maintenance.rhythm', everyMs: 24 * 60 * 60 * 1000, perOrg: false, bucket: dayBucket },
  { kind: 'digest.weekly', everyMs: 7 * 24 * 60 * 60 * 1000, perOrg: true, bucket: dayBucket },
]

export function startScheduler(): () => void {
  const timers = SCHEDULES.map((schedule) => {
    const run = async () => {
      try {
        if (schedule.perOrg) {
          const orgs = await query<{ id: string }>(
            'SELECT id FROM organizations WHERE deleted_at IS NULL',
          )
          for (const org of orgs) {
            await enqueue({
              kind: schedule.kind,
              orgId: org.id,
              idempotencyKey: `${schedule.kind}:${org.id}:${schedule.bucket()}`,
            })
          }
        } else {
          await enqueue({
            kind: schedule.kind,
            idempotencyKey: `${schedule.kind}:${schedule.bucket()}`,
          })
        }
      } catch (err) {
        logger.error({ err, kind: schedule.kind }, 'scheduling failed')
      }
    }
    void run()
    return setInterval(run, schedule.everyMs)
  })

  logger.info({ schedules: SCHEDULES.map((s) => s.kind) }, 'scheduler started')
  return () => timers.forEach(clearInterval)
}
