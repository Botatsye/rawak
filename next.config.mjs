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

/**
 * ملاحظة: ترويسة Content-Security-Policy تُبنى ديناميكياً في src/middleware.ts
 * بـ nonce عشوائية لكل طلب، ولا تُعرّف هنا حتى لا تتعارض الترويسات.
 *
 * @type {import('next').NextConfig}
 */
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
        ],
      },
    ]
  },
}

export default nextConfig
