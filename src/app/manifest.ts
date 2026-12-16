import type { MetadataRoute } from 'next'

/** بيان تطبيق رَواق القابل للتثبيت */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'رَواق — منصة التدوين العربي',
    short_name: 'رَواق',
    description: 'مساحة عربية للنقاش الهادئ والتدوين الفكري.',
    dir: 'rtl',
    lang: 'ar',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0D0B0C',
    theme_color: '#0D0B0C',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
