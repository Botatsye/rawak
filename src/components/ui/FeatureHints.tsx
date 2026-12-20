'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { Lightbulb } from 'lucide-react'

import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

const STORAGE_KEY = 'rawak-seen-hints'

interface FeatureHintsValue {
  ready: boolean
  seen: Set<string>
  activeId: string | null
  requestShow: (id: string) => void
  markSeen: (id: string) => void
  resetHints: () => Promise<void>
}

const FeatureHintsContext = createContext<FeatureHintsValue | null>(null)

interface FeatureHintsProviderProps {
  /** التلميحات التي شاهدها المستخدم في حسابه (profiles.seen_hints) */
  initialSeen?: string[]
  signedIn?: boolean
  children: React.ReactNode
}

/**
 * مزوّد تلميحات الاستخدام: يضمن ظهور تلميح واحد فقط في نفس اللحظة،
 * ويحفظ حالة الإغلاق فوراً في localStorage ثم يزامنها مع الحساب.
 */
export function FeatureHintsProvider({
  initialSeen = [],
  signedIn = false,
  children,
}: FeatureHintsProviderProps) {
  const [seen, setSeen] = useState<Set<string>>(() => new Set())
  const [ready, setReady] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const seenRef = useRef<Set<string>>(new Set())
  const activeRef = useRef<string | null>(null)
  const signedInRef = useRef(signedIn)
  signedInRef.current = signedIn

  const initialKey = initialSeen.join(',')

  // القراءة من localStorage بعد أول رسم لمنع اختلاف الخادم عن العميل
  useEffect(() => {
    let local: string[] = []
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      const parsed = raw ? (JSON.parse(raw) as unknown) : []
      if (Array.isArray(parsed)) {
        local = parsed.filter((value): value is string => typeof value === 'string')
      }
    } catch {
      local = []
    }

    const account = initialKey ? initialKey.split(',') : []
    const merged = new Set<string>([...local, ...account])
    seenRef.current = merged
    setSeen(merged)
    setReady(true)
  }, [initialKey])

  const requestShow = useCallback((id: string) => {
    if (activeRef.current !== null) return
    if (seenRef.current.has(id)) return
    activeRef.current = id
    setActiveId(id)
  }, [])

  const markSeen = useCallback((id: string) => {
    if (!seenRef.current.has(id)) {
      const next = new Set(seenRef.current)
      next.add(id)
      seenRef.current = next
      setSeen(next)
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next)))
      } catch {
        // قد يكون التخزين معطّلاً في وضع التصفح الخاص
      }
      if (signedInRef.current) {
        try {
          const supabase = createClient()
          void supabase.rpc('mark_hint_seen', { p_hint_id: id })
        } catch {
          // المزامنة اختيارية؛ لا نعطّل الإغلاق
        }
      }
    }
    if (activeRef.current === id) {
      activeRef.current = null
      setActiveId(null)
    }
  }, [])

  const resetHints = useCallback(async () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // تجاهل
    }
    const empty = new Set<string>()
    seenRef.current = empty
    setSeen(empty)
    if (activeRef.current !== null) {
      activeRef.current = null
      setActiveId(null)
    }
    if (signedInRef.current) {
      try {
        const supabase = createClient()
        await supabase.rpc('reset_seen_hints')
      } catch {
        // تجاهل: الحالة المحلية أُعيدت للعرض
      }
    }
  }, [])

  const value = useMemo<FeatureHintsValue>(
    () => ({ ready, seen, activeId, requestShow, markSeen, resetHints }),
    [ready, seen, activeId, requestShow, markSeen, resetHints],
  )

  return <FeatureHintsContext.Provider value={value}>{children}</FeatureHintsContext.Provider>
}

export function useFeatureHints(): FeatureHintsValue {
  const context = useContext(FeatureHintsContext)
  if (!context) {
    throw new Error('useFeatureHints يجب أن يُستخدم داخل FeatureHintsProvider')
  }
  return context
}

interface FeatureHintProps {
  id: string
  title: string
  description: string
  placement?: 'top' | 'bottom'
  className?: string
  children?: React.ReactNode
}

