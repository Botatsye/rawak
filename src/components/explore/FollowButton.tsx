'use client'

import { useState, useTransition } from 'react'

import { GuestPrompt } from '@/components/ui/GuestPrompt'
import { useToast } from '@/components/ui/Toast'
import { useSession } from '@/components/layout/SessionProvider'
import { toggleFollowAction } from '@/lib/actions/interactions'
import { cn } from '@/lib/utils'

interface FollowButtonProps {
  profileId: string
  initialFollowing?: boolean
  /** «متابعة» أو «تتابعه» */
  label?: string
  size?: 'sm' | 'md'
  className?: string
}

/** زر متابعة مدمج مع تحديث فوري */
export function FollowButton({
  profileId,
  initialFollowing = false,
  label = 'متابعة',
  size = 'sm',
  className,
}: FollowButtonProps) {
  const toast = useToast()
  const { isSignedIn } = useSession()
  const [, startTransition] = useTransition()
  const [following, setFollowing] = useState(initialFollowing)
  const [pending, setPending] = useState(false)
  const [guestPrompt, setGuestPrompt] = useState(false)

  const onToggle = () => {
    if (pending) return
    if (!isSignedIn) {
      setGuestPrompt(true)
      return
    }

    const previous = following
    setPending(true)
    setFollowing(!previous)

    startTransition(async () => {
      try {
        const result = await toggleFollowAction(profileId)
        if (!result.ok) {
          setFollowing(previous)
          toast(result.error, 'error')
          return
        }
        setFollowing(result.data.following)
      } catch {
        setFollowing(previous)
        toast('تعذّرت المتابعة؛ تحقّق من اتصالك ثم أعد المحاولة.', 'error')
      } finally {
        setPending(false)
      }
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        disabled={pending}
        aria-pressed={following}
        className={cn(
          'inline-flex items-center justify-center rounded-editorial border transition duration-120 active:bg-surface disabled:opacity-60',
          size === 'sm' ? 'min-h-8 px-3 py-1 text-[12px]' : 'min-h-9 px-4 py-1.5 text-[13px]',
          following
            ? 'border-line text-ink-muted hover:border-crimson/40 hover:text-crimson'
            : 'border-accent/50 text-accent-text hover:bg-accent/10',
          className,
        )}
      >
        {following ? 'تتابعه' : label}
      </button>

      <GuestPrompt open={guestPrompt} onClose={() => setGuestPrompt(false)} action="متابعة الحسابات" />
    </>
  )
}
