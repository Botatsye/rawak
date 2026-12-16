/**
 * بناء روابط الوسائط العامة من Supabase Storage.
 * تعمل في الخادم والمتصفح معاً (المتغير عامNEXT_PUBLIC).
 */
export function publicMediaUrl(
  path: string | null | undefined,
  bucket: 'post-media' | 'avatars' | 'covers' | 'stories' = 'post-media',
): string | null {
  if (!path) return null
  if (path.startsWith('http://') || path.startsWith('https://')) return path

  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!base) return null

  return `${base}/storage/v1/object/public/${bucket}/${path}`
}

/** قائمة روابط الصور العامة لمسار تدوينة */
export function mediaUrls(paths: string[] | null | undefined): string[] {
  if (!paths || paths.length === 0) return []
  return paths
    .map((path) => publicMediaUrl(path))
    .filter((url): url is string => Boolean(url))
}
