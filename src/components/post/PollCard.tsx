'use client'

import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'

import { GuestPrompt } from '@/components/ui/GuestPrompt'
import { useToast } from '@/components/ui/Toast'
import { useSession } from '@/components/layout/SessionProvider'
import { castPollVoteAction } from '@/lib/actions/posts'
import type { PollOptionView, PollView } from '@/lib/database.types'
import { arabicPlural, cn } from '@/lib/utils'

interface PollCardProps {
  poll: PollView
  /** تعطيل التفاعل داخل بطاقة معاينة */
  disabled?: boolean
}

function votesLabel(count: number): string {
  if (count === 0) return 'لا أصوات'
  return arabicPlural(count, 'صوت واحد', 'صوتان', 'أصوات', 'صوتاً')
}

/** الوقت المتبقي بصياغة عربية موجزة */
function timeLeft(expiresAt: string, now: number): string {
  const remaining = new Date(expiresAt).getTime() - now
  if (!Number.isFinite(remaining) || remaining <= 0) return 'انتهى التصويت'

  const minutes = Math.floor(remaining / 60000)
  if (minutes < 60) return `يتبقى ${minutes} دقيقة`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    if (hours === 1) return 'يتبقى ساعة'
    if (hours === 2) return 'يتبقى ساعتان'
    if (hours <= 10) return `يتبقى ${hours} ساعات`
    return `يتبقى ${hours} ساعة`
  }

  const days = Math.floor(hours / 24)
  if (days === 1) return 'يتبقى يوم'
  if (days === 2) return 'يتبقى يومان'
  if (days <= 10) return `يتبقى ${days} أيام`
  return `يتبقى ${days} يوماً`
}

/** بطاقة الاستطلاع: تصويت، ثم أشرطة نسب تنطلق من اليمين */
export function PollCard({ poll, disabled = false }: PollCardProps) {
  const toast = useToast()
  const { isSignedIn } = useSession()

  const [options, setOptions] = useState<PollOptionView[]>(poll.options)
  const [total, setTotal] = useState(poll.total_votes)
  const [myOption, setMyOption] = useState<string | null>(poll.my_option_id)
  const [busy, setBusy] = useState(false)
  const [guestPrompt, setGuestPrompt] = useState(false)
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    setOptions(poll.options)
    setTotal(poll.total_votes)
    setMyOption(poll.my_option_id)
  }, [poll])

  // الوقت يُقرأ بعد التركيب فقط، فلا يختلف الخادم عن المتصفح
  useEffect(() => {
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const expired = now !== null && new Date(poll.expires_at).getTime() <= now

  const revealed = myOption !== null || expired

  const vote = async (optionId: string) => {
    if (disabled || busy || revealed) return
    if (!isSignedIn) {
      setGuestPrompt(true)
      return
    }

    setBusy(true)
    try {
      const result = await castPollVoteAction(poll.id, optionId)
      if (!result.ok) {
        toast(result.error, 'error')
        return
      }
      setOptions(result.data.options)
      setTotal(result.data.total_votes)
      setMyOption(result.data.my_option_id)
      toast('تم تسجيل تصويتك.', 'success')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3">
      <ul className="flex flex-col gap-2">
        {options.map((option) => {
          const isMine = myOption === option.id
          return (
            <li key={option.id}>
              <button
                type="button"
                onClick={() => void vote(option.id)}
                disabled={disabled || busy || revealed}
                aria-pressed={isMine}
                className={cn(
                  'relative block w-full overflow-hidden rounded-editorial border px-3 py-2.5 text-start transition-[border-color,background-color] duration-180',
                  'disabled:cursor-default',
                  isMine
                    ? 'border-accent bg-accent/10'
                    : 'border-line bg-transparent',
                  !revealed && !disabled && 'hover:border-line-strong hover:bg-surface',
                )}
              >
                {revealed ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 end-0 bg-accent/[0.12] transition-[width] duration-520 ease-spring motion-reduce:transition-none"
                    style={{ width: `${Math.max(0, Math.min(100, option.percent))}%` }}
                  />
                ) : null}

                <span className="relative flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-1.5">
                    {isMine ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" strokeWidth={2.4} />
                    ) : null}
                    <span
                      className={cn(
                        'truncate text-[14px] leading-relaxed',
                        isMine ? 'font-medium text-ink' : 'text-ink-soft',
                      )}
                    >
                      {option.label}
                    </span>
                  </span>

                  {revealed ? (
                    <span className="shrink-0 text-[12px] tabular-nums text-ink-muted">
                      {option.percent}%
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[12px] text-ink-faint">
        <span className="tabular-nums">{votesLabel(total)}</span>
        <span aria-hidden>·</span>
        <span suppressHydrationWarning>{now === null ? '…' : timeLeft(poll.expires_at, now)}</span>
      </p>

      <GuestPrompt
        open={guestPrompt}
        onClose={() => setGuestPrompt(false)}
        action="التصويت في الاستطلاع"
      />
    </div>
  )
}