interface BubblePosition {
  top: number
  left: number
  side: 'top' | 'bottom'
  arrowLeft: number
}

/** فقاعة تلميح أنيقة حول عنصر واجهة، تظهر مرة واحدة ولا تخرج عن حدود الشاشة */
export function FeatureHint({
  id,
  title,
  description,
  placement = 'bottom',
  className,
  children,
}: FeatureHintProps) {
  const { ready, seen, activeId, requestShow, markSeen } = useFeatureHints()
  const anchorRef = useRef<HTMLSpanElement>(null)
  const bubbleRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<BubblePosition | null>(null)

  const visible = ready && activeId === id && !seen.has(id)

  // طلب الظهور عندما يكون الدور فارغاً
  useEffect(() => {
    if (!ready || seen.has(id)) return
    if (activeId === null) requestShow(id)
  }, [ready, seen, activeId, id, requestShow])

  const measure = useCallback(() => {
    const anchor = anchorRef.current
    const bubble = bubbleRef.current
    if (!anchor || !bubble) return

    const rect = anchor.getBoundingClientRect()
    const bw = bubble.offsetWidth
    const bh = bubble.offsetHeight
    const margin = 12
    const gap = 10
    const vw = window.innerWidth
    const vh = window.innerHeight

    const center = rect.left + rect.width / 2
    const left = Math.max(margin, Math.min(center - bw / 2, vw - bw - margin))

    const spaceBelow = vh - rect.bottom
    const spaceAbove = rect.top
    let side: 'top' | 'bottom' = placement
    if (placement === 'bottom' && spaceBelow < bh + gap + margin && spaceAbove > spaceBelow) {
      side = 'top'
    } else if (placement === 'top' && spaceAbove < bh + gap + margin && spaceBelow > spaceAbove) {
      side = 'bottom'
    }

    const rawTop = side === 'bottom' ? rect.bottom + gap : rect.top - bh - gap
    const top = Math.max(margin, Math.min(rawTop, vh - bh - margin))
    const arrowLeft = Math.max(18, Math.min(center - left, bw - 18))

    setPos({ top, left, side, arrowLeft })
  }, [placement])

  useLayoutEffect(() => {
    if (!visible) {
      setPos(null)
      return
    }
    measure()
    const onChange = () => measure()
    window.addEventListener('resize', onChange)
    window.addEventListener('scroll', onChange, true)
    return () => {
      window.removeEventListener('resize', onChange)
      window.removeEventListener('scroll', onChange, true)
    }
  }, [visible, measure])

  // الإغلاق بالنقر خارج الفقاعة أو بمفتاح Esc
  useEffect(() => {
    if (!visible) return

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (anchorRef.current?.contains(target)) return
      if (bubbleRef.current?.contains(target)) return
      markSeen(id)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        markSeen(id)
      }
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [visible, id, markSeen])

  return (
    <>
      <span ref={anchorRef} className={cn('relative inline-flex', className)}>
        {children}
      </span>

      {visible && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={bubbleRef}
              role="dialog"
              aria-label={title}
              style={{
                position: 'fixed',
                top: pos?.top ?? 0,
                left: pos?.left ?? 0,
                visibility: pos ? 'visible' : 'hidden',
              }}
              className="z-[130] w-[min(19rem,calc(100vw-24px))] rounded-editorial border border-line-strong bg-surface-raised px-4 py-3.5 text-start shadow-[0_18px_40px_-18px_rgba(0,0,0,0.55)] animate-pop-in motion-reduce:animate-none"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'absolute h-2.5 w-2.5 rotate-45 border-line-strong bg-surface-raised',
                  pos?.side === 'top'
                    ? '-bottom-[5px] border-b border-r'
                    : '-top-[5px] border-l border-t',
                )}
                style={{ left: (pos?.arrowLeft ?? 24) - 5 }}
              />
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent-text">
                  <Lightbulb className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink">{title}</p>
                  <p className="mt-1 text-[12px] leading-[1.8] text-ink-muted">{description}</p>
                  <div className="mt-2.5 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => markSeen(id)}
                      className="btn-primary min-h-8 px-3.5 py-1 text-[12px]"
                    >
                      فهمت
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
