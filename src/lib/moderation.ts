/**
 * محرك الفلترة الأخلاقية — يعمل على الخادم قبل أي حفظ.
 * يقابل القاموس المخزَّن في قاعدة البيانات (sql/008_moderation_dictionary.sql)
 * بحيث يكون الحاجز مزدوجاً: طبقة التطبيق + طبقة قاعدة البيانات.
 */

export type ModerationCategory =
  | 'محتوى غير لائق'
  | 'قمار واحتيال'
  | 'إساءة لفظية'
  | 'هجوم على المقدسات'

export interface ModerationResult {
  ok: boolean
  category?: ModerationCategory
  /** رسالة عربية واضحة للمستخدم */
  message?: string
}

interface BlockedTerm {
  term: string
  category: ModerationCategory
}

const BLOCKED_TERMS: BlockedTerm[] = [
  // محتوى غير لائق
  { term: 'إباحي', category: 'محتوى غير لائق' },
  { term: 'إباحية', category: 'محتوى غير لائق' },
  { term: 'إباحيات', category: 'محتوى غير لائق' },
  { term: 'مواقع إباحية', category: 'محتوى غير لائق' },
  { term: 'أفلام إباحية', category: 'محتوى غير لائق' },
  { term: 'صور مخللة', category: 'محتوى غير لائق' },
  { term: 'سكس', category: 'محتوى غير لائق' },
  { term: 'زنا', category: 'محتوى غير لائق' },
  { term: 'porn', category: 'محتوى غير لائق' },
  { term: 'porno', category: 'محتوى غير لائق' },
  { term: 'sex cam', category: 'محتوى غير لائق' },
  { term: 'sex cams', category: 'محتوى غير لائق' },
  { term: 'hentai', category: 'محتوى غير لائق' },
  { term: 'nudes', category: 'محتوى غير لائق' },
  { term: 'nude pics', category: 'محتوى غير لائق' },
  { term: 'onlyfans', category: 'محتوى غير لائق' },
  { term: 'escort service', category: 'محتوى غير لائق' },
  { term: 'viagra', category: 'محتوى غير لائق' },
  // قمار واحتيال
  { term: 'قمار', category: 'قمار واحتيال' },
  { term: 'اليانصيب', category: 'قمار واحتيال' },
  { term: 'رهان', category: 'قمار واحتيال' },
  { term: 'مراهنات', category: 'قمار واحتيال' },
  { term: 'كازينو', category: 'قمار واحتيال' },
  { term: 'احتيال', category: 'قمار واحتيال' },
  { term: 'احتيال إلكتروني', category: 'قمار واحتيال' },
  { term: 'نصب إلكتروني', category: 'قمار واحتيال' },
  { term: 'casino', category: 'قمار واحتيال' },
  { term: 'betting', category: 'قمار واحتيال' },
  { term: 'sportsbook', category: 'قمار واحتيال' },
  { term: 'gambling', category: 'قمار واحتيال' },
  { term: 'lottery', category: 'قمار واحتيال' },
  { term: 'jackpot bet', category: 'قمار واحتيال' },
  // إساءة لفظية وتحشّش
  { term: 'fuck', category: 'إساءة لفظية' },
  { term: 'shit', category: 'إساءة لفظية' },
  { term: 'bitch', category: 'إساءة لفظية' },
  { term: 'asshole', category: 'إساءة لفظية' },
  { term: 'غبي', category: 'إساءة لفظية' },
  { term: 'أحمق', category: 'إساءة لفظية' },
  { term: 'بليد', category: 'إساءة لفظية' },
  { term: 'حقير', category: 'إساءة لفظية' },
  // هجوم على المقدسات
  { term: 'لعن الله', category: 'هجوم على المقدسات' },
  { term: 'تشويه المقدسات', category: 'هجوم على المقدسات' },
]

