'use client'

import { ShieldAlert } from 'lucide-react'

import { useSession } from '@/components/layout/SessionProvider'

/** شريط يظهر للمستخدم الموقوف داخل التطبيق مع سبب الإيقاف ومدته. */
export function SuspensionBanner() {
  const { user } = useSession()
  if (!user?.isSuspended) return null

  const until = user.suspendedUntil
    ? ` حتى ${new Date(user.suspendedUntil).toLocaleDateString('ar-LY', { dateStyle: 'medium' })}`
    : ' بصفة دائمة'
  const reason = user.suspendReason?.trim() || 'مخالفة ميثاق رَواق'

  return (
    <div
      role="status"
      className="flex items-start gap-2.5 border-b border-crimson/30 bg-crimson/10 px-4 py-3 text-[13px] leading-relaxed text-crimson sm:px-5"
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
      <p>
        حسابك موقوف{until}. السبب: {reason}. لا يمكنك النشر أو التفاعل أو إرسال الرسائل أثناء الإيقاف.
      </p>
    </div>
  )
}
