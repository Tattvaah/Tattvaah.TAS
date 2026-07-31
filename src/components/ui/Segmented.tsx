import { cn } from '@/lib/cn'

export interface SegmentOption {
  value: string
  label: string
}

export function Segmented({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: SegmentOption[]
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="scrollbar-none inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[11px] bg-surface-2 p-[3px]"
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            role="tab"
            id={`tab-${opt.value}`}
            aria-selected={active}
            aria-controls={`panel-${opt.value}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            className={cn(
              'whitespace-nowrap rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors',
              active ? 'bg-surface text-ink shadow-sm2' : 'text-muted hover:text-ink',
            )}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
