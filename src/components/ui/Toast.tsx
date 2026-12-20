'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

import { cn } from '@/lib/utils'

export type ToastKind = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  kind: ToastKind
  message: string
}

const ToastContext = createContext<{ toast: (message: string, kind?: ToastKind) => void } | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const counter = useRef(0)
  const timers = useRef<Map<number, number>>(new Map())

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
    setItems((previous) => previous.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (message: string, kind: ToastKind = 'info') => {
      counter.current += 1
      const id = counter.current
      setItems((previous) => [...previous.slice(-3), { id, kind, message }])
      const timer = window.setTimeout(() => dismiss(id), kind === 'error' ? 5200 : 3600)
      timers.current.set(id, timer)
    },
    [dismiss],
  )

  useEffect(() => {
    const map = timers.current
    return () => {
      map.forEach((timer) => window.clearTimeout(timer))
      map.clear()
    }
  }, [])

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[120] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((item) => (
          <div
            key={item.id}
            role={item.kind === 'error' ? 'alert' : 'status'}
            aria-live={item.kind === 'error' ? 'assertive' : 'polite'}
            className={cn(
              'pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-editorial border px-4 py-3 shadow-lg backdrop-blur-sm animate-slide-up',
              item.kind === 'success' && 'border-accent/40 bg-accent/10 text-ink',
              item.kind === 'error' && 'border-crimson/40 bg-crimson/10 text-ink',
              item.kind === 'info' && 'border-line bg-surface-raised text-ink-soft',
            )}
          >
            <span className="mt-0.5 shrink-0">
              {item.kind === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-accent-text" strokeWidth={1.75} />
              ) : item.kind === 'error' ? (
                <AlertTriangle className="h-4 w-4 text-crimson" strokeWidth={1.75} />
              ) : (
                <Info className="h-4 w-4 text-ink-muted" strokeWidth={1.75} />
              )}
            </span>
            <p className="flex-1 text-sm leading-relaxed">{item.message}</p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="shrink-0 rounded-editorial p-1 text-ink-faint transition hover:text-ink"
              aria-label="إغلاق التنبيه"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast يجب أن يُستخدم داخل ToastProvider')
  }
  return context.toast
}

/** إشعار داخلي بسيط (غير معتمد على السياق) */
export function useDismissableToast() {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), 3600)
    return () => window.clearTimeout(timer)
  }, [message])

  return { message, setMessage }
}
