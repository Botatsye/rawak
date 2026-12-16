/**
 * نطاق مشروع Supabase يُشتق من البيئة، حتى لا تُقبل صور من أي مشروع آخر.
 * عند غياب المتغيّر (بناء محلي) نرجع إلى نطاقات Supabase العامة.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
let supabaseHost = ''
try {
  supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : ''
} catch {
  supabaseHost = ''
}

const storagePaths = ['/storage/v1/object/public/**', '/storage/v1/object/sign/**']

const remotePatterns = supabaseHost
  ? storagePaths.map((pathname) => ({ protocol: 'https', hostname: supabaseHost, pathname }))
  : ['*.supabase.co', '*.supabase.in'].flatMap((hostname) =>
      storagePaths.map((pathname) => ({ protocol: 'https', hostname, pathname })),
    )

const connectSrc = supabaseHost
  ? `https://${supabaseHost} wss://${supabaseHost}`
  : 'https://*.supabase.co wss://*.supabase.co'

const imgSrc = supabaseHost ? `https://${supabaseHost} data: blob:` : 'https://*.supabase.co data: blob:'

// 'unsafe-inline' مطلوب لـ Next.js 15 App Router بلا nonce (حفاظاً على hydration)
const scriptSrc =
  process.env.NODE_ENV === 'production'
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'"

const contentSecurityPolicy = [
  "default-src 'self'",
  `img-src 'self' ${imgSrc}`,
  `connect-src 'self' ${connectSrc}`,
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  scriptSrc,
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // صور Supabase Storage (أصول المستخدم) — النطاق الفعلي للمشروع فقط
    remotePatterns,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [96, 128, 256, 384],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
        ],
      },
    ]
  },
}

export default nextConfig
