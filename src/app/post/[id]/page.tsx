import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AppShell } from '@/components/layout/AppShell'
import { ReadingProgress } from '@/components/post/ReadingProgress'
import { ThreadHeader } from '@/components/post/ThreadHeader'
import { ThreadView } from '@/components/post/ThreadView'
import { fetchAncestors, fetchPostById, fetchReplies, fetchThreadParts } from '@/lib/data/posts'
import { getCurrentUser } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const post = await fetchPostById(id)

  if (!post || post.hidden) {
    return { title: 'التدوينة غير موجودة' }
  }

  const excerpt = post.body.slice(0, 120)
  return {
    title: `${post.author.full_name} على رَواق`,
    description: excerpt || 'تدوينة على رَواق.',
    openGraph: {
      title: `${post.author.full_name} على رَواق`,
      description: excerpt || 'تدوينة على رَواق.',
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${post.author.full_name} على رَواق`,
      description: excerpt || 'تدوينة على رَواق.',
    },
  }
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const post = await fetchPostById(id)
  if (!post || post.hidden) notFound()

  const viewer = await getCurrentUser()
  const viewerId = viewer?.id ?? null

  const [ancestorResult, replies, threadParts] = await Promise.all([
    fetchAncestors(post),
    fetchReplies(post.id),
    post.thread_position === 1 ? fetchThreadParts(post.id) : Promise.resolve([]),
  ])

  const ancestors = ancestorResult.posts
  const hasMissingAncestors = ancestorResult.hasMissing

  return (
    <AppShell>
      <ReadingProgress />
      <ThreadHeader />

      <ThreadView
        post={post}
        ancestors={ancestors}
        replies={replies}
        viewerId={viewerId}
        hasMissingAncestors={hasMissingAncestors}
        threadParts={threadParts}
      />
    </AppShell>
  )
}
