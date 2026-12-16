'use client'

import { useRouter } from 'next/navigation'

import { Modal } from '@/components/ui/Modal'
import { PostComposer } from '@/components/post/PostComposer'
import type { PostWithAuthor, QuotedPostView } from '@/lib/database.types'

interface QuotePostModalProps {
  open: boolean
  onClose: () => void
  post: PostWithAuthor
}

/** نافذة الاقتباس بتعليق: محرّر مع معاينة التدوينة الأصلية */
export function QuotePostModal({ open, onClose, post }: QuotePostModalProps) {
  const router = useRouter()

  const quoted: QuotedPostView = {
    id: post.id,
    body: post.body,
    media_paths: post.media_paths ?? [],
    created_at: post.created_at,
    author: {
      username: post.author.username,
      full_name: post.author.full_name,
      avatar_path: post.author.avatar_path,
      is_verified: post.author.is_verified,
    },
  }

  return (
    <Modal open={open} onClose={onClose} title="اقتباس بتعليق" size="lg">
      <PostComposer
        quotedPost={quoted}
        placeholder="أضف تعليقك على هذه التدوينة…"
        submitLabel="نشر الاقتباس"
        autoFocus
        onSuccess={(postId) => {
          onClose()
          router.push(`/post/${postId}`)
          router.refresh()
        }}
        onCancel={onClose}
      />
    </Modal>
  )
}
