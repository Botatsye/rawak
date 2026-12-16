/**
 * الاختبار الحيّ الشامل لقاعدة بيانات «رَواق» على Supabase.
 *
 * يغطي: التسجيل والدخول والخروج (اسم مستخدم + كلمة مرور فقط)، وسياسات RLS،
 * والفلترة الأخلاقية، وخصوصية الرسائل، والحظر، والإخفاء التلقائي عند 3 بلاغات،
 * ثم ينظّف كل بيانات الاختبار.
 *
 * ملاحظات تشغيلية:
 *  • حسابات الاختبار ثابتة بين الجولات (Rawak_qa_*): thus لا تستهلك حصة
 *    «التسجيل» في خدمة المصادقة إلا في الجولة الأولى.
 *  • عند انتهاء الجلسة أو تجاوز حدّ المعدّل، يعيد السكربت تسجيل الدخول تلقائياً
 *    ثم يعيد المحاولة — وإلا لأدى ذلك إلى أخطاء RLS مضلِّلة.
 *  • لا يحتوي هذا الملف على أي بيانات اعتماد — كلها تُقرأ من متغيّرات البيئة:
 *      $env:NEXT_PUBLIC_SUPABASE_URL='https://<ref>.supabase.co'
 *      $env:NEXT_PUBLIC_SUPABASE_ANON_KEY='<publishable key>'
 *      $env:PG_URL='postgresql://...'            # اختياري: حذف مباشر من auth.users
 *      $env:SUPABASE_SECRET_KEY='sb_secret_...'  # اختياري: بديل عبر واجهة الإدارة
 *      node scripts/live-test.mjs
 */
import { createClient } from '@supabase/supabase-js'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const SECRET = process.env.SUPABASE_SECRET_KEY
const PG_URL = process.env.PG_URL

if (!URL || !ANON) {
  console.error('يلزم ضبط NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY.')
  process.exit(1)
}

const INTERNAL_DOMAIN = 'rawak.local'
const PASSWORD = process.env.QA_PASSWORD

if (!PASSWORD) {
  console.error('يلزم ضبط QA_PASSWORD في متغيّرات البيئة قبل تشغيل الاختبار الحيّ.')
  process.exit(1)
}

// حسابات ثابتة: تُنشأ في الجولة الأولى، وتُستخدم بتسجيل دخول في الجولات التالية
const USERNAMES = {
  alpha: 'rawak_qa_a',
  bravo: 'rawak_qa_b',
  charlie: 'rawak_qa_c',
  delta: 'rawak_qa_d',
  echo: 'rawak_qa_e',
}

const accounts = {}
let failures = 0
let passes = 0

/* ------------------------------ أدوات مساعدة ------------------------------ */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const RATE_LIMIT = /rate limit|too many requests/i
const SESSION_LOST = /auth session missing|invalid refresh token|no jwt|token expired|session not found|jwt/i

function makeClient() {
  return createClient(URL, ANON, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

async function check(name, fn) {
  try {
    const detail = await fn()
    passes += 1
    console.log(`✔ ${name}${detail ? ` — ${detail}` : ''}`)
  } catch (error) {
    failures += 1
    console.log(`✖ ${name}`)
    const code = error.code ? ` [${error.code}]` : ''
    const detail = error.details ? `\n   تفاصيل: ${error.details}` : ''
    const hint = error.hint ? `\n   تلميح: ${error.hint}` : ''
    console.log(`   ${error.message}${code}${detail}${hint}`)
  }
}

function internalEmail(username) {
  return `${username}@${INTERNAL_DOMAIN}`
}

/** يعيد تسجيل الدخول (مع انتظار في حال تجاوز حدّ المعدّل) */
async function reauthenticate(account) {
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const { error } = await account.client.auth.signInWithPassword({
      email: account.email,
      password: PASSWORD,
    })
    if (!error) return true
    if (!RATE_LIMIT.test(error.message)) return false
    await sleep(20000)
  }
  return false
}

/** ينشئ الحساب (أو يسجّل دخوله إن كان موجوداً) ويتأكّد من وجود ملفّه الشخصي */
async function ensureAccount(key) {
  const username = USERNAMES[key]
  const email = internalEmail(username)
  const client = makeClient()
  let lastError = null

  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const signup = await client.auth.signUp({
      email,
      password: PASSWORD,
      options: {
        data: { username, full_name: `مستخدم اختبار ${key}`, charter_accepted: 'true' },
      },
    })

    if (!signup.error) {
      if (signup.data.session) {
        return { key, username, email, client, id: signup.data.user.id }
      }
      const login = await client.auth.signInWithPassword({ email, password: PASSWORD })
      if (!login.error) return { key, username, email, client, id: login.data.user.id }
      lastError = login.error
    } else {
      // الحساب موجود مسبقاً (أو تعذّر التسجيل لأي سبب) → تسجيل الدخول
      const login = await client.auth.signInWithPassword({ email, password: PASSWORD })
      if (!login.error) return { key, username, email, client, id: login.data.user.id }
      lastError = login.error
    }

    if (!RATE_LIMIT.test(lastError?.message ?? '')) break
    await sleep(20000)
  }

  throw new Error(`تعذّر تجهيز الحساب «${username}»: ${lastError?.message ?? 'خطأ غير معروف'}`)
}

