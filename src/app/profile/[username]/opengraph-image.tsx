import { ImageResponse } from 'next/og'

import { fetchProfileByUsername } from '@/lib/data/posts'
import { OG_CONTENT_TYPE, OG_SIZE, RtlText, brandFooter, brandRow, frameStyle, loadAmiriFonts } from '@/lib/og'
import { formatCount, truncate } from '@/lib/utils'

export const alt = 'حساب على رَواق'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const dynamic = 'force-dynamic'

export default async function ProfileOpengraphImage({
  params,
}: {
  params: Promise<{ username: string }>
}) {
  const { username } = await params
  const [profile, fonts] = await Promise.all([
    fetchProfileByUsername(username),
    loadAmiriFonts(),
  ])

  const name = profile ? profile.full_name : 'حساب على رَواق'
  const handle = profile ? `@${profile.username}` : '@rawak'
  const bio = profile
    ? truncate(profile.bio || 'لا يوجد تعريف بعد.', 150)
    : 'الحساب غير متاح.'
  const stats = profile
    ? `${formatCount(profile.post_count)} تدوينة · ${formatCount(profile.follower_count)} متابِع`
    : ''

  return new ImageResponse(
    (
      <div style={frameStyle()}>
        {brandRow(handle)}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
          <RtlText
            text={name}
            maxChars={26}
            maxLines={1}
            style={{ fontSize: 64, fontWeight: 700, color: '#F5F0EB', lineHeight: 1.35 }}
          />
          <RtlText
            text={bio}
            maxChars={52}
            maxLines={3}
            style={{ fontSize: 30, lineHeight: 1.7, color: '#B3A8A6', maxWidth: 960 }}
          />
          {stats ? (
            <RtlText
              text={stats}
              maxChars={47}
              maxLines={1}
              style={{ fontSize: 24, color: '#D4C1A9' }}
            />
          ) : null}
        </div>
        {brandFooter()}
      </div>
    ),
    { ...size, fonts },
  )
}
