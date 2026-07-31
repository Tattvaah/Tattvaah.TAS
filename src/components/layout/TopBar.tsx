import { Link } from 'react-router-dom'
import { Bell, Moon, Sun } from 'lucide-react'
import { useTheme } from '@/theme/useTheme'
import { useBadges } from '@/hooks/useBadges'
import { BrandMark } from './BrandMark'

export function TopBar() {
  const { theme, toggle } = useTheme()
  const { notifications } = useBadges()

  return (
    <header
      className="sticky top-0 z-40 flex items-center gap-2 border-b border-line px-5 backdrop-blur-md lg:hidden"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top) + 14px)',
        paddingBottom: '14px',
        background: 'color-mix(in srgb, var(--canvas) 94%, transparent)',
      }}
    >
      <BrandMark compact />
      <div className="flex-1" />
      <Link
        to="/notifications"
        aria-label={`Updates${notifications > 0 ? `, ${notifications} unread` : ''}`}
        className="relative grid h-10 w-10 place-items-center rounded-[10px] text-muted transition-colors hover:bg-surface-2 hover:text-ink"
      >
        <Bell className="h-[19px] w-[19px]" />
        {notifications > 0 && (
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-bad" />
        )}
      </Link>
      <button
        onClick={toggle}
        aria-label="Switch theme"
        className="grid h-10 w-10 place-items-center rounded-[10px] text-muted transition-colors hover:bg-surface-2 hover:text-ink"
      >
        {theme === 'dark' ? <Sun className="h-[19px] w-[19px]" /> : <Moon className="h-[19px] w-[19px]" />}
      </button>
    </header>
  )
}