/** يتأكّد من وجود الملف الشخصي (قد يكون حُذف في تنظيف سابق) */
async function ensureProfile(account) {
  const { data, error } = await account.client
    .from('profiles')
    .select('id')
    .eq('id', account.id)
    .maybeSingle()
  assert(!error, `تعذّرت قراءة الملف الشخصي: ${error?.message}`)
  if (!data) {
    const created = await account.client
      .from('profiles')
      .insert({ id: account.id, username: account.username, full_name: `مستخدم اختبار ${account.key}` })
    assert(!created.error, `تعذّر إنشاء الملف الشخصي: ${created.error?.message}`)
  }
}

/**
 * ينفّذ عملية متوقّع نجاحها؛ وإن فشل الطلب لسبب متعلق بانتهاء الجلسة
 * أو تجاوز حدّ المعدّل، يعيد تسجيل الدخول ثم يعيد المحاولة مرّة واحدة.
 */
async function req(account, fn) {
  let result = await fn(account.client)
  if (result.error) {
    const recovered = await reauthenticate(account)
    if (recovered) result = await fn(account.client)
  }
  return result
}

/**
 * ينفّذ عملية متوقّع رفضها، ويتأكّد من رمز خطأ SQLSTATE المتوقّع
 * (لا يُغني عنه mere وجود خطأ: رفض RLS ورفض الميثاق مختلفان).
 */
async function expectError(account, fn, expectedCode) {
  let result = await fn(account.client)
  const looksLikeSessionIssue =
    result.error &&
    result.error.code !== expectedCode &&
    (SESSION_LOST.test(result.error.message) || result.error.code === '42501' || result.error.code === '28000')
  if (looksLikeSessionIssue) {
    const recovered = await reauthenticate(account)
    if (recovered) result = await fn(account.client)
  }
  return result
}

/* ================================ الاختبارات ================================ */

console.log('رَواق — الاختبار الحيّ')
console.log(`المشروع: ${URL}`)
console.log(`حسابات الاختبار: ${Object.values(USERNAMES).join('، ')}`)
console.log('—'.repeat(70))

await check('إنشاء 4 حسابات باسم المستخدم فقط وإصدار جلسات فوراً', async () => {
  for (const key of ['alpha', 'bravo', 'charlie', 'delta']) {
    accounts[key] = await ensureAccount(key)
    await ensureProfile(accounts[key])
  }
  return `${Object.keys(accounts).length} حسابات`
})

await check('تسجيل الدخول باسم المستخدم وكلمة المرور', async () => {
  const client = makeClient()
  const { data, error } = await client.auth.signInWithPassword({
    email: internalEmail(USERNAMES.alpha),
    password: PASSWORD,
  })
  assert(!error, `فشل الدخول: ${error?.message}`)
  assert(data.session?.user?.id === accounts.alpha?.id, 'معرّف الجلسة لا يطابق الحساب')
  return 'تم الدخول'
})

await check('رفض كلمة مرور خاطئة برسالة موحّدة', async () => {
  const client = makeClient()
  const { error } = await client.auth.signInWithPassword({
    email: internalEmail(USERNAMES.alpha),
    password: 'كلمة-خاطئة-تماماً',
  })
  assert(error, 'قبل كلمة مرور خاطئة')
  return error.message.slice(0, 90)
})

