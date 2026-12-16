/**
 * توليد أيقونات PWA ثابتة من شعار رَواق الهندسي.
 * التشغيل: node scripts/generate-pwa-icons.mjs
 */
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

import sharp from 'sharp'

const outDir = resolve(process.cwd(), 'public/icons')
await mkdir(outDir, { recursive: true })

const arch = (scale = 1) => {
  const center = 256
  const top = 256 - 150 * scale
  const bottom = 256 + 150 * scale
  const radius = 92 * scale
  const left = center - radius
  const right = center + radius
  return `
    <path d="M${center} ${top} C${center + radius} ${top} ${right} ${top + radius} ${right} ${top + radius} L${right} ${bottom}"
      fill="none" stroke="#D4C1A9" stroke-width="${18 * scale}" stroke-linecap="round"/>
    <path d="M${center} ${top} C${center - radius} ${top} ${left} ${top + radius} ${left} ${top + radius} L${left} ${bottom}"
      fill="none" stroke="#9E3340" stroke-width="${18 * scale}" stroke-linecap="round"/>
    <path d="M${left - 26 * scale} ${bottom} H${right + 26 * scale}"
      fill="none" stroke="#F5F0EB" stroke-width="${12 * scale}" stroke-linecap="round" opacity="0.62"/>
    <path d="M${center - 34 * scale} ${top + radius + 18 * scale} V${bottom - 8 * scale}
             M${center + 34 * scale} ${top + radius + 18 * scale} V${bottom - 8 * scale}"
      fill="none" stroke="#9E3340" stroke-width="${8 * scale}" stroke-linecap="round" opacity="0.5"/>
  `
}

const svg = (scale) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0D0B0C"/>
  ${arch(scale)}
</svg>
`

const targets = [
  { file: 'icon-192.png', size: 192, scale: 1 },
  { file: 'icon-512.png', size: 512, scale: 1 },
  { file: 'icon-maskable-512.png', size: 512, scale: 0.72 },
  { file: 'apple-touch-icon.png', size: 180, scale: 0.9 },
]

for (const target of targets) {
  await sharp(Buffer.from(svg(target.scale)))
    .resize(target.size, target.size)
    .png()
    .toFile(resolve(outDir, target.file))
  console.log(`✔ public/icons/${target.file}`)
}
