import type { ReactNode } from 'react'

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="py-2">
      <h3 className="text-[19px] font-semibold tracking-tight">{title}</h3>
      {description && <p className="mt-2 max-w-[40ch] text-[15px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