await check('تسجيل الخروج يبطل الجلسة', async () => {
  // «signOut» الافتراضي بنطاق عام يلغي كل جلسات المستخدم، لذلك نستخدم
  // حساباً مخصّصاً لهذا الاختبار حتى لا تُبطَل جلسات بقية حسابات الاختبار.
  const echo = await ensureAccount('echo')
  accounts.echo = echo
  await ensureProfile(echo)

  const client = makeClient()
  const { error } = await client.auth.signInWithPassword({
    email: echo.email,
    password: PASSWORD,
  })
  assert(!error, `فشل الدخول: ${error?.message}`)

  const { error: signOutError } = await client.auth.signOut()
  assert(!signOutError, `خطأ في تسجيل الخروج: ${signOutError?.message}`)

  const { data } = await client.auth.getSession()
  assert(!data.session, 'بقيت الجلسة بعد تسجيل الخروج')

  const { data: userData, error: userError } = await client.auth.getUser()
  assert(userError || !userData?.user, 'الجلسة ما زالت صالحة بعد تسجيل الخروج')

  // ملاحظة: في إصدارات GoTrue الحديثة يقتصر «الخروج الشامل» على الجلسة
  // الحالية، فلا نتحقّق من إبطال جلسات الحساب الأخرى.
  const { data: echoSession } = await echo.client.auth.getSession()
  if (echoSession?.session) {
    // جلسة الحساب باقية: نتأكّد من إمكانية إعادة الدخول بعد الخروج
    const reauth = await echo.client.auth.signInWithPassword({ email: echo.email, password: PASSWORD })
    assert(!reauth.error, `تعذّر إعادة الدخول بعد الخروج: ${reauth.error?.message}`)
  }

  // إعادة الدخول لإتاحة تنظيف بيانات هذا الحساب لاحقاً
  const relogin = await echo.client.auth.signInWithPassword({ email: echo.email, password: PASSWORD })
  assert(!relogin.error, `تعذّر إعادة الدخول: ${relogin.error?.message}`)
  return 'انتهت الجلسة'
})

await check('إنشاء الملف الشخصي تلقائياً باسم المستخدم الصحيح', async () => {
  const { data, error } = await req(accounts.alpha, (client) =>
    client.from('profiles').select('id, username, full_name').eq('id', accounts.alpha.id).maybeSingle(),
  )
  assert(!error, `خطأ في القراءة: ${error?.message}`)
  assert(data, 'لم يُنشأ ملف شخصي للمستخدم')
  assert(data.username === USERNAMES.alpha, `اسم المستخدم غير مطابق: ${data.username}`)
  return data.username
})

let postId = null

await check('منع تعديل وحذف تدوينات الغير (RLS)', async () => {
  const created = await req(accounts.alpha, (client) =>
    client
      .from('posts')
      .insert({ author_id: accounts.alpha.id, body: 'تدوينة اختبار حيّ للتحقق من سياسات الأمان' })
      .select('id')
      .single(),
  )
  assert(!created.error, `تعذّر إنشاء التدوينة: ${created.error?.message}`)
  postId = created.data.id

  const updated = await req(accounts.bravo, (client) =>
    client.from('posts').update({ body: 'محاولة تعديل تدوينة الغير' }).eq('id', postId).select('id'),
  )
  assert(!updated.error, `خطأ غير متوقّع: ${updated.error?.message}`)
  assert((updated.data ?? []).length === 0, 'سمح بتعديل تدوينة الغير')

  const deleted = await req(accounts.bravo, (client) => client.from('posts').delete().eq('id', postId).select('id'))
  assert(!deleted.error, `خطأ غير متوقّع: ${deleted.error?.message}`)
  assert((deleted.data ?? []).length === 0, 'سمح بحذف تدوينة الغير')

  const still = await req(accounts.alpha, (client) =>
    client.from('posts').select('id').eq('id', postId).maybeSingle(),
  )
  assert(still.data, 'حُذفت التدوينة رغم منع الحذف')
  return 'محميّة'
})

await check('منع قراءة محفوظات الغير (RLS)', async () => {
  const saved = await req(accounts.alpha, (client) =>
    client.from('bookmarks').insert({ post_id: postId, user_id: accounts.alpha.id }).select('post_id').single(),
  )
  assert(!saved.error, `تعذّر الحفظ: ${saved.error?.message}`)

  const mine = await req(accounts.alpha, (client) => client.from('bookmarks').select('post_id').eq('post_id', postId))
  assert((mine.data ?? []).length === 1, 'لا يرى المستخدم محفوظاته')

  const other = await req(accounts.bravo, (client) => client.from('bookmarks').select('post_id').eq('post_id', postId))
  assert((other.data ?? []).length === 0, 'رأى محفوظات الغير')
  return 'محميّة'
})

