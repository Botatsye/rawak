'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'

import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { PostWithAuthor } from '@/lib/database.types'
import { publicMediaUrl } from '@/lib/storage'
import { cn, formatFullDate, initialsOf } from '@/lib/utils'

type CardSize = 'square' | 'story'
type CardTheme = 'night' | 'day'

interface ShareCardModalProps {
  open: boolean
  onClose: () => void
  post: PostWithAuthor
}

const THEMES = {
  night: {
    bg: '#0D0B0C',
    surface: '#161314',
    ink: '#F5F0EB',
    muted: '#B3A8A6',
    line: 'rgba(225,205,200,0.14)',
    accent: '#9E3340',
    champagne: '#D4C1A9',
  },
  day: {
    bg: '#F4EFE6',
    surface: '#FAF7F0',
    ink: '#1A1816',
    muted: '#575149',
    line: 'rgba(26,24,22,0.14)',
    accent: '#8C2734',
    champagne: '#8F7045',
  },
} as const

const DIMENSIONS: Record<CardSize, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
}

/** تحميل صورة مع تراجع آمن عند فشل CORS */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

/** لفّ النص العربي داخل عرض محدّد */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean)
    let current = ''
    for (const word of words) {
      const attempt = current ? `${current} ${word}` : word
      if (ctx.measureText(attempt).width <= maxWidth) {
        current = attempt
      } else {
        if (current) lines.push(current)
        current = word
      }
      if (lines.length >= maxLines) break
    }
    if (lines.length >= maxLines) break
    if (current) lines.push(current)
  }
  if (lines.length > maxLines) lines.length = maxLines
  return lines
}

