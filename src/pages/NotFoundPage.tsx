import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'

export function NotFoundPage() {
  return (
    <div className="flex min-h-[50dvh] flex-col items-start justify-center">
      <p className="eyebrow mb-3">Not found</p>
      <h1 className="answer">We couldn&apos;t find that.</h1>
      <p className="mt-3 max-w-[48ch] text-[15px] leading-relaxed text-muted">
        The link may be old, or the page has moved.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to your roles</Button>
      </Link>
    </div>
  )
}
