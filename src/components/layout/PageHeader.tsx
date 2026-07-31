import type { ReactNode } from 'react'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

/**
 * The answer-first header every page opens with: a small eyebrow, one plain
 * sentence that states the situation, then optional supporting text. Data
 * always comes after this — never before.
 */
export function PageHeader({
  eyebrow,
  answer,
  support,
}: {
  eyebrow: string
  answer: ReactNode
  support?: ReactNode
}) {
  useDocumentTitle(typeof answer === 'string' ? answer.replace(/\.$/, '') : eyebrow)
  return (
    <header>
      <p className="eyebrow mb-3">{eyebrow}</p>
      <h1 className="answer">{answer}</h1>
      {support && <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-muted lg:text-[17px]">{support}</p>}
    </header>
  )
}
