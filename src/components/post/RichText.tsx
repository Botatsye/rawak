import Link from 'next/link'

import { cn } from '@/lib/utils'

type Segment =
  | { type: 'text'; value: string }
  | { type: 'hashtag'; value: string }
  | { type: 'mention'; value: string }

const TOKEN_PATTERN = /(#[\p{L}\p{N}_]{1,40}|@[A-Za-z0-9_]{3,24})/gu

/** يحافظ على فواصل الأسطر مع الحدّ من الفراغات المتكررة */
function collapseBlankLines(text: string): string {
  return text.replace(/\n{3,}/g, '\n\n')
}

function parseSegments(text: string): Segment[] {
  const segments: Segment[] = []
  let lastIndex = 0

  TOKEN_PATTERN.lastIndex = 0
  let match = TOKEN_PATTERN.exec(text)

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) })
    }

    const token = match[0]
    if (token.startsWith('#')) {
      segments.push({ type: 'hashtag', value: token.slice(1) })
    } else {
      segments.push({ type: 'mention', value: token.slice(1) })
    }

    lastIndex = match.index + token.length
    match = TOKEN_PATTERN.exec(text)
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return segments
}

interface RichTextProps {
  text: string
  className?: string
  /** عرض النص بحجم أكبر (التدوينة البطلة في صفحة الخيط) */
  large?: boolean
}

/**
 * عرض النص المنسّق: يحوّل الوسوم والإشارات إلى روابط
 * دون أي حقن HTML خام.
 */
export function RichText({ text, className, large = false }: RichTextProps) {
  const segments = parseSegments(collapseBlankLines(text ?? ''))

  return (
    <div className={cn(large ? 'prose-rawak text-post-lg' : 'prose-rawak', className)}>
      {segments.map((segment, index) => {
        if (segment.type === 'hashtag') {
          return (
            <bdi key={`hashtag-${index}`}>
              <Link
                href={`/explore/${encodeURIComponent(segment.value)}`}
                className="hashtag"
                dir="rtl"
              >
                #{segment.value}
              </Link>
            </bdi>
          )
        }

        if (segment.type === 'mention') {
          return (
            <bdi key={`mention-${index}`}>
              <Link
                href={`/profile/${segment.value}`}
                className="mention"
                dir="ltr"
              >
                @{segment.value}
              </Link>
            </bdi>
          )
        }

        return <span key={`text-${index}`}>{segment.value}</span>
      })}
    </div>
  )
}
