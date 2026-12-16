'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, RotateCw, Trash2, Undo2, X } from 'lucide-react'

import { useToast } from '@/components/ui/Toast'
import { createStoryAction } from '@/lib/actions/stories'
import { uploadMediaAction } from '@/lib/actions/upload'
import { MEDIA_LIMITS, validateMediaFile } from '@/lib/moderation'
import type { StoryItem } from '@/lib/data/stories'
import { cn } from '@/lib/utils'

const W = 1080
const H = 1920

const GRADIENTS = [
  { id: 'midnight', label: 'بازلت', from: '#0D0B0C', via: '#161214', to: '#1E181A' },
  { id: 'oxblood', label: 'عقيق', from: '#4A151D', via: '#6B2029', to: '#8C2734' },
  { id: 'gold', label: 'ورق', from: '#F4EFE6', via: '#EBE2D2', to: '#E2D6C1' },
  { id: 'indigo', label: 'إسبريسو', from: '#1A1411', via: '#281F1A', to: '#362821' },
  { id: 'smoke', label: 'دخان', from: '#1C1917', via: '#2A2521', to: '#3A332D' },
  { id: 'champagne', label: 'شامبانيا', from: '#3B3126', via: '#5B4B39', to: '#7A6348' },
] as const

const FILTERS = [
  { id: 'none', label: 'أصلي', css: 'none', b: 100, c: 100, s: 100 },
  { id: 'warm', label: 'دافئ', css: 'sepia(0.22) saturate(1.1)', b: 102, c: 100, s: 105 },
  { id: 'cinema', label: 'سينمائي', css: 'contrast(1.12) saturate(0.92)', b: 96, c: 112, s: 92 },
  { id: 'cool', label: 'بارد', css: 'hue-rotate(-12deg) saturate(1.05)', b: 100, c: 102, s: 100 },
  { id: 'mono', label: 'أبيض وأسود', css: 'grayscale(1)', b: 100, c: 106, s: 100 },
  { id: 'punch', label: 'تباين حاد', css: 'contrast(1.22) saturate(1.18)', b: 102, c: 120, s: 118 },
] as const

type FontKey = 'sans' | 'amiri' | 'bold'
type TextBg = 'none' | 'solid' | 'pill'
type StickerKind = 'time' | 'tag' | 'quote' | 'star' | 'arc' | 'arrow' | 'frame'

interface TextItem {
  id: string
  kind: 'text'
  text: string
  x: number
  y: number
  size: number
  color: string
  font: FontKey
  bg: TextBg
  align: 'right' | 'center' | 'left'
  rotation: number
  scale: number
}

interface StickerItem {
  id: string
  kind: 'sticker'
  sticker: StickerKind
  text: string
  x: number
  y: number
  color: string
  rotation: number
  scale: number
}

type Overlay = TextItem | StickerItem