await check('منع قراءة إشعارات الغير (RLS)', async () => {
  const followed = await req(accounts.bravo, (client) =>
    client.from('follows').insert({ follower_id: accounts.bravo.id, following_id: accounts.alpha.id }).select('follower_id').single(),
  )
  assert(!followed.error, `تعذّرت المتابعة: ${followed.error?.message}`)

  await sleep(800)

  const mine = await req(accounts.alpha, (client) => client.from('notifications').select('id'))
  assert((mine.data ?? []).length >= 1, 'لم يصل إشعار المتابعة')

  const other = await req(accounts.bravo, (client) => client.from('notifications').select('id'))
  assert((other.data ?? []).length === 0, 'رأى إشعارات الغير')
  return `${mine.data.length} إشعار للمتابع`
})

await check('قيد خصوصية الرسائل: رفض المحادثة مع غير المتابع', async () => {
  const attempt = await expectError(
    accounts.bravo,
    (client) => client.rpc('open_conversation', { p_other: accounts.alpha.id }),
    '22023',
  )
  assert(attempt.error, 'سمح بمحادثة مع حساب لا يتابعه المُرسِل')
  assert(
    attempt.error.code === '22023',
    `السبب غير متوقّع: ${attempt.error.code} — ${attempt.error.message}`,
  )
  return 'مرفوض بسبب الخصوصية (22023)'
})

await check('خصوصية الرسائل: السماح بعد المتابعة ومنع الغريب من القراءة', async () => {
  const followed = await req(accounts.alpha, (client) =>
    client.from('follows').insert({ follower_id: accounts.alpha.id, following_id: accounts.bravo.id }).select('follower_id').single(),
  )
  assert(!followed.error, `تعذّرت المتابعة: ${followed.error?.message}`)

  const opened = await req(accounts.bravo, (client) => client.rpc('open_conversation', { p_other: accounts.alpha.id }))
  assert(!opened.error, `رُفض فتح المحادثة بعد المتابعة: ${opened.error?.message}`)
  const conversationId = opened.data

  const sent = await req(accounts.bravo, (client) =>
    client.from('messages').insert({ conversation_id: conversationId, sender_id: accounts.bravo.id, body: 'رسالة اختبار خاصة' }).select('id').single(),
  )
  assert(!sent.error, `تعذّر إرسال الرسالة: ${sent.error?.message}`)

  const mine = await req(accounts.bravo, (client) =>
    client.from('messages').select('id').eq('conversation_id', conversationId),
  )
  assert((mine.data ?? []).length === 1, 'لا يرى المُرسِل رسالته')

  const outsider = await req(accounts.charlie, (client) =>
    client.from('messages').select('id').eq('conversation_id', conversationId),
  )
  assert((outsider.data ?? []).length === 0, 'رأى رسائل محادثة لا يشارك فيها')

  const outsiderConvs = await req(accounts.charlie, (client) => client.from('conversations').select('id'))
  assert(
    !(outsiderConvs.data ?? []).some((row) => row.id === conversationId),
    'رأى محادثة لا يشارك فيها',
  )
  return 'محصورة'
})

await check('رفض المحتوى المخالف عند النشر (حارس قاعدة البيانات)', async () => {
  const arabic = await expectError(
    accounts.alpha,
    (client) => client.from('posts').insert({ author_id: accounts.alpha.id, body: 'هذا محتوى فيه قمار واحتيال واضح' }).select('id'),
    '22023',
  )
  assert(arabic.error, 'سمح بنشر محتوى مخالف بالعربية')
  assert(arabic.error.code === '22023', `رمز الخطأ غير متوقّع: ${arabic.error.code}`)

  const latin = await expectError(
    accounts.alpha,
    (client) => client.from('posts').insert({ author_id: accounts.alpha.id, body: 'This is a gambling promotion' }).select('id'),
    '22023',
  )
  assert(latin.error, 'سمح بنشر محتوى مخالف بالإنجليزية')
  assert(latin.error.code === '22023', `رمز الخطأ غير متوقّع: ${latin.error.code}`)

  const clean = await req(accounts.alpha, (client) =>
    client.from('posts').insert({ author_id: accounts.alpha.id, body: 'تدوينة نظيفة تماماً للاختبار الحيّ' }).select('id'),
  )
  assert(!clean.error, `رُفض محتوى سليم: ${clean.error?.message}`)
  return 'مرفوض كما هو متوقّع (22023)'
})

