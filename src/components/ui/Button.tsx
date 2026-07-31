import { forwardRef } from 'react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'ghost' | 'link'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
}

const base =
  'inline-flex items-center justify-center gap-2 text-sm font-[550] transition-colors duration-150 ease-swift focus-visible:outline-none disabled:opacity-50 disabled:pointer-events-none'

const variants: Record<Variant, string> = {
  primary:
    'h-[42px] px-[18px] rounded-[11px] bg-[color:var(--primary-bg)] text-[color:var(--primary-fg)] shadow-sm2 hover:bg-pine-700',
  ghost: 'h-[42px] px-4 rounded-[11px] bg-surface-2 text-ink hover:bg-line',
  link: 'text-accent hover:underline underline-offset-2',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', className, ...rest },
  ref,
) {
  return <button ref={ref} className={cn(base, variants[variant], className)} {...rest} />
})
