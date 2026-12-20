'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  MoreHorizontal,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { useSession } from '@/components/layout/SessionProvider'
import type { RealtimeChannel } from '@supabase/supabase-js'

import { setActiveConversation } from '@/lib/realtime/useRealtimeBadges'
import { createRealtimeClient } from '@/lib/supabase/client'
import {
  markConversationReadAction,
  searchUsersAction,
  sendMessageAction,
  startConversationAction,
  type SearchedUser,
} from '@/lib/actions/messages'
import { blockUserAction, reportUserAction } from '@/lib/actions/moderation'
import type { Message } from '@/lib/database.types'

type LocalMessage = Message & { pending?: boolean }
import { publicMediaUrl } from '@/lib/storage'
import { cn, formatRelativeTime } from '@/lib/utils'

export interface ConversationSummary {
  id: string
  other_id: string
  other_username: string
  other_full_name: string
  other_avatar_path: string | null
  other_dm_privacy: 'following_only' | 'everyone' | 'closed'
  other_is_verified: boolean
  last_message: string
  last_message_at: string
  unread_count: number
}

interface MessagesClientProps {
  initialConversations: ConversationSummary[]
  initialConversationId: string | null
  initialMessages: Message[]
  viewerId: string
}

const MESSAGE_LIMIT = 2000

