/** Matches the shape of a page header so route transitions do not jump. */
export function PageSkeleton() {
  return (
    <div className="animate-pulse" role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
      <div className="h-3 w-24 rounded bg-surface-2" />
      <div className="mt-4 h-8 w-2/3 rounded bg-surface-2" />
      <div className="mt-3 h-4 w-full max-w-[46ch] rounded bg-surface-2" />
      <div className="mt-8 h-[120px] w-full rounded-2xl bg-surface-2" />
      <div className="mt-4 h-12 w-full rounded-xl bg-surface-2" />
      <div className="mt-2 h-12 w-full rounded-xl bg-surface-2" />
    </div>
  )
}
