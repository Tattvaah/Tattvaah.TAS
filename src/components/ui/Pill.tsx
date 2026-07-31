import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import type { Health } from '@/types'

const tone: Record<Health, string> = {
  healthy: 'text-ok',
  watch: 'text-warn',
  drifting: 'text-bad',
}
const emphBg: Record<Health, string> = {
  healthy: 'bg-ok-soft',
  watch: 'bg-warn-soft',
  drifting: 'bg-bad-soft',
}

export function Pill({
  health,
  emphasis,
  children,
}: {
  health: Health
  emphasis?: boolean
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-[13px] font-medium',
        tone[health],
        emphasis && 'rounded-full px-2.5 py-[5px] text-xs',
        emphasis && emphBg[health],
      )}
    >
      <span className="h-[7px] w-[7px] flex-none rounded-full bg-current" aria-hidden />
      {children}
    </span>
  )
}
