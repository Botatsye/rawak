'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { Modal } from '@/components/ui/Modal'
import { useSession } from '@/components/layout/SessionProvider'
import { createClient } from '@/lib/supabase/client'
import type { Gender } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const OPTIONS: { value: Gender; label: string; hint: string }[] = [
  { value: 'male', label: 'ذكر', hint: 'تُعرض بجانب اسمك.' },
  { value: 'female', label: 'أنثى', hint: 'تُعرض بجانب اسمك.' },
]

/**
 * نافذة إلزامية للحسابات القديمة التي لم يُحدَّد جنسها بعد.
 * تظهر عند الدخول وتُعيَّن مرة واحدة فقط عبر set_initial_gender.
 */
export function GenderOnboarding() {
  const { user } = useSession()
  const router = useRouter()
  const [selected, setSelected] = useState<Gender | null>(null)
  const [pending, setPending] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user || user.gender !== null || saved) return null

  const save = async () => {
    if (!selected || pending) return
    setPending(true)
    setError(null)
    try {
      const supabase = createClient()
      const { error: rpcError } = await supabase.rpc('set_initial_gender', { p_gender: selected })
      if (rpcError) {
        const message = rpcError.message ?? ''
        setError(
          /[\u0600-\u06FF]/.test(message)
            ? message
            : 'تعذّر حفظ الاختيار؛ يرجى المحاولة مجدداً.',
        )
        setPending(false)
        return
      }
      await supabase.auth.refreshSession()
      // أغلق النافذة فوراً؛ تحديث الخادم يعيد قيمة gender الجديدة.
      setSaved(true)
      setPending(false)
      router.refresh()
    } catch {
      setError('تعذّر حفظ الاختيار؛ تحقّق من اتصالك ثم أعد المحاولة.')
      setPending(false)
    }
  }

  return (
    <Modal
      open
      onClose={() => {}}
      dismissable={false}
      hideClose
      size="sm"
      title="اختر الجنس"
      description="يُطلب هذا الاختيار مرة واحدة فقط، ولا يمكن تغييره لاحقاً من حسابك."
      footer={
        <button
          type="button"
          onClick={() => void save()}
          disabled={!selected || pending}
          className="btn-primary min-w-[112px] justify-center"
        >
          {pending ? 'جارٍ الحفظ…' : 'تأكيد'}
        </button>
      }
    >
      <div className="space-y-3">
        <div role="radiogroup" aria-label="الجنس" className="grid grid-cols-2 gap-2.5">
          {OPTIONS.map((option) => {
            const active = selected === option.value
            return (
              <label
                key={option.value}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-1 rounded-editorial border px-3 py-3.5 text-center transition',
                  active
                    ? 'border-accent/60 bg-accent/[0.07] text-ink'
                    : 'border-line text-ink-soft hover:border-line-strong hover:bg-surface',
                )}
              >
                <input
                  type="radio"
                  name="initial-gender"
                  value={option.value}
                  checked={active}
                  onChange={() => setSelected(option.value)}
                  disabled={pending}
                  className="sr-only"
                />
                <span className="text-[14px] font-medium">{option.label}</span>
                <span className="text-[11px] text-ink-faint">{option.hint}</span>
              </label>
            )
          })}
        </div>
        {error ? (
          <p role="alert" className="text-[12px] leading-relaxed text-crimson">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
