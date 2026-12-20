'use client'

import Link from 'next/link'

import { Wordmark } from '@/components/ui/BrandMark'

/** هيكل صفحات المصادقة: عمود واحد هادئ تحت قوسٍ معماري خافت */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-12">
      <svg
        aria-hidden="true"
        viewBox="0 0 420 300"
        className="pointer-events-none absolute -top-10 left-1/2 h-[300px] w-[520px] -translate-x-1/2 text-amber opacity-[0.16]"
      >
        <g fill="none" stroke="currentColor" strokeWidth="1">
          <path d="M110 300V150a100 100 0 0 1 200 0v150" />
          <path d="M150 300V155a60 60 0 0 1 120 0v145" opacity="0.6" />
          <path d="M60 300h300" opacity="0.5" />
        </g>
      </svg>

      <Link href="/" className="relative mb-10" aria-label="رَواق — الصفحة الرئيسية">
        <Wordmark size={40} className="[&>span:last-child]:text-[1.6rem]" />
      </Link>

      <div className="relative w-full max-w-[420px]">
        <h1 className="display-title text-[1.6rem] leading-snug">{title}</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{subtitle}</p>

        <div className="mt-6">{children}</div>

        {footer ? <div className="mt-6 text-[13px] text-ink-muted">{footer}</div> : null}
      </div>
    </div>
  )
}
