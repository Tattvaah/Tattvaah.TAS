import { useStore } from '@/store/useStore'

/** Unread counters that drive navigation dots. */
export function useBadges() {
  const triggers = useStore((d) => d.triggers.filter((t) => t.status === 'open').length)
  const notifications = useStore((d) => d.notifications.filter((n) => !n.read).length)
  return { triggers, notifications }
}
