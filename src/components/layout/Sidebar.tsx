import { NavLink, useNavigate } from 'react-router-dom'
import { LogOut, Moon, Plus, Search, Sun } from 'lucide-react'
import { NAV_ITEMS } from '@/constants/nav'
import { useTheme } from '@/theme/useTheme'
import { useBadges } from '@/hooks/useBadges'
import { useAuth } from '@/auth/AuthContext'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import { BrandMark } from './BrandMark'

export function Sidebar() {
  const { theme, toggle } = useTheme()
  const badges = useBadges()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  return (
    <aside className="fixed inset-y-0 left-0 z-[60] hidden w-[250px] flex-col gap-1 border-r border-line bg-surface p-4 lg:flex">
      <div className="px-2.5 pb-5 pt-1.5">
        <BrandMark />
      </div>

      <button
        onClick={() =>
          document.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }),
          )
        }
        className="mb-3 flex items-center gap-2.5 rounded-[9px] bg-surface-2 px-3 py-2.5 text-[13px] text-faint transition-colors hover:text-ink"
      >
        <Search className="h-[15px] w-[15px]" />
        <span className="flex-1 text-left">Search</span>
        <kbd className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
      </button>

      <nav className="flex flex-col gap-0.5">
        {NAV_ITEMS.map(({ to, label, icon: Icon, badge }) => {
          const count = badge ? badges[badge] : 0
          return (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-3 rounded-[9px] px-3 py-2.5 text-[13.5px] font-medium transition-colors',
                  isActive ? 'bg-pine-soft text-accent' : 'text-muted hover:bg-surface-2 hover:text-ink',
                )
              }
            >
              <Icon className="h-[18px] w-[18px] opacity-90" />
              {label}
              {count > 0 && <span className="ml-auto h-[7px] w-[7px] rounded-full bg-bad" />}
            </NavLink>
          )
        })}
      </nav>

      <div className="flex-1" />

      <NavLink
        to="/roles/new"
        className="mt-2 inline-flex h-[42px] items-center justify-center gap-2 rounded-[11px] bg-[color:var(--primary-bg)] px-4 text-sm font-[550] text-[color:var(--primary-fg)] shadow-sm2 transition-colors hover:bg-pine-700"
      >
        <Plus className="h-4 w-4" /> Add a role
      </NavLink>

      <button
        onClick={toggle}
        className="mt-1.5 flex items-center gap-3 rounded-[9px] px-3 py-2.5 text-[13.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
      >
        {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        Theme
      </button>

      {user && (
        <div className="mt-1 flex items-center gap-2.5 rounded-[9px] px-2 py-2">
          <Avatar initials={user.initials} name={user.name} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-[550]">{user.name}</div>
            <div className="truncate text-[11.5px] text-faint">{user.title}</div>
          </div>
          <button
            onClick={() => {
              signOut()
              navigate('/signin', { replace: true })
            }}
            aria-label="Sign out"
            className="grid h-8 w-8 flex-none place-items-center rounded-lg text-faint hover:bg-surface-2 hover:text-ink"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      )}
    </aside>
  )
}
