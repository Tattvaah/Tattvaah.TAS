/** Human-friendly relative time, e.g. "2h ago", "yesterday". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime()
  const diffMs = now.getTime() - then
  const min = Math.round(diffMs / 60000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min}m ago`
  const hours = Math.round(min / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days}d ago`
  return new Date(iso).toLocaleDateString()
}

/** Newest first, by an ISO date field. Used wherever history is displayed, so
 *  ordering never depends on insertion order. */
export function byNewest<T>(key: keyof T) {
  return (a: T, b: T): number => {
    const left = new Date(String(a[key])).getTime()
    const right = new Date(String(b[key])).getTime()
    return right - left
  }
}
