import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { useStore } from '@/store/useStore'
import { services } from '@/services/api'
import { byNewest, timeAgo } from '@/lib/format'
import { cn } from '@/lib/cn'

export function NotificationsPage() {
  const notifications = useStore((d) => [...d.notifications].sort(byNewest('whenISO')))
  const unread = notifications.filter((n) => !n.read).length

  return (
    <div>
      <PageHeader
        eyebrow="Updates"
        answer={unread === 0 ? 'You are up to date.' : `${unread} new updates.`}
        support="Only things that matter to a role you own reach this list."
      />

      {notifications.length === 0 ? (
        <div className="mt-7">
          <EmptyState title="Nothing yet" description="Updates about your roles will appear here." />
        </div>
      ) : (
        <>
          {unread > 0 && (
            <div className="mt-5">
              <Button variant="ghost" className="h-[36px] px-3.5 text-[13px]" onClick={() => services.markAllNotificationsRead()}>
                Mark all as read
              </Button>
            </div>
          )}
          <div className="mt-4 flex flex-col">
            {notifications.map((n) => (
              <Link
                key={n.id}
                to={n.link ?? '/'}
                onClick={() => services.markNotificationRead(n.id)}
                className="flex items-start gap-3.5 border-t border-line -mx-2 rounded-lg px-2 py-4 transition-colors first:border-t-0 hover:bg-surface-2"
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 flex-none rounded-full',
                    n.read ? 'bg-transparent' : n.severity === 'bad' ? 'bg-bad' : n.severity === 'warn' ? 'bg-warn' : 'bg-accent',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className={cn('text-[14.5px]', n.read ? 'font-medium text-muted' : 'font-[550]')}>
                    {n.title}
                  </div>
                  <div className="mt-0.5 text-[13px] leading-snug text-faint">{n.body}</div>
                </div>
                <span className="whitespace-nowrap font-mono text-[10.5px] text-faint">{timeAgo(n.whenISO)}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