interface Stroke {
  color: string
  width: number
  points: { x: number; y: number }[]
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const FONT_STACKS: Record<FontKey, { family: string; weight: string }> = {
  sans: { family: "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif", weight: '500' },
  amiri: { family: "'Amiri', 'Times New Roman', serif", weight: '700' },
  bold: { family: "'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif", weight: '700' },
}

function timeLabel(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines.slice(0, 12)
}

interface StoryEditorModalProps {
  open: boolean
  onClose: () => void
  onPublished: (story: StoryItem) => void
}

export function StoryEditorModal({ open, onClose, onPublished }: StoryEditorModalProps) {
  const toast = useToast()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const objectUrlRef = useRef<string | null>(null)
  const dragRef = useRef<{ id: string | null; startX: number; startY: number; originX: number; originY: number } | null>(null)

  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [bgIndex, setBgIndex] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [rotate, setRotate] = useState(0)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [filterId, setFilterId] = useState<string>('none')
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [saturation, setSaturation] = useState(100)
  const [overlays, setOverlays] = useState<Overlay[]>([])
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [tool, setTool] = useState<'select' | 'draw'>('select')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [brushColor, setBrushColor] = useState('#FAF6F2')
  const [brushWidth, setBrushWidth] = useState(10)
  const [draft, setDraft] = useState('')
  const [textColor, setTextColor] = useState('#FAF6F2')
  const [textFont, setTextFont] = useState<FontKey>('sans')
  const [textBg, setTextBg] = useState<TextBg>('none')
  const [textSize, setTextSize] = useState(64)
  const [textAlign, setTextAlign] = useState<'right' | 'center' | 'left'>('center')
  const [caption, setCaption] = useState('')
  const [pending, setPending] = useState(false)
  const [loadingImage, setLoadingImage] = useState(false)

  const activeFilter = FILTERS.find((entry) => entry.id === filterId) ?? FILTERS[0]

  const paint = useCallback(
    (ctx: CanvasRenderingContext2D, showSelection: boolean) => {
      ctx.save()
      ctx.clearRect(0, 0, W, H)

      if (image) {
        const rotated = rotate % 180 !== 0
        const sourceW = rotated ? image.height : image.width
        const sourceH = rotated ? image.width : image.height
        const base = Math.max(W / sourceW, H / sourceH)
        const scale = base * zoom

        ctx.save()
        ctx.translate(W / 2 + offset.x, H / 2 + offset.y)
        ctx.rotate((rotate * Math.PI) / 180)
        ctx.filter = `${activeFilter.css} brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`
        ctx.drawImage(image, (-image.width * scale) / 2, (-image.height * scale) / 2, image.width * scale, image.height * scale)
        ctx.restore()
      } else {
        const gradientDef = GRADIENTS[bgIndex] ?? GRADIENTS[0]
        const gradient = ctx.createLinearGradient(0, 0, W, H)
        gradient.addColorStop(0, gradientDef.from)
        gradient.addColorStop(0.55, gradientDef.via)
        gradient.addColorStop(1, gradientDef.to)
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, W, H)

        // هالة ضوئية خفيفة تمنح التدرّج عمقاً
        const glow = ctx.createRadialGradient(W * 0.7, H * 0.22, 0, W * 0.7, H * 0.22, W * 0.9)
        glow.addColorStop(0, 'rgba(248,250,252,0.14)')
        glow.addColorStop(1, 'rgba(248,250,252,0)')
        ctx.fillStyle = glow
        ctx.fillRect(0, 0, W, H)
      }

      // الرسم الحر
      for (const stroke of strokes) {
        if (stroke.points.length === 0) continue
        ctx.strokeStyle = stroke.color
        ctx.lineWidth = stroke.width
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.beginPath()
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y)
        for (const point of stroke.points.slice(1)) ctx.lineTo(point.x, point.y)
        ctx.stroke()
      }

      // العناصر
      for (const item of overlays) {
        ctx.save()
        ctx.translate(item.x, item.y)
        ctx.rotate((item.rotation * Math.PI) / 180)

        if (item.kind === 'text') {
          const font = FONT_STACKS[item.font]
          const size = item.size * item.scale
          ctx.font = `${font.weight} ${size}px ${font.family}`
          ctx.textAlign = item.align
          ctx.textBaseline = 'middle'
          ctx.direction = 'rtl'

          const maxWidth = W * 0.86
          const lines = wrapLines(ctx, item.text, maxWidth)
          const lineHeight = size * 1.35
          const blockHeight = lines.length * lineHeight
          const widest = Math.min(
            maxWidth,
            Math.max(...lines.map((line) => ctx.measureText(line).width), 0),
          )

          const startY = -blockHeight / 2 + lineHeight / 2

          if (item.bg !== 'none') {
            const padX = size * 0.55
            const padY = size * 0.35
            const boxW = widest + padX * 2
            const boxH = blockHeight + padY * 2
            ctx.fillStyle = item.bg === 'solid' ? 'rgba(7,9,15,0.72)' : 'rgba(16,185,129,0.92)'
            if (item.bg === 'pill') {
              ctx.beginPath()
              ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, boxH / 2)
              ctx.fill()
            } else {
              ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH)
            }
          }

          ctx.fillStyle = item.color
          ctx.shadowColor = 'rgba(3,7,18,0.55)'
          ctx.shadowBlur = size * 0.18
          ctx.shadowOffsetY = size * 0.05
          lines.forEach((line, index) => {
            ctx.fillText(line, 0, startY + index * lineHeight)
          })
        } else {
          ctx.fillStyle = item.color
          ctx.strokeStyle = item.color
          ctx.lineWidth = 6

          if (item.sticker === 'star') {
            ctx.font = `${120 * item.scale}px ${FONT_STACKS.sans.family}`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText('✦', 0, 0)
          } else if (item.sticker === 'arc') {
            ctx.beginPath()
            ctx.arc(0, 0, 120 * item.scale, Math.PI, 0)
            ctx.stroke()
            ctx.beginPath()
            ctx.arc(0, 0, 90 * item.scale, Math.PI, 0)
            ctx.stroke()
          } else if (item.sticker === 'arrow') {
            const s = 100 * item.scale
            ctx.beginPath()
            ctx.moveTo(s, 0)
            ctx.lineTo(-s, 0)
            ctx.moveTo(-s + 26, -26)
            ctx.lineTo(-s, 0)
            ctx.lineTo(-s + 26, 26)
            ctx.stroke()
          } else if (item.sticker === 'frame') {
            const s = 430 * item.scale
            ctx.lineWidth = 10
            ctx.strokeRect(-s / 2, -s / 2, s, s)
          } else {
            const label = item.sticker === 'time' ? timeLabel() : item.text
            const size = item.sticker === 'quote' ? 46 : 54
            ctx.font = `600 ${size * item.scale}px ${FONT_STACKS.sans.family}`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.direction = 'rtl'

            const paddingX = 44 * item.scale
            const width = Math.min(W * 0.8, ctx.measureText(label).width + paddingX * 2)
            const height = (item.sticker === 'quote' ? 180 : 100) * item.scale

            ctx.fillStyle = item.sticker === 'quote' ? 'rgba(7,9,15,0.76)' : 'rgba(7,9,15,0.62)'
            ctx.beginPath()
            ctx.roundRect(-width / 2, -height / 2, width, height, item.sticker === 'quote' ? 28 : height / 2)
            ctx.fill()
            ctx.strokeStyle = 'rgba(248,250,252,0.28)'
            ctx.lineWidth = 2
            ctx.stroke()

            ctx.fillStyle = item.color
            if (item.sticker === 'quote') {
              ctx.font = `500 ${34 * item.scale}px ${FONT_STACKS.sans.family}`
              const lines = wrapLines(ctx, label, width - paddingX * 2)
              lines.slice(0, 3).forEach((line, index) => {
                ctx.fillText(line, 0, (index - (Math.min(lines.length, 3) - 1) / 2) * 44 * item.scale)
              })
            } else {
              ctx.fillText(label, 0, 1)
            }
          }
        }

