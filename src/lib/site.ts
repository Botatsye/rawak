/** عنوان الموقع العام مع قيمة افتراضية آمنة للـ SEO */
export const DEFAULT_SITE_URL = 'https://rawaq-net.vercel.app'

export function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  const candidate = raw && raw.length > 0 ? raw : DEFAULT_SITE_URL

  try {
    return new URL(candidate).origin
  } catch {
    return DEFAULT_SITE_URL
  }
}

export const SITE_URL = resolveSiteUrl()
