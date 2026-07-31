import { useNavigate } from 'react-router-dom'
import { Check, ChevronRight, Clock } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { Button } from '@/components/ui/Button'
import { useStore } from '@/store/useStore'
import { services } from '@/services/api'
import { useUpdateSheet } from '@/contexts/UpdateSheetContext'
import { useToast } from '@/contexts/ToastContext'
import { byNewest, timeAgo } from '@/lib/format'
import { cn } from '@/lib/cn'

export function InboxPage() {
  const triggers = useStore((d) => d.triggers.filter((t) => t.status === 'open').sort(byNewest('createdISO')))
  const { openFor } = useUpdateSheet()
  const toast = useToast()
  const navigate = useNavigate()

  return (
    <div>
      <PageHeader
        eyebrow="Today"
        answer={triggers.length === 0 ? 'Nothing needs you.' : `${triggers.length} things need you.`}
        support={
          triggers.length === 0
            ? 'We are still watching your roles. Anything meaningful will appear here.'
            : "Each takes about a minute. We'll walk you through the change and record it."
        }
      />

      {triggers.length === 0 ? (
        <div className="mt-7">
          <EmptyState
            title="You're all caught up"
            description="When something meaningful changes in one of your roles, it shows up here first."
            action={
              <Button variant="ghost" onClick={() => navigate('/')}>
                Back to roles
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-6 flex flex-col">
          {triggers.map((t) => (
            <div key={t.id} className="border-t border-line py-[18px] first:border-t-0">
              <div className="flex items-center gap-3.5">
                <span
                  className={cn('h-2 w-2 flex-none rounded-full', t.severity === 'bad' ? 'bg-bad' : 'bg-warn')}
                />
                <button
                  onClick={() =>
                    t.title.toLowerCase().includes('hiring check')
                      ? navigate(`/roles/${t.roleId}/hiring`)
                      : openFor({ triggerId: t.id, roleId: t.roleId, title: t.title })
                  }
                  className="-my-1 min-w-0 flex-1 rounded-lg py-1 text-left transition-colors hover:bg-surface-2"
                >
                  <div className="text-[15px] font-[550] tracking-tight">{t.title}</div>
                  <div className="mt-0.5 text-[13px] text-faint">
                    {t.roleName} · {t.note} · {timeAgo(t.createdISO)}
                  </div>
                </button>
                <ChevronRight className="hidden h-[18px] w-[18px] text-faint opacity-70 sm:block" />
              </div>
              <div className="mt-3 flex gap-2 pl-[22px]">
                <Button
                  variant="ghost"
                  className="h-[34px] px-3 text-[13px]"
                  onClick={() =>
                    t.title.toLowerCase().includes('hiring check')
                      ? navigate(`/roles/${t.roleId}/hiring`)
                      : openFor({ triggerId: t.id, roleId: t.roleId, title: t.title })
                  }
                >
                  <Check className="h-3.5 w-3.5" /> Review
                </Button>
                <Button
                  variant="ghost"
                  className="h-[34px] px-3 text-[13px]"
                  onClick={() => {
                    services.resolveTrigger(t.id, 'deferred')
                    toast.show('Deferred — we will raise it again at the next review')
                  }}
                >
                  <Clock className="h-3.5 w-3.5" /> Defer
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
