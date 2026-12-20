/**
 * هوية الدخول الداخلية لـ«رَواق».
 *
 * يعتمد نظام مصادقة Supabase (GoTrue) على البريد الإلكتروني مُعرِّفاً أساسياً،
 * بينما يقبل «رَواق» اسم المستخدم وكلمة المرور فقط. لذلك نشتقّ من اسم المستخدم
 * مُعرِّفاً بريدياً داخلياً لا وجود له على الإنترنت، فلا يظهر أي بريد في الواجهة
 * ولا في رسائل الخطأ، ولا يمكن أن يتعارض مع حساب حقيقي.
 *
 * نطاق ‎.local‎ محجوز في RFC 6762 للتواصل المحلي، فلا يمكن تسجيله في الإنترنت،
 * ولا يمكن أن يطابق بريد مستخدم حقيقي.
 */

/** نطاق المعرّف الداخلي المشتق (غير قابل للتسجيل على الإنترنت) */
export const INTERNAL_EMAIL_DOMAIN = 'rawak.local'

/** نمط إنشاء الحساب وتعديل الاسم العام: 3 إلى 24 محرفاً. */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/

/** نمط الدخول والملف الشخصي: يقبل الحسابات الإدارية الأحادية حتى 30 محرفاً. */
export const LOGIN_USERNAME_PATTERN = /^[a-z0-9_]{1,30}$/

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value)
}

export function isValidLoginUsername(value: string): boolean {
  return LOGIN_USERNAME_PATTERN.test(value)
}

/**
 * يحوّل اسم المستخدم إلى مُعرِّف بريدي داخلي.
 * العُقدة: اسم المستخدم محصور بـ‎[a-z0-9_]‎ فيتحوّل التحويل إلى عملية أحادية
 * (single-pass) قابلة للعكس، فيحفظ التفرّد على مستوى قاعدة البيانات أيضاً.
 */
export function usernameToAuthEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`
}
