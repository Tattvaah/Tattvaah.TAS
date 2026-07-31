import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface RowItem {
  key: string
  dot?: 'ok' | 'warn' | 'bad' | 'none'
  title: string
  note?: string
  right?: ReactNode
}

export function RowList({ title, rows, empty }: { title?: string; rows: RowItem[]; empty?: string }) {
  return (
    <section>
      {title && <h2 className="mb-1.5 text-[13px] font-semibold text-muted">{title}</h2>}
      {rows.length === 0 ? (
        <p className="py-4 text-[14px] text-faint">{empty ?? 'Nothing here yet.'}</p>
      ) : (
        <div className="flex flex-col">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center gap-3.5 border-t border-line py-4 first:border-t-0">
              {r.dot && r.dot !== 'none' && (
                <span
                  className={cn(
                    'h-2 w-2 flex-none rounded-full',
                    r.dot === 'ok' ? 'bg-ok' : r.dot === 'warn' ? 'bg-warn' : 'bg-bad',
                  )}
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-medium">{r.title}</div>
                {r.note && <div className="mt-0.5 text-[13px] leading-snug text-faint">{r.note}</div>}
              </div>
              {r.right && <div className="whitespace-nowrap text-right">{r.right}</div>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
