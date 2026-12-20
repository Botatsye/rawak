import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { Amiri } from 'next/font/google'
import localFont from 'next/font/local'
import { Analytics } from "@vercel/analytics/next";
import { ComposeProvider } from '@/components/layout/ComposeProvider'
import { SessionProvider } from '@/components/layout/SessionProvider'
import { PwaRegistrar } from '@/components/pwa/PwaRegistrar'
import { FeatureHintsProvider } from '@/components/ui/FeatureHints'
import { GenderOnboarding } from '@/components/ui/GenderOnboarding'
import { ToastProvider } from '@/components/ui/Toast'
import { SITE_URL } from '@/lib/site'
import Script from "next/script";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { getSessionHeaderData } from '@/lib/supabase/server'

import './globals.css'

const arabic = localFont({
  src: [
    { path: './fonts/IBMPlexSansArabic-arabic-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/IBMPlexSansArabic-latin-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/IBMPlexSansArabic-arabic-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/IBMPlexSansArabic-latin-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/IBMPlexSansArabic-arabic-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/IBMPlexSansArabic-latin-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/IBMPlexSansArabic-arabic-700.woff2', weight: '700', style: 'normal' },
    { path: './fonts/IBMPlexSansArabic-latin-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-arabic',
  display: 'swap',
  fallback: ['Segoe UI', 'Tahoma', 'sans-serif'],
})

// خط تحريري فخم للشعار وعناوين الحالات الفارغة فقط
const amiri = Amiri({
  subsets: ['arabic', 'latin'],
  weight: ['400', '700'],
  variable: '--font-display',
  display: 'swap',
  fallback: ['Times New Roman', 'serif'],
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'رَواق (Alrawak) — منصة تدوين وتواصل عربية',
    template: '%s | رَواق (Alrawak)',
  },
  description:
    'رَواق (Alrawak): منصة عربية للنقاش الهادئ والتدوين الفكري، بضوابط أخلاقية صارمة تحفظ كرامة المحاورين والحوار.',
  alternates: { canonical: '/' },
  applicationName: 'رَواق',
  keywords: ['رَواق', 'Alrawak', 'تدوين', 'نقاش', 'مجتمع عربي', 'فكر', 'حوار هادئ'],
  authors: [{ name: 'رَواق' }],
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
  openGraph: {
    title: 'رَواق (Alrawak) — منصة تدوين وتواصل عربية',
    description: 'منصة عربية للنقاش الهادئ والتدوين الفكري بضوابط أخلاقية صارمة.',
    type: 'website',
    locale: 'ar_AR',
    siteName: 'رَواق (Alrawak)',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'رَواق (Alrawak) — منصة تدوين وتواصل عربية',
    description: 'منصة عربية للنقاش الهادئ والتدوين الفكري بضوابط أخلاقية صارمة.',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'رَواق',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    apple: '/icons/apple-touch-icon.png',
  },
  formatDetection: { telephone: false, address: false, email: false },
  robots: { index: true, follow: true },
}

export const viewport: Viewport = {
  themeColor: '#0D0B0C',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

// كل المسارات تعتمد على الجلسة والبيانات الحيّة، فتُولَّد على الخادم في كل طلب
export const dynamic = 'force-dynamic'

const JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'رَواق',
  alternateName: ['رواق', 'Rawaq', 'Alrawak', 'Rawak'],
  url: SITE_URL,
  inLanguage: 'ar',
}).replace(/</g, '\\u003c')

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('rawaq-theme');var l=t==='light';var r=document.documentElement;if(l){r.classList.add('light');}r.style.colorScheme=l?'light':'dark';var m=document.querySelector('meta[name="theme-color"]');if(!m){m=document.createElement('meta');m.setAttribute('name','theme-color');document.head.appendChild(m);}m.setAttribute('content',l?'#F4EFE6':'#0D0B0C');}catch(e){}})();`

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [session, headerList] = await Promise.all([
    getSessionHeaderData(),
    headers(),
  ])
  const user = session.user
  // nonce عشوائية لكل طلب من الـ middleware — تُمرَّر للسكربتات المضمّنة
  const nonce = headerList.get('x-nonce') ?? undefined

  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${arabic.variable} ${amiri.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen bg-canvas text-ink antialiased">
        {/*
          تهيئة السمة قبل أول رسم لمنع الوميض. سكربت ثابت لا يحمل أي مدخل من المستخدم،
          ويقرأ قيمة محفوظة في localStorage فقط.
        */}
        <script
          id="rawaq-theme-init"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />

        {/* البيانات المنظّمة: ثابتة لا تحمل مدخلات مستخدم، منقّاة من '<' */}
        <script
          id="rawaq-website-jsonld"
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: JSON_LD }}
        />

        {/* طبقات تجميلية فقط: لا تستقبل أي نقرة ولا تسبّب تمريراً أفقياً */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div className="dawn-glow absolute inset-x-0 top-0 h-[420px]" />
          <div className="parchment absolute inset-0 mix-blend-soft-light" />
        </div>

        <div className="relative z-10">
          <PwaRegistrar />
          <ToastProvider>
            <SessionProvider
              user={user}
              initialNotifications={session.notifications}
              initialMessages={session.messages}
            >
              <FeatureHintsProvider
                initialSeen={user?.seenHints ?? []}
                signedIn={Boolean(user)}
              >
                <ComposeProvider>{children}</ComposeProvider>
                <GenderOnboarding />
              </FeatureHintsProvider>
            </SessionProvider>
          </ToastProvider>
        </div>
<Analytics />
<SpeedInsights />
<Script
  src="https://static.cloudflareinsights.com/beacon.min.js"
  strategy="afterInteractive"
  type="module"
  data-cf-beacon='{"token": "5decb225356d457f99a5ad5700ce48cb"}'
/>
      </body>
    </html>
  )
}
