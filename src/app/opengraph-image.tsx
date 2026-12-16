import { ImageResponse } from 'next/og'

import { OG_CONTENT_TYPE, OG_SIZE, RtlText, brandFooter, brandRow, frameStyle, loadAmiriFonts } from '@/lib/og'

export const alt = 'رَواق — مساحةٌ للفكر الهادئ'
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default async function OpengraphImage() {
  const fonts = await loadAmiriFonts()

  return new ImageResponse(
    (
      <div style={frameStyle()}>
        {brandRow('rawak')}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>
          <RtlText
            text="مساحةٌ للفكر الهادئ"
            maxChars={30}
            maxLines={1}
            style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.35, color: '#F5F0EB' }}
          />
          <RtlText
            text="منصة عربية للنقاش والتدوين، بضوابط أخلاقية تحفظ كرامة المحاورين والحوار."
            maxChars={52}
            maxLines={2}
            style={{ fontSize: 30, lineHeight: 1.6, color: '#B3A8A6', maxWidth: 900 }}
          />
        </div>
        {brandFooter()}
      </div>
    ),
    { ...size, fonts },
  )
}
