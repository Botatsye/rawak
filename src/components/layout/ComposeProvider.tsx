'use client'

import { createContext, useContext, useMemo, useState } from 'react'

import { Modal } from '@/components/ui/Modal'
import { PostComposer } from '@/components/post/PostComposer'

interface ComposeValue {
  open: boolean
  openCompose: () => void
  closeCompose: () => void
}

const ComposeContext = createContext<ComposeValue | null>(null)

/**
 * مزوّد نافذة «تدوينة جديدة»:
 * تفتح من زر الشريط الجانبي أو من زر عائم في واجهة الموبايل.
 */
export function ComposeProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)

  const value = useMemo<ComposeValue>(
    () => ({
      open,
      openCompose: () => setOpen(true),
      closeCompose: () => setOpen(false),
    }),
    [open],
  )

  return (
    <ComposeContext.Provider value={value}>
      {children}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="تدوينة جديدة"
        description="اكتب فكرة نافعة، أو ابدأ نقاشاً هادئاً مع مجتمع رَواق."
        size="lg"
      >
        <PostComposer onSuccess={() => setOpen(false)} />
      </Modal>
    </ComposeContext.Provider>
  )
}

export function useCompose(): ComposeValue {
  const context = useContext(ComposeContext)
  if (!context) {
    throw new Error('useCompose يجب أن يُستخدم داخل ComposeProvider')
  }
  return context
}
