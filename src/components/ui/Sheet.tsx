import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { useFocusTrap } from '@/hooks/useFocusTrap'

/**
 * Bottom sheet on phones; a right-anchored panel on desktop. Focus is trapped
 * while open and restored on close. Nothing renders when closed, so no hidden
 * dialog is exposed to assistive technology.
 */
export function Sheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  children: ReactNode
}) {
  const ref = useFocusTrap<HTMLDivElement>(open)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden
        className="fixed inset-0 z-[80] bg-[rgba(15,28,21,0.32)] backdrop-blur-[2px]"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          'fixed inset-x-0 bottom-0 z-[85] flex max-h-[92dvh] flex-col rounded-t-[24px] bg-surface shadow-lg2',
          'motion-safe:animate-fade-up',
          'lg:inset-x-auto lg:bottom-8 lg:right-8 lg:w-[440px] lg:max-h-[86dvh] lg:rounded-[22px]',
        )}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {children}
      </div>
    </>
  )
}
