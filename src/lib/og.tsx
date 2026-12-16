import type { CSSProperties } from 'react'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const OG_SIZE = { width: 1200, height: 630 }
export const OG_CONTENT_TYPE = 'image/png'

let regularFont: Buffer | null = null
let boldFont: Buffer | null = null

async function readFont(file: string): Promise<Buffer> {
  return readFile(path.join(process.cwd(), 'src', 'app', 'fonts', file))
}

/**
 * خط المرئي المحلي لـ Satori (TTF فقط).
 * Almarai مقروء بمحلّل Satori المضمّن، بينما خطوط نسخية أخرى تفشل في جداول GSUB.
 */
export async function loadAmiriFonts() {
  if (!regularFont) regularFont = await readFont('Almarai-Regular.ttf')
  if (!boldFont) boldFont = await readFont('Almarai-Bold.ttf')

  return [
    { name: 'Almarai', data: regularFont, weight: 400 as const, style: 'normal' as const },
    { name: 'Almarai', data: boldFont, weight: 700 as const, style: 'normal' as const },
  ]
}

/**
 * Satori يرتّب الكلمات من اليسار، وينكسر ترتيب السطر لو تركنا له اللفّ:
 * يصير السطر الأخير أعلى الكتلة فيُقرأ النص مقلوباً. لذلك نقسم النص إلى
 * أسطر منطقية بأنفسنا، ثم يعرضها RtlText كلمةً كلمة من اليمين إلى اليسار.
 */
export function rtlLines(text: string, maxChars = 40, maxLines = 3): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ['']

  const lines: string[] = []
  let current = ''

  for (const word of clean.split(' ')) {
    if (current && current.length + 1 + word.length > maxChars) {
      lines.push(current)
      current = word
    } else {
      current = current ? `${current} ${word}` : word
    }
  }
  if (current) lines.push(current)

  if (lines.length > maxLines) {
    lines.length = maxLines
    // علامة الحذف تلتصق بآخر كلمة في السطر الأخير
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s،,.:]+$/, '')}…`
  }

  return lines
}

/**
 * أسطر عربية جاهزة للعرض في Satori. كل كلمة عنصر مستقل يفصلها gap، لأن
 * Satori يفقد المسافة العادية بعد عكس الكلمات، فيلتصق الرقم بالكلمة.
 */
export function RtlText({
  text,
  maxChars,
  maxLines,
  style,
}: {
  text: string
  maxChars: number
  maxLines: number
  style?: CSSProperties
}) {
  const lines = rtlLines(text, maxChars, maxLines)

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        ...style,
      }}
    >
      {lines.map((line, index) => (
        <div
          key={index}
          style={{ display: 'flex', flexDirection: 'row-reverse', gap: '0.18em' }}
        >
          {line.split(' ').map((word, wordIndex) => (
            <span key={wordIndex} style={{ display: 'flex' }}>
              {word}
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

/** شريط العلامة السفلي */
export function brandFooter() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <span style={{ width: 72, height: 6, backgroundColor: '#9E3340' }} />
      <span style={{ fontSize: 22, color: '#B3A8A6' }}>rawak</span>
    </div>
  )
}

/** إطار الصورة المشترك: بازلت داكن، حافة شامبانيا، علامة رَواق */
export function frameStyle() {
  return {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'space-between' as const,
    padding: '64px 72px',
    backgroundColor: '#0D0B0C',
    color: '#F5F0EB',
    fontFamily: 'Almarai',
    border: '2px solid rgba(212,193,169,0.18)',
  }
}

/** شريط العلامة العلوي */
export function brandRow(subtitle: string) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: '100%',
        borderBottom: '2px solid rgba(212,193,169,0.16)',
        paddingBottom: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
        <span style={{ fontSize: 52, fontWeight: 700, color: '#D4C1A9' }}>رَواق</span>
        <RtlText
          text="مساحةٌ للفكر الهادئ"
          maxChars={40}
          maxLines={1}
          style={{ fontSize: 22, color: '#B3A8A6' }}
        />
      </div>
      <span style={{ fontSize: 22, color: '#B3A8A6' }} dir="ltr">
        {subtitle}
      </span>
    </div>
  )
}
