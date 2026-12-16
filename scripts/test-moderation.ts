/**
 * اختبار محرك الفلترة الأخلاقية في طبقة التطبيق (TypeScript).
 * التشغيل: node scripts/test-moderation.ts
 */
import { normalizeArabic, collapseSpacedLetters, screenText } from '../src/lib/moderation.ts'

const cases: { label: string; text: string; shouldBlock: boolean }[] = [
  { label: 'نص عادي', text: 'أهلاً بكم، هذه تدوينة عن كتب التاريخ.', shouldBlock: false },
  { label: 'نص عادي مع تشكيل', text: 'أَهْلًا بِكُمْ فِي رِحَابِ الصَّفَاء', shouldBlock: false },
  { label: 'قمار', text: 'تعالوا نراهن على اليانصيب tonight', shouldBlock: true },
  { label: 'محتوى غير لائق', text: 'ابحث عن مواقع إباحية الآن', shouldBlock: true },
  { label: 'حروف مفرّقة', text: 'س ك س', shouldBlock: true },
  { label: 'حروف مفرّقة بلا مسافة', text: 'ل ع ن ا ل ل ه', shouldBlock: true },
  { label: 'صيغة متباينة الألف', text: 'هنا احمق على twitter', shouldBlock: true },
  { label: 'نصب إلكتروني', text: 'نصب إلكتروني-Louis', shouldBlock: true },
  { label: 'صور مخللة', text: 'صور مخللة تتداول', shouldBlock: true },
  { label: 'حروف مفرّقة مع تطويل', text: 'ســـكـــس', shouldBlock: true },
  { label: 'تشكيل وتطويل', text: 'يــقــمـار على اليانصيب', shouldBlock: true },
  { label: 'نطاق محظور', text: 'شاهد على pornhub.com', shouldBlock: true },
  { label: 'إنجليزية', text: 'this is a fucking spam', shouldBlock: true },
  { label: 'كلمة إنجليزية داخل نص', text: 'the class of 2024 meets us', shouldBlock: false },
  { label: 'كاف فارسية', text: 'س ک س', shouldBlock: true },
  { label: 'ياء فارسية', text: 'على بيا\u06CCر', shouldBlock: false },
  { label: 'رقم فارسي لا يغيّر الحكم', text: 'رهان ۱۲۳', shouldBlock: true },
  { label: 'محرف اتجاه نص خفي', text: 'س\u202Eک\u202Eس', shouldBlock: true },
]

let failures = 0

for (const item of cases) {
  const result = screenText(item.text)
  const blocked = !result.ok
  const ok = blocked === item.shouldBlock
  if (!ok) failures += 1
  console.log(
    `${ok ? '✔' : '✖'} ${item.label} — ${blocked ? `محجوب (${result.category})` : 'مسموح'}`,
  )
}

console.log('\nالتطبيع:', normalizeArabic('الأَحمدُ ـــIlluminate'))
console.log('جمع المفرّق:', collapseSpacedLetters('ا ح م د و ر ق'))

console.log(failures === 0 ? '\nنتيجة: محرك الفلترة يعمل كما هو متوقّع.' : `\nنتيجة: ${failures} حالة فاشلة.`)
process.exit(failures === 0 ? 0 : 1)
