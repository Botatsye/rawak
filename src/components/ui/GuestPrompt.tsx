'use client'

import Link from 'next/link'
import { LogIn, UserPlus } from 'lucide-react'

import { Modal } from '@/components/ui/Modal'

interface GuestPromptProps {
  open: boolean
  onClose: () => void
  /** الإجراء الذي حاول الزائر تنفيذه */
  action?: string
}

/** نافذة ترحيب الزائر وتوجيهه إلى تسجيل الدخول أو إنشاء حساب */
export function GuestPrompt({ open, onClose, action }: GuestPromptProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="أهلاً بك في رَواق"
      description="سجّل الدخول لتتفاعل مع التدوينات وتشارك في النقاش."
      size="sm"
      footer={
        <>
          <Link href="/login" onClick={onClose} className="btn-ghost">
            <LogIn className="h-4 w-4" strokeWidth={1.75} />
            تسجيل الدخول
          </Link>
          <Link href="/register" onClick={onClose} className="btn-primary">
            <UserPlus className="h-4 w-4" strokeWidth={1.75} />
            إنشاء حساب
          </Link>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-soft">
        {action
          ? `«${action}» يتطلّب حساباً في رَواق. التسجيل مجاني، ويكفيه موافقتك على الميثاق.`
          : 'التسجيل مجاني، ويكفيه موافقتك على الميثاق.'}
      </p>
    </Modal>
  )
}
