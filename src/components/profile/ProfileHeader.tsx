'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy, MessageSquare, MoreHorizontal, Pencil, Settings, ShieldAlert, UserCheck, Volume2, VolumeX } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { GenderBadge } from '@/components/ui/GenderBadge'
import { FeatureHint } from '@/components/ui/FeatureHints'
import { useToast } from '@/components/ui/Toast'
import { useSession } from '@/components/layout/SessionProvider'
import { blockUserAction } from '@/lib/actions/moderation'
import { muteUserAction, unmuteUserAction } from '@/lib/actions/relations'
import { startConversationAction } from '@/lib/actions/messages'
import { toggleFollowAction } from '@/lib/actions/interactions'
import { publicMediaUrl } from '@/lib/storage'
import { cn, formatCount, formatJoinDate } from '@/lib/utils'

export interface ProfileHeaderData {
  id: string
  username: string
  full_name: string
  bio: string
  avatar_path: string | null
  cover_path: string | null
  is_verified: boolean
  gender?: 'male' | 'female' | null
  follower_count: number
  following_count: number
  post_count: number
  created_at: string
  dm_privacy: 'following_only' | 'everyone' | 'closed'
}

interface ProfileHeaderProps {
  profile: ProfileHeaderData
  viewerId: string | null
  isFollowing: boolean
  followsViewer: boolean
  canMessage: boolean
  mutedByViewer?: boolean
  onConnections: (kind: 'followers' | 'following') => void
  /** يُستدعى عند اختيار «تعديل الملف الشخصي» */
  onEdit?: () => void
}

const ReportModal = dynamic(
  () => import('@/components/post/ReportModal').then((module) => module.ReportModal),
  { ssr: false },
)

