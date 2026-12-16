'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'

/** مربع بحث فوري يُزامَن مع معاملات الرابط ليكون قابلاً للمشاركة */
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
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    setValue(initialValue)
  }, [initialValue])

  const push = (term: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (term.trim()) {
      params.set('q', term.trim())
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
        placeholder={placeholder}
        autoFocus={autoFocus}
        aria-label="البحث في رَواق"
        className="field ps-9"
      />
    </div>
  )
}
