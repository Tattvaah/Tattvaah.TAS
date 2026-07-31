import { forwardRef, useId } from 'react'
import type { SelectHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  options: { value: string; label: string }[]
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, className, id: idProp, ...rest },
  ref,
) {
  const auto = useId()
  const id = idProp ?? auto
  return (
    <div className="w-full">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-[550] text-ink">
        {label}
      </label>
      <select
        ref={ref}
        id={id}
        className={cn(
          'h-[44px] w-full rounded-[11px] bg-surface-2 px-3 text-[15px] text-ink',
          'shadow-[inset_0_0_0_1px_var(--line-strong)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--pine)]',
          className,
        )}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
})
