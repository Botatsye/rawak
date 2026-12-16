'use client'

import { RotateCw } from 'lucide-react'

/** صفحة عدم الاتصال: تعمل من كاش عامل الخدمة فقط. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-6 py-16 text-ink">
      <div className="w-full max-w-md text-center">
        <div aria-hidden="true" className="mx-auto mb-6 flex h-28 w-28 items-center justify-center">
          <svg viewBox="0 0 120 120" className="h-full w-full" fill="none">
            <path
              d="M60 18c17 0 30 13 30 30v54"
              stroke="rgb(var(--accent-secondary))"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.9"
            />
            <path
              d="M60 18c-17 0-30 13-30 30v54"
              stroke="rgb(var(--accent-primary))"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M22 102h76"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.45"
            />
            <path
              d="M45 62v40M75 62v40"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.22"
            />
            <circle cx="60" cy="48" r="5" fill="rgb(var(--accent-primary))" opacity="0.8" />
          </svg>
        </div>

        <h1 className="font-display text-2xl text-ink">انقطع الاتصال بالإنترنت</h1>
        <p className="mt-3 text-[14px] leading-[1.9] text-ink-muted">
          تحقّق من اتصالك ثم أعد المحاولة. ستبقى صفحتك محفوظة في التطبيق عند عودة الشبكة.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-primary mt-6"
        >
          <RotateCw className="h-4 w-4" strokeWidth={1.75} />
          إعادة المحاولة
        </button>
      </div>
    </main>
  )
}
