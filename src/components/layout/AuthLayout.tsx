import type { ReactNode } from 'react'
import { BrandMark } from './BrandMark'

export function AuthLayout({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <div className="flex min-h-[100dvh] flex-col px-6 py-8 sm:px-10">
      <BrandMark />
      <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
        <p className="eyebrow mb-3">{eyebrow}</p>
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.03em] sm:text-[34px]">
          {title}
        </h1>
        {subtitle && <p className="mt-3 text-[15px] leading-relaxed text-muted">{subtitle}</p>}
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 text-[14px] text-muted">{footer}</div>}
      </main>
    </div>
  )
}