const BLOCKED_DOMAINS: { domain: string; category: ModerationCategory }[] = [
  { domain: 'pornhub.com', category: 'محتوى غير لائق' },
  { domain: 'pornhubpremium.com', category: 'محتوى غير لائق' },
  { domain: 'xvideos.com', category: 'محتوى غير لائق' },
  { domain: 'xhamster.com', category: 'محتوى غير لائق' },
  { domain: 'redtube.com', category: 'محتوى غير لائق' },
  { domain: 'youporn.com', category: 'محتوى غير لائق' },
  { domain: 'brazzers.com', category: 'محتوى غير لائق' },
  { domain: 'livejasmin.com', category: 'محتوى غير لائق' },
  { domain: 'stripchat.com', category: 'محتوى غير لائق' },
  { domain: 'chaturbate.com', category: 'محتوى غير لائق' },
  { domain: 'myfreecams.com', category: 'محتوى غير لائق' },
  { domain: 'bet365.com', category: 'قمار واحتيال' },
  { domain: '1xbet.com', category: 'قمار واحتيال' },
  { domain: 'betwinner.com', category: 'قمار واحتيال' },
  { domain: 'bovada.lv', category: 'قمار واحتيال' },
  { domain: 'pokerstars.com', category: 'قمار واحتيال' },
]

const CATEGORY_MESSAGES: Record<ModerationCategory, string> = {
  'محتوى غير لائق':
    'هذا المحتوى مخالف لميثاق رَواق الأخلاقي؛ يُرجى تعديله وإزالة الأجزاء غير الملائمة قبل النشر.',
  'قمار واحتيال':
    'لا يُسمح بنشر الترويج للقمار أو الاحتيال ضمن ميثاق رَواق؛ يُرجى تعديل النص ثم المحاولة مجدداً.',
  'إساءة لفظية':
    'عبارات الإساءة أو التحرّش غير مسموح بها في رَواق؛ يُرجى مراجعة الصياغة والاكتفاء بنقاش محترم.',
  'هجوم على المقدسات':
    'لا يُسمح بالطعن في المقدسات؛ يُرجى مراجعة النص والاكتفاء بالنقاش المحترم.',
}

const GENERIC_MESSAGE =
  'المحتوى يتعارض مع ميثاق رَواق الأخلاقي؛ يُرجى تعديله قبل النشر.'

