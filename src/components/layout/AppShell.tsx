import { Outlet, useLocation } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'
import { TopBar } from './TopBar'
import { UpdateSheet } from '@/components/UpdateSheet'
import { CommandPalette } from '@/components/CommandPalette'
import { useUpdateSheet } from '@/contexts/UpdateSheetContext'
import { useStore } from '@/store/useStore'
import { cn } from '@/lib/cn'

export function AppShell() {
  const { pathname } = useLocation()
  const { openFor } = useUpdateSheet()
  // The quick action only makes sense in the context of a specific role.
  const roleIdInPath = pathname.match(/^\/roles\/([^/]+)/)?.[1]
  const activeRole = useStore((d) => d.roles.find((r) => r.id === roleIdInPath))

  return (
    <div className="min-h-[100dvh] lg:pl-[250px]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-[14px] focus:font-[550] focus:shadow-lg2"
      >
        Skip to content
      </a>
      <Sidebar />
      <TopBar />

      <main
        id="main"
        tabIndex={-1}
        className={cn(
          'mx-auto max-w-content px-5 pb-[calc(var(--tab-h,60px)+env(safe-area-inset-bottom)+28px)] pt-5',
          'sm:px-[30px] lg:px-12 lg:pb-12 lg:pt-10',
        )}
      >
        <div className="animate-fade-up" key={pathname}>
          <Outlet />
        </div>
      </main>

      {activeRole && (
        <button
          onClick={() =>
            openFor({ roleId: activeRole.id, title: `Something changed in ${activeRole.name}` })
          }
          aria-label={`Record a change for ${activeRole.name}`}
          className="fixed bottom-[calc(var(--tab-h,60px)+env(safe-area-inset-bottom)+16px)] right-[18px] z-[55] grid h-[46px] w-[46px] place-items-center rounded-[14px] bg-[color:var(--primary-bg)] text-[color:var(--primary-fg)] shadow-card lg:hidden"
        >
          <Plus className="h-[21px] w-[21px]" />
        </button>
      )}

      <TabBar />
      <UpdateSheet />
      <CommandPalette />
    </div>
  )
}
