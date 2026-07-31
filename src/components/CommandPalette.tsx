import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  CircleCheck,
  CornerDownLeft,
  Home,
  Inbox,
  Lightbulb,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useStore } from '@/store/useStore'
import { useTheme } from '@/theme/useTheme'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { cn } from '@/lib/cn'

interface Command {
  id: string
  label: string
  hint?: string
  group: 'Roles' | 'Go to' | 'Actions'
  icon: LucideIcon
  run: () => void
}

/**
 * Cmd/Ctrl-K palette. Keyboard-first navigation that also keeps the product
 * usable when an organisation has far more roles than a list can show.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const roles = useStore((d) => d.roles)
  const { theme, toggle } = useTheme()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const trapRef = useFocusTrap<HTMLDivElement>(open)

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setActive(0)
  }, [])

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => {
      navigate(to)
      close()
    }
    return [
      ...roles.map((r) => ({
        id: `role-${r.id}`,
        label: r.name,
        hint:
          r.health === 'drifting' ? 'Drifting' : r.health === 'watch' ? 'Watch' : 'Healthy',
        group: 'Roles' as const,
        icon: CircleCheck,
        run: go(`/roles/${r.id}`),
      })),
      { id: 'go-home', label: 'Roles', group: 'Go to' as const, icon: Home, run: go('/') },
      { id: 'go-inbox', label: 'Needs you', group: 'Go to' as const, icon: Inbox, run: go('/inbox') },
      { id: 'go-updates', label: 'Updates', group: 'Go to' as const, icon: Bell, run: go('/notifications') },
      { id: 'go-safeguards', label: 'Safeguards', group: 'Go to' as const, icon: ShieldCheck, run: go('/declined') },
      { id: 'go-learn', label: 'What is TAS One Role?', group: 'Go to' as const, icon: Lightbulb, run: go('/learn') },
      { id: 'go-settings', label: 'Settings', group: 'Go to' as const, icon: Settings, run: go('/settings') },
      { id: 'act-add', label: 'Add a role', group: 'Actions' as const, icon: Plus, run: go('/roles/new') },
      {
        id: 'act-theme',
        label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        group: 'Actions' as const,
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          toggle()
          close()
        },
      },
    ]
  }, [roles, navigate, close, theme, toggle])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(
      (c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    )
  }, [commands, query])

  // Open with Cmd/Ctrl-K from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus())
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [query])

  // Keep the highlighted row in view while arrowing.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
    el?.scrollIntoView({ block: 'nearest' })
  }, [active])

  if (!open) return null

  function onKeyDown(e: ReactKeyboardEvent) {
    if (e.key === 'Escape') {
      close()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (results.length === 0 ? 0 : (i + 1) % results.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (results.length === 0 ? 0 : (i - 1 + results.length) % results.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      results[active]?.run()
    }
  }

  let lastGroup = ''

  return (
    <>
      <div onClick={close} aria-hidden className="fixed inset-0 z-[100] bg-[rgba(15,28,21,0.34)] backdrop-blur-[2px]" />
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={onKeyDown}
        className="fixed left-1/2 top-[12vh] z-[105] w-[calc(100vw-32px)] max-w-[520px] -translate-x-1/2 overflow-hidden rounded-[18px] bg-surface shadow-lg2"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 flex-none text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search roles and pages"
            aria-label="Search roles and pages"
            aria-controls="command-results"
            className="h-[52px] w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
          />
          <kbd className="hidden flex-none rounded-md bg-surface-2 px-1.5 py-1 font-mono text-[10px] text-faint sm:block">
            esc
          </kbd>
        </div>

        <div id="command-results" ref={listRef} role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 && (
            <p className="px-3 py-6 text-center text-[14px] text-faint">Nothing matches “{query}”.</p>
          )}
          {results.map((c, i) => {
            const showGroup = c.group !== lastGroup
            lastGroup = c.group
            const Icon = c.icon
            return (
              <div key={c.id}>
                {showGroup && (
                  <p className="px-3 pb-1 pt-3 text-[11px] font-[550] uppercase tracking-wider text-faint">
                    {c.group}
                  </p>
                )}
                <button
                  role="option"
                  aria-selected={i === active}
                  data-active={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={c.run}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors',
                    i === active ? 'bg-surface-2' : 'hover:bg-surface-2',
                  )}
                >
                  <Icon className="h-[17px] w-[17px] flex-none text-faint" />
                  <span className="min-w-0 flex-1 truncate text-[14.5px]">{c.label}</span>
                  {c.hint && <span className="flex-none text-[12.5px] text-faint">{c.hint}</span>}
                  {i === active && <CornerDownLeft className="h-3.5 w-3.5 flex-none text-faint" />}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
