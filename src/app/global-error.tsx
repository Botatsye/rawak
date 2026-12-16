'use client'

import { useEffect } from 'react'

import { SUPABASE_NOT_CONFIGURED } from '@/lib/env'

/**
 * صفحة خطأ عامة: تلتقط الأخطاء التي تصيب الهيكل الجذري نفسه
 * (مثل غياب متغيرات البيئة) وتعرضها برسالة عربية واضحة.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const isConfigIssue = error.message.includes(SUPABASE_NOT_CONFIGURED)

  useEffect(() => {
    if (!isConfigIssue) {
      console.error('خطأ جذر في رَواق:', error)
    }
  }, [error, isConfigIssue])

  return (
    <html lang="ar" dir="rtl">
      <body
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          padding: '24px',
          textAlign: 'center',
          background: '#0D0B0C',
          color: '#F5F0EB',
          fontFamily: 'var(--font-arabic), Segoe UI, Tahoma, sans-serif',
        }}
      >
        <h1 style={{ fontSize: '18px', fontWeight: 600 }}>
          {isConfigIssue ? 'الإعدادات البيئية غير مكتملة' : 'حدث خطأ غير متوقع'}
        </h1>
        <p style={{ maxWidth: '420px', fontSize: '13px', lineHeight: 1.9, color: '#B3A8A6' }}>
          {isConfigIssue
            ? 'انسخ ملف .env.local.example إلى .env.local ثم املأ عنوان مشروع Supabase ومفتاحه العام.'
            : 'نعتذر عن ذلك. يرجى المحاولة مجدداً.'}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            marginTop: '8px',
            padding: '9px 18px',
            borderRadius: '4px',
            border: '1px solid #9E3340',
            background: '#9E3340',
            color: '#FAF6F2',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          إعادة المحاولة
        </button>
      </body>
    </html>
  )
}
