'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ShieldAlert } from 'lucide-react'

import { ConnectionsModal, type ConnectionUser } from '@/components/profile/ConnectionsModal'
import { EditProfileModal } from '@/components/profile/EditProfileModal'
import { ProfileHeader, type ProfileHeaderData } from '@/components/profile/ProfileHeader'
import { PostCard } from '@/components/post/PostCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { unblockUserAction } from '@/lib/actions/moderation'
import { useToast } from '@/components/ui/Toast'
import type { PostWithAuthor } from '@/lib/database.types'
import { cn } from '@/lib/utils'

export type ProfileTabKey = 'posts' | 'replies' | 'media' | 'likes'

const TABS: { key: ProfileTabKey; label: string }[] = [
  { key: 'posts', label: 'التدوينات' },
  { key: 'replies', label: 'الردود' },
  { key: 'media', label: 'الوسائط' },
  { key: 'likes', label: 'الإعجابات' },
]

interface ProfileViewProps {
  profile: ProfileHeaderData
  viewerId: string | null
  isFollowing: boolean
  followsViewer: boolean
  canMessage: boolean
  followers: ConnectionUser[]
  following: ConnectionUser[]
  tab: ProfileTabKey
  posts: PostWithAuthor[]
  /** التدوينة المثبّتة أعلى تبويب التدوينات */
  pinnedPost?: PostWithAuthor | null
  /** هل حظر المشاهد هذا الحساب؟ */
  blockedByViewer: boolean
  mutedByViewer?: boolean
  /** هل حظر هذا الحساب المشاهد؟ */
  blockedViewer: boolean
}

export function ProfileView({
  profile,
  viewerId,
  isFollowing,
  followsViewer,
  canMessage,
  followers,
  following,
  tab,
  posts,
  pinnedPost = null,
  blockedByViewer,
  blockedViewer,
  mutedByViewer = false,
}: ProfileViewProps) {
  const toast = useToast()
  const router = useRouter()
  const [connections, setConnections] = useState<'followers' | 'following' | null>(null)
  const [editOpen, setEditOpen] = useState(false)

  if (blockedViewer || blockedByViewer) {
    return (
      <div className="px-4 py-16 sm:px-5">
        <EmptyState
          icon={ShieldAlert}
          title="هذا الحساب محجوب"
          description={
            blockedByViewer
              ? 'لقد حظرت هذا الحساب، لذا لا يظهر محتواه. يمكنك رفع الحظر في أي وقت.'
              : 'هذا الحساب حظرَك، لذلك لا يظهر محتواه لك.'
          }
          action={
            blockedByViewer ? (
              <button
                type="button"
                onClick={async () => {
                  const result = await unblockUserAction(profile.id)
                  if (!result.ok) {
                    toast(result.error, 'error')
                    return
                  }
                  toast(result.message ?? 'تم رفع الحظر.', 'success')
                  router.refresh()
                }}
                className="btn-ghost"
              >
                إلغاء الحظر
              </button>
            ) : undefined
          }
        />
      </div>
    )
  }

  return (
    <>
      <ProfileHeader
        profile={profile}
        viewerId={viewerId}
        isFollowing={isFollowing}
        followsViewer={followsViewer}
        canMessage={canMessage}
        mutedByViewer={mutedByViewer}
        onConnections={(kind) => setConnections(kind)}
        onEdit={viewerId === profile.id ? () => setEditOpen(true) : undefined}
      />

      <div className="sticky top-0 z-20 flex items-center overflow-x-auto border-b border-line bg-canvas/95 backdrop-blur-md">
        {TABS.map((item) => (
          <Link
            key={item.key}
            href={`/profile/${profile.username}?tab=${item.key}`}
            aria-current={tab === item.key ? 'page' : undefined}
            className={cn(
              'whitespace-nowrap px-4 py-2.5 text-[13px] transition',
              tab === item.key
                ? 'border-b-2 border-accent bg-accent/10 text-ink'
                : 'border-b-2 border-transparent text-ink-muted hover:text-ink-soft',
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {pinnedPost ? (
        <div className="border-b border-line">
          <PostCard post={pinnedPost} viewerId={viewerId} pinned />
        </div>
      ) : null}

      {posts.length === 0 && !pinnedPost ? (
        <EmptyState
          title={
            tab === 'posts'
              ? 'لا توجد تدوينات'
              : tab === 'replies'
                ? 'لا توجد ردود'
                : tab === 'media'
                  ? 'لا توجد وسائط'
                  : 'لا توجد إعجابات'
          }
          description={
            tab === 'media'
              ? 'لم ينشر هذا الحساب أي صورة بعد.'
              : tab === 'likes'
                ? 'الإعجابات مرئية لصاحب الحساب فقط.'
                : 'لم ينشر هذا الحساب شيئاً في هذا التبويب بعد.'
          }
        />
      ) : (
        <div className="divide-y divide-line border-b border-line">
          {posts
            .filter((post) => post.id !== pinnedPost?.id)
            .map((post) => (
              <PostCard key={post.id} post={post} viewerId={viewerId} />
            ))}
        </div>
      )}

      <ConnectionsModal
        open={connections !== null}
        onClose={() => setConnections(null)}
        kind={connections ?? 'followers'}
        users={connections === 'followers' ? followers : following}
        title={connections === 'followers' ? 'المتابِعون' : 'المتابَعون'}
      />

      {viewerId === profile.id ? (
        <EditProfileModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          profile={{
            full_name: profile.full_name,
            bio: profile.bio,
            avatar_path: profile.avatar_path,
            cover_path: profile.cover_path,
          }}
        />
      ) : null}
    </>
  )
}
