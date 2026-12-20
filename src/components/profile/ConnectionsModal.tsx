'use client'

import Link from 'next/link'
import { Users } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { FollowButton } from '@/components/explore/FollowButton'
import { publicMediaUrl } from '@/lib/storage'

export interface ConnectionUser {
  id: string
  username: string
  full_name: string
  bio: string
  avatar_path: string | null
  is_verified: boolean
}

interface ConnectionsModalProps {
  open: boolean
  onClose: () => void
  kind: 'followers' | 'following'
  users: ConnectionUser[]
  title: string
}

/** قائمة المتابِعين أو المتابَعين */
export function ConnectionsModal({ open, onClose, kind, users, title }: ConnectionsModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="md">
      {users.length === 0 ? (
        <EmptyState
          icon={Users}
          title={kind === 'followers' ? 'لا متابِعين بعد' : 'لا يتابع أحداً بعد'}
          description={
            kind === 'followers'
              ? 'ستظهر الحسابات المتابعة لهذا المستخدم هنا.'
              : 'ستظهر الحسابات التي يتابعها هذا المستخدم هنا.'
          }
        />
      ) : (
        <ul className="divide-y divide-line">
          {users.map((user) => (
            <li key={user.id} className="flex items-center gap-3 py-3">
              <Link href={`/profile/${user.username}`}>
                <Avatar
                  src={publicMediaUrl(user.avatar_path, 'avatars')}
                  name={user.full_name}
                  size={40}
                />
              </Link>
              <div className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Link
                    href={`/profile/${user.username}`}
                    className="truncate text-[13px] font-medium text-ink transition hover:text-accent-text"
                  >
                    {user.full_name}
                  </Link>
                  {user.is_verified ? <VerifiedBadge size="sm" /> : null}
                </span>
                <span className="block truncate text-[12px] text-ink-muted" dir="ltr">
                  @{user.username}
                </span>
              </div>
              <FollowButton profileId={user.id} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
