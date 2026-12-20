'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { AtSign, Check, LogOut, RotateCcw, ScrollText, ShieldAlert, ShieldCheck, Users, VolumeX } from 'lucide-react'

import { InstallPwaBanner } from '@/components/pwa/InstallPwaBanner'
import { PushSettingsCard } from '@/components/settings/PushSettingsCard'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { FeatureHint, useFeatureHints } from '@/components/ui/FeatureHints'
import { signOutAction } from '@/lib/actions/auth'
import { unblockUserAction } from '@/lib/actions/moderation'
import { unmuteUserAction } from '@/lib/actions/relations'
import { changeUsernameAction, updateDmPrivacyAction } from '@/lib/actions/profile'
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
  mutedUsers?: BlockedUser[]
  isStaff?: boolean
  pushPublicKey: string | null
  pushReady: boolean
  pushPreferences: PushPreferences
  currentUsername?: string
  usernameChangedAt?: string | null
  isAdmin?: boolean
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
  mutedUsers = [],
  isStaff = false,
  pushPublicKey,
  pushReady,
  pushPreferences,
  currentUsername = '',
  usernameChangedAt = null,
  isAdmin = false,
}: SettingsPanelProps) {
  const toast = useToast()
  const [, startTransition] = useTransition()
  const [privacy, setPrivacy] = useState(dmPrivacy)
  const [blocked, setBlocked] = useState(blockedUsers)
  const [muted, setMuted] = useState(mutedUsers)
  const [saving, setSaving] = useState(false)
  const [username, setUsername] = useState(currentUsername)
  const [usernamePending, setUsernamePending] = useState(false)
  const [usernameError, setUsernameError] = useState<string | null>(null)
  const hints = useFeatureHints()

  const [daysRemaining, setDaysRemaining] = useState<number | null>(null)

  useEffect(() => {
    if (isAdmin || !usernameChangedAt) {
      setDaysRemaining(null)
      return
    }
    const changed = new Date(usernameChangedAt).getTime()
    const remaining = Math.ceil((changed + 14 * 24 * 60 * 60 * 1000 - Date.now()) / (24 * 60 * 60 * 1000))
    setDaysRemaining(remaining > 0 ? remaining : null)
  }, [usernameChangedAt, isAdmin])

  const handleChangeUsername = async () => {
    setUsernameError(null)
    if (!username.trim() || username.trim() === currentUsername) {
      setUsernameError('أدخل اسماً مختلفاً عن الحالي.')
      return
    }
    setUsernamePending(true)
    try {
      const result = await changeUsernameAction(username.trim())
      if (!result.ok) {
        setUsernameError(result.error)
        toast(result.error, 'error')
        return
      }
      toast(result.message ?? 'تم تغيير اسم المستخدم.', 'success')
      const next = result.data.username
      setUsername(next)
      // توجيه للملف الشخصي الجديد
      window.location.href = `/profile/${next}`
    } finally {
      setUsernamePending(false)
    }
  }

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

  const unmute = async (user: BlockedUser) => {
    const result = await unmuteUserAction(user.id)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    setMuted((previous) => previous.filter((entry) => entry.id !== user.id))
    toast(result.message ?? 'تم إلغاء الكتم.', 'success')
  }

  return (
    <div className="space-y-8 px-4 py-6 sm:px-5">
      <InstallPwaBanner />

      <PushSettingsCard
        publicKey={pushPublicKey}
        ready={pushReady}
        initialPreferences={pushPreferences}
      />

      {/* اسم المستخدم */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <AtSign className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
          اسم المستخدم
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
          يمكنك تغيير اسم المستخدم مرة كل 14 يوماً. تغيير الاسم يغيّر رابط ملفك الشخصي واسم الدخول.
        </p>

        <FeatureHint
          id="username_change_v1"
          title="تغيير اسم المستخدم"
          description="يمكنك تغيير اسمك (مع فترة انتظار 14 يوماً)."
        >
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                id="settings-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                dir="ltr"
                className="field flex-1"
                placeholder="username"
                aria-label="اسم المستخدم"
                aria-invalid={Boolean(usernameError)}
                aria-describedby={usernameError ? 'settings-username-error' : undefined}
                disabled={usernamePending}
              />
              <button
                type="button"
                onClick={() => void handleChangeUsername()}
                disabled={usernamePending || daysRemaining !== null}
                className="btn-primary"
              >
                {usernamePending ? 'جارٍ…' : 'تغيير'}
              </button>
            </div>
            {daysRemaining !== null ? (
              <p className="text-[12px] text-ink-muted">
                يمكنك تغيير اسم المستخدم بعد {daysRemaining} يوماً.
              </p>
            ) : null}
            {usernameError ? (
              <p id="settings-username-error" role="alert" className="text-[12px] text-crimson">
                {usernameError}
              </p>
            ) : null}
          </div>
        </FeatureHint>
      </section>

      {/* إعادة عرض تلميحات الاستخدام */}
      <section>
        <button
          type="button"
          onClick={() => void hints.resetHints()}
          className="btn-ghost"
        >
          <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
          إعادة عرض تلميحات الاستخدام
        </button>
      </section>

      {/* خصوصية الرسائل الخاصة */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <ShieldAlert className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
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
                      <span className="rounded-editorial border border-accent/40 px-1.5 py-0.5 text-[10px] text-accent-text">
                        موصى به
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-muted">
                    {option.hint}
                  </span>
                </span>
                {active ? (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" strokeWidth={2} />
                ) : null}
              </label>
            )
          })}
        </div>
      </section>

      {/* الحسابات المحظورة */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <Users className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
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
                    className="block truncate text-[13px] font-medium text-ink hover:text-accent-text"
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

      {/* الحسابات المكتومة */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <VolumeX className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
          الحسابات المكتومة
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
          الكتم يخفي تدوينات الحساب وإشعاراته عنك وحدك، من دون أن يعرف الطرف الآخر.
        </p>

        {muted.length === 0 ? (
          <EmptyState
            icon={VolumeX}
            title="لا توجد حسابات مكتومة"
            description="يمكنك كتم أي حساب من قائمة خيارات تدويناته أو من ملفه الشخصي."
          />
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-editorial border border-line">
            {muted.map((user) => (
              <li key={user.id} className="flex items-center gap-3 px-3.5 py-3">
                <Avatar
                  src={publicMediaUrl(user.avatar_path, 'avatars')}
                  name={user.full_name}
                  size={38}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/profile/${user.username}`}
                    className="block truncate text-[13px] font-medium text-ink hover:text-accent-text"
                  >
                    {user.full_name}
                  </Link>
                  <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                    @{user.username}
                  </span>
                </div>
                <button type="button" onClick={() => void unmute(user)} className="btn-ghost">
                  إلغاء الكتم
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isStaff ? (
        <section>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <ShieldCheck className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
            لوحة الإشراف
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
            مراجعة البلاغات وإدارة الحسابات والمحتوى.
          </p>
          <Link href="/admin" className="btn-ghost mt-3">
            فتح لوحة الإشراف
          </Link>
        </section>
      ) : null}

      {/* الميثاق */}
      <section>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <ScrollText className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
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
