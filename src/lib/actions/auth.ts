'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { usernameToAuthEmail } from '@/lib/auth-identity'
import { screenFields, screenText } from '@/lib/moderation'
import { isValidLoginUsername, isValidUsername, normalizeUsername, safeRedirectPath } from '@/lib/utils'
import { actionFail, actionOk, type ActionResult } from '@/lib/actions/types'
import {
  checkRateLimit,
  clientIp,
  consumeRateLimit,
  RATE_LIMIT_MESSAGE,
} from '@/lib/actions/rate-limit'

/* =====================================================================
 * رسائل عربية موحّدة — لا يرد فيها أي ذكر للبريد الإلكتروني إطلاقاً
 * ===================================================================== */

const USERNAME_RULE = 'اسم المستخدم يجب أن يتكون من 3 إلى 24 حرفاً أو رقماً أو شرطة سفلية.'
const USERNAME_TAKEN = 'اسم المستخدم مسجّل مسبقاً.'
const INVALID_CREDENTIALS = 'اسم المستخدم أو كلمة المرور غير صحيحة.'
const PASSWORD_RULE =
  'كلمة المرور يجب أن تتكوّن من 10 أحرف على الأقل، أو من 8 أحرف تضمّ حروفاً وأرقاماً.'
const PASSWORD_COMMON = 'كلمة المرور شائعة جداً؛ يُرجى اختيار كلمة أقوى.'
const PASSWORD_HAS_USERNAME = 'لا يجوز أن تحتوي كلمة المرور على اسم المستخدم.'
const PASSWORD_MISMATCH = 'كلمتا المرور غير متطابقتين.'

/** كلمات مرور شائعة يُرفض التسجيل بها */
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'qwerty123',
  '11111111',
  'iloveyou',
  'admin123',
  'rawak123',
  'rawwaq123',
])

/** يتحقق من قوة كلمة المرور ويعيد رسالة عربية عند الرفض */
function passwordProblem(password: string, username: string): string | null {
  const lower = password.toLowerCase()

  const longEnough = password.length >= 10
  const mixedEnough =
    password.length >= 8 && /[A-Za-z\u0600-\u06FF]/.test(password) && /\d/.test(password)

  if (!longEnough && !mixedEnough) return PASSWORD_RULE
  if (COMMON_PASSWORDS.has(lower)) return PASSWORD_COMMON
  if (username.length >= 3 && lower.includes(username)) return PASSWORD_HAS_USERNAME
  return null
}
const CHARTER_REQUIRED = 'الموافقة على ميثاق رَواق الأخلاقي شرط لإنشاء الحساب.'

