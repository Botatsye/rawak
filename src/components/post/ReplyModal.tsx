'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { Modal } from '@/components/ui/Modal'
import { PostComposer } from '@/components/post/PostComposer'
import type { PostWithAuthor } from '@/lib/database.types'

interface ReplyModalProps {
  open: boolean
  onClose: () => void
  post: PostWithAuthor
  commentsDisabled?: boolean
}

/** نافذة الرد السريع على تدوينة */
export function ReplyModal({ open, onClose, post, commentsDisabled = false }: ReplyModalProps) {
  const router = useRouter()
  const [created, setCreated] = useState(false)

  return (
    <Modal
      open={open}
      onClose={() => {
        onClose()
        setCreated(false)
      }}
      title="ردّ على التدوينة"
      size="lg"
    >
      {created ? (
        <p className="py-6 text-center text-sm text-ink-muted">تم إرسال ردّك.</p>
      ) : commentsDisabled ? (
        <p className="py-6 text-center text-sm text-ink-muted">التعليقات مغلقة على هذه التدوينة.</p>
      ) : (
        <PostComposer
          parentId={post.id}
          replyToUsername={post.author.username}
          submitLabel="إرسال الرد"
          autoFocus
          compact
          onSuccess={() => {
            setCreated(true)
            router.refresh()
          }}
          onCancel={() => {
            onClose()
            setCreated(false)
          }}
        />
      )}
    </Modal>
  )
}
