/**
 * يولّد سكربت المتصفّح الذي يطبّق ملف sql/ على قاعدة البيانات الحيّة
 * عبر محرّر SQL في لوحة تحكم Supabase.
 *
 *   node scripts/build-sql-browser-script.mjs          # كل الملفات بالترتيب
 *   node scripts/build-sql-browser-script.mjs 002      # ملف واحد (تشخيص)
 *
 * الناتج: scripts/sql-apply-browser.js  أو  scripts/sql-run-<NNN>.js
 */
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const ALL = [
  'sql/001_extensions_and_enums.sql',
  'sql/002_tables.sql',
  'sql/003_functions.sql',
  'sql/004_indexes.sql',
  'sql/005_triggers.sql',
  'sql/006_rls_policies.sql',
  'sql/007_storage_and_realtime.sql',
  'sql/008_moderation_dictionary.sql',
]

const only = process.argv[2]
const rawIndex = process.argv.indexOf('--raw')
const rawFile = rawIndex >= 0 ? process.argv[rawIndex + 1] : null

let files
if (rawFile) {
  files = [rawFile]
} else if (only) {
  const wanted = only.split(',').map((part) => part.trim()).filter(Boolean)
  files = ALL.filter((file) => wanted.some((part) => file.includes(`/${part}`)))
} else {
  files = ALL
}

if (files.length === 0) {
  console.error(`لا يوجد ملف يطابق «${only}».`)
  process.exit(1)
}

const entries = []
for (const file of files) {
  entries.push({ file, sql: await readFile(resolve(root, file), 'utf8') })
}

const runner = `/**
 * سكربت مُولَّد — لا تُعدّله يدوياً.
 * أعد التوليد عبر: node scripts/build-sql-browser-script.mjs${only ? ` ${only}` : ''}
 */
const FILES = ${JSON.stringify(entries, null, 2)}

const findButton = (labels) =>
  page.evaluate((wanted) => {
    const buttons = [...document.querySelectorAll('button')]
    for (const label of wanted) {
      const exact = buttons.find((b) => (b.textContent || '').trim() === label)
      if (exact) { exact.click(); return label }
      const partial = buttons.find((b) => (b.textContent || '').trim().includes(label))
      if (partial) { partial.click(); return label }
    }
    return null
  }, labels)

const results = []

for (const entry of FILES) {
  // إغلاق أي نافذة مستشار مفتوحة من تشغيل سابق
  await findButton(['Cancel'])

  await page.evaluate((sql) => {
    const models = window.monaco.editor.getModels()
    if (!models.length) throw new Error('لا يوجد محرّر SQL مفتوح')
    let target = models[models.length - 1]
    for (const model of models) {
      if (model.getValueLength() > 0) { target = model; break }
    }
    target.setValue(sql)
  }, entry.sql)

  await page.evaluate(() => {
    const ta = document.querySelector('textarea')
    if (ta) ta.focus()
  })

  await page.keyboard.press('Control+Enter')
  await page.waitForTimeout(1200)

  // نافذة «مرشد SQL»: تمكين RLS أولاً، ثمّ قبول «Run query» للعمليات الحسّاسة
  const advisor = await findButton([
    'Run and enable RLS',
    'Run without RLS',
    'Run query',
    'Run',
  ])

  let panel = ''
  for (let attempt = 0; attempt < 120; attempt += 1) {
    await page.waitForTimeout(1000)
    const text = await page.evaluate(() => document.body.innerText)
    const index = text.indexOf('Results')
    panel = index >= 0 ? text.slice(index) : text
    if (!panel.includes('Running...')) break
  }

  const failed = /error|failed/i.test(panel)
  results.push({
    file: entry.file,
    ok: !failed,
    advisor,
    panel: panel.replace(/\\r/g, '').slice(0, 1200),
  })
}

return results
`

const target = resolve(
  root,
  rawFile
    ? 'scripts/sql-run-custom.js'
    : only
      ? `scripts/sql-run-${only}.js`
      : 'scripts/sql-apply-browser.js',
)
await writeFile(target, runner, 'utf8')
console.log(`كُتب السكربت: ${target} (${entries.length} ملف)`)
