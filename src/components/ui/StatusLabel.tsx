import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'ok' | 'warn' | 'neutral'

/** A small, right-aligned state label. One place, so wording stays consistent. */
export function StatusLabel({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        'font-mono text-[10px] font-medium uppercase tracking-wide',
        tone === 'ok' ? 'text-ok' : tone === 'warn' ? 'text-warn' : 'text-faint',
      )}
    >
      {children}
    </span>
  )
}
