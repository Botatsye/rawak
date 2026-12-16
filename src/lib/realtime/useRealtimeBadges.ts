'use client'

import { useEffect } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'

import { NOTIFICATION_EVENT, useSession } from '@/components/layout/SessionProvider'
import { createRealtimeClient } from '@/lib/supabase/client'
import type { Message } from '@/lib/database.types'

export const MESSAGE_EVENT = 'rawak:message'
export const NEW_POSTS_EVENT = 'rawak:new-post'

// المحادثة المفتوحة حالياً: رسائلها تُقرأ فوراً فلا تزيد شارة غير المقروء.
let activeConversationId: string | null = null

export function setActiveConversation(id: string | null): void {
  activeConversationId = id
}

/**
 * اشتراك Realtime مركزي واحد:
 * - إشعارات المستخدم (INSERT) وتحديث شارة غير المقروء
 * - رسائل جديدة واردة (INSERT) وتحديث شارة الرسائل
 * - تدوينات جديدة من الحسابات المتابَعة لإظهار شريط «تدوينات جديدة»
 */
export function useRealtimeBadges() {
  const { user, setUnreadNotifications, setUnreadMessages } = useSession()

  useEffect(() => {
    if (!user) return

    let cancelled = false
    let mainChannel: RealtimeChannel | null = null
    let followChannel: RealtimeChannel | null = null
    let supabase: Awaited<ReturnType<typeof createRealtimeClient>> | null = null

    const start = async () => {
      supabase = await createRealtimeClient()
      if (cancelled) return

      mainChannel = supabase
        .channel(`badges-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            setUnreadNotifications((previous) => previous + 1)
            window.dispatchEvent(new CustomEvent(NOTIFICATION_EVENT, { detail: payload.new }))
          },
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages' },
          (payload) => {
            const message = payload.new as Message
            if (message.sender_id === user.id) return
            if (message.conversation_id !== activeConversationId) {
              setUnreadMessages((previous) => previous + 1)
            }
            window.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: message }))
          },
        )
        .subscribe()

      const { data } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id)
        .limit(200)
      if (cancelled) return

      const ids = (data ?? []).map((row) => row.following_id).filter(Boolean)
      if (ids.length === 0) return

      followChannel = supabase
        .channel(`badges-posts-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'posts',
            filter: `author_id=in.(${ids.join(',')})`,
          },
          (payload) => {
            window.dispatchEvent(new CustomEvent(NEW_POSTS_EVENT, { detail: payload.new }))
          },
        )
        .subscribe()
    }

    void start()

    return () => {
      cancelled = true
      if (supabase) {
        if (mainChannel) void supabase.removeChannel(mainChannel)
        if (followChannel) void supabase.removeChannel(followChannel)
      }
    }
  }, [user, setUnreadMessages, setUnreadNotifications])
}