export function ProfileHeader({
  profile,
  viewerId,
  isFollowing,
  followsViewer,
  canMessage,
  mutedByViewer = false,
  onConnections,
  onEdit,
}: ProfileHeaderProps) {
  const toast = useToast()
  const router = useRouter()
  const { isSignedIn } = useSession()
  const [, startTransition] = useTransition()

  const [following, setFollowing] = useState(isFollowing)
  const [followPending, setFollowPending] = useState(false)
  const [followerCount, setFollowerCount] = useState(profile.follower_count)
  const [menuOpen, setMenuOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [muted, setMuted] = useState(mutedByViewer)
  const [messaging, setMessaging] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)

  // إغلاق قائمة الحساب بالنقر خارجها أو بمفتاح Escape
  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        menuTriggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const isOwnProfile = viewerId === profile.id

  const onFollow = () => {
    if (followPending) return
    if (!isSignedIn) {
      toast('يلزم تسجيل الدخول للمتابعة.', 'error')
      return
    }
    const previous = following
    const previousCount = followerCount

    setFollowPending(true)
    setFollowing(!previous)
    setFollowerCount(previousCount + (previous ? -1 : 1))

    startTransition(async () => {
      try {
        const result = await toggleFollowAction(profile.id)
        if (!result.ok) {
          setFollowing(previous)
          setFollowerCount(previousCount)
          toast(result.error, 'error')
          return
        }
        setFollowing(result.data.following)
        setFollowerCount(result.data.followerCount)
      } catch {
        setFollowing(previous)
        setFollowerCount(previousCount)
        toast('تعذّرت المتابعة؛ تحقّق من اتصالك ثم أعد المحاولة.', 'error')
      } finally {
        setFollowPending(false)
      }
    })
  }

  const onMessage = async () => {
    if (!isSignedIn) {
      toast('يلزم تسجيل الدخول لمراسلة الحساب.', 'error')
      return
    }
    if (!canMessage) {
      toast('هذا الحساب لا يقبل الرسائل حالياً.', 'error')
      return
    }

    setMessaging(true)
    const result = await startConversationAction(profile.id)
    setMessaging(false)

    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    router.push(`/messages?c=${result.data.conversationId}`)
  }

  const onCopyLink = async () => {
    const url = `${window.location.origin}/profile/${profile.username}`
    try {
      await navigator.clipboard.writeText(url)
      toast('تم نسخ رابط الحساب.', 'success')
    } catch {
      toast('تعذّر نسخ الرابط.', 'error')
    }
  }

  const onBlock = async () => {
    const result = await blockUserAction(profile.id)
    setBlockOpen(false)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    toast(result.message ?? 'تم حظر الحساب.', 'success')
    router.refresh()
  }

  const onToggleMute = async () => {
    const result = muted ? await unmuteUserAction(profile.id) : await muteUserAction(profile.id)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    setMuted(!muted)
    toast(result.message ?? 'تم تحديث الكتم.', 'success')
    router.refresh()
  }

  const cover = publicMediaUrl(profile.cover_path, 'covers')

  return (
    <div className="border-b border-line">
      {/* الغلاف: صورة المستخدم، أو رواق هندسي دافئ عند غيابها */}
      <div className="relative h-36 w-full overflow-hidden border-b border-line bg-surface sm:h-44">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt="غلاف الملف الشخصي"
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div aria-hidden="true" className="relative h-full w-full">
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(160deg, rgb(var(--bg-surface-1)) 0%, rgb(var(--bg-surface-2)) 52%, rgb(var(--bg-canvas)) 100%)',
              }}
            />
            <svg
              viewBox="0 0 400 160"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 h-full w-full"
            >
              <g fill="none" strokeLinecap="round">
                <path d="M60 160V96a40 40 0 0 1 80 0v64" stroke="rgb(var(--accent-secondary))" strokeWidth="1.4" opacity="0.45" />
                <path d="M140 160V96a40 40 0 0 1 80 0v64" stroke="rgb(var(--accent-primary))" strokeWidth="1" opacity="0.3" />
                <path d="M220 160V96a40 40 0 0 1 80 0v64" stroke="rgb(var(--accent-secondary))" strokeWidth="1.4" opacity="0.32" />
                <path d="M300 160V96a40 40 0 0 1 60 0v64" stroke="rgb(var(--accent-primary))" strokeWidth="1" opacity="0.22" />
                <path d="M20 160h360" stroke="rgb(var(--accent-secondary))" strokeWidth="1" opacity="0.18" />
                <path d="M40 40h320" stroke="rgb(var(--accent-primary))" strokeWidth="1" opacity="0.12" />
                <circle cx="200" cy="34" r="9" stroke="rgb(var(--accent-secondary))" strokeWidth="1" opacity="0.35" />
              </g>
              <g className="animate-arch-glow">
                <circle cx="200" cy="20" r="46" fill="rgb(var(--accent-primary))" opacity="0.12" />
              </g>
            </svg>
            <div className="absolute inset-0 bg-gradient-to-t from-canvas/85 via-canvas/20 to-transparent" />
          </div>
        )}
      </div>

      <div className="px-4 pb-4 sm:px-5">
        <div className="-mt-10 flex items-end justify-between gap-3 sm:-mt-12">
          <span className="relative inline-block shrink-0 rounded-full border-4 border-canvas shadow-[0_0_0_1px_var(--border-strong)]">
            <Avatar
              src={publicMediaUrl(profile.avatar_path, 'avatars')}
              name={profile.full_name}
              size={84}
              priority
              className="border-0"
            />
          </span>

          <div className="flex items-center gap-2 pb-1">
            {isOwnProfile ? (
              <>
                {onEdit ? (
                  <button type="button" onClick={onEdit} className="btn-ghost hidden sm:inline-flex">
                    <Pencil className="h-4 w-4" strokeWidth={1.75} />
                    تعديل الملف الشخصي
                  </button>
                ) : null}
                <Link
                  href="/settings"
                  aria-label="إعدادات الحساب"
                  title="إعدادات الحساب"
                  className="btn-ghost inline-flex h-10 w-10 shrink-0 items-center justify-center px-0 sm:h-9 sm:w-9"
                >
                  <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onMessage}
                  disabled={messaging}
                  title={
                    canMessage
                      ? 'إرسال رسالة خاصة'
                      : 'هذا الحساب لا يقبل الرسائل حالياً'
                  }
                  aria-label="إرسال رسالة خاصة"
                  className={cn('btn-ghost px-2.5', !canMessage && 'opacity-60')}
                >
                  <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
                </button>

                <button
                  type="button"
                  onClick={onFollow}
                  disabled={followPending}
                  className={cn(
                    'btn px-4',
                    following
                      ? 'border border-line text-ink-muted transition hover:border-crimson/40 hover:text-crimson'
                      : 'border border-accent/50 text-accent-text transition hover:bg-accent/10',
                  )}
                >
                  {following ? 'تتابعه' : 'متابعة'}
                </button>

                <div ref={menuRef} className="relative">
                  <button
                    ref={menuTriggerRef}
                    type="button"
                    onClick={() => setMenuOpen((value) => !value)}
                    aria-label="خيارات الحساب"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    className="rounded-editorial p-1.5 text-ink-faint transition hover:bg-surface-hover hover:text-ink"
                  >
                    <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                  </button>

                  {menuOpen ? (
                    <div
                      role="menu"
                      className="absolute end-0 z-40 mt-1 w-52 overflow-hidden rounded-editorial border border-line bg-surface-raised py-1 shadow-xl animate-fade-in"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false)
                          void onCopyLink()
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] text-ink-soft transition hover:bg-surface-hover hover:text-ink"
                      >
                        <Copy className="h-4 w-4" strokeWidth={1.75} />
                        نسخ رابط الحساب
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false)
                          void onToggleMute()
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] text-ink-soft transition hover:bg-surface-hover hover:text-ink"
                      >
                        {muted ? <Volume2 className="h-4 w-4" strokeWidth={1.75} /> : <VolumeX className="h-4 w-4" strokeWidth={1.75} />}
                        {muted ? 'إلغاء كتم الحساب' : 'كتم الحساب'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false)
                          setReportOpen(true)
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] text-ink-soft transition hover:bg-surface-hover hover:text-ink"
                      >
                        <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                        الإبلاغ عن الحساب
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false)
                          setBlockOpen(true)
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] text-crimson transition hover:bg-crimson/10"
                      >
                        <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                        حظر المستخدم
                      </button>
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <h1 className="min-w-0 break-words text-lg font-semibold text-ink">{profile.full_name}</h1>
            {profile.is_verified ? <VerifiedBadge size="md" /> : null}
            {isOwnProfile ? (
              <FeatureHint
                id="gender_badge_v1"
                title="شارة الجنس"
                description="تُعرض شارة هادئة بجانب اسمك لتمييز الحسابات."
              >
                <GenderBadge gender={profile.gender} withLabel />
              </FeatureHint>
            ) : (
              <GenderBadge gender={profile.gender} withLabel />
            )}
          </div>
          <span className="text-[13px] text-ink-muted" dir="ltr">
            @{profile.username}
          </span>
          {followsViewer ? (
            <span className="inline-flex items-center gap-1 rounded-editorial border border-line px-2 py-0.5 text-[11px] text-ink-muted">
              <UserCheck className="h-3 w-3" strokeWidth={1.75} />
              يتابعك
            </span>
          ) : null}
        </div>

        {profile.bio ? (
          <p className="mt-2 whitespace-pre-wrap break-words text-[13px] leading-[1.9] text-ink-soft">
            {profile.bio}
          </p>
        ) : null}

        <p className="mt-2 text-[12px] text-ink-faint">انضم في {formatJoinDate(profile.created_at)}</p>

        <div className="mt-3 flex items-center gap-5 text-[13px]">
          <button
            type="button"
            onClick={() => onConnections('following')}
            className="text-ink-muted transition hover:text-ink"
          >
            <span className="font-medium text-ink">{formatCount(profile.following_count)}</span>{' '}
            يتابع
          </button>
          <button
            type="button"
            onClick={() => onConnections('followers')}
            className="text-ink-muted transition hover:text-ink"
          >
            <span className="font-medium text-ink">{formatCount(profile.follower_count)}</span>{' '}
            متابِع
          </button>
          <span className="text-ink-muted">
            <span className="font-medium text-ink">{formatCount(profile.post_count)}</span> تدوينة
          </span>
        </div>
      </div>

      {reportOpen ? (
        <ReportModal open onClose={() => setReportOpen(false)} userId={profile.id} />
      ) : null}

      <ConfirmDialog
        open={blockOpen}
        title="حظر هذا الحساب"
        description={`سيُقطع بينك وبين @${profile.username} كل العلاقات: المتابعة، والرسائل، وظهور تدويناته في خلاصاتك.`}
        confirmLabel="حظر الحساب"
        cancelLabel="تراجع"
        destructive
        onConfirm={onBlock}
        onCancel={() => setBlockOpen(false)}
      />
    </div>
  )
}
