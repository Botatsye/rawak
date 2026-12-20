import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** دمج أصناف Tailwind مع حلّ التعارضات */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
]

const ARABIC_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

/**
 * صياغة العدد مع الوحدات العربية:
 * 1 → مفرد، 2 → مثنى، 3–10 → جمع، 11+ → مفرد منصوب.
 */
export function arabicPlural(
  count: number,
  singular: string,
  dual: string,
  plural: string,
  accusative?: string,
) {
  if (count === 1) return singular
  if (count === 2) return dual
  if (count >= 3 && count <= 10) return `${count} ${plural}`
  return `${count} ${accusative ?? singular}`
}

/** «الآن» / «منذ 3 ساعات» / «أمس» / «14 مارس» */
export function formatRelativeTime(input: string | Date, now: Date = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) return ''

  const diffSeconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (diffSeconds < 45) return 'الآن'

  const minutes = Math.floor(diffSeconds / 60)
  if (minutes < 1) return 'الآن'
  if (minutes < 60) {
    if (minutes === 1) return 'منذ دقيقة'
    if (minutes === 2) return 'منذ دقيقتين'
    if (minutes <= 10) return `منذ ${minutes} دقائق`
    return `منذ ${minutes} دقيقةً`
  }

  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    if (hours === 1) return 'منذ ساعة'
    if (hours === 2) return 'منذ ساعتين'
    if (hours <= 10) return `منذ ${hours} ساعات`
    return `منذ ${hours} ساعةً`
  }

  const days = Math.floor(hours / 24)
  if (days === 1) return 'أمس'
  if (days === 2) return 'منذ يومين'
  if (days <= 10) return `منذ ${days} أيام`
  if (days < 30) return `منذ ${arabicPlural(Math.floor(days / 7), 'أسبوع', 'أسبوعين', 'أسابيع', 'أسبوعاً')}`

  const sameYear = date.getFullYear() === now.getFullYear()
  return sameYear
    ? `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]}`
    : `${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

/** التاريخ والوقت الكاملان بالعربية (لتلميح عنوان العنصر) */
export function formatFullDate(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) return ''
  const hours = date.getHours()
  const period = hours < 12 ? 'صباحاً' : 'مساءً'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${ARABIC_WEEKDAYS[date.getDay()]} ${date.getDate()} ${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}، ${hour12}:${minutes} ${period}`
}

/** «انضم في مارس 2026» */
export function formatJoinDate(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) return ''
  return `${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

/** اختصار الأعداد الكبيرة: 1.2 ألف / 3.4 مليون */
export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return '0'
  if (value < 1000) return String(value)
  if (value < 1000000) {
    const k = value / 1000
    return `${k < 10 ? k.toFixed(1).replace(/\.0$/, '') : Math.round(k)} ألف`
  }
  const m = value / 1000000
  return `${m < 10 ? m.toFixed(1).replace(/\.0$/, '') : Math.round(m)} مليون`
}

/** الأحرف الأولى من الاسم لعرضها داخل دائرة تنّورة */
export function initialsOf(name: string | null | undefined): string {
  const clean = (name ?? '').trim()
  if (!clean) return '؟'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '؟'
  if (parts.length === 1) return parts[0].slice(0, 2)
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`
}

/** اقتطاع النص الطويل مع ellipsis */
export function truncate(text: string, max = 120): string {
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trimEnd()}…`
}

/**
 * تطبيع اسم المستخدم: قصّ الفراغات وتحويل إلى أحرف صغيرة.
 * لا تُحذف أي محارف — الاسم غير المطابق للنمط يُرفض صراحةً (كما تفعل قاعدة البيانات)،
 * حتى لا يُحفظ حساب باسم يختلف عمّا يكتبه المستخدم ثم يتعذّر عليه الدخول.
 */
export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase()
}

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/
export const LOGIN_USERNAME_PATTERN = /^[a-z0-9_]{1,30}$/

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value)
}

export function isValidLoginUsername(value: string): boolean {
  return LOGIN_USERNAME_PATTERN.test(value)
}

/** تقوية كلمة المرور: 0–4 */
export function passwordStrength(password: string): { score: number; label: string } {
  let score = 0
  if (password.length >= 8) score += 1
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^\w\s]/.test(password)) score += 1
  const labels = ['ضعيفة جداً', 'ضعيفة', 'متوسطة', 'قوية', 'قوية جداً', 'ممتازة']
  const index = Math.min(score, labels.length - 1)
  return { score, label: labels[index] }
}

/** مسار واجهة داخلي آمن (يمنع إعادة التوجيه إلى نطاق خارجي) */
export function safeRedirectPath(value: string | null | undefined, fallback = '/'): string {
  if (!value) return fallback
  const trimmed = value.trim()
  if (!trimmed.startsWith('/')) return fallback
  if (trimmed.startsWith('//')) return fallback
  if (trimmed.startsWith('/\\')) return fallback
  if (trimmed.includes('\\')) return fallback
  return trimmed
}

/**
 * تنظيف قيمة تُمرَّر داخل مرشّح PostgREST (`.or('a.ilike."%x%"')`).
 * يزيل المحارف التي تكسر بنية المرشّح أو تُدخل شرطاً إضافياً.
 */
export function sanitizeFilterValue(value: string): string {
  return value
    .replace(/[",()\\%_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** مسار التخزين الآمن داخل مساحة المستخدم */
export function buildStoragePath(userId: string, fileName: string): string {
  const random = Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
  const extension = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : 'jpg'
  const safeExtension = ['jpeg', 'jpg', 'png', 'webp'].includes(extension) ? extension : 'jpg'
  return `${userId}/${random}.${safeExtension}`
}
