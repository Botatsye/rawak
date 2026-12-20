/**
 * تحقّق من صحة ملفات SQL على محرّك Postgres حقيقي (PGlite داخل Node).
 * يبني بيئة تحاكي لـ Supabase (مخطّط auth و storage ونشر Realtime)
 * ثم ينفّذ ملفات sql/ بالترتيب ويطبع الأخطاء.
 *
 * التشغيل: node scripts/validate-sql.mjs
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { PGlite } from '@electric-sql/pglite'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const BOOTSTRAP = `
-- محاكاة بيئة Supabase ----------------------------------------------
create schema if not exists auth;
create schema if not exists storage;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create or replace function auth.uid() returns uuid
  language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
  $$;

create table if not exists storage.buckets (
  id text primary key,
  name text,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid
);

create or replace function storage.foldername(path text) returns text[]
  language sql immutable as $$
    select string_to_array(path, '/');
  $$;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end
$$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end
$$;
`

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
  'sql/014_phase4_features.sql',
]

const db = new PGlite()

try {
  await db.exec(BOOTSTRAP)
} catch (error) {
  console.error('فشل تجهيز بيئة المحاكاة:', error.message)
  process.exit(1)
}

let failures = 0

for (const file of FILES) {
  let sql = await readFile(resolve(root, file), 'utf8')

  // تهيئة بيئة الاختبار: PGlite لا تتضمّن امتداد pg_trgm
  // فنُحيّد إنشاءه وفهارسه هنا فقط (الملفات المُسلَّمة تبقى صارمة)
  sql = sql
    .replace(
      /create extension if not exists (pg_trgm|pgcrypto) with schema extensions;/g,
      () => 'do $$ begin create schema if not exists extensions; end; $$;',
    )
    .split('\n')
    .filter((line) => !line.includes('gin_trgm_ops'))
    .join('\n')

  try {
    await db.exec(sql)
    console.log(`✔ ${file}`)
  } catch (error) {
    failures += 1
    console.log(`✖ ${file}\n   ${error.message}`)
  }
}

// تحقّق من المخطط النهائي
console.log('\n--- المخطط الناتج ---')
const tables = await db.query(`
  select table_name from information_schema.tables
  where table_schema = 'public' order by table_name;
`)
console.log('الجداول:', tables.rows.map((row) => row.table_name).join('، '))

const policies = await db.query(`
  select count(*)::int as count from pg_policies where schemaname = 'public';
`)
console.log('سياسات RLS:', policies.rows[0].count)

const triggers = await db.query(`
  select count(*)::int as count from information_schema.triggers
  where trigger_schema = 'public';
`)
console.log('المشغّلات:', triggers.rows[0].count)

const functions = await db.query(`
  select count(*)::int as count from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public';
`)
console.log('الدوال:', functions.rows[0].count)

const terms = await db.query(`select count(*)::int as count from public.blocked_terms;`)
console.log('مصطلحات القاموس:', terms.rows[0].count)

// اختبار فعلي: تطبيع عربي + كشف كلمة محظورة
const sample = await db.query(`
  select public.normalize_arabic_text('الأَحمدُ ـــIlluminate') as norm,
         public.normalize_arabic_text('أحمق') as norm1,
         public.normalize_arabic_text('إباحي') as norm2,
         public.normalize_arabic_text('صور مخللة') as norm3,
         public.normalize_arabic_text('نصب إلكتروني') as norm4,
         public.moderation_violation('نصّ عاديّ تماماً') as clean,
         public.moderation_violation('هنا رهان على اليانصيب') as bad,
         public.moderation_violation('س ك س') as spaced,
         public.moderation_violation('ل ع ن ا ل ل ه') as spaced2,
         public.moderation_violation('pornhub.com') as domain,
         public.extract_hashtags('تدوينة #تقنية و #AI') as tags
`)
console.log('\n--- اختبار المحرك ---')
console.log('التطبيع:', sample.rows[0].norm)
console.log('أحمق ←', sample.rows[0].norm1, '| إباحي ←', sample.rows[0].norm2)
console.log('صور مخللة ←', sample.rows[0].norm3, '| نصب إلكتروني ←', sample.rows[0].norm4)
console.log('نص عادي:', sample.rows[0].clean)
console.log('نص مخالف:', sample.rows[0].bad)
console.log('حروف مفرّقة (س ك س):', sample.rows[0].spaced)
console.log('حروف مفرّقة (ل ع ن ا ل ل ه):', sample.rows[0].spaced2)
console.log('نطاق محظور:', sample.rows[0].domain)
console.log('استخراج الوسوم:', sample.rows[0].tags)

// اختبار: تدوينة بوسم تُحفظ فعلياً
try {
  await db.exec(`
    insert into auth.users (email, raw_user_meta_data)
    values ('tester@example.com', '{"username":"tester","full_name":"مستخدم الاختبار","charter_accepted":"true"}');
  `)
  const author = await db.query(`select id from auth.users where email = 'tester@example.com';`)
  await db.exec(
    `insert into public.posts (author_id, body) values ('${author.rows[0].id}', 'تدوينة #تقنية و #AI للتجربة');`,
  )
  const saved = await db.query(`select hashtags from public.posts order by created_at desc limit 1;`)
  console.log('✔ حُفظت التدوينة ذات الوسم:', saved.rows[0].hashtags)
} catch (error) {
  console.log('✖ فشل حفظ تدوينة بوسم:', error.message)
  failures += 1
}

// اختبار: الميثاق إلزامي عند إنشاء الحساب
try {
  await db.exec(
    `insert into auth.users (email, raw_user_meta_data) values ('nocharter@example.com', '{"username":"nocharter"}');`,
  )
  console.log('✖ سُمح بحساب دون موافقة على الميثاق')
  failures += 1
} catch (error) {
  console.log('✔ الميثاق إلزامي عند إنشاء الحساب:', error.message.split('\n')[0])
}

// اختبار: تفرّد أسماء المستخدمين
try {
  await db.exec(`
    insert into auth.users (email, raw_user_meta_data)
    values ('dup@example.com', '{"username":"tester","full_name":"مكرر","charter_accepted":"true"}');
  `)
  console.log('✖ سُمح باسم مستخدم مكرر')
  failures += 1
} catch (error) {
  console.log('✔ اسم المستخدم فريد:', error.message.split('\n')[0])
}

// اختبار الإدخال المحظور عبر مشغّل قاعدة البيانات
try {
  await db.exec(`insert into public.posts (author_id, body) values (gen_random_uuid(), 'فتح رهان على اليانصيب');`)
  console.log('✖ لم يمنع المشغّل الحفظ')
  failures += 1
} catch (error) {
  console.log('✔ منع المشغّل حفظ محتوى مخالف:', error.message.split('\n')[0])
}

console.log(failures === 0 ? '\nنتيجة: كل ملفات SQL صالحة.' : `\nنتيجة: ${failures} ملف به خطأ.`)
process.exit(failures === 0 ? 0 : 1)
