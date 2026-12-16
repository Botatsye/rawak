/**
 * سكربت تنزيل خطوط IBM Plex Sans Arabic محلياً (بدون اعتماد على شبكة وقت التشغيل).
 * يُشغَّل مرة واحدة عند تجهيز المشروع: node scripts/fetch-fonts.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(__dirname, '..', 'src', 'app', 'fonts')
const weights = [400, 500, 600, 700]
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

const cssUrl =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap'

const res = await fetch(cssUrl, { headers: { 'User-Agent': UA } })
if (!res.ok) throw new Error(`تعذّر جلب أنماط الخطوط: ${res.status}`)
const css = await res.text()

const blocks = css.split('@font-face').slice(1)
const wanted = []

for (const block of blocks) {
  const weight = block.match(/font-weight:\s*(\d+)/)?.[1]
  const unicodeRange = block.match(/unicode-range:\s*([^;]+);/)?.[1] ?? ''
  const src = block.match(/url\((https:[^)]+\.woff2)\)/)?.[1]
  if (!weight || !src) continue
  // نحتفظ بمجموعتي المحارف: العربية (U+0600) واللاتينية (U+0000)
  const isArabic = unicodeRange.includes('U+0600')
  const isLatin = unicodeRange.includes('U+0000') && !isArabic
  if (!isArabic && !isLatin) continue
  wanted.push({ weight: Number(weight), subset: isArabic ? 'arabic' : 'latin', url: src })
}

await mkdir(outDir, { recursive: true })

const manifest = []
for (const item of wanted) {
  const file = `IBMPlexSansArabic-${item.subset}-${item.weight}.woff2`
  const target = resolve(outDir, file)
  const bin = await fetch(item.url, { headers: { 'User-Agent': UA } })
  if (!bin.ok) throw new Error(`تعذّر تنزيل ${file}: ${bin.status}`)
  await writeFile(target, Buffer.from(await bin.arrayBuffer()))
  manifest.push({ file, weight: item.weight, subset: item.subset })
  console.log(`تم تنزيل ${file}`)
}

await writeFile(
  resolve(outDir, 'fonts-manifest.json'),
  JSON.stringify(manifest, null, 2) + '\n',
  'utf8',
)
console.log(`اكتمل: ${manifest.length} ملف خط.`)