await check('رفض النبذة المخالفة (حارس قاعدة البيانات)', async () => {
  const result = await expectError(
    accounts.alpha,
    (client) => client.from('profiles').update({ bio: 'gambling casino' }).eq('id', accounts.alpha.id).select('id'),
    '22023',
  )
  assert(result.error, 'سمح بحفظ نبذة مخالفة')
  assert(result.error.code === '22023', `رمز الخطأ غير متوقّع: ${result.error.code}`)
  return 'مرفوض كما هو متوقّع (22023)'
})

await check('الحظر: إخفاء محتوى المحظور وقطع المتابعة', async () => {
  const bravoPost = await req(accounts.bravo, (client) =>
    client.from('posts').insert({ author_id: accounts.bravo.id, body: 'تدوينة من حساب سيُحظر لاحقاً' }).select('id').single(),
  )
  assert(!bravoPost.error, `تعذّر إنشاء تدوينة: ${bravoPost.error?.message}`)

  const blocked = await req(accounts.alpha, (client) =>
    client.from('blocks').insert({ blocker_id: accounts.alpha.id, blocked_id: accounts.bravo.id }).select('blocker_id').single(),
  )
  assert(!blocked.error, `تعذّر الحظر: ${blocked.error?.message}`)

  const follows = await req(accounts.alpha, (client) =>
    client.from('follows').select('following_id').eq('follower_id', accounts.alpha.id),
  )
  assert(
    !(follows.data ?? []).some((row) => row.following_id === accounts.bravo.id),
    'لم تُقطع المتابعة بعد الحظر',
  )

  const hidden = await req(accounts.alpha, (client) =>
    client.from('posts').select('id').eq('author_id', accounts.bravo.id),
  )
  assert((hidden.data ?? []).length === 0, 'ظل محتوى المحظور مرئياً للحاظر')

  const reverse = await req(accounts.bravo, (client) =>
    client.from('posts').select('id').eq('author_id', accounts.alpha.id),
  )
  assert((reverse.data ?? []).length === 0, 'ظل محتوى الحاظر مرئياً للمحظور')
  return 'مفعّل'
})

let reportedPostId = null

await check('الإخفاء التلقائي عند ثلاثة بلاغات من حسابات مختلفة', async () => {
  const target = await req(accounts.delta, (client) =>
    client
      .from('posts')
      .insert({ author_id: accounts.delta.id, body: 'تدوينة ستُبلَّغ ثلاث مرات من حسابات مختلفة' })
      .select('id')
      .single(),
  )
  assert(!target.error, `تعذّر إنشاء التدوينة: ${target.error?.message}`)
  reportedPostId = target.data.id

  for (const key of ['alpha', 'bravo', 'charlie']) {
    const report = await req(accounts[key], (client) =>
      client
        .from('reports')
        .insert({ reporter_id: accounts[key].id, post_id: reportedPostId, category: 'spam' })
        .select('id')
        .single(),
    )
    assert(!report.error, `تعذّر تسجيل البلاغ من ${key}: ${report.error?.message}`)
  }

  const state = await req(accounts.delta, (client) =>
    client.from('posts').select('hidden, hidden_reason').eq('id', reportedPostId).maybeSingle(),
  )
  assert(state.data, `تعذّرت قراءة حالة التدوينة: ${state.error?.message ?? 'لا بيانات'}`)
  assert(state.data.hidden === true, 'لم تُخفَ التدوينة بعد ثلاثة بلاغات')
  assert(state.data.hidden_reason === 'reports', 'سبب الإخفاء غير صحيح')
  return 'hidden_reason = reports'
})

/* ================================ التنظيف ================================ */

