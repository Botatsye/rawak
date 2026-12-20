import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AppShell } from '@/components/layout/AppShell'
import { ProfileView, type ProfileTabKey } from '@/components/profile/ProfileView'
import {
  fetchConnections,
  fetchPinnedPost,
  fetchProfileByUsername,
  fetchProfileTab,
  followsViewer,
  isFollowing,
} from '@/lib/data/posts'
import { createClient, getCurrentUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>
}): Promise<Metadata> {
  const { username } = await params
  const profile = await fetchProfileByUsername(username)

  if (!profile) {
    return { title: 'الحساب غير موجود' }
  }

  const description = profile.bio || `حساب ${profile.full_name} على رَواق.`

  return {
    title: `${profile.full_name} (@${profile.username})`,
    description,
    openGraph: {
      title: `${profile.full_name} (@${profile.username})`,
      description,
      type: 'profile',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${profile.full_name} (@${profile.username})`,
      description,
    },
  }
}

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { username } = await params
  const { tab } = await searchParams

  const profile = await fetchProfileByUsername(username)
  if (!profile) notFound()

  const activeTab: ProfileTabKey =
    tab === 'replies' || tab === 'media' || tab === 'likes' ? (tab as ProfileTabKey) : 'posts'

  const viewer = await getCurrentUser()
  const viewerId = viewer?.id ?? null

  const supabase = await createClient()

  const [posts, pinnedPost, followers, following, isFollowingNow, followsMe] = await Promise.all([
    fetchProfileTab(profile, activeTab, viewerId),
    activeTab === 'posts' ? fetchPinnedPost(profile) : Promise.resolve(null),
    fetchConnections(profile.id, 'followers'),
    fetchConnections(profile.id, 'following'),
    viewerId ? isFollowing(viewerId, profile.id) : Promise.resolve(false),
    viewerId ? followsViewer(profile.id, viewerId) : Promise.resolve(false),
  ])

  // حالة الحظر بين الطرفين (تُقرأ عبر دالة آمنة تتجاوز RLS).
  // إن غيّر الطرف الآخر الحظر، لا نكشفه: نعرض حالة محايدة موحّدة.
  let blockedByViewer = false
  let mutedByViewer = false

  if (viewerId) {
    const { data: blocked } = await supabase.rpc('is_blocked_between', {
      a: viewerId,
      b: profile.id,
    })

    if (blocked) {
      const { data: blocks } = await supabase
        .from('user_blocks')
        .select('blocker_id, blocked_id')
        .eq('blocker_id', viewerId)
        .eq('blocked_id', profile.id)

      blockedByViewer = (blocks ?? []).length > 0
    }

    const { data: mute } = await supabase
      .from('user_mutes')
      .select('muted_id')
      .eq('muter_id', viewerId)
      .eq('muted_id', profile.id)
      .maybeSingle()
    mutedByViewer = Boolean(mute)
  }

  const blockedViewer = false

  let canMessage = false
  if (viewerId && !blockedViewer && !blockedByViewer) {
    const { data: allowed } = await supabase.rpc('can_message', {
      p_sender: viewerId,
      p_recipient: profile.id,
    })
    canMessage = Boolean(allowed)
  }

  return (
    <AppShell>
      <ProfileView
        profile={{
          id: profile.id,
          username: profile.username,
          full_name: profile.full_name,
          bio: profile.bio,
          avatar_path: profile.avatar_path,
          cover_path: profile.cover_path,
          is_verified: profile.is_verified,
          follower_count: profile.follower_count,
          following_count: profile.following_count,
          post_count: profile.post_count,
          created_at: profile.created_at,
          dm_privacy: profile.dm_privacy,
          gender: profile.gender,
        }}
        viewerId={viewerId}
        isFollowing={isFollowingNow}
        followsViewer={followsMe}
        canMessage={canMessage}
        followers={followers.map((item) => ({
          id: item.id,
          username: item.username,
          full_name: item.full_name,
          bio: item.bio,
          avatar_path: item.avatar_path,
          is_verified: item.is_verified,
        }))}
        following={following.map((item) => ({
          id: item.id,
          username: item.username,
          full_name: item.full_name,
          bio: item.bio,
          avatar_path: item.avatar_path,
          is_verified: item.is_verified,
        }))}
        tab={activeTab}
        posts={posts}
        pinnedPost={pinnedPost}
        blockedByViewer={blockedByViewer}
        blockedViewer={blockedViewer}
        mutedByViewer={mutedByViewer}
      />
    </AppShell>
  )
}