/** التحقق من توفّر اسم المستخدم */
export async function checkUsernameAvailability(rawUsername: string): Promise<ActionResult<{ available: boolean }>> {
  const username = normalizeUsername(rawUsername)
  if (!isValidUsername(username)) {
    return actionFail(USERNAME_RULE)
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle()

  if (error) {
    return actionFail('تعذّر التحقق من توفّر اسم المستخدم حالياً.')
  }

  return actionOk({ available: !data })
}

/** إنشاء حساب جديد بالاسم الكامل واسم المستخدم وكلمة المرور */
export async function registerAction(
  _prev: ActionResult<unknown> | null,
  formData: FormData,
): Promise<ActionResult<unknown>> {
  const fullName = String(formData.get('full_name') ?? '').trim()
  const rawUsername = String(formData.get('username') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const passwordConfirm = String(formData.get('password_confirm') ?? '')
  const charterAccepted = formData.get('charter') === 'on' || formData.get('charter') === 'true'
  const genderRaw = String(formData.get('gender') ?? '').trim().toLowerCase()
  const gender = genderRaw === 'male' || genderRaw === 'female' ? genderRaw : ''

  const fieldErrors: Record<string, string> = {}

  if (fullName.length < 2 || fullName.length > 80) {
    fieldErrors.full_name = 'الاسم الكامل مطلوب (من حرفين إلى 80 حرفاً).'
  }

  const username = normalizeUsername(rawUsername)
  if (!isValidUsername(username)) {
    fieldErrors.username = USERNAME_RULE
  }

  const passwordIssue = passwordProblem(password, username)
  if (passwordIssue) {
    fieldErrors.password = passwordIssue
  } else if (password !== passwordConfirm) {
    fieldErrors.password_confirm = PASSWORD_MISMATCH
  }

  if (!charterAccepted) {
    fieldErrors.charter = CHARTER_REQUIRED
  }

  if (gender !== 'male' && gender !== 'female') {
    fieldErrors.gender = 'يجب اختيار الجنس: ذكر أو أنثى.'
  }

  if (Object.keys(fieldErrors).length > 0) {
    return actionFail('يرجى تصحيح الحقول المبيّنة أدناه.', fieldErrors)
  }

  const moderation = screenFields([
    { label: 'الاسم الكامل', value: fullName },
    { label: 'اسم المستخدم', value: username },
  ])
  if (!moderation.ok) {
    const message = moderation.message ?? 'المحتوى مخالف لميثاق رَواق الأخلاقي.'
    return actionFail(message, { full_name: message })
  }

  const supabase = await createClient()

  // حدّ معدّل للتسجيل: 5 محاولات لكل (عنوان، اسم) في 10 دقائق
  const ip = await clientIp()
  if (!(await consumeRateLimit(`register:${ip}:${username}`, 600, 5))) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { data, error } = await supabase.auth.signUp({
    email: usernameToAuthEmail(username),
    password,
    options: {
      data: {
        username,
        full_name: fullName,
        gender,
        charter_accepted: 'true',
      },
    },
  })

  if (error) {
    const reason = error.message.toLowerCase()
    const code = error.code ?? ''

    // الاسم مُستخدم مسبقاً (رمز الخدمة أو رمز قيد التفرّد)
    if (
      code === 'user_already_exists' ||
      code === '23505' ||
      code === 'email_exists' ||
      reason.includes('already registered') ||
      reason.includes('duplicate key')
    ) {
      return actionFail(USERNAME_TAKEN, { username: USERNAME_TAKEN })
    }

    if (reason.includes('ميثاق')) {
      return actionFail(CHARTER_REQUIRED, { charter: CHARTER_REQUIRED })
    }

    if (reason.includes('اسم المستخدم')) {
      return actionFail(USERNAME_RULE, { username: USERNAME_RULE })
    }

    return actionFail('تعذّر إنشاء الحساب حالياً؛ يرجى المحاولة لاحقاً.')
  }

  if (data.session) {
    revalidatePath('/', 'layout')
    redirect('/')
  }

  return actionOk(null, 'تم إنشاء الحساب. سجّل الدخول باسم المستخدم وكلمة المرور.')
}

/** تسجيل الدخول باسم المستخدم وكلمة المرور */
export async function loginAction(
  _prev: ActionResult<unknown> | null,
  formData: FormData,
): Promise<ActionResult<unknown>> {
  const rawUsername = String(formData.get('username') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  const fieldErrors: Record<string, string> = {}
  if (!rawUsername) fieldErrors.username = 'يرجى إدخال اسم المستخدم.'
  if (!password) fieldErrors.password = 'يرجى إدخال كلمة المرور.'

  if (Object.keys(fieldErrors).length > 0) {
    return actionFail('يرجى تعبئة الحقول المطلوبة.', fieldErrors)
  }

  const username = normalizeUsername(rawUsername)

  // رسالة واحدة موحّدة حتى لا نكشف أي اسم مستخدم موجود
  if (!isValidLoginUsername(username)) {
    return actionFail(INVALID_CREDENTIALS, { username: INVALID_CREDENTIALS })
  }

  const supabase = await createClient()

  /*
   * حدّ معدّل للدخول: تُحسب المحاولات الفاشلة فقط، مرتبطة بعنوان الطالب
   * واسم المستخدم. هكذا لا يستطيع شخص قفل حساب غيره بمحاولات فاشلة.
   * الحدّ الثاني لكل عنوان يمنع تجربة أسماء كثيرة.
   */
  const ip = await clientIp()
  const failBucket = `login-fail:${ip}:${username}`
  const ipBucket = `login-ip:${ip}`

  const [allowedForName, allowedForIp] = await Promise.all([
    checkRateLimit(failBucket, 600, 5),
    checkRateLimit(ipBucket, 600, 25),
  ])

  if (!allowedForName || !allowedForIp) {
    return actionFail(RATE_LIMIT_MESSAGE)
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: usernameToAuthEmail(username),
    password,
  })

  if (error) {
    const reason = error.message.toLowerCase()
    const code = error.code ?? ''

    if (code === 'email_not_confirmed' || reason.includes('not confirmed')) {
      return actionFail('لم يُفعَّل الحساب بعد؛ يرجى المحاولة لاحقاً.', {
        username: 'لم يُفعَّل الحساب بعد؛ يرجى المحاولة لاحقاً.',
      })
    }

    if (
      code === 'over_request_rate_limit' ||
      code === 'too_many_requests' ||
      reason.includes('rate limit') ||
      reason.includes('too many requests')
    ) {
      return actionFail('محاولات كثيرة متتالية؛ يُرجى الانتظار قليلاً ثم إعادة المحاولة.')
    }

    // كلمة مرور خاطئة: تُسجَّل المحاولة في الحدّين
    await Promise.all([
      consumeRateLimit(failBucket, 600, 5),
      consumeRateLimit(ipBucket, 600, 25),
    ])

    return actionFail(INVALID_CREDENTIALS, { username: INVALID_CREDENTIALS })
  }

  if (!data.user) {
    return actionFail('تعذّر تسجيل الدخول؛ يرجى المحاولة مجدداً.')
  }

  const redirectTo = safeRedirectPath(String(formData.get('next') ?? '/'))
  revalidatePath('/', 'layout')
  redirect(redirectTo)
}

/** تسجيل الخروج */
export async function signOutAction(): Promise<void> {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/')
}

/** فحص مبدئي لنص قبل الإرسال (يُستدعى من العميل) */
export async function previewModeration(text: string): Promise<ActionResult<null>> {
  const result = screenText(text)
  if (!result.ok) {
    return actionFail(result.message ?? 'المحتوى مخالف لميثاق رَواق الأخلاقي.')
  }
  return actionOk(null)
}
