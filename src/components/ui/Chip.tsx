import { cn } from '@/lib/cn'
import type { Confidence } from '@/types'

const tone: Record<Confidence, string> = {
  high: 'text-ok',
  moderate: 'text-warn',
  low: 'text-faint',
  assumption: 'text-bad',
}
const label: Record<Confidence, string> = {
  high: 'High',
  moderate: 'Moderate',
  low: 'Low',
  assumption: 'Assumption',
}

export function Chip({ confidence }: { confidence: Confidence }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-wide',
        tone[confidence],
      )}
    >
      <span className="h-[5px] w-[5px] rounded-full bg-current" aria-hidden />
      {label[confidence]}
    </span>
  )
}
