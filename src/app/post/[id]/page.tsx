import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AppShell } from '@/components/layout/AppShell'
import { ReadingProgress } from '@/components/post/ReadingProgress'
import { ThreadHeader } from '@/components/post/ThreadHeader'
import { ThreadView } from '@/components/post/ThreadView'
import { fetchAncestors, fetchPostById, fetchReplies, fetchThreadParts } from '@/lib/data/posts'
import { SITE_URL } from '@/lib/site'
import { createClient, getCurrentUser } from '@/lib/supabase/server'
import { truncate } from '@/lib/utils'

const NOINDEX = { index: false, follow: false } as const

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params

  try {
    const post = await fetchPostById(id)
    if (!post || post.hidden) {
      return { title: 'التدوينة غير موجودة', robots: NOINDEX }
    }

    const supabase = await createClient()
    const { data: suspended } = await supabase.rpc('is_user_suspended', {
      p_user: post.author_id,
    })
    if (suspended) {
      return { title: 'التدوينة غير متاحة', robots: NOINDEX }
    }

    const clean = post.body.replace(/\s+/g, ' ').trim()
    const excerpt = truncate(clean, 60)
    const author = post.author.full_name
    const title = excerpt
      ? `${excerpt} — ${author} | رَواق`
      : `تدوينة من ${author} | رَواق`
    const description = truncate(clean, 150) || `تدوينة من ${author} على رَواق.`
    const url = `${SITE_URL}/post/${post.id}`

    return {
      title: { absolute: title },
      description,
      alternates: { canonical: url },
      openGraph: {
        type: 'article',
        title,
        description,
        url,
        siteName: 'رَواق',
        locale: 'ar_AR',
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
      },
    }
  } catch {
    return { title: 'التدوينة غير موجودة', robots: NOINDEX }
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
