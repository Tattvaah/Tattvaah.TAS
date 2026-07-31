import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

export interface UpdateTarget {
  triggerId?: string
  roleId: string
  title: string
}

interface UpdateSheetContextValue {
  isOpen: boolean
  target: UpdateTarget | null
  openFor: (target: UpdateTarget) => void
  close: () => void
}

const UpdateSheetContext = createContext<UpdateSheetContextValue | null>(null)

export function UpdateSheetProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<UpdateTarget | null>(null)
  const openFor = useCallback((t: UpdateTarget) => setTarget(t), [])
  const close = useCallback(() => setTarget(null), [])
  const value = useMemo(
    () => ({ isOpen: target !== null, target, openFor, close }),
    [target, openFor, close],
  )
  return <UpdateSheetContext.Provider value={value}>{children}</UpdateSheetContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUpdateSheet() {
  const ctx = useContext(UpdateSheetContext)
  if (!ctx) throw new Error('useUpdateSheet must be used within UpdateSheetProvider')
  return ctx
}
