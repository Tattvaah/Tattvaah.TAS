import { useState } from 'react'
import { PageHeader } from '@/components/layout/PageHeader'
import { SearchInput } from '@/components/ui/SearchInput'
import { useStore } from '@/store/useStore'
import { byNewest, timeAgo } from '@/lib/format'

export function DeclinedPage() {
  const declined = useStore((d) => [...d.declined].sort(byNewest('whenISO')))
  const [query, setQuery] = useState('')

  const visible = declined.filter((d) => {
    const q = query.trim().toLowerCase()
    return q ? d.attempt.toLowerCase().includes(q) || d.rule.toLowerCase().includes(q) : true
  })

  return (
    <div>
      <PageHeader
        eyebrow="Behind the scenes"
        answer={`${declined.length} changes were held back.`}
        support="Each would have weakened the information behind your decisions. Here is what was attempted, and why it was not applied."
      />

      <div className="mt-6 sm:max-w-[300px]">
        <SearchInput value={query} onChange={setQuery} placeholder="Search held-back changes" />
      </div>

      <div className="mt-5 flex flex-col">
        {visible.length === 0 && <p className="py-6 text-[14px] text-faint">Nothing matches that search.</p>}
        {visible.map((d) => (
          <div key={d.id} className="border-t border-line py-[18px] first:border-t-0">
            <div className="flex items-baseline gap-2.5">
              <span className="flex-1 text-[15px] font-[550] tracking-tight">{d.attempt}</span>
              <span className="whitespace-nowrap font-mono text-[9.5px] font-medium tracking-widest text-bad">
                HELD BACK
              </span>
            </div>
            <p className="mt-2.5 max-w-[56ch] text-[14px] leading-relaxed text-muted">{d.rule}</p>
            <div className="mt-2.5 flex gap-4 font-mono text-[10.5px] text-faint">
              <span>{d.actor}</span>
              <span>{timeAgo(d.whenISO)}</span>
            </div>
          </div>
        ))}
      </div>

      <p className="mt-6 max-w-[56ch] text-[13px] leading-relaxed text-faint">
        If nothing were ever held back, that would be the warning — it would mean the checks are not working.
      </p>
    </div>
  )
}
