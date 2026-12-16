'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Hash, Loader2 } from 'lucide-react'

import { Avatar } from '@/components/ui/Avatar'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge'
import { publicMediaUrl } from '@/lib/storage'
import { cn } from '@/lib/utils'

interface Suggestion {
  value: string
  label: string
  secondary?: string
  avatar_path?: string | null
  is_verified?: boolean
}

interface MentionHashtagMenuProps {
  value: string
  onChange: (next: string) => void
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
  disabled?: boolean
}

interface TokenMatch {
  type: 'mention' | 'hashtag'
  query: string
  start: number
  end: number
}

/** يجد الإشارة أو الوسم الجاري كتابته عند موضع المؤشر */
function findToken(text: string, caret: number): TokenMatch | null {
  const before = text.slice(0, caret)
  const match = before.match(/(^|[\s،؛:()[\]{}"'«»\-])([@#])([\p{L}\p{N}_]{1,24})$/u)
  if (!match) return null

  const symbol = match[2]
  const query = match[3]
  const end = caret
  const start = end - query.length - 1

  return {
    type: symbol === '@' ? 'mention' : 'hashtag',
    query,
    start,
    end,
  }
}

/** قائمة الإكمال التلقائي لـ @ و # مع تنقل كامل بلوحة المفاتيح */
export function MentionHashtagMenu({
  value,
  onChange,
  textareaRef,
  disabled = false,
}: MentionHashtagMenuProps) {
  const [token, setToken] = useState<TokenMatch | null>(null)
  const [items, setItems] = useState<Suggestion[]>([])
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const tokenRef = useRef<TokenMatch | null>(null)

  tokenRef.current = token

  // متابعة المؤشر بعد كل تغيير في النص
  useEffect(() => {
    if (disabled) {
      setToken(null)
      return
    }
    const textarea = textareaRef.current
    if (!textarea || document.activeElement !== textarea) return

    const next = findToken(textarea.value, textarea.selectionStart ?? 0)
    setToken(next)
    if (!next) {
      setItems([])
      setDismissed(false)
      return
    }
    setActive(0)
    if (next.query !== token?.query || next.type !== token?.type) setDismissed(false)
  }, [value, disabled, textareaRef, token?.query, token?.type])

  // طلب مؤجّل (200ms) لاقتراحات الخادم
  useEffect(() => {
    if (!token || disabled) return

    const controller = new AbortController()
    setLoading(true)

    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/suggest?type=${token.type}&q=${encodeURIComponent(token.query)}`,
          { signal: controller.signal },
        )
        if (!response.ok) {
          setItems([])
          return
        }
        const payload = (await response.json()) as { items?: Suggestion[] }
        setItems(Array.isArray(payload.items) ? payload.items.slice(0, 5) : [])
      } catch {
        // إلغاء الطلب أو انقطاع الشبكة: تبقى القائمة مغلقة بهدوء
      } finally {
        setLoading(false)
      }
    }, 200)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
      setLoading(false)
    }
  }, [token, disabled])

  const apply = useCallback(
    (item: Suggestion) => {
      const current = tokenRef.current
      const textarea = textareaRef.current
      if (!current) return

      const prefix = current.type === 'mention' ? '@' : '#'
      const insertion = `${prefix}${item.value} `
      const nextValue = value.slice(0, current.start) + insertion + value.slice(current.end)
      const caret = current.start + insertion.length

      onChange(nextValue)
      setToken(null)
      setItems([])

      requestAnimationFrame(() => {
        const element = textareaRef.current
        if (!element) return
        element.focus()
        element.setSelectionRange(caret, caret)
      })
      void textarea
    },
    [onChange, textareaRef, value],
  )

  // لوحة المفاتيح: أسهم، إدخال، Tab، Escape
  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea || disabled) return

    const onKeyDown = (event: KeyboardEvent) => {
      const current = tokenRef.current
      if (!current || items.length === 0 || dismissed) {
        if (event.key === 'Escape' && current) setToken(null)
        return
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setActive((index) => (index + 1) % items.length)
      } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        setActive((index) => (index - 1 + items.length) % items.length)
      } else if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        event.stopPropagation()
        apply(items[active] ?? items[0])
      } else if (event.key === 'Escape') {
        event.preventDefault()
        setDismissed(true)
        setToken(null)
      }
    }

    textarea.addEventListener('keydown', onKeyDown)
    return () => textarea.removeEventListener('keydown', onKeyDown)
  }, [active, apply, disabled, dismissed, items, textareaRef])

  if (!token || items.length === 0 || dismissed) return null

  return (
    <div
      role="listbox"
      aria-label={token.type === 'mention' ? 'اقتراحات الحسابات' : 'اقتراحات الوسوم'}
      className="surface-lift absolute inset-x-2 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-editorial py-1 animate-pop-in motion-reduce:animate-none"
    >
      <div className="flex items-center justify-between px-3 py-1 text-[11px] text-ink-faint">
        <span>{token.type === 'mention' ? 'حسابات' : 'وسوم'}</span>
        {loading ? <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} /> : null}
      </div>

      {items.map((item, index) => (
        <button
          key={`${item.value}-${index}`}
          type="button"
          role="option"
          aria-selected={index === active}
          onMouseDown={(event) => {
            // منع فقدان التركيز قبل تنفيذ الاختيار
            event.preventDefault()
            apply(item)
          }}
          className={cn(
            'flex w-full items-center gap-2.5 px-3 py-2 text-start transition-colors',
            index === active ? 'bg-surface-hover' : 'hover:bg-surface',
          )}
        >
          {token.type === 'mention' ? (
            <Avatar
              src={publicMediaUrl(item.avatar_path ?? null, 'avatars')}
              name={item.label}
              size={26}
            />
          ) : (
            <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full border border-line text-ink-muted">
              <Hash className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          )}

          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="truncate text-[13px] text-ink">{item.label}</span>
            {item.is_verified ? <VerifiedBadge size="sm" /> : null}
            {item.secondary ? (
              <span className="truncate text-[12px] text-ink-muted" dir="ltr">
                {item.secondary}
              </span>
            ) : null}
          </span>
        </button>
      ))}
    </div>
  )
}
