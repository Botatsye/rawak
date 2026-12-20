'use client'

import { useEffect, useState } from 'react'
import { Bell, BellOff, Loader2 } from 'lucide-react'

import { useToast } from '@/components/ui/Toast'
import type { PushPreferences } from '@/lib/push/types'
import { cn } from '@/lib/utils'

interface PushSettingsCardProps {
  publicKey: string | null
  ready: boolean
  initialPreferences: PushPreferences
}

const PREFERENCE_ROWS: { key: keyof PushPreferences; label: string; hint: string }[] = [
  { key: 'on_reply', label: 'الردود', hint: 'عندما يردّ عليك أحد على تدوينة.' },
  { key: 'on_mention', label: 'الإشارات', hint: 'عندما يذكرك أحد في تدوينة.' },
  { key: 'on_message', label: 'الرسائل الخاصة', hint: 'عندما تصلك رسالة خاصة جديدة.' },
  { key: 'on_follow', label: 'المتابعات', hint: 'عندما يتابعك حساب جديد.' },
  { key: 'on_like', label: 'الإعجابات', hint: 'عندما يعجب أحد بتدوينة (متوقف افتراضياً).' },
]

function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  const output = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index)
  }
  return output
}

function bufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index])
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** قسم إشعارات المتصفح في صفحة الإعدادات. */
export function PushSettingsCard({
  publicKey,
  ready,
  initialPreferences,
}: PushSettingsCardProps) {
  const toast = useToast()
  const [preferences, setPreferences] = useState<PushPreferences>(initialPreferences)
  const [supported, setSupported] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [savingKey, setSavingKey] = useState<keyof PushPreferences | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const isSupported =
      'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    setSupported(isSupported)
    if (!isSupported) {
      setChecking(false)
      return
    }

    let cancelled = false
    void navigator.serviceWorker
      .getRegistration('/')
      .then(async (registration) => {
        if (cancelled) return
        const subscription = registration ? await registration.pushManager.getSubscription() : null
        if (cancelled) return
        setSubscribed(Boolean(subscription))
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setChecking(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const enable = async () => {
    if (busy || !publicKey) return
    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        toast('لم يُسمح بالإشعارات من المتصفح.', 'error')
        return
      }

      const registration =
        (await navigator.serviceWorker.getRegistration('/')) ??
        (await navigator.serviceWorker.register('/sw.js', { scope: '/' }))
      await navigator.serviceWorker.ready

      const existing = await registration.pushManager.getSubscription()
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }))

      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          keys: {
            p256dh: bufferToBase64Url(subscription.getKey('p256dh')),
            auth: bufferToBase64Url(subscription.getKey('auth')),
          },
          userAgent: navigator.userAgent,
        }),
      })
      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null

      if (!response.ok || !result?.ok) {
        if (!existing) await subscription.unsubscribe().catch(() => undefined)
        toast(result?.error ?? 'تعذّر تفعيل الإشعارات.', 'error')
        return
      }

      setSubscribed(true)
      toast('تم تفعيل إشعارات المتصفح على هذا الجهاز.', 'success')
    } catch {
      toast('تعذّر تفعيل الإشعارات على هذا المتصفح.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const disable = async () => {
    if (busy) return
    setBusy(true)
    try {
      const registration = await navigator.serviceWorker.getRegistration('/')
      const subscription = registration ? await registration.pushManager.getSubscription() : null
      if (subscription) {
        await fetch('/api/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => undefined)
        await subscription.unsubscribe().catch(() => undefined)
      }
      setSubscribed(false)
      toast('تم إيقاف إشعارات المتصفح على هذا الجهاز.', 'success')
    } finally {
      setBusy(false)
    }
  }

  const updatePreference = async (key: keyof PushPreferences, value: boolean) => {
    if (savingKey) return
    const previous = preferences
    setPreferences({ ...previous, [key]: value })
    setSavingKey(key)

    try {
      const response = await fetch('/api/push/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      })
      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null
      if (!response.ok || !result?.ok) {
        setPreferences(previous)
        toast(result?.error ?? 'تعذّر حفظ التفضيل.', 'error')
      }
    } catch {
      setPreferences(previous)
      toast('تعذّر حفظ التفضيل.', 'error')
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <section>
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
        <Bell className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
        إشعارات المتصفح
      </h2>
      <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">
        استلم تنبيهات الردود والرسائل والمتابعات على هذا الجهاز، حتى عندما يكون رَواق مغلقاً.
      </p>

      {!ready ? (
        <p className="mt-3 rounded-editorial border border-line bg-surface/55 px-3.5 py-3 text-[12px] leading-relaxed text-ink-muted">
          إشعارات الدفع غير مُهيأة على الخادم بعد.
        </p>
      ) : !supported ? (
        <p className="mt-3 rounded-editorial border border-line bg-surface/55 px-3.5 py-3 text-[12px] leading-relaxed text-ink-muted">
          هذا المتصفح لا يدعم إشعارات الدفع.
        </p>
      ) : !publicKey ? (
        <p className="mt-3 rounded-editorial border border-line bg-surface/55 px-3.5 py-3 text-[12px] leading-relaxed text-ink-muted">
          مفتاح الإشعارات العامة غير مضبوط؛ فعّل الإشعارات من الخادم أولاً.
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-editorial border border-line bg-surface/55 px-3.5 py-3">
            <div className="flex items-center gap-2 text-[12px] leading-relaxed text-ink-soft">
              {subscribed ? (
                <Bell className="h-4 w-4 shrink-0 text-accent-text" strokeWidth={1.75} />
              ) : (
                <BellOff className="h-4 w-4 shrink-0 text-ink-faint" strokeWidth={1.75} />
              )}
              {checking
                ? 'جارٍ التحقق من حالة الجهاز…'
                : subscribed
                  ? 'الإشعارات مفعّلة على هذا الجهاز.'
                  : 'الإشعارات متوقفة على هذا الجهاز.'}
            </div>

            {checking ? null : subscribed ? (
              <button
                type="button"
                onClick={() => void disable()}
                disabled={busy}
                className="btn-ghost min-h-9 px-3 text-[12px] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : null}
                إيقاف الإشعارات
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void enable()}
                disabled={busy}
                className="btn-primary min-h-9 px-3 text-[12px] disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : null}
                تفعيل الإشعارات
              </button>
            )}
          </div>

          <div className="mt-3 flex items-start justify-between gap-3 rounded-editorial border border-line px-3.5 py-3">
            <div className="min-w-0">
              <span className="block text-[13px] font-medium text-ink">تفضيلات التنبيهات</span>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-muted">
                {preferences.enabled
                  ? 'اختر الأحداث التي تصلك إشعارات عنها.'
                  : 'الإشعارات متوقفة كلياً من الإعداد.'}
              </span>
            </div>
            <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[12px] text-ink-soft">
              <input
                type="checkbox"
                checked={preferences.enabled}
                disabled={savingKey !== null}
                onChange={(event) => void updatePreference('enabled', event.target.checked)}
                className="h-3.5 w-3.5 accent-[rgb(var(--accent-primary))]"
              />
              مفعّلة
            </label>
          </div>

          <ul
            className={cn(
              'mt-2 divide-y divide-line rounded-editorial border border-line',
              !preferences.enabled && 'opacity-55',
            )}
          >
            {PREFERENCE_ROWS.map((row) => (
              <li key={row.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="block text-[13px] font-medium text-ink">{row.label}</span>
                  <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-muted">
                    {row.hint}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={preferences[row.key]}
                  disabled={!preferences.enabled || savingKey !== null}
                  onChange={(event) => void updatePreference(row.key, event.target.checked)}
                  aria-label={`تنبيهات ${row.label}`}
                  className="h-3.5 w-3.5 shrink-0 accent-[rgb(var(--accent-primary))]"
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
