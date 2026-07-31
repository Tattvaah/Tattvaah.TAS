import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, X } from 'lucide-react'

const KEY = 'tas.one-role.intro-dismissed'

function alreadyDismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Shown once, on the first visit. This product is a new category, so landing
 * straight on a dashboard leaves a first-time customer without context.
 */
export function FirstRunCard() {
  const [dismissed, setDismissed] = useState(alreadyDismissed)

  if (dismissed) return null

  function dismiss() {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* storage unavailable — hide for this session only */
    }
    setDismissed(true)
  }

  return (
    <aside className="relative mt-7 overflow-hidden rounded-[18px] bg-surface p-5 shadow-card">
      <button
        onClick={dismiss}
        aria-label="Dismiss introduction"
        className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="text-[11px] font-[550] uppercase tracking-wider text-faint">New here</p>
      <h2 className="mt-2 max-w-[30ch] text-[18px] font-semibold tracking-tight">
        Your roles change. Your job descriptions don&apos;t.
      </h2>
      <p className="mt-2 max-w-[54ch] text-[14.5px] leading-relaxed text-muted">
        That gap is why good hiring quietly stops working. Five minutes explains the whole idea.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          to="/learn"
          className="inline-flex h-[38px] items-center gap-2 rounded-[10px] bg-[color:var(--primary-bg)] px-4 text-[13.5px] font-[550] text-[color:var(--primary-fg)] transition-colors hover:bg-pine-700"
        >
          Take the tour <ChevronRight className="h-3.5 w-3.5" />
        </Link>
        <button
          onClick={dismiss}
          className="inline-flex h-[38px] items-center rounded-[10px] px-3 text-[13.5px] font-[550] text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          Not now
        </button>
      </div>
    </aside>
  )
}