/** محارف التشكيل والعلامات القرآنية والتطويل */
const DIACRITICS = /[\u064B-\u0655\u0670\u0640\u06D6-\u06ED\u08F0-\u08FF]/g
/** محارف غير مرئية ومحارف اتجاه النص تُستخدم للتمويه */
const INVISIBLE = /[\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g
/** أرقام فارسية (٠-٩ ليست هنا) وهندية — تُحوَّل إلى أرقام لاتينية */
const ARABIC_DIGITS = /[\u06F0-\u06F9\u0660-\u0669]/g

/**
 * تطبيع النص العربي:
 * إزالة التشكيل والمحوِّنات غير المرئية، توحيد صور الألف والياء والتاء المربوطة،
 * ضغط الحروف المكرّرة، وتوحيد حالة الأحرف اللاتينية.
 */
export function normalizeArabic(input: string): string {
  if (!input) return ''
  let text = input.normalize('NFKC')
  text = text.replace(INVISIBLE, '')
  text = text.replace(DIACRITICS, '')
  text = text.replace(ARABIC_DIGITS, (digit) =>
    String(digit.charCodeAt(0) - (digit >= '\u06F0' ? 0x06f0 : 0x0660)),
  )
  text = text.replace(/[\uFEFB\uFEFC]/g, 'لا') // ligature lam-alef
  text = text.replace(/[آأإٱ]/g, 'ا')
  text = text.replace(/ؤ/g, 'و')
  text = text.replace(/[ئى\u06CC]/g, 'ي') // ئ ى ی
  text = text.replace(/\u06A9/g, 'ك') // ک
  text = text.replace(/[\u06C1\u06C0]/g, 'ه') // ہ ۀ
  text = text.replace(/ة/g, 'ه')
  text = text.toLowerCase()
  text = text.replace(/(.)\1{2,}/g, '$1')
  return text.trim()
}

/**
 * جمع الحروف المفرّقة التي يلجأ إليها المستخدم للالتفاف على المرشّح:
 * «أ ح م د» ← «احمد».
 */
export function collapseSpacedLetters(input: string): string {
  if (!input) return ''
  const withoutPunctuation = input.replace(/[.،؛,·]/g, ' ')
  return withoutPunctuation.replace(
    /(\s|^)([^\s])(?:\s+([^\s])){2,}/g,
    (match, lead: string) => lead + match.slice(lead.length).replace(/\s+/g, ''),
  )
}

function violation(category: ModerationCategory): ModerationResult {
  return { ok: false, category, message: CATEGORY_MESSAGES[category] ?? GENERIC_MESSAGE }
}

/**
 * فحص نص وارد: يعيد نتيجة الفحص كاملة مع سبب الرفض بالعربية.
 */
export function screenText(input: string | null | undefined): ModerationResult {
  const text = (input ?? '').trim()
  if (!text) return { ok: true }

  const normalized = normalizeArabic(text)
  const collapsed = collapseSpacedLetters(normalized)
  const collapsedCompact = collapsed.replace(/\s+/g, '')
  const lowerRaw = text.toLowerCase()

  for (const entry of BLOCKED_TERMS) {
    const normTerm = normalizeArabic(entry.term)
    if (normTerm.length < 3) continue

    if (normalized.includes(normTerm) || collapsed.includes(normTerm)) {
      return violation(entry.category)
    }

    // حروف مفرّقة داخل كلمة واحدة (لعنالله ← لعن الله)
    const compactTerm = normTerm.replace(/\s+/g, '')
    if (compactTerm.length >= 4 && collapsedCompact.includes(compactTerm)) {
      return violation(entry.category)
    }

    // مطابقة اللاتينية غير المنصوبة: نتحقق من وجود الكلمة ككلمة مستقلة
    if (/^[a-z0-9\s'-]+$/.test(entry.term) && normTerm.length >= 4) {
      const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(normTerm)}([^a-z0-9]|$)`, 'i')
      if (pattern.test(lowerRaw)) return violation(entry.category)
    }
  }

  for (const entry of BLOCKED_DOMAINS) {
    if (lowerRaw.includes(entry.domain)) return violation(entry.category)
  }

  return { ok: true }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * فحص مجموعة حقول (اسم كامل، نبذة، اسم مستخدم…) مع رسالة موحّدة.
 */
export function screenFields(
  fields: { label: string; value: string | null | undefined }[],
): ModerationResult {
  for (const field of fields) {
    const result = screenText(field.value)
    if (!result.ok) {
      return {
        ...result,
        message: `${result.message} (${field.label})`,
      }
    }
  }
  return { ok: true }
}

/** حدود الوسائط المسموح بها */
export const MEDIA_LIMITS = {
  postImageMaxBytes: 4 * 1024 * 1024,
  storyImageMaxBytes: 5 * 1024 * 1024,
  profileImageMaxBytes: 2 * 1024 * 1024,
  maxImagesPerPost: 4,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
} as const

export const MEDIA_TYPE_LABELS: Record<string, string> = {
  'image/jpeg': 'صيغة JPG',
  'image/png': 'صيغة PNG',
  'image/webp': 'صيغة WEBP',
}

/**
 * التحقق من نوع ملف الوسائط على العميل (الفحص الحقيقي مكرر في قاعدة البيانات).
 */
export function validateMediaFile(
  file: File,
  options: { maxBytes?: number } = {},
): { ok: boolean; message?: string } {
  const maxBytes = options.maxBytes ?? MEDIA_LIMITS.postImageMaxBytes

  if (!MEDIA_LIMITS.allowedMimeTypes.includes(file.type as never)) {
    return {
      ok: false,
      message: 'نوع الملف غير مسموح؛ يُقبل JPEG أو PNG أو WEBP فقط.',
    }
  }

  const lowerName = file.name.toLowerCase()
  const hasAllowedExtension = MEDIA_LIMITS.allowedExtensions.some((ext) => lowerName.endsWith(ext))
  if (!hasAllowedExtension) {
    return { ok: false, message: 'امتداد الملف غير مسموح؛ يُقبل JPEG أو PNG أو WEBP فقط.' }
  }

  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024))
    return { ok: false, message: `حجم الصورة يتجاوز الحد المسموح (${limitMb} ميغابايت).` }
  }

  if (file.size === 0) {
    return { ok: false, message: 'الملف فارغ أو تالف.' }
  }

  return { ok: true }
}

/**
 * التحقق من البصمة الثنائية (magic bytes) للملف على الخادم:
 * يضمن أن المحتوى صورة فعلية لا ملف متنكّر بامتداد صورة.
 */
export async function verifyImageSignature(file: File): Promise<{ ok: boolean; message?: string }> {
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer())

  if (header.length < 12) {
    return { ok: false, message: 'الملف فارغ أو تالف.' }
  }

  const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
  const isPng =
    header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47
  const isWebp =
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50

  if (!isJpeg && !isPng && !isWebp) {
    return {
      ok: false,
      message: 'محتوى الملف لا يطابق صورة صالحة؛ يُقبل JPEG أو PNG أو WEBP فقط.',
    }
  }

  return { ok: true }
}
