/**
 * فحص حيّ لبنية قاعدة بيانات «رَواق» على Supabase.
 *
 * يتحقق من: الجداول الـ12 والعلاقات والقيود، والدوال، والمشغّلات، والفهارس،
 * وسياسات RLS لكل جدول، ودلاء التخزين وسياساتها، ونشر Realtime،
 * وقاموس الفلترة الأخلاقية.
 *
 * لا يحتوي هذا الملف على أي بيانات اعتماد — رابط الاتصال يُقرأ من PG_URL:
 *   $env:PG_URL='postgresql://...' ; node scripts/inspect-live.mjs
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
  console.error('لم يُضبط متغيّر البيئة PG_URL (رابط الاتصال بقاعدة البيانات).')
  process.exit(1)
}

const EXPECTED_TABLES = [
  'profiles',
  'posts',
  'likes',
  'bookmarks',
  'follows',
  'blocks',
  'reports',
  'conversations',
  'messages',
  'notifications',
  'blocked_terms',
  'blocked_domains',
]

const EXPECTED_BUCKETS = ['post-media', 'avatars', 'covers']

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 25000,
})

await client.connect()

const problems = []
const notes = []

function report(ok, label, detail) {
  const mark = ok ? '✔' : '✖'
  console.log(`${mark} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) problems.push(label)
}

/* ------------------------------ الجداول ------------------------------ */

console.log('\n=== 1) الجداول والعلاقات والقيود ===')

const tables = await client.query(
  `select c.relname as name,
          c.relrowsecurity as rls,
          (select count(*)::int from pg_constraint k where k.conrelid = c.oid) as constraints,
          (select count(*)::int from pg_index i where i.indrelid = c.oid) as indexes,
          (select count(*)::int from pg_attribute a
             where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped) as columns
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname`,
)

const tableNames = tables.rows.map((row) => row.name)
for (const expected of EXPECTED_TABLES) {
  const row = tables.rows.find((item) => item.name === expected)
  report(Boolean(row), `جدول public.${expected}`, row ? `${row.columns} عموداً، ${row.constraints} قيداً` : 'مفقود')
}

const extra = tableNames.filter((name) => !EXPECTED_TABLES.includes(name))
if (extra.length > 0) notes.push(`جداول إضافية في public: ${extra.join('، ')}`)

/* --------------------------- المفاتيح الأجنبية --------------------------- */

const fks = await client.query(
  `select count(*)::int as count
     from pg_constraint k
     join pg_class c on c.oid = k.conrelid
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and k.contype = 'f'`,
)
report(fks.rows[0].count >= 12, 'المفاتيح الأجنبية', `${fks.rows[0].count} علاقة`)

/* ------------------------------ الدوال ------------------------------ */

console.log('\n=== 2) الدوال ===')

const functions = await client.query(
  `select p.proname as name,
          p.prosecdef as security_definer,
          pg_get_function_identity_arguments(p.oid) as args
     from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
    order by p.proname`,
)

report(functions.rows.length >= 38, 'دوال public', `${functions.rows.length} دالة`)

const REQUIRED_FUNCTIONS = [
  'handle_new_user',
  'moderation_violation',
  'guard_moderated_column',
  'is_post_visible',
  'is_blocked_between',
  'can_message',
  'blocked_profile_ids',
  'auto_hide_on_reports',
  'sever_follows_on_block',
  'get_for_you_feed',
  'get_following_feed',
  'get_hashtag_posts',
  'get_trending_hashtags',
  'get_suggested_accounts',
  'get_unread_notification_count',
  'get_unread_dm_count',
  'get_conversation_list',
  'mark_conversation_read',
  'open_conversation',
  'push_notification',
  'normalize_arabic_text',
  'build_spaced_pattern',
  'extract_hashtags',
]

const missingFunctions = REQUIRED_FUNCTIONS.filter(
  (name) => !functions.rows.some((row) => row.name === name),
)
report(
  missingFunctions.length === 0,
  'الدوال الأساسية',
  missingFunctions.length === 0 ? 'كلها موجودة' : `مفقودة: ${missingFunctions.join('، ')}`,
)

/* ------------------------------ المشغّلات ------------------------------ */

console.log('\n=== 3) المشغّلات ===')

const triggers = await client.query(
  `select tg.tgname as name,
          c.relname as table_name,
          p.proname as function_name,
          t.tgtype
     from pg_trigger t
     join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
     join pg_proc p on p.oid = t.tgfoid
    where n.nspname = 'public'
      and t.tgisinternal = false
    order by c.relname, tg.tgname`,
)

report(triggers.rows.length >= 18, 'مشغّلات public', `${triggers.rows.length} مشغّلاً`)

const authTrigger = await client.query(
  `select tg.tgname as name, p.proname as function_name
     from pg_trigger t
     join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
     join pg_proc p on p.oid = t.tgfoid
    where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal`,
)

