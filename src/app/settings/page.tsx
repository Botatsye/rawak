import type { Metadata } from 'next'

import { AppShell } from '@/components/layout/AppShell'
import { SettingsPanel } from '@/components/settings/SettingsPanel'
import { fetchProfileById } from '@/lib/data/posts'
import { fetchBlockedUsers, fetchMutedUsers } from '@/lib/data/social'
import { fetchPushPreferences } from '@/lib/push/preferences'
import { DEFAULT_PUSH_PREFERENCES } from '@/lib/push/types'
import { getCurrentUser } from '@/lib/supabase/server'
import { getAccountState } from '@/lib/actions/guards'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'الإعدادات',
  description: 'خصوصية رسائلك، حساباتك المحظورة، وميثاق رَواق.',
}

export default async function SettingsPage() {
  const user = await getCurrentUser()
  const account = await getAccountState()
  const [blockedUsers, mutedUsers, profile, push] = await Promise.all([
    user ? fetchBlockedUsers() : Promise.resolve([]),
    user ? fetchMutedUsers() : Promise.resolve([]),
    user ? fetchProfileById(user.id) : Promise.resolve(null),
    user
      ? fetchPushPreferences(user.id)
      : Promise.resolve({ ready: false, preferences: DEFAULT_PUSH_PREFERENCES }),
  ])

  const pushPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null

  return (
    <AppShell>
      <div className="sticky top-0 z-20 border-b border-line bg-canvas/95 px-4 py-3 backdrop-blur-md sm:px-5">
        <h1 className="text-[17px] font-semibold text-ink">الإعدادات</h1>
      </div>

      <SettingsPanel
        dmPrivacy={profile?.dm_privacy ?? 'following_only'}
        blockedUsers={blockedUsers.map((item) => ({
          id: item.id,
          username: item.username,
          full_name: item.full_name,
          avatar_path: item.avatar_path,
        }))}
        mutedUsers={mutedUsers.map((item) => ({
          id: item.id,
          username: item.username,
          full_name: item.full_name,
          avatar_path: item.avatar_path,
        }))}
        isStaff={account?.role === 'admin' || account?.role === 'moderator'}
        currentUsername={profile?.username ?? user?.email?.split('@')[0] ?? ''}
        usernameChangedAt={profile?.username_changed_at ?? null}
        isAdmin={account?.role === 'admin'}
        pushPublicKey={pushPublicKey}
        pushReady={push.ready}
        pushPreferences={push.preferences}
      />
    </AppShell>
  )
}