export function MessagesClient({
  initialConversations,
  initialConversationId,
  initialMessages,
  viewerId,
}: MessagesClientProps) {
  const router = useRouter()
  const toast = useToast()
  const { setUnreadMessages } = useSession()
  const [conversations, setConversations] = useState<ConversationSummary[]>(initialConversations)
  const [activeId, setActiveId] = useState<string | null>(initialConversationId)
  const [messages, setMessages] = useState<LocalMessage[]>(initialMessages)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchedUser[]>([])
  const [searching, setSearching] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [unreadPill, setUnreadPill] = useState(false)
  const [otherTyping, setOtherTyping] = useState(false)
  const typingChannelRef = useRef<RealtimeChannel | null>(null)
  const typingStopRef = useRef<number | null>(null)
  const typingSentAtRef = useRef(0)

  const listRef = useRef<HTMLUListElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const atBottomRef = useRef(true)
  const searchTimerRef = useRef<number | null>(null)

  const active = useMemo(
    () => conversations.find((conversation) => conversation.id === activeId) ?? null,
    [conversations, activeId],
  )

  // لا نعرض محادثة لم تبدأ فيها أي رسالة، إلا المحادثة المفتوحة الآن
  const visibleConversations = useMemo(
    () =>
      conversations.filter(
        (conversation) => conversation.last_message.trim() !== '' || conversation.id === activeId,
      ),
    [conversations, activeId],
  )

  // التمرير إلى الأسفل عند فتح محادثة
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const node = scrollRef.current
    if (!node) return
    node.scrollTo({ top: node.scrollHeight, behavior })
  }, [])

  useEffect(() => {
    setConversations(initialConversations)
  }, [initialConversations])

  useEffect(() => {
    setMessages(initialMessages)
    setActiveId(initialConversationId)
    window.setTimeout(() => scrollToBottom('auto'), 60)
  }, [initialMessages, initialConversationId, scrollToBottom])

  // بثّ رسائل المحادثة النشطة فقط (بدل الاشتراك المفتوح على كل الجدول)
  useEffect(() => {
    if (!activeId) return
    let cancelled = false
    let supabase: Awaited<ReturnType<typeof createRealtimeClient>> | null = null
    let channel: RealtimeChannel | null = null

    const start = async () => {
      supabase = await createRealtimeClient()
      if (cancelled) return
      channel = supabase
      .channel(`conversation-${activeId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeId}`,
        },
        (payload) => {
          const message = payload.new as Message
          const fromOther = message.sender_id !== viewerId

          setMessages((previous) => {
            const existing = previous.find((entry) => entry.id === message.id)
            if (existing) {
              return previous.map((entry) =>
                entry.id === message.id ? { ...entry, ...message, pending: false } : entry,
              )
            }
            return [...previous, message]
          })

          if (fromOther) {
            if (atBottomRef.current) {
              window.setTimeout(() => scrollToBottom('smooth'), 40)
            } else {
              setUnreadPill(true)
            }

            void markConversationReadAction(activeId)
            setConversations((previous) =>
              previous.map((conversation) =>
                conversation.id === activeId
                  ? {
                      ...conversation,
                      unread_count: 0,
                      last_message: message.body,
                      last_message_at: message.created_at,
                    }
                  : conversation,
              ),
            )
          } else {
            setConversations((previous) =>
              previous.map((conversation) =>
                conversation.id === activeId
                  ? {
                      ...conversation,
                      last_message: message.body,
                      last_message_at: message.created_at,
                    }
                  : conversation,
              ),
            )
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeId}`,
        },
        (payload) => {
          const message = payload.new as Message
          if (!message.read_at) return
          setMessages((previous) =>
            previous.map((entry) =>
              entry.id === message.id && !entry.read_at
                ? { ...entry, read_at: message.read_at }
                : entry,
            ),
          )
        },
      )
      .subscribe()
    }
    void start()

    return () => {
      cancelled = true
      if (supabase && channel) void supabase.removeChannel(channel)
    }
  }, [activeId, scrollToBottom, viewerId])

  // بثّ مؤشر «يكتب الآن…» عبر قناة Broadcast للمحادثة النشطة
  useEffect(() => {
    if (!activeId) return
    setOtherTyping(false)
    let cancelled = false
    let supabase: Awaited<ReturnType<typeof createRealtimeClient>> | null = null
    let channel: RealtimeChannel | null = null

    const start = async () => {
      supabase = await createRealtimeClient()
      if (cancelled) return
      channel = supabase.channel(`typing-${activeId}`, {
        config: { broadcast: { self: false } },
      })
      typingChannelRef.current = channel

      channel
        .on('broadcast', { event: 'typing' }, (payload) => {
          const senderId = (payload.payload as { userId?: string } | undefined)?.userId
          if (!senderId || senderId === viewerId) return
          setOtherTyping(true)
          if (typingStopRef.current) window.clearTimeout(typingStopRef.current)
          typingStopRef.current = window.setTimeout(() => setOtherTyping(false), 2800)
        })
        .subscribe()
    }
    void start()

    return () => {
      cancelled = true
      typingChannelRef.current = null
      if (typingStopRef.current) window.clearTimeout(typingStopRef.current)
      if (supabase && channel) void supabase.removeChannel(channel)
    }
  }, [activeId, viewerId])

  // تنظيف معرّف المحادثة من الرابط فور التحميل
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (new URLSearchParams(window.location.search).has('c')) {
      window.history.replaceState(null, '', '/messages')
    }
  }, [])

  // إغلاق قائمة الأمان بالنقر خارجها أو بمفتاح Escape
  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  // تعليم المحادثة كمقروءة عند فتحها، وربطها بالاشتراك المركزي لتجاهل شارة غير المقروء
  useEffect(() => {
    setActiveConversation(activeId)
    if (!activeId) return
    void markConversationReadAction(activeId)
    const current = conversations.find((conversation) => conversation.id === activeId)
    const unread = current?.unread_count ?? 0
    if (unread > 0) setUnreadMessages((previous) => Math.max(0, previous - unread))
    setConversations((previous) =>
      previous.map((conversation) =>
        conversation.id === activeId ? { ...conversation, unread_count: 0 } : conversation,
      ),
    )
    return () => setActiveConversation(null)
    // نعتمد على activeId فقط: فتح المحادثة يصفّر عدّادها مرة واحدة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId])

  const onScroll = () => {
    const node = scrollRef.current
    if (!node) return
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight
    atBottomRef.current = distance < 80
    if (atBottomRef.current) setUnreadPill(false)
  }

  const openConversation = async (conversationId: string) => {
    setActiveId(conversationId)
    setUnreadPill(false)
    atBottomRef.current = true
    // المعرّف يعيش في حالة React فقط؛ لا نضيفه إلى الرابط
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/messages')
    }
  }

  const notifyTyping = () => {
    const now = Date.now()
    if (now - typingSentAtRef.current < 1500) return
    typingSentAtRef.current = now
    void typingChannelRef.current?.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: viewerId },
    })
  }

  const send = async () => {
    const body = text.trim()
    if (!body || !activeId || sending) return

    const conversationId = activeId
    const clientId = crypto.randomUUID()
    const optimistic: LocalMessage = {
      id: clientId,
      conversation_id: conversationId,
      sender_id: viewerId,
      body,
      created_at: new Date().toISOString(),
      read_at: null,
      pending: true,
    }

    // تحديث متفائل: تظهر الرسالة فوراً ثم تُستبدل بنتيجة الخادم أو تتراجع
    setSending(true)
    setText('')
    setMessages((previous) => [...previous, optimistic])
    setConversations((previous) =>
      previous.map((conversation) =>
        conversation.id === conversationId
          ? {
              ...conversation,
              last_message: body,
              last_message_at: optimistic.created_at,
            }
          : conversation,
      ),
    )
    window.setTimeout(() => scrollToBottom('smooth'), 40)

    try {
      const result = await sendMessageAction(conversationId, body, clientId)
      if (!result.ok) {
        setMessages((previous) => previous.filter((entry) => entry.id !== clientId))
        setText((current) => (current.trim() === '' ? body : current))
        toast(result.error, 'error')
        return
      }

      setMessages((previous) =>
        previous.map((entry) =>
          entry.id === clientId
            ? {
                ...entry,
                id: result.data.messageId,
                created_at: result.data.createdAt,
                pending: false,
              }
            : entry,
        ),
      )
    } catch {
      setMessages((previous) => previous.filter((entry) => entry.id !== clientId))
      setText((current) => (current.trim() === '' ? body : current))
      toast('تعذّر إرسال الرسالة؛ تحقّق من اتصالك ثم أعد المحاولة.', 'error')
    } finally {
      setSending(false)
    }
  }

  // البحث عن مستخدم لبدء محادثة
  useEffect(() => {
    if (!newOpen) return
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current)

    if (query.trim().length < 2) {
      setResults([])
      return
    }

    setSearching(true)
    searchTimerRef.current = window.setTimeout(async () => {
      const result = await searchUsersAction(query)
      setSearching(false)
      if (result.ok) setResults(result.data)
    }, 400)

    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current)
    }
  }, [query, newOpen])

  const startNew = async (target: SearchedUser) => {
    if (!target.can_message) {
      toast('لا يمكن مراسلة هذا الحساب حالياً حسب إعدادات خصوصيته.', 'error')
      return
    }

    const result = await startConversationAction(target.id)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }

    setNewOpen(false)
    setQuery('')
    setResults([])

    const conversation: ConversationSummary = {
      id: result.data.conversationId,
      other_id: target.id,
      other_username: target.username,
      other_full_name: target.full_name,
      other_avatar_path: target.avatar_path,
      other_dm_privacy: target.dm_privacy,
      other_is_verified: target.is_verified,
      last_message: '',
      last_message_at: new Date().toISOString(),
      unread_count: 0,
    }

    setConversations((previous) => [conversation, ...previous])
    setActiveId(conversation.id)
    setMessages([])
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/messages')
    }
  }

  const onBlock = async () => {
    if (!active) return
    const result = await blockUserAction(active.other_id)
    setBlockOpen(false)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    toast(result.message ?? 'تم حظر الحساب.', 'success')
    router.refresh()
  }

  const onReport = async () => {
    if (!active) return
    const result = await reportUserAction(active.other_id, 'abuse', '')
    setReportOpen(false)
    if (!result.ok) {
      toast(result.error, 'error')
      return
    }
    toast(result.message ?? 'تم استلام بلاغك.', 'success')
  }

  return (
    <div className="flex h-[calc(100dvh_-_3.5rem_-_6rem_-_env(safe-area-inset-bottom))] flex-col md:h-[calc(100dvh-1rem)]">
      <div className="flex min-h-0 flex-1">
        {/* قائمة المحادثات */}
        <aside
          className={cn(
            'flex w-full shrink-0 flex-col border-e border-line md:w-[320px]',
            activeId ? 'hidden md:flex' : 'flex',
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h1 className="text-[16px] font-semibold text-ink">الرسائل</h1>
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              aria-label="محادثة جديدة"
              className="flex h-9 w-9 items-center justify-center rounded-editorial border border-line text-ink-muted transition hover:border-line-strong hover:text-ink"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          {visibleConversations.length === 0 ? (
            <EmptyState
              art="messages"
              title="لا توجد محادثات"
              description="ابدأ محادثة جديدة مع أحد الحسابات"
              action={
                <button type="button" onClick={() => setNewOpen(true)} className="btn-primary">
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  محادثة جديدة
                </button>
              }
            />
          ) : (
            <ul ref={listRef} className="flex-1 overflow-y-auto">
              {visibleConversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => void openConversation(conversation.id)}
                    aria-current={conversation.id === activeId ? 'true' : undefined}
                    className={cn(
                      'relative flex w-full items-center gap-3 border-b border-line px-4 py-3 text-start transition-colors duration-180 hover:bg-surface/60',
                      conversation.id === activeId && 'bg-surface-raised/70',
                    )}
                  >
                    {/* مؤشر المحادثة المختارة: خط نحاسي ينمو من الأعلى */}
                    <span
                      aria-hidden="true"
                      className={cn(
                        'pointer-events-none absolute inset-y-2 start-0 w-[2px] rounded-full bg-gradient-to-b from-amber to-accent transition-[opacity,transform] duration-320 ease-spring',
                        conversation.id === activeId
                          ? 'scale-y-100 opacity-100'
                          : 'scale-y-0 opacity-0',
                      )}
                    />
                    <Avatar
                      src={publicMediaUrl(conversation.other_avatar_path, 'avatars')}
                      name={conversation.other_full_name}
                      size={42}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[13px] font-medium text-ink">
                            {conversation.other_full_name}
                          </span>
                          {conversation.other_is_verified ? <VerifiedBadge size="sm" /> : null}
                        </span>
                        <span className="shrink-0 text-[11px] text-ink-faint">
                          {formatRelativeTime(conversation.last_message_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate text-[12px] text-ink-muted">
                          {conversation.last_message || 'لا توجد رسائل بعد'}
                        </span>
                        {conversation.unread_count > 0 ? (
                          <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-semibold text-[rgb(var(--text-on-accent))]">
                            {conversation.unread_count}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* نافذة المحادثة */}
        <section className={cn('flex min-w-0 flex-1 flex-col', activeId ? 'flex' : 'hidden md:flex')}>
          {!active ? (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState
                art="arch"
                title="اختر محادثة"
                description="اختر محادثة من القائمة لعرض الرسائل، أو ابدأ واحدة جديدة."
              />
            </div>
          ) : (
            <>
              <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(null)
                      router.replace('/messages', { scroll: false })
                    }}
                    aria-label="العودة إلى قائمة المحادثات"
                    className="flex h-9 w-9 items-center justify-center rounded-editorial text-ink-muted transition hover:bg-surface-hover hover:text-ink md:hidden"
                  >
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </button>

                  <Link href={`/profile/${active.other_username}`}>
                    <Avatar
                      src={publicMediaUrl(active.other_avatar_path, 'avatars')}
                      name={active.other_full_name}
                      size={38}
                    />
                  </Link>

                  <div className="min-w-0">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Link
                        href={`/profile/${active.other_username}`}
                        className="truncate text-[14px] font-semibold text-ink hover:text-accent-text"
                      >
                        {active.other_full_name}
                      </Link>
                      {active.other_is_verified ? <VerifiedBadge size="sm" /> : null}
                    </span>
                    <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                      @{active.other_username}
                    </span>
                  </div>
                </div>

                <div ref={menuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((value) => !value)}
                    aria-label="خيارات الأمان"
                    aria-expanded={menuOpen}
                    className="flex h-9 w-9 items-center justify-center rounded-editorial text-ink-faint transition hover:bg-surface-hover hover:text-ink"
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
                          setReportOpen(true)
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] text-ink-soft transition hover:bg-surface-hover hover:text-ink"
                      >
                        <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                        الإبلاغ عن هذا الحساب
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
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                        حظر الحساب
                      </button>
                    </div>
                  ) : null}
                </div>
              </header>

              {/* سجلّ الرسائل */}
              <div ref={scrollRef} onScroll={onScroll} className="relative flex-1 overflow-y-auto px-4 py-4">
                {messages.length === 0 ? (
                  <EmptyState
                    art="quill"
                    title="ابدأ النقاش"
                    description="أرسل أول رسالة؛ الرسائل خاصة بنصّها فقط ولا تُشارك خارج هذه النافذة."
                  />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {messages.map((message) => {
                      const mine = message.sender_id === viewerId
                      return (
                        <li
                          key={message.id}
                          className={cn(
                            'flex animate-pop-in motion-reduce:animate-none',
                            mine ? 'justify-start' : 'justify-end',
                          )}
                        >
                          <div
                            className={cn(
                              'max-w-[78%] border px-3.5 py-2.5 shadow-[0_1px_0_rgba(245,235,214,0.03)_inset]',
                              mine
                                ? 'rounded-[16px] rounded-ss-[4px] border-accent/30 bg-accent/10 text-ink'
                                : 'rounded-[16px] rounded-se-[4px] border-line bg-surface text-ink-soft',
                            )}
                          >
                            <p className="whitespace-pre-wrap break-words text-[13px] leading-[1.85]" dir="auto">
                              {message.body}
                            </p>
                            <span className="mt-1 flex items-center gap-1.5 text-[10px] tabular-nums text-ink-faint">
                              {formatRelativeTime(message.created_at)}
                              {mine && message.pending ? (
                                <span aria-label="جارٍ الإرسال">…</span>
                              ) : mine ? (
                                <span
                                  className={cn(
                                    message.read_at ? 'text-accent-text' : 'text-ink-faint',
                                  )}
                                >
                                  {message.read_at ? 'قُرئت' : 'أُرسلت'}
                                </span>
                              ) : null}
                            </span>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}

                {unreadPill ? (
                  <button
                    type="button"
                    onClick={() => {
                      setUnreadPill(false)
                      atBottomRef.current = true
                      scrollToBottom('smooth')
                    }}
                    className="sticky bottom-2 mx-auto block rounded-full border border-accent/40 bg-canvas/95 px-3 py-1.5 text-[12px] text-accent-text shadow-lg animate-pop-in ease-spring"
                  >
                    رسائل جديدة
                  </button>
                ) : null}
              </div>

              {/* محرّر الرسالة */}
              <div className="border-t border-line px-4 py-3">
                {otherTyping ? (
                  <p className="mb-2 text-[11px] text-ink-muted" aria-live="polite">
                    {active.other_full_name} يكتب الآن…
                  </p>
                ) : null}
                <div className="flex items-end gap-2">
                  <textarea
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value)
                      if (event.target.value.trim().length > 0) notifyTyping()
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault()
                        void send()
                      }
                    }}
                    rows={1}
                    maxLength={MESSAGE_LIMIT}
                    dir="auto"
                    placeholder="اكتب رسالة خاصة…"
                    aria-label="نص الرسالة"
                    className="field max-h-32 min-h-[42px] resize-none py-2.5"
                  />
                  <button
                    type="button"
                    onClick={() => void send()}
                    disabled={!text.trim() || sending}
                    className="btn-primary shrink-0 px-4"
                    aria-label="إرسال الرسالة"
                  >
                    {sending ? '…' : 'إرسال'}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-ink-faint">
                  الرسائل نصّية فقط، وتُفحص أخلاقياً قبل الإرسال.
                </p>
              </div>
            </>
          )}
        </section>
      </div>

      {/* نافذة محادثة جديدة */}
      <Modal
        open={newOpen}
        onClose={() => {
          setNewOpen(false)
          setQuery('')
          setResults([])
        }}
        title="محادثة جديدة"
        description="ابحث عن حساب لبدء محادثة خاصة."
        size="md"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث بالاسم أو باسم المستخدم…"
            aria-label="البحث عن مستخدم"
            className="field ps-9"
          />
        </div>

        {searching ? (
          <p className="py-6 text-center text-[13px] text-ink-muted">جارٍ البحث…</p>
        ) : results.length === 0 && query.trim().length >= 2 ? (
          <p className="py-6 text-center text-[13px] text-ink-muted">لا توجد نتائج مطابقة.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {results.map((candidate) => (
              <li key={candidate.id} className="flex items-center gap-3 py-3">
                <Avatar
                  src={publicMediaUrl(candidate.avatar_path, 'avatars')}
                  name={candidate.full_name}
                  size={40}
                />
                <div className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Link
                      href={`/profile/${candidate.username}`}
                      className="truncate text-[13px] font-medium text-ink hover:text-accent-text"
                    >
                      {candidate.full_name}
                    </Link>
                    {candidate.is_verified ? <VerifiedBadge size="sm" /> : null}
                  </span>
                  <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                    @{candidate.username}
                  </span>
                  {!candidate.can_message ? (
                    <span className="mt-0.5 block text-[11px] text-amber">
                      هذا الحساب لا يقبل الرسائل إلا من يتابعونه.
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void startNew(candidate)}
                  disabled={!candidate.can_message}
                  className="btn-ghost disabled:opacity-50"
                >
                  مراسلة
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <ConfirmDialog
        open={blockOpen}
        title="حظر هذا الحساب"
        description={`سيُقطع بينك وبين @${active?.other_username ?? ''} كل العلاقات، وستُحذف هذه المحادثة من نطاقك.`}
        confirmLabel="حظر الحساب"
        cancelLabel="تراجع"
        destructive
        onConfirm={onBlock}
        onCancel={() => setBlockOpen(false)}
      />

      <ConfirmDialog
        open={reportOpen}
        title="الإبلاغ عن هذا الحساب"
        description="سيصل البلاغ إلى فريق الإشراف في رَواق."
        confirmLabel="إرسال البلاغ"
        cancelLabel="تراجع"
        onConfirm={onReport}
        onCancel={() => setReportOpen(false)}
      />
    </div>
  )
}
