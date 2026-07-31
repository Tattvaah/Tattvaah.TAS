import { Bell, Home, Inbox, Lightbulb, Settings, ShieldCheck } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Shown in the mobile bottom bar (max 4). */
  primary?: boolean
  /** Which store counter drives the unread dot. */
  badge?: 'triggers' | 'notifications'
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Roles', icon: Home, primary: true },
  { to: '/inbox', label: 'Needs you', icon: Inbox, primary: true, badge: 'triggers' },
  { to: '/notifications', label: 'Updates', icon: Bell, primary: true, badge: 'notifications' },
  { to: '/declined', label: 'Safeguards', icon: ShieldCheck },
  { to: '/learn', label: 'What is this?', icon: Lightbulb },
  { to: '/settings', label: 'Settings', icon: Settings, primary: true },
]
