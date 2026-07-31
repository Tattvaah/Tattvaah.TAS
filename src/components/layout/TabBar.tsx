import { NavLink } from 'react-router-dom'
import { NAV_ITEMS } from '@/constants/nav'
import { useBadges } from '@/hooks/useBadges'
import { cn } from '@/lib/cn'

const primary = NAV_ITEMS.filter((i) => i.primary)

export function TabBar() {
  const badges = useBadges()
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-50 flex items-stretch border-t border-line backdrop-blur-lg lg:hidden"
      style={{
        height: 'calc(var(--tab-h,60px) + env(safe-area-inset-bottom))',
        paddingBottom: 'env(safe-area-inset-bottom)',
        background: 'color-mix(in srgb, var(--canvas) 95%, transparent)',
      }}
    >
      {primary.map(({ to, label, icon: Icon, badge }) => {
        const count = badge ? badges[badge] : 0
        return (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'relative flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium',
                isActive ? 'text-accent' : 'text-faint',
              )
            }
          >
            <Icon className="h-[21px] w-[21px]" />
            {label}
            {count > 0 && (
              <span className="absolute right-[calc(50%-22px)] top-2 h-2 w-2 rounded-full bg-bad" />
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}
