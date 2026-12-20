import { redirect } from 'next/navigation'

/** مسار مختصر للبحث: يحوّل إلى صفحة الاستكشاف الموحّدة مع الحفاظ على الاستعلام والتبويب. */
export default async function SearchRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string }>
}) {
  const { q, tab } = await searchParams
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (tab === 'people' || tab === 'tags' || tab === 'posts') params.set('tab', tab)
  const query = params.toString()
  redirect(query ? `/explore?${query}` : '/explore')
}
