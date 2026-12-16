import { ImageResponse } from 'next/og'

import { fetchPostById } from '@/lib/data/posts'
import { OG_CONTENT_TYPE, OG_SIZE, RtlText, brandFooter, brandRow, frameStyle, loadAmiriFonts } from '@/lib/og'
import { truncate } from '@/lib/utils'

export const alt = 'تدوينة على رَواق'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const dynamic = 'force-dynamic'

export default async function PostOpengraphImage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [post, fonts] = await Promise.all([fetchPostById(id), loadAmiriFonts()])

  const title = post ? post.author.full_name : 'تدوينة على رَواق'
  const handle = post ? `@${post.author.username}` : 'rawak'
  const body = post
    ? truncate(post.body || 'تدوينة على رَواق.', 190)
    : 'التدوينة غير متاحة.'

  return new ImageResponse(
    (
      <div style={frameStyle()}>
        {brandRow(handle)}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>
          <RtlText
            text={title}
            maxChars={60}
            maxLines={1}
            style={{ fontSize: 34, fontWeight: 700, color: '#D4C1A9' }}
          />
          <RtlText
            text={body}
            maxChars={38}
            maxLines={4}
            style={{ fontSize: 42, lineHeight: 1.7, color: '#F5F0EB', maxWidth: 1000 }}
          />
        </div>
        {brandFooter()}
      </div>
    ),
    { ...size, fonts },
  )
}
