import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AppShell } from '@/components/layout/AppShell'
import { MessagesClient } from '@/components/messages/MessagesClient'
import { fetchConversationList, fetchMessages } from '@/lib/data/social'
import { getCurrentUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'الرسائل',
  description: 'محادثاتك الخاصة داخل رَواق.',
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>
}) {
  const { c } = await searchParams
  const user = await getCurrentUser()

  if (!user) redirect('/login')

  const conversations = await fetchConversationList()
  const requested = c ?? null
  const activeId =
    requested && conversations.some((conversation) => conversation.id === requested)
      ? requested
      : (conversations[0]?.id ?? null)

  const messages = activeId ? await fetchMessages(activeId) : []

  return (
    <AppShell>
      <MessagesClient
        initialConversations={conversations}
        initialConversationId={activeId}
        initialMessages={messages}
        viewerId={user.id}
      />
    </AppShell>
  )
}
