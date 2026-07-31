import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/store/db'
import { useStore } from '@/store/useStore'

/**
 * Regression: selectors that derive a new array (`.filter(...)`) previously fed
 * straight into useSyncExternalStore's getSnapshot, which React treats as "the
 * store changed" on every render — an infinite loop that took out most screens.
 */
function OpenTriggerCount() {
  const open = useStore((d) => d.triggers.filter((t) => t.status === 'open'))
  return <span data-testid="count">{open.length}</span>
}

describe('useStore', () => {
  beforeEach(() => {
    localStorage.clear()
    db.reset()
  })

  it('renders with a deriving selector without looping', () => {
    render(<OpenTriggerCount />)
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0)
  })

  it('re-renders when the underlying data changes', () => {
    render(<OpenTriggerCount />)
    const before = Number(screen.getByTestId('count').textContent)
    const trigger = db.get().triggers.find((t) => t.status === 'open')!
    db.update((draft) => {
      const t = draft.triggers.find((x) => x.id === trigger.id)
      if (t) t.status = 'resolved'
      return draft
    })
    expect(Number(screen.getByTestId('count').textContent)).toBe(before - 1)
  })
})