report(
  authTrigger.rows.some((row) => row.function_name === 'handle_new_user'),
  'مشغّل إنشاء الحساب على auth.users',
  authTrigger.rows.map((row) => `${row.name} → ${row.function_name}`).join('، ') || 'مفقود',
)

/* ------------------------------ الفهارس ------------------------------ */

console.log('\n=== 4) الفهارس ===')

const indexes = await client.query(
  `select indexname as name, tablename as table_name
     from pg_indexes
    where schemaname = 'public'
    order by tablename, indexname`,
)

report(indexes.rows.length >= 20, 'فهارس public', `${indexes.rows.length} فهرساً`)

const uniqueUsername = indexes.rows.some(
  (row) => row.name === 'profiles_username_unique' && row.table_name === 'profiles',
)
report(uniqueUsername, 'قيد تفرّد اسم المستخدم', uniqueUsername ? 'profiles_username_unique' : 'مفقود')

/* ------------------------------ سياسات RLS ------------------------------ */

console.log('\n=== 5) سياسات RLS ===')

const rls = await client.query(
  `select c.relname as table_name,
          c.relrowsecurity as enabled,
          (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname`,
)

for (const row of rls.rows) {
  report(
    row.enabled === true,
    `RLS مفعّل على public.${row.table_name}`,
    `${row.policies} سياسة`,
  )
}

const totalPolicies = rls.rows.reduce((sum, row) => sum + row.policies, 0)
report(totalPolicies >= 32, 'إجمالي سياسات RLS', `${totalPolicies} سياسة`)

/* ------------------------------ التخزين ------------------------------ */

console.log('\n=== 6) التخزين السحابي ===')

const buckets = await client.query(
  `select id, name, public as is_public from storage.buckets order by name`,
)

for (const expected of EXPECTED_BUCKETS) {
  const bucket = buckets.rows.find((row) => row.name === expected)
  report(Boolean(bucket), `دلو storage.${expected}`, bucket ? `عام=${bucket.is_public}` : 'مفقود')
}

const storagePolicies = await client.query(
  `select schemaname, tablename, policyname, cmd, roles
     from pg_policies
    where schemaname = 'storage'
    order by tablename, policyname`,
)

report(
  storagePolicies.rows.length > 0,
  'سياسات storage.objects',
  `${storagePolicies.rows.length} سياسة`,
)

/* ------------------------------ Realtime ------------------------------ */

console.log('\n=== 7) البث الفوري (Realtime) ===')

const publication = await client.query(
  `select pubname, puballtables from pg_publication where pubname = 'supabase_realtime'`,
)

if (publication.rows.length === 0) {
  report(false, 'نشر supabase_realtime', 'غير موجود')
} else {
  report(true, 'نشر supabase_realtime', 'موجود')
  const members = await client.query(
    `select c.relname as table_name
       from pg_publication_rel r
       join pg_class c on c.oid = r.prrelid
       join pg_namespace n on n.oid = c.relnamespace
      where r.prpubname = 'supabase_realtime' and n.nspname = 'public'
      order by c.relname`,
  )
  const names = members.rows.map((row) => row.table_name)
  report(
    names.includes('messages') && names.includes('notifications'),
    'الجداول المنشورة',
    names.join('، ') || 'لا شيء',
  )
}

/* --------------------------- قاموس الفلترة --------------------------- */

console.log('\n=== 8) قاموس الفلترة الأخلاقية ===')

const terms = await client.query('select count(*)::int as count from public.blocked_terms')
report(terms.rows[0].count >= 42, 'المصطلحات المحظورة', `${terms.rows[0].count} مصطلحاً`)

const domains = await client.query('select count(*)::int as count from public.blocked_domains')
report(domains.rows[0].count >= 17, 'النطاقات المحظورة', `${domains.rows[0].count} نطاقاً`)

const violation = await client.query(
  `select public.moderation_violation('هذا محتوى فيه قمار واحتيال') as category,
          public.moderation_violation('تدوينة نظيفة تماماً') as clean`,
)
report(
  violation.rows[0].category !== null && violation.rows[0].clean === null,
  'محرك الفلترة يعمل',
  `مخالف=${violation.rows[0].category ?? '—'}، نظيف=${violation.rows[0].clean ?? '—'}`,
)

/* --------------------------- حالة الجداول --------------------------- */

console.log('\n=== 9) محتويات الجداول ===')

for (const table of EXPECTED_TABLES) {
  const result = await client.query(`select count(*)::int as count from public."${table}"`)
  console.log(`   public.${table}: ${result.rows[0].count} صفاً`)
}

await client.end()

console.log('\n' + '—'.repeat(60))
if (notes.length > 0) {
  console.log('ملاحظات:')
  for (const note of notes) console.log(`   • ${note}`)
}
if (problems.length === 0) {
  console.log('نتيجة الفحص: سليم — لا توجد عناصر ناقصة.')
  process.exit(0)
} else {
  console.log(`نتيجة الفحص: ${problems.length} عنصراً ناقصاً:`)
  for (const problem of problems) console.log(`   • ${problem}`)
  process.exit(1)
}
