import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { CommandPalette } from '@/components/CommandPalette'
import { ThemeProvider } from '@/theme/ThemeProvider'
import { db } from '@/store/db'

function renderPalette() {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>
    </ThemeProvider>,
  )
}

describe('CommandPalette', () => {
  beforeEach(() => {
    localStorage.clear()
    db.reset()
  })

  it('is hidden until the shortcut is pressed', async () => {
    const user = userEvent.setup()
    renderPalette()
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.keyboard('{Control>}k{/Control}')
    expect(screen.getByRole('dialog', { name: /command palette/i })).toBeInTheDocument()
  })

  it('lists the workspace roles and filters as you type', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('{Control>}k{/Control}')
    expect(screen.getByText('Senior GenAI Engineer')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox'), 'design')
    expect(screen.getByText('Product Designer')).toBeInTheDocument()
    expect(screen.queryByText('Senior GenAI Engineer')).toBeNull()
  })

  it('reports when nothing matches', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('{Control>}k{/Control}')
    await user.type(screen.getByRole('textbox'), 'zzzzzz')
    expect(screen.getByText(/nothing matches/i)).toBeInTheDocument()
  })

  it('closes on Escape', async () => {
    const user = userEvent.setup()
    renderPalette()
    await user.keyboard('{Control>}k{/Control}')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
