'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Clock, Search, X } from 'lucide-react'

const HISTORY_KEY = 'rawaq-search-history'
const HISTORY_LIMIT = 6

function readHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function writeHistory(term: string): string[] {
  const clean = term.trim()
  if (!clean) return readHistory()
  const next = [clean, ...readHistory().filter((item) => item !== clean)].slice(0, HISTORY_LIMIT)
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
  } catch {
    // التخزين المحلي غير متاح: يبقى السجل داخل الجلسة الحالية فقط
  }
  return next
}

/** مربع بحث فوري يُزامَن مع معاملات الرابط ويحفظ آخر عمليات البحث محلياً */
export function SearchBox({
  initialValue = '',
  placeholder = 'ابحث في رَواق…',
  autoFocus = false,
  className = '',
}: {
  initialValue?: string
  placeholder?: string
  autoFocus?: boolean
  className?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [value, setValue] = useState(initialValue)
  const [history, setHistory] = useState<string[]>([])
  const [focused, setFocused] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setValue(initialValue)
  }, [initialValue])

  useEffect(() => {
    const saved = readHistory()
    setHistory(saved)
    if (initialValue.trim()) setHistory(writeHistory(initialValue))
  }, [initialValue])

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
  }, [])

  const push = (term: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (term.trim()) {
      params.set('q', term.trim())
      setHistory(writeHistory(term))
    } else {
      params.delete('q')
    }
    const query = params.toString()
    router.push(query ? `/explore?${query}` : '/explore')
  }

  const onChange = (term: string) => {
    setValue(term)
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => push(term), 420)
  }

  return (
    <div className={`relative ${className}`}>
      <Search
        className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
        strokeWidth={1.75}
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 150)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            if (timerRef.current) window.clearTimeout(timerRef.current)
            push(value)
          }
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label="البحث في رَواق"
        enterKeyHint="search"
        autoComplete="off"
        dir="auto"
        className="field ps-9"
      />

      {focused && value.trim() === '' && history.length > 0 ? (
        <div className="surface-lift absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-editorial border border-line py-1 shadow-xl">
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="flex items-center gap-1.5 text-[11px] text-ink-faint">
              <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
              آخر عمليات البحث
            </span>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                try {
                  localStorage.removeItem(HISTORY_KEY)
                } catch {
                  // تجاهل
                }
                setHistory([])
              }}
              aria-label="مسح سجل البحث"
              className="rounded-editorial p-1 text-ink-faint transition hover:bg-surface-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
          {history.map((term) => (
            <button
              key={term}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setValue(term)
                push(term)
                setFocused(false)
              }}
              className="flex w-full items-center gap-2 px-3.5 py-2 text-start text-[13px] text-ink-soft transition hover:bg-surface-hover hover:text-ink"
            >
              <Search className="h-3.5 w-3.5 text-ink-faint" strokeWidth={1.75} />
              <span className="truncate" dir="auto">{term}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
