/**
 * تنفيذ ملفات sql/ على قاعدة بيانات Supabase الحية بالترتيب الرقمي.
 * سلسلة الاتصال تُقرأ من متغيّر البيئة PG_URL ولا تُحفظ في أي ملف.
 *
 * التشغيل:  $env:PG_URL='postgresql://...' ; node scripts/apply-sql.mjs
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import pg from 'pg'

const { Client } = pg
const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const connectionString = process.env.PG_URL
if (!connectionString) {
  console.error('لم يُضبط متغيّر البيئة PG_URL (سلسلة اتصال قاعدة البيانات).')
  process.exit(1)
}

const FILES = [
  'sql/001_extensions_and_enums.sql',
  'sql/002_tables.sql',
  'sql/003_functions.sql',
  'sql/004_indexes.sql',
  'sql/005_triggers.sql',
  'sql/006_rls_policies.sql',
  'sql/007_storage_and_realtime.sql',
  'sql/008_moderation_dictionary.sql',
  'sql/009_comprehensive_security_and_counters_fix.sql',
  'sql/010_stories.sql',
  'sql/011_engagement_features.sql',
  'sql/012_realtime_and_push.sql',
  'sql/013_phase3_moderation_search_fixes.sql',
]

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 20000,
})

try {
  await client.connect()
} catch (error) {
  console.error('تعذّر الاتصال بقاعدة البيانات:', error.message)
  process.exit(1)
}

const info = await client.query('select current_database() as db, version();')
console.log('متصل بـ:', info.rows[0].db)
console.log('الإصدار:', info.rows[0].version.split(' ').slice(0, 2).join(' '))
console.log('—'.repeat(60))

let failures = 0

for (const file of FILES) {
  const sql = await readFile(resolve(root, file), 'utf8')
  try {
    await client.query(sql)
    console.log(`✔ ${file}`)
  } catch (error) {
    failures += 1
    console.log(`✖ ${file}`)
    console.log(`   ${error.message}`)
    if (error.position) {
      const position = Number(error.position)
      const lines = sql.split('\n')
      let consumed = 0
      for (let index = 0; index < lines.length; index += 1) {
        const length = lines[index].length + 1
        if (consumed + length >= position) {
          console.log(`   سطر ${index + 1}: ${lines[index].trim().slice(0, 160)}`)
          break
        }
        consumed += length
      }
    }
    if (error.detail) console.log(`   تفصيل: ${error.detail}`)
    if (error.hint) console.log(`   تلميح: ${error.hint}`)
  }
}

await client.end()
console.log('—'.repeat(60))
console.log(
  failures === 0 ? `نتيجة: نُفِّذت الملفات ال${FILES.length} بنجاح.` : `نتيجة: ${failures} ملف فشل.`,
)
process.exit(failures === 0 ? 0 : 1)
