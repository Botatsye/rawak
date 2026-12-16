'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { Check, LogOut, ScrollText, ShieldAlert, Users } from 'lucide-react'

import { InstallPwaBanner } from '@/components/pwa/InstallPwaBanner'
import { PushSettingsCard } from '@/components/settings/PushSettingsCard'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { signOutAction } from '@/lib/actions/auth'
import { unblockUserAction } from '@/lib/actions/moderation'
import { updateDmPrivacyAction } from '@/lib/actions/profile'
import { publicMediaUrl } from '@/lib/storage'
import type { PushPreferences } from '@/lib/push/types'
import { cn } from '@/lib/utils'

export interface BlockedUser {
  id: string
  username: string
  full_name: string
  avatar_path: string | null
}

interface SettingsPanelProps {
  dmPrivacy: 'following_only' | 'everyone' | 'closed'
  blockedUsers: BlockedUser[]
  pushPublicKey: string | null
  pushReady: boolean
  pushPreferences: PushPreferences
}

const PRIVACY_OPTIONS: {
  value: 'following_only' | 'everyone' | 'closed'
  label: string
  hint: string
  recommended?: boolean
}[] = [
  {
    value: 'following_only',
    label: 'من أتابعهم فقط',
    hint: 'لا يستطيع بدء محادثة معك إلا من تتابعهم. الخيار الموصى به.',
    recommended: true,
  },
  {
    value: 'everyone',
    label: 'الجميع',
    hint: 'يستطيع أي حساب مسجَّل مراسلتك ما لم يكن قد حظرته.',
  },
  {
    value: 'closed',
    label: 'إغلاق الرسائل الخاصة تماماً',
    hint: 'لا يمكن لأحد بدء محادثة معك أو إرسال رسائل إليك.',
  },
]

export function SettingsPanel({
  dmPrivacy,
  blockedUsers,
  pushPublicKey,
  pushReady,
  pushPreferences,
}: SettingsPanelProps) {
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [privacy, setPrivacy] = useState(dmPrivacy)
  const [blocked, setBlocked] = useState(blockedUsers)
  const [saving, setSaving] = useState(false)

  const choosePrivacy = (value: 'following_only' | 'everyone' | 'closed') => {
    const previous = privacy
    setPrivacy(value)
    setSaving(true)

    startTransition(async () => {
      const result = await updateDmPrivacyAction(value)
      setSaving(false)

      if (!result.ok) {
        setPrivacy(previous)
        toast(result.error, 'error')
        return
      }
      toast(result.message ?? 'تم تحديث خصوصية الرسائل الخاصة.', 'success')
    })
  }

  const unblock = async (user: BlockedUser) => {
    const result = await unblockUserAction(user.id)

    if (!result.ok) {
      toast(result.error, 'error')
      return
    }

    setBlocked((previous) => previous.filter((entry) => entry.id !== user.id))
    toast(result.message ?? 'تم رفع الحظر.', 'success')
  }

  return (
    <div className="space-y-8 px-4 py-6 sm:px-5">
      <InstallPwaBanner />

      <PushSettingsCard
        publicKey={pushPublicKey}
        ready={pushReady}
        initialPreferences={pushPreferences}
      />

      {/* خصوصية الرسائل الخاصة */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <ShieldAlert className="h-4 w-4 text-accent" strokeWidth={1.75} />
          خصوصية الرسائل الخاصة
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
          تحكم فيمن يستطيع بدء محادثة معك. التغيير يُحفظ فوراً.
        </p>

        <div className="mt-3 space-y-2">
          {PRIVACY_OPTIONS.map((option) => {
            const active = privacy === option.value
            return (
              <label
                key={option.value}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-editorial border px-3.5 py-3 transition',
                  active
                    ? 'border-accent/60 bg-accent/[0.07]'
                    : 'border-line hover:border-line-strong hover:bg-surface',
                )}
              >
                <input
                  type="radio"
                  name="dm-privacy"
                  checked={active}
                  onChange={() => choosePrivacy(option.value)}
                  disabled={saving}
                  className="mt-1 h-3.5 w-3.5 accent-[rgb(var(--accent-primary))]"
                />
                <span className="flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-ink">{option.label}</span>
                    {option.recommended ? (
                      <span className="rounded-editorial border border-accent/40 px-1.5 py-0.5 text-[10px] text-accent">
                        موصى به
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-muted">
                    {option.hint}
                  </span>
                </span>
                {active ? (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
                ) : null}
              </label>
            )
          })}
        </div>
      </section>

      {/* الحسابات المحظورة */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <Users className="h-4 w-4 text-accent" strokeWidth={1.75} />
          الحسابات المحظورة
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
          الحسابات التي حظرتها لا ترى تدويناتك، ولا يمكنها مراسلتك أو الرد عليك.
        </p>

        {blocked.length === 0 ? (
          <EmptyState
            icon={Users}
            title="لا توجد حسابات محظورة"
            description="يمكنك حظر أي مستخدم من ملفه الشخصي أو من قائمة خيارات أي تدوينة."
          />
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-editorial border border-line">
            {blocked.map((user) => (
              <li key={user.id} className="flex items-center gap-3 px-3.5 py-3">
                <Avatar
                  src={publicMediaUrl(user.avatar_path, 'avatars')}
                  name={user.full_name}
                  size={38}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/profile/${user.username}`}
                    className="block truncate text-[13px] font-medium text-ink hover:text-accent"
                  >
                    {user.full_name}
                  </Link>
                  <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                    @{user.username}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void unblock(user)}
                  className="btn-ghost"
                >
                  إلغاء الحظر
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* الميثاق */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <ScrollText className="h-4 w-4 text-accent" strokeWidth={1.75} />
          ميثاق رَواق الأخلاقي
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
          المبادئ التي تحكم محتواك ومحتوى غيرك داخل المنصة.
        </p>
        <Link href="/charter" className="btn-ghost mt-3">
          قراءة الميثاق
        </Link>
      </section>

      {/* الجلسة */}
      <section className="border-t border-line pt-6">
        <h2 className="text-[15px] font-semibold text-ink">الجلسة والحساب</h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
          تسجيل الخروج ينهي جلستك على هذا الجهاز.
        </p>
        <form action={signOutAction} className="mt-3">
          <button type="submit" className="btn-danger">
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            تسجيل الخروج
          </button>
        </form>
      </section>
    </div>
  )
}