/** نافذة مشاركة التدوينة كصورة: مقاسان وسمتان، معاينة حيّة وتنزيل */
export function ShareCardModal({ open, onClose, post }: ShareCardModalProps) {
  const toast = useToast()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState<CardSize>('square')
  const [theme, setTheme] = useState<CardTheme>('night')
  const [saving, setSaving] = useState(false)
  const [avatar, setAvatar] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const url = publicMediaUrl(post.author.avatar_path, 'avatars')
    if (!url) {
      setAvatar(null)
      return
    }
    void loadImage(url).then((image) => {
      if (!cancelled) setAvatar(image)
    })
    return () => {
      cancelled = true
    }
  }, [open, post.author.avatar_path])

  const draw = useCallback(async () => {
    const canvas = canvasRef.current
    if (!canvas) return

    const { width, height } = DIMENSIONS[size]
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    if (document.fonts?.ready) await document.fonts.ready

    const palette = THEMES[theme]
    const pad = 88
    const contentWidth = width - pad * 2

    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'top'

    ctx.fillStyle = palette.bg
    ctx.fillRect(0, 0, width, height)

    // إطار داخلي رفيع
    ctx.strokeStyle = palette.line
    ctx.lineWidth = 2
    ctx.strokeRect(pad / 2, pad / 2, width - pad, height - pad)

    // علامة رَواق أعلى اليمين
    ctx.fillStyle = palette.champagne
    ctx.font = "700 46px 'Amiri', 'Times New Roman', serif"
    ctx.fillText('رَواق', width - pad, pad + 6)

    ctx.strokeStyle = palette.line
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(width - pad, pad + 78)
    ctx.lineTo(pad, pad + 78)
    ctx.stroke()

    // الصاحب: صورة أو دائرة الأحرف الأولى
    const avatarSize = 88
    const avatarX = width - pad - avatarSize
    const avatarY = pad + 122

    ctx.save()
    ctx.beginPath()
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2)
    ctx.clip()
    if (avatar) {
      ctx.drawImage(avatar, avatarX, avatarY, avatarSize, avatarSize)
    } else {
      ctx.fillStyle = palette.surface
      ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize)
      ctx.fillStyle = palette.champagne
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = "600 34px 'IBM Plex Sans Arabic', sans-serif"
      ctx.fillText(initialsOf(post.author.full_name), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 2)
      ctx.textAlign = 'right'
      ctx.textBaseline = 'top'
    }
    ctx.restore()

    ctx.fillStyle = palette.ink
    ctx.font = "600 38px 'IBM Plex Sans Arabic', sans-serif"
    ctx.fillText(post.author.full_name.slice(0, 40), width - pad - avatarSize - 26, avatarY + 2)

    ctx.fillStyle = palette.muted
    ctx.font = "400 28px 'IBM Plex Sans Arabic', sans-serif"
    ctx.fillText(`@${post.author.username}`, width - pad - avatarSize - 26, avatarY + 56)

    // النص
    ctx.fillStyle = palette.ink
    const bodySize = size === 'story' ? 44 : 40
    ctx.font = `400 ${bodySize}px 'IBM Plex Sans Arabic', sans-serif`
    const bodyTop = avatarY + avatarSize + 64
    const maxBodyWidth = contentWidth - (size === 'story' ? 20 : 40)
    const bodyBottomLimit = height - pad - 230
    const lineHeight = Math.round(bodySize * 1.75)
    const maxLines = Math.max(3, Math.floor((bodyBottomLimit - bodyTop) / lineHeight))
    const lines = wrapText(ctx, post.body || 'تدوينة على رَواق', maxBodyWidth, maxLines)

    let cursorY = bodyTop
    for (let index = 0; index < lines.length; index += 1) {
      ctx.fillText(lines[index], width - pad, cursorY)
      cursorY += lineHeight
    }

    // خط الفصل السفلي والتاريخ
    const footerY = height - pad - 116
    ctx.strokeStyle = palette.line
    ctx.beginPath()
    ctx.moveTo(width - pad, footerY)
    ctx.lineTo(pad, footerY)
    ctx.stroke()

    ctx.fillStyle = palette.muted
    ctx.font = "400 24px 'IBM Plex Sans Arabic', sans-serif"
    ctx.fillText(formatFullDate(post.created_at).slice(0, 70), width - pad, footerY + 26)

    ctx.fillStyle = palette.accent
    ctx.fillRect(width - pad - 56, footerY + 74, 56, 6)

    ctx.fillStyle = palette.muted
    ctx.font = "400 24px 'IBM Plex Sans Arabic', sans-serif"
    ctx.textAlign = 'left'
    ctx.direction = 'ltr'
    ctx.fillText(`rawak/post/${post.id.slice(0, 8)}`, pad, footerY + 62)
  }, [avatar, post, size, theme])

  useEffect(() => {
    if (!open) return
    void draw()
  }, [draw, open])

  const download = async () => {
    const canvas = canvasRef.current
    if (!canvas || saving) return
    setSaving(true)
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((value) => resolve(value), 'image/png'),
      )
      if (!blob) {
        toast('تعذّر إنشاء الصورة؛ أعد المحاولة.', 'error')
        return
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `rawak-${post.id.slice(0, 8)}-${size}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      toast('تم تجهيز الصورة.', 'success')
    } catch {
      toast('تعذّر إنشاء الصورة؛ تحقّق من اتصالك ثم أعد المحاولة.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="مشاركة التدوينة كصورة" size="lg">
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              'mx-auto overflow-hidden rounded-editorial border border-line bg-canvas',
              size === 'story' ? 'max-w-[240px]' : 'max-w-[360px]',
            )}
          >
            <canvas ref={canvasRef} className="block h-auto w-full" aria-label="معاينة صورة المشاركة" />
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-3 lg:w-48">
          <div>
            <p className="mb-1.5 text-[12px] text-ink-muted">المقاس</p>
            <div role="group" aria-label="مقاس الصورة" className="flex gap-2">
              <button
                type="button"
                onClick={() => setSize('square')}
                aria-pressed={size === 'square'}
                className={cn(
                  'flex-1 rounded-editorial border px-2 py-1.5 text-[12.5px] transition',
                  size === 'square' ? 'border-accent bg-accent/10 text-ink' : 'border-line text-ink-muted hover:text-ink',
                )}
              >
                مربّع
              </button>
              <button
                type="button"
                onClick={() => setSize('story')}
                aria-pressed={size === 'story'}
                className={cn(
                  'flex-1 rounded-editorial border px-2 py-1.5 text-[12.5px] transition',
                  size === 'story' ? 'border-accent bg-accent/10 text-ink' : 'border-line text-ink-muted hover:text-ink',
                )}
              >
                ستوري
              </button>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[12px] text-ink-muted">السمة</p>
            <div role="group" aria-label="سمة الصورة" className="flex gap-2">
              <button
                type="button"
                onClick={() => setTheme('night')}
                aria-pressed={theme === 'night'}
                className={cn(
                  'flex-1 rounded-editorial border px-2 py-1.5 text-[12.5px] transition',
                  theme === 'night' ? 'border-accent bg-accent/10 text-ink' : 'border-line text-ink-muted hover:text-ink',
                )}
              >
                بازلت
              </button>
              <button
                type="button"
                onClick={() => setTheme('day')}
                aria-pressed={theme === 'day'}
                className={cn(
                  'flex-1 rounded-editorial border px-2 py-1.5 text-[12.5px] transition',
                  theme === 'day' ? 'border-accent bg-accent/10 text-ink' : 'border-line text-ink-muted hover:text-ink',
                )}
              >
                ورق
              </button>
            </div>
          </div>

          <button type="button" onClick={() => void download()} disabled={saving} className="btn-primary mt-1">
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />
                <span>جارٍ التجهيز…</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" strokeWidth={1.75} />
                <span>تنزيل الصورة</span>
              </>
            )}
          </button>

          <p className="text-[11.5px] leading-relaxed text-ink-faint">
            الصورة تُنشأ داخل متصفحك، ولا تُرفع إلى أي خدمة.
          </p>
        </div>
      </div>
    </Modal>
  )
}
