/**
 * فئات الإبلاغ عن المحتوى المخالف.
 *
 * ملاحظة مهمّة: هذا الملف لا يستخدم 'use server' عمداً — ف.Next.js يشترط أن تكون
 * كلّ صادرات ملف 'use server' دوالاً غير متزامنة، فتصير المصفوفة مرجع
 * Server Action في مكوّنات العميل بدل أن تكون مصفوفة، فيتعطّل العرض.
 */

export type ReportCategory = 'indecent' | 'abuse' | 'scam_gambling' | 'spam'

export interface ReportCategoryOption {
  value: ReportCategory
  label: string
  hint: string
}

export const REPORT_CATEGORIES: ReportCategoryOption[] = [
  {
    value: 'indecent',
    label: 'محتوى غير لائق أو مخالف للضوابط الشرعية',
    hint: 'يشمل المحتوى الإباحي والمخالف لأحكام الدين.',
  },
  {
    value: 'abuse',
    label: 'إساءة لفظية أو تحرش أو قذف',
    hint: 'يشمل السبّ والتهديد والإساءة إلى الأشخاص.',
  },
  {
    value: 'scam_gambling',
    label: 'ترويج لقمار أو احتيال أو محرمات',
    hint: 'يشمل الإعلانات المالية الاحتيالية وعروض المراهنة.',
  },
  {
    value: 'spam',
    label: 'محتوى مزعج أو متكرر (سبام)',
    hint: 'يشمل التكرار غير المنطقي والإعلانات المزعجة.',
  },
]
