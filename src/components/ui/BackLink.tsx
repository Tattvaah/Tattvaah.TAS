import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'

/** Consistent way back from any sub-page. Always visible, never a browser-only path. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="-ml-1 mb-4 inline-flex items-center gap-1 rounded-md px-1 py-1 text-[13px] font-[550] text-muted transition-colors hover:text-ink"
    >
      <ChevronLeft className="h-4 w-4" />
      {label}
    </Link>
  )
}
