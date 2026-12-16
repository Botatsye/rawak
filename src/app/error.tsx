'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Home, RefreshCw, Settings } from 'lucide-react'

import { SUPABASE_NOT_CONFIGURED } from '@/lib/env'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const isConfigIssue = error.message.includes(SUPABASE_NOT_CONFIGURED)

  useEffect(() => {
    if (!isConfigIssue) {
      console.error('خطأ غير متوقع في رَواق:', error)
    }
  }, [error, isConfigIssue])

  if (isConfigIssue) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-amber/40 bg-amber/10">
          <Settings className="h-5 w-5 text-amber" strokeWidth={1.5} />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-ink">الإعدادات البيئية غير مكتملة</h1>
        <p className="mt-2 max-w-md text-[13px] leading-relaxed text-ink-muted">
          يحتاج رَواق إلى بيانات مشروع Supabase ليعمل. انسخ ملف <code className="font-mono text-ink-soft">.env.local.example</code>{' '}
          إلى <code className="font-mono text-ink-soft">.env.local</code> ثم املأ القيم من لوحة تحكم
          Supabase: عنوان المشروع والمفتاح العام.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link href="/" className="btn-primary">
            <Home className="h-4 w-4" strokeWidth={1.75} />
            العودة إلى الرئيسية
          </Link>
          <button type="button" onClick={() => reset()} className="btn-ghost">
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
            إعادة المحاولة
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <span className="font-mono text-5xl font-semibold tracking-tight text-amber">!</span>
      <h1 className="mt-4 text-lg font-semibold text-ink">حدث خطأ غير متوقع</h1>
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-ink-muted">
        نعتذر عن ذلك. يمكنك إعادة المحاولة، أو العودة إلى الخلاصة الرئيسية ومتابعة النقاش من
        حيث توقفت.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => reset()} className="btn-primary">
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
          إعادة المحاولة
        </button>
        <Link href="/" className="btn-ghost">
          <Home className="h-4 w-4" strokeWidth={1.75} />
          العودة إلى الرئيسية
        </Link>
      </div>
      {error.digest ? (
        <p className="mt-6 font-mono text-[11px] text-ink-faint">رمز الخطأ: {error.digest}</p>
      ) : null}
    </div>
  )
}
