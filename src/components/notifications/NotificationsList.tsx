'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, Heart, MessageCircle, Repeat2, UserPlus, AtSign } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { useSession, NOTIFICATION_EVENT } from '@/components/layout/SessionProvider'
import { markAllNotificationsReadAction, markNotificationReadAction } from '@/lib/actions/notifications'
import { createClient } from '@/lib/supabase/client'
import { publicMediaUrl } from '@/lib/storage'
import type { Notification } from '@/lib/database.types'
import { cn, formatRelativeTime, truncate } from '@/lib/utils'

export interface NotificationItem extends Notification {
  actor: {
    id: string
    username: string
    full_name: string
    avatar_path: string | null
    is_verified: boolean
  }
}

interface NotificationsListProps {
  initialItems: NotificationItem[]
}

const ICONS = {
  like: Heart,
  reply: MessageCircle,
  repost: Repeat2,
  follow: UserPlus,
  mention: AtSign,
}

/** جملة الإشعار بالعربية، مقسّمة حول الاسم ليأتي البادج بجانبه */
function notificationParts(type: NotificationItem['type']): { before: string; after: string } {
  switch (type) {
    case 'like':
      return { before: 'أعجب ', after: ' بتدوينتك' }
    case 'reply':
      return { before: 'ردّ ', after: ' على تدوينتك' }
    case 'repost':
      return { before: 'أعاد ', after: ' نشر تدوينتك' }
    case 'follow':
      return { before: 'بدأ ', after: ' بمتابعتك' }
    case 'mention':
      return { before: 'ذكرك ', after: ' في تدوينة' }
    default:
      return { before: 'تفاعل ', after: ' مع محتواك' }
  }
}

export function NotificationsList({ initialItems }: NotificationsListProps) {
  const router = useRouter()
  const toast = useToast()
  const { setUnreadNotifications } = useSession()
  const [items, setItems] = useState<NotificationItem[]>(initialItems)
  const [filter, setFilter] = useState<'all' | 'replies_mentions'>('all')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setItems(initialItems)
  }, [initialItems])

  // استقبال الإشعارات الفورية
  useEffect(() => {
    const handler = async (event: Event) => {
      const record = (event as CustomEvent).detail as Notification

      try {
        const supabase = createClient()
        const { data: actor } = await supabase
          .from('profiles')
          .select('id, username, full_name, avatar_path, is_verified')
          .eq('id', record.actor_id)
          .maybeSingle()

        const incoming: NotificationItem = {
          ...record,
          actor: {
            id: actor?.id ?? record.actor_id,
            username: actor?.username ?? 'مستخدم',
            full_name: actor?.full_name ?? 'مستخدم رَواق',
            avatar_path: actor?.avatar_path ?? null,
            is_verified: actor?.is_verified ?? false,
          },
        }

        setItems((previous) => [incoming, ...previous.filter((item) => item.id !== incoming.id)])
      } catch {
        // تجاهل الفشل في جلب تفاصيل الفاعل
      }
    }

    window.addEventListener(NOTIFICATION_EVENT, handler)
    return () => window.removeEventListener(NOTIFICATION_EVENT, handler)
  }, [])

  const visible =
    filter === 'all'
      ? items
      : items.filter((item) => item.type === 'reply' || item.type === 'mention')

  const markAll = async () => {
    setLoading(true)
    const result = await markAllNotificationsReadAction()
    setLoading(false)

    if (!result.ok) {
      toast(result.error, 'error')
      return
    }

    setItems((previous) => previous.map((item) => ({ ...item, is_read: true })))
    setUnreadNotifications(0)
    toast('تم تحديد كل الإشعارات كمقروءة.', 'success')
    router.refresh()
  }

  const openItem = async (item: NotificationItem) => {
    if (!item.is_read) {
      await markNotificationReadAction(item.id)
      setItems((previous) =>
        previous.map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry)),
      )
      setUnreadNotifications((previous) => Math.max(0, previous - 1))
    }
  }

  return (
    <div>
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur-md sm:px-5">
        <div className="flex items-center gap-1">
          {(
            [
              { key: 'all' as const, label: 'الكل' },
              { key: 'replies_mentions' as const, label: 'الردود والإشارات' },
            ]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              aria-current={filter === tab.key ? 'page' : undefined}
                                className={cn(
                    'rounded-editorial border px-3 py-1.5 text-[13px] transition-colors duration-180 ease-spring active:scale-[0.97]',
                    filter === tab.key
                      ? 'border-line bg-surface text-ink'
                      : 'border-transparent text-ink-muted hover:text-ink-soft',
                  )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button type="button" onClick={() => void markAll()} disabled={loading} className="btn-subtle">
          <CheckCheck className="h-4 w-4" strokeWidth={1.75} />
          تحديد الكل كمقروء
        </button>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          art="bell"
          title={filter === 'all' ? 'لا توجد إشعارات' : 'لا توجد ردود أو إشارات'}
          description={
            filter === 'all'
              ? 'ستظهر هنا التفاعلات مع تدويناتك: الإعجابات والردود وإعادة النشر والمتابعات.'
              : 'ستظهر هنا الردود والإشارات التي تصلك.'
          }
        />
      ) : (
        <ul className="divide-y divide-line border-b border-line">
          {visible.map((item) => {
            const Icon = ICONS[item.type] ?? Bell
            const target = item.post_id ? `/post/${item.post_id}` : `/profile/${item.actor.username}`

            return (
              <li key={item.id}>
                <Link
                  href={target}
                  onClick={() => void openItem(item)}
                  className={cn(
                    'flex items-start gap-3 px-4 py-3.5 transition hover:bg-surface/60 sm:px-5',
                    !item.is_read && 'bg-accent/[0.05]',
                  )}
                >
                  <Avatar
                    src={publicMediaUrl(item.actor.avatar_path, 'avatars')}
                    name={item.actor.full_name}
                    size={40}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-relaxed text-ink">
                      {notificationParts(item.type).before}
                      <span className="inline-flex items-center gap-1 align-middle">
                        <span className="font-medium">{item.actor.full_name}</span>
                        {item.actor.is_verified ? <VerifiedBadge size="sm" /> : null}
                      </span>
                      {notificationParts(item.type).after}
                      {item.snippet ? (
                        <span className="text-ink-muted">، {truncate(item.snippet, 80)}</span>
                      ) : null}
                    </p>
                    <span className="mt-0.5 block text-[12px] text-ink-faint">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </div>

                  <span className="mt-1 shrink-0 text-ink-faint">
                    <Icon className="h-4 w-4" strokeWidth={1.6} />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
