import Link from 'next/link'
import { Compass, Home } from 'lucide-react'

import { AppShell } from '@/components/layout/AppShell'

export default function NotFound() {
  return (
    <AppShell>
      <div className="group/404 flex min-h-[68vh] flex-col items-center justify-center px-6 text-center">
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute h-40 w-40 rounded-full bg-amber/[0.06] blur-3xl"
          />
          <svg
            aria-hidden="true"
            viewBox="0 0 200 200"
            className="h-[190px] w-[190px] text-ink-faint"
          >
            <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
              <path d="M44 168V96a56 56 0 0 1 112 0v72" strokeWidth="1.1" opacity="0.55" />
              <path d="M62 168V98a38 38 0 0 1 76 0v70" strokeWidth="1" opacity="0.3" />
              <path d="M28 168h144" strokeWidth="1.1" opacity="0.45" />
              <path
                d="M100 40V24M92 32h16"
                strokeWidth="1"
                opacity="0.4"
                className="animate-arch-glow"
              />
            </g>
            <text
              x="100"
              y="132"
              textAnchor="middle"
              fontSize="40"
              fill="currentColor"
              className="font-display"
              opacity="0.85"
            >
              404
            </text>
          </svg>
        </div>

        <h1 className="display-title mt-4 text-[1.6rem] leading-snug">الصفحة غير موجودة</h1>
        <p className="mt-2 max-w-sm text-pretty text-[13px] leading-[1.9] text-ink-muted">
          قد يكون الرابط قديماً، أو التدوينة محذوفة. عُد إلى الخلاصة، أو تصفّح الوسوم
          والحسابات النشطة.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link href="/" className="btn-primary sheen">
            <Home className="h-4 w-4" strokeWidth={1.75} />
            العودة إلى الرئيسية
          </Link>
          <Link href="/explore" className="btn-ghost">
            <Compass className="h-4 w-4" strokeWidth={1.75} />
            تصفّح الاستكشاف
          </Link>
        </div>
      </div>
    </AppShell>
  )
}