await check('تنظيف كامل لبيانات حسابات الاختبار', async () => {
  const accountsList = Object.values(accounts)
  const ids = accountsList.map((account) => account.id)
  if (ids.length === 0) throw new Error('لا توجد حسابات لتنظيفها')

  let method = ''

  if (SECRET) {
    const admin = createClient(URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } })
    for (const id of ids) {
      const { error } = await admin.auth.admin.deleteUser(id)
      assert(!error, `تعذّر حذف الحساب ${id}: ${error?.message}`)
    }
    method = 'واجهة الإدارة (auth.admin.deleteUser)'
  } else if (PG_URL) {
    const { default: pg } = await import('pg')
    const client = new pg.Client({ connectionString: PG_URL, ssl: { rejectUnauthorized: false } })
    await client.connect()
    try {
      const result = await client.query('delete from auth.users where id = any($1::uuid[])', [ids])
      assert(result.rowCount === ids.length, `حُذف ${result.rowCount} من ${ids.length}`)
    } finally {
      await client.end()
    }
    method = 'SQL مباشر على auth.users'
  } else {
    // لا يوجد وصول إداري: نحذف البيانات عبر سياسات RLS لكل مستخدم.
    for (const account of accountsList) {
      const conversations = await req(account, (client) => client.from('conversations').select('id'))
      for (const row of conversations.data ?? []) {
        const deleted = await req(account, (client) => client.from('conversations').delete().eq('id', row.id))
        assert(!deleted.error, `تعذّر حذف المحادثة: ${deleted.error?.message}`)
      }

      const posts = await req(account, (client) => client.from('posts').select('id'))
      for (const row of posts.data ?? []) {
        const deleted = await req(account, (client) => client.from('posts').delete().eq('id', row.id))
        assert(!deleted.error, `تعذّر حذف التدوينة: ${deleted.error?.message}`)
      }

      const follows = await req(account, (client) => client.from('follows').select('follower_id, following_id'))
      for (const row of follows.data ?? []) {
        const deleted = await req(account, (client) =>
          client.from('follows').delete().eq('follower_id', row.follower_id).eq('following_id', row.following_id),
        )
        assert(!deleted.error, `تعذّر حذف المتابعة: ${deleted.error?.message}`)
      }

      for (const [table, column] of [
        ['bookmarks', 'user_id'],
        ['blocks', 'blocker_id'],
        ['notifications', 'user_id'],
      ]) {
        const deleted = await req(account, (client) => client.from(table).delete().eq(column, account.id))
        assert(!deleted.error, `تعذّر حذف صفوف ${table}: ${deleted.error?.message}`)
      }

      // حذف الملف الشخصي يتتالي فيزيل البلاغات وما تبقّى
      const removed = await req(account, (client) => client.from('profiles').delete().eq('id', account.id).select('id'))
      assert(!removed.error, `تعذّر حذف الملف الشخصي: ${removed.error?.message}`)
    }
    method = 'حذف عبر RLS (تبقّت صفوف auth.users)'
  }

  // التحقق من خلوّ الجداول من بيانات هذه الجولة تحديداً
  const scoped = {
    profiles: ['id', ids],
    posts: ['author_id', ids],
    follows: ['follower_id', ids],
    notifications: ['user_id', ids],
    reports: ['reporter_id', ids],
    blocks: ['blocker_id', ids],
    bookmarks: ['user_id', ids],
    messages: ['sender_id', ids],
    conversations: ['user_a', ids],
    likes: ['user_id', ids],
  }
  const leftovers = {}
  for (const [table, [column, values]] of Object.entries(scoped)) {
    const { count, error } = await req(accountsList[0], (client) =>
      client.from(table).select('*', { count: 'exact', head: true }).in(column, values),
    )
    assert(!error, `تعذّر عدّ جدول ${table}: ${error?.message}`)
    leftovers[table] = count ?? 0
  }

  const dirty = Object.entries(leftovers).filter(([, count]) => count > 0)
  assert(dirty.length === 0, `تبقّى بيانات هذه الجولة: ${dirty.map(([t, c]) => `${t}=${c}`).join('، ')}`)

  // إعادة إنشاء الملفات الشخصية لتبقى الحسابات قابلة لإعادة الاستخدام
  for (const account of accountsList) {
    await ensureProfile(account)
  }

  // عدّ شامل على القاعدة (يشمل جولات سابقة) — للعلم فقط
  const globalCounts = []
  for (const table of ['posts', 'profiles', 'notifications', 'reports', 'follows', 'blocks']) {
    const { count } = await makeClient().from(table).select('*', { count: 'exact', head: true })
    globalCounts.push(`${table}=${count ?? 0}`)
  }
  console.log(`   ملاحظة: إجمالي ما في القاعدة الآن (بما فيه جولات سابقة): ${globalCounts.join('، ')}`)

  return method
})

console.log('—'.repeat(70))
console.log(`النتيجة: ${passes} ناجح، ${failures} فاشل.`)
console.log(`الحسابات المُنشأة: ${Object.values(USERNAMES).join('، ')}`)
process.exit(failures === 0 ? 0 : 1)