        if (showSelection && item.id === selectedId) {
          ctx.strokeStyle = 'rgba(34,211,238,0.95)'
          ctx.lineWidth = 4
          ctx.setLineDash([16, 12])
          ctx.strokeRect(-150, -90, 300, 180)
          ctx.setLineDash([])
        }

        ctx.restore()
      }

      ctx.restore()
    },
    [
      activeFilter.css,
      bgIndex,
      brightness,
      contrast,
      image,
      offset.x,
      offset.y,
      overlays,
      rotate,
      saturation,
      selectedId,
      strokes,
      zoom,
    ],
  )

  // إعادة الرسم عند أي تغيير
  useEffect(() => {
    if (!open) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!ctx) return
    paint(ctx, true)
  }, [open, paint])

  // تنظيف رابط الصورة عند الإغلاق
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    }
  }, [])

  if (!open) return null

  const pickImage = (file: File) => {
    const check = validateMediaFile(file, { maxBytes: MEDIA_LIMITS.storyImageMaxBytes })
    if (!check.ok) {
      toast(check.message ?? 'الملف غير صالح.', 'error')
      return
    }

    setLoadingImage(true)
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    const url = URL.createObjectURL(file)
    objectUrlRef.current = url

    const next = new Image()
    next.onload = () => {
      setImage(next)
      setZoom(1)
      setOffset({ x: 0, y: 0 })
      setRotate(0)
      setLoadingImage(false)
    }
    next.onerror = () => {
      setLoadingImage(false)
      toast('تعذّر قراءة الصورة.', 'error')
    }
    next.src = url
  }

  const addText = () => {
    const text = draft.trim()
    if (!text) return

    setOverlays((previous) => [
      ...previous,
      {
        id: uid(),
        kind: 'text',
        text,
        x: W / 2,
        y: H / 2,
        size: textSize,
        color: textColor,
        font: textFont,
        bg: textBg,
        align: textAlign,
        rotation: 0,
        scale: 1,
      },
    ])
    setDraft('')
  }

  const addSticker = (kind: StickerKind) => {
    const text =
      kind === 'tag'
        ? (caption.match(/#[\p{L}\p{N}_]+/u)?.[0] ?? '#رَواق')
        : kind === 'quote'
          ? 'فكرة تستحق أن تُقرأ بهدوء.'
          : ''

    setOverlays((previous) => [
      ...previous,
      {
        id: uid(),
        kind: 'sticker',
        sticker: kind,
        text,
        x: W / 2,
        y: H * (0.72 + (previous.length % 3) * 0.05),
        color: kind === 'tag' ? '#D4C1A9' : '#FAF6F2',
        rotation: 0,
        scale: 1,
      },
    ])
  }

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * W,
      y: ((event.clientY - rect.top) / rect.height) * H,
    }
  }

  const overlayAt = (x: number, y: number) => {
    for (let index = overlays.length - 1; index >= 0; index -= 1) {
      const item = overlays[index]
      if (Math.abs(item.x - x) < 220 && Math.abs(item.y - y) < 150) return item
    }
    return null
  }

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = pointFromEvent(event)
    ;(event.target as HTMLCanvasElement).setPointerCapture(event.pointerId)

    if (tool === 'draw') {
      setStrokes((previous) => [
        ...previous,
        { color: brushColor, width: brushWidth, points: [point] },
      ])
      return
    }

    const hit = overlayAt(point.x, point.y)
    if (hit) {
      setSelectedId(hit.id)
      dragRef.current = {
        id: hit.id,
        startX: point.x,
        startY: point.y,
        originX: hit.x,
        originY: hit.y,
      }
      return
    }

    setSelectedId(null)
    if (image) {
      dragRef.current = {
        id: null,
        startX: point.x,
        startY: point.y,
        originX: offset.x,
        originY: offset.y,
      }
    }
  }

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = pointFromEvent(event)

    if (tool === 'draw' && event.buttons === 1) {
      setStrokes((previous) => {
        if (previous.length === 0) return previous
        const next = [...previous]
        const last = next[next.length - 1]
        next[next.length - 1] = { ...last, points: [...last.points, point] }
        return next
      })
      return
    }

    const drag = dragRef.current
    if (!drag) return

    const dx = point.x - drag.startX
    const dy = point.y - drag.startY

    if (drag.id) {
      setOverlays((previous) =>
        previous.map((item) =>
          item.id === drag.id ? { ...item, x: drag.originX + dx, y: drag.originY + dy } : item,
        ),
      )
    } else {
      setOffset({ x: drag.originX + dx, y: drag.originY + dy })
    }
  }

  const endPointer = () => {
    dragRef.current = null
  }

  const removeSelected = () => {
    if (!selectedId) return
    setOverlays((previous) => previous.filter((item) => item.id !== selectedId))
    setSelectedId(null)
  }

  const updateSelected = (changes: Partial<TextItem> & Partial<StickerItem>) => {
    if (!selectedId) return
    setOverlays((previous) =>
      previous.map((item) => (item.id === selectedId ? { ...item, ...changes } : item)),
    )
  }

  const publish = async () => {
    if (pending) return
    const canvas = canvasRef.current
    if (!canvas) return

    setPending(true)
    try {
      // إعادة الرسم بدقة 1080×1920 ثم التصدير — الدمج يزيل EXIF وأي بيانات مخفيّة
      const exportCanvas = document.createElement('canvas')
      exportCanvas.width = W
      exportCanvas.height = H
      const ctx = exportCanvas.getContext('2d')
      if (!ctx) throw new Error('no-canvas')
      paint(ctx, false)

      const blob = await new Promise<Blob | null>((resolve) => {
        exportCanvas.toBlob((result) => resolve(result), 'image/webp', 0.85)
      })
      const finalBlob =
        blob ??
        (await new Promise<Blob | null>((resolve) => {
          exportCanvas.toBlob((result) => resolve(result), 'image/jpeg', 0.85)
        }))

      if (!finalBlob) {
        toast('تعذّر تصدير الصورة.', 'error')
        return
      }

      const extension = finalBlob.type === 'image/webp' ? 'webp' : 'jpg'
      const file = new File([finalBlob], `story.${extension}`, {
        type: finalBlob.type,
      })

      const formData = new FormData()
      formData.append('file', file)

      const uploaded = await uploadMediaAction(formData, 'stories')
      if (!uploaded.ok) {
        toast(uploaded.error, 'error')
        return
      }

      const result = await createStoryAction({
        mediaPath: uploaded.data.path,
        caption,
      })

      if (!result.ok) {
        toast(result.error, 'error')
        return
      }

      toast('نُشرت قصتك، وتختفي تلقائياً بعد 24 ساعة.', 'success')
      onPublished({
        id: result.data.storyId,
        userId: '',
        mediaPath: result.data.mediaPath,
        mediaUrl: uploaded.data.publicUrl,
        caption,
        createdAt: result.data.createdAt,
        expiresAt: result.data.expiresAt,
      })
      reset()
      onClose()
    } catch {
      toast('تعذّر إتمام النشر؛ تحقّق من اتصالك ثم أعد المحاولة.', 'error')
    } finally {
      setPending(false)
    }
  }

  const reset = () => {
    setOverlays([])
    setStrokes([])
    setSelectedId(null)
    setDraft('')
    setCaption('')
    setImage(null)
    setZoom(1)
    setOffset({ x: 0, y: 0 })
    setRotate(0)
    setFilterId('none')
    setBrightness(100)
    setContrast(100)
    setSaturation(100)
    setTool('select')
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }

  const selected = overlays.find((item) => item.id === selectedId) ?? null

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[var(--bg-scrim)] p-0 backdrop-blur-sm animate-fade-in sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="محرّر القصص"
    >
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden border border-line bg-surface md:h-[92vh] md:flex-row md:rounded-editorial">
        {/* منطقة المعاينة: ارتفاع ثابت على الجوال حتى لا يزاحمها شريط الأدوات */}
        <div className="flex h-[48vh] shrink-0 flex-col bg-canvas md:h-auto md:min-h-0 md:flex-1">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <span className="text-[13px] font-medium text-ink">قصتك الجديدة</span>
            <button
              type="button"
              onClick={() => {
                reset()
                onClose()
              }}
              aria-label="إغلاق المحرّر"
              className="flex h-8 w-8 items-center justify-center rounded-editorial text-ink-muted transition hover:bg-surface hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-5">
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endPointer}
              onPointerCancel={endPointer}
              className={cn(
                'h-full max-h-full w-auto max-w-full touch-none rounded-xl border border-line shadow-2xl',
                tool === 'draw' ? 'cursor-crosshair' : 'cursor-grab',
              )}
              style={{ aspectRatio: '9 / 16' }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTool('select')}
                className={cn(
                  'rounded-editorial px-3 py-1.5 text-[12px] transition',
                  tool === 'select' ? 'bg-surface-raised text-ink' : 'text-ink-muted hover:text-ink',
                )}
              >
                تحريك
              </button>
              <button
                type="button"
                onClick={() => setTool('draw')}
                className={cn(
                  'rounded-editorial px-3 py-1.5 text-[12px] transition',
                  tool === 'draw' ? 'bg-surface-raised text-ink' : 'text-ink-muted hover:text-ink',
                )}
              >
                رسم
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStrokes((previous) => previous.slice(0, -1))}
                className="btn-subtle min-h-8 px-2 py-1 text-[12px]"
              >
                <Undo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                تراجع
              </button>
              <button
                type="button"
                onClick={() => setStrokes([])}
                className="btn-subtle min-h-8 px-2 py-1 text-[12px]"
              >
                مسح الرسم
              </button>
              {selected ? (
                <button
                  type="button"
                  onClick={removeSelected}
                  className="btn-subtle min-h-8 px-2 py-1 text-[12px] text-crimson hover:text-crimson"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  حذف العنصر
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* لوحة الأدوات */}
        <div className="min-h-0 w-full flex-1 overflow-y-auto border-t border-line p-4 pb-6 md:w-[340px] md:flex-none md:border-s md:border-t-0">
          <section>
            <h3 className="mb-2 text-[12px] font-semibold text-ink-soft">المصدر</h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="btn-ghost flex-1 text-[12px]"
                disabled={loadingImage}
              >
                {loadingImage ? (
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                ) : null}
                رفع صورة
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) pickImage(file)
                  event.target.value = ''
                }}
              />
            </div>

            <div className="mt-2 grid grid-cols-6 gap-1.5">
              {GRADIENTS.map((gradient, index) => (
                <button
                  key={gradient.id}
                  type="button"
                  aria-label={`خلفية ${gradient.label}`}
                  onClick={() => {
                    setImage(null)
                    setBgIndex(index)
                  }}
                  className={cn(
                    'h-8 rounded-md border transition',
                    bgIndex === index && !image
                      ? 'border-accent ring-2 ring-accent/40'
                      : 'border-line',
                  )}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${gradient.from}, ${gradient.via}, ${gradient.to})`,
                  }}
                />
              ))}
            </div>
          </section>

          {image ? (
            <section className="mt-4 space-y-2.5">
              <h3 className="text-[12px] font-semibold text-ink-soft">تعديل الصورة</h3>
              <label className="block text-[11px] text-ink-muted">
                تكبير
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                  className="mt-1 w-full accent-[rgb(var(--accent))]"
                />
              </label>
              <button
                type="button"
                onClick={() => setRotate((value) => (value + 90) % 360)}
                className="btn-ghost w-full text-[12px]"
              >
                <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                تدوير 90°
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                {FILTERS.map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => setFilterId(filter.id)}
                    className={cn(
                      'rounded-editorial border px-1 py-1.5 text-[11px] transition',
                      filterId === filter.id
                        ? 'border-accent bg-accent/10 text-ink'
                        : 'border-line text-ink-muted hover:text-ink',
                    )}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>

              <label className="block text-[11px] text-ink-muted">
                السطوع
                <input
                  type="range"
                  min={60}
                  max={140}
                  value={brightness}
                  onChange={(event) => setBrightness(Number(event.target.value))}
                  className="mt-1 w-full accent-[rgb(var(--accent))]"
                />
              </label>
              <label className="block text-[11px] text-ink-muted">
                التباين
                <input
                  type="range"
                  min={60}
                  max={140}
                  value={contrast}
                  onChange={(event) => setContrast(Number(event.target.value))}
                  className="mt-1 w-full accent-[rgb(var(--accent))]"
                />
              </label>
              <label className="block text-[11px] text-ink-muted">
                التشبّع
                <input
                  type="range"
                  min={0}
                  max={180}
                  value={saturation}
                  onChange={(event) => setSaturation(Number(event.target.value))}
                  className="mt-1 w-full accent-[rgb(var(--accent))]"
                />
              </label>
            </section>
          ) : null}

          <section className="mt-4">
            <h3 className="mb-2 text-[12px] font-semibold text-ink-soft">أداة النص Aa</h3>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={2}
              maxLength={160}
              placeholder="اكتب نصاً عربياً أو إنجليزياً…"
              className="field text-[13px]"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'sans' as const, label: 'عادي' },
                  { key: 'amiri' as const, label: 'أميري' },
                  { key: 'bold' as const, label: 'عريض' },
                ]
              ).map((font) => (
                <button
                  key={font.key}
                  type="button"
                  onClick={() => setTextFont(font.key)}
                  className={cn(
                    'rounded-editorial border px-2 py-1 text-[11px]',
                    textFont === font.key
                      ? 'border-accent bg-accent/10 text-ink'
                      : 'border-line text-ink-muted',
                  )}
                >
                  {font.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'none' as const, label: 'شفاف' },
                  { key: 'solid' as const, label: 'معتم' },
                  { key: 'pill' as const, label: 'كبسولة' },
                ]
              ).map((bg) => (
                <button
                  key={bg.key}
                  type="button"
                  onClick={() => setTextBg(bg.key)}
                  className={cn(
                    'rounded-editorial border px-2 py-1 text-[11px]',
                    textBg === bg.key
                      ? 'border-accent bg-accent/10 text-ink'
                      : 'border-line text-ink-muted',
                  )}
                >
                  {bg.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'right' as const, label: 'يمين' },
                  { key: 'center' as const, label: 'وسط' },
                  { key: 'left' as const, label: 'يسار' },
                ]
              ).map((align) => (
                <button
                  key={align.key}
                  type="button"
                  onClick={() => setTextAlign(align.key)}
                  className={cn(
                    'rounded-editorial border px-2 py-1 text-[11px]',
                    textAlign === align.key
                      ? 'border-accent bg-accent/10 text-ink'
                      : 'border-line text-ink-muted',
                  )}
                >
                  {align.label}
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="color"
                value={textColor}
                onChange={(event) => setTextColor(event.target.value)}
                aria-label="لون النص"
                className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent"
              />
              <input
                type="range"
                min={28}
                max={110}
                value={textSize}
                onChange={(event) => setTextSize(Number(event.target.value))}
                aria-label="حجم النص"
                className="flex-1 accent-[rgb(var(--accent))]"
              />
              <button type="button" onClick={addText} className="btn-primary min-h-8 px-3 py-1 text-[12px]">
                إضافة
              </button>
            </div>
          </section>

          <section className="mt-4">
            <h3 className="mb-2 text-[12px] font-semibold text-ink-soft">الفرشاة</h3>
            <div className="flex items-center gap-2">
              {['#FAF6F2', '#161314', '#9E3340', '#D4C1A9', '#C49354', '#638C74', '#8A7A69'].map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`لون الرسم ${color}`}
                  onClick={() => {
                    setBrushColor(color)
                    setTool('draw')
                  }}
                  className={cn(
                    'h-7 w-7 rounded-full border-2',
                    brushColor === color ? 'border-ink' : 'border-transparent',
                  )}
                  style={{ backgroundColor: color }}
                />
              ))}
              {[4, 10, 18].map((width) => (
                <button
                  key={width}
                  type="button"
                  onClick={() => {
                    setBrushWidth(width)
                    setTool('draw')
                  }}
                  className={cn(
                    'rounded-editorial border px-2 py-1 text-[11px]',
                    brushWidth === width
                      ? 'border-accent bg-accent/10 text-ink'
                      : 'border-line text-ink-muted',
                  )}
                >
                  {width === 4 ? 'رفيع' : width === 10 ? 'وسط' : 'عريض'}
                </button>
              ))}
            </div>
          </section>

          <section className="mt-4">
            <h3 className="mb-2 text-[12px] font-semibold text-ink-soft">ملصقات وشارات</h3>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { key: 'time' as const, label: 'الوقت' },
                  { key: 'tag' as const, label: '#وسم' },
                  { key: 'quote' as const, label: 'اقتباس' },
                  { key: 'star' as const, label: 'نجمة' },
                  { key: 'arc' as const, label: 'أقواس' },
                  { key: 'arrow' as const, label: 'سهم' },
                  { key: 'frame' as const, label: 'إطار' },
                ]
              ).map((sticker) => (
                <button
                  key={sticker.key}
                  type="button"
                  onClick={() => addSticker(sticker.key)}
                  className="rounded-editorial border border-line px-2 py-1.5 text-[11px] text-ink-muted transition hover:border-line-strong hover:text-ink"
                >
                  {sticker.label}
                </button>
              ))}
            </div>
          </section>

          {selected ? (
            <section className="mt-4 rounded-editorial border border-line p-2.5">
              <h3 className="mb-2 text-[12px] font-semibold text-ink-soft">العنصر المحدّد</h3>
              <label className="block text-[11px] text-ink-muted">
                الحجم
                <input
                  type="range"
                  min={0.4}
                  max={2.4}
                  step={0.02}
                  value={selected.scale}
                  onChange={(event) => updateSelected({ scale: Number(event.target.value) })}
                  className="mt-1 w-full accent-[rgb(var(--accent))]"
                />
              </label>
              <label className="block text-[11px] text-ink-muted">
                الدوران
                <input
                  type="range"
                  min={-45}
                  max={45}
                  value={selected.rotation}
                  onChange={(event) => updateSelected({ rotation: Number(event.target.value) })}
                  className="mt-1 w-full accent-[rgb(var(--accent))]"
                />
              </label>
            </section>
          ) : null}

          <section className="mt-4">
            <label className="block text-[11px] text-ink-muted">
              تعليق القصة (اختياري)
              <input
                type="text"
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                maxLength={280}
                placeholder="سطر قصير يظهر مع قصتك"
                className="field mt-1 text-[13px]"
              />
            </label>
          </section>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => void publish()}
              disabled={pending}
              className="btn-primary flex-1"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} /> : null}
              {pending ? 'جارٍ النشر…' : 'نشر القصة'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
