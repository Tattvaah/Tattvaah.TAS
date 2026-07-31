import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Avatar } from '@/components/ui/Avatar'
import { useTheme } from '@/theme/useTheme'
import { useAuth } from '@/auth/AuthContext'
import { useStore } from '@/store/useStore'
import { services } from '@/services/api'
import { useToast } from '@/contexts/ToastContext'
import { cn } from '@/lib/cn'

export function SettingsPage() {
  const { theme, setTheme } = useTheme()
  const { user, signOut } = useAuth()
  const org = useStore((d) => d.org)
  const users = useStore((d) => d.users)
  const navigate = useNavigate()
  const toast = useToast()
  const [confirmReset, setConfirmReset] = useState(false)

  return (
    <div>
      <PageHeader eyebrow="Workspace" answer="Settings." support={`${org.name} · ${org.headcount.toLocaleString()} people`} />

      {/* These live in the sidebar on desktop; phones reach them here. */}
      <section className="mt-8 lg:hidden">
        <h2 className="mb-1.5 text-[13px] font-semibold text-muted">More</h2>
        <div className="flex flex-col">
          {[
            { to: '/learn', title: 'What is TAS One Role?', note: 'A five-minute introduction' },
            { to: '/declined', title: 'Held-back changes', note: 'What was stopped, and why' },
          ].map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="flex items-center gap-3 border-t border-line -mx-2 rounded-lg px-2 py-4 transition-colors first:border-t-0 hover:bg-surface-2"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-medium">{l.title}</div>
                <div className="mt-0.5 text-[13px] text-faint">{l.note}</div>
              </div>
              <ChevronRight className="h-[17px] w-[17px] text-faint opacity-70" />
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-1.5 text-[13px] font-semibold text-muted">You</h2>
        <div className="flex items-center gap-3 border-t border-line py-4">
          <Avatar initials={user?.initials ?? '—'} name={user?.name} />
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-medium">{user?.name}</div>
            <div className="mt-0.5 text-[13px] text-faint">
              {user?.title} · {user?.email}
            </div>
          </div>
          <Button
            variant="ghost"
            className="h-[36px] px-3.5 text-[13px]"
            onClick={() => {
              signOut()
              navigate('/signin', { replace: true })
            }}
          >
            Sign out
          </Button>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-1.5 text-[13px] font-semibold text-muted">Appearance</h2>
        <div className="flex items-center justify-between gap-4 border-t border-line py-4">
          <div>
            <div className="text-[14.5px] font-medium">Theme</div>
            <div className="mt-0.5 text-[13px] text-faint">Light is calmer for daytime; dark for low light.</div>
          </div>
          <div className="inline-flex gap-0.5 rounded-[11px] bg-surface-2 p-[3px]">
            {(['light', 'dark'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className={cn(
                  'rounded-lg px-3.5 py-2 text-[13px] font-medium capitalize transition-colors',
                  theme === t ? 'bg-surface text-ink shadow-sm2' : 'text-muted hover:text-ink',
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-1.5 text-[13px] font-semibold text-muted">People in this workspace</h2>
        <div className="flex flex-col">
          {users.map((u) => (
            <div key={u.id} className="flex items-center gap-3 border-t border-line py-3.5">
              <Avatar initials={u.initials} name={u.name} />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">{u.name}</div>
                <div className="mt-0.5 text-[12.5px] text-faint">{u.title}</div>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wide text-faint">{u.role}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-1.5 text-[13px] font-semibold text-muted">Demonstration workspace</h2>
        <div className="flex items-center justify-between gap-4 border-t border-line py-4">
          <div className="min-w-0">
            <div className="text-[14.5px] font-medium">Restore the example data</div>
            <div className="mt-0.5 max-w-[46ch] text-[13px] leading-snug text-faint">
              Puts every role, approval and update back to how it started. Useful before a demo.
            </div>
          </div>
          <Button variant="ghost" className="h-[36px] flex-none px-3.5 text-[13px]" onClick={() => setConfirmReset(true)}>
            Restore
          </Button>
        </div>
      </section>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Restore the example data?"
        description="Any changes you made while exploring will be replaced with the original demonstration workspace."
        footer={
          <>
            <Button
              className="flex-1"
              onClick={() => {
                services.resetDemo()
                setConfirmReset(false)
                toast.show('Demonstration workspace restored')
                navigate('/')
              }}
            >
              Restore
            </Button>
            <Button variant="ghost" className="flex-1" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
          </>
        }
      />
    </div>
  )
}
