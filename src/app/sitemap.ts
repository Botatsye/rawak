import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/database.types'
import { SITE_URL } from '@/lib/site'
import { createServiceRoleClient } from '@/lib/supabase/admin'

export const revalidate = 3600

const MAX_POSTS = 500
const MAX_PROFILES = 500

const STATIC_ENTRIES: MetadataRoute.Sitemap = [
  { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1 },
  { url: `${SITE_URL}/explore`, changeFrequency: 'weekly', priority: 0.8 },
  { url: `${SITE_URL}/charter`, changeFrequency: 'monthly', priority: 0.5 },
]

/** عميل عام للقراءة فقط (RLS يخفي التدوينات المخفية) عند غياب مفتاح الخادم */
function createPublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null

  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

/**
 * خريطة الموقع: الصفحات العامة فقط.
 * مع مفتاح الخادم تُستثنى الحسابات المعلّقة (أعمدة الحالة غير متاحة للعميل العام).
 * عند غياب المفتاح يُستخدم العميل العام (RLS يخفي التدوينات المخفية) دون استثناء المعلّقين.
 * أي خطأ يعيد الصفحات الثابتة دون إفشال البناء.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const serviceClient = createServiceRoleClient()

  if (serviceClient) {
    try {
      const now = new Date().toISOString()

      const [postsResult, profilesResult, suspendedResult] = await Promise.all([
        serviceClient
          .from('posts')
          .select('id, author_id, created_at')
          .eq('hidden', false)
          .order('created_at', { ascending: false })
          .limit(MAX_POSTS),
        serviceClient
          .from('profiles')
          .select('username, updated_at')
          .or(`is_suspended.eq.false,and(is_suspended.eq.true,suspended_until.lte.${now})`)
          .order('updated_at', { ascending: false })
          .limit(MAX_PROFILES),
        serviceClient
          .from('profiles')
          .select('id')
          .eq('is_suspended', true)
          .or(`suspended_until.is.null,suspended_until.gt.${now}`)
          .limit(1000),
      ])

      const suspendedIds = new Set((suspendedResult.data ?? []).map((profile) => profile.id))

      const postEntries: MetadataRoute.Sitemap = (postsResult.data ?? [])
        .filter((post) => !suspendedIds.has(post.author_id))
        .map((post) => ({
          url: `${SITE_URL}/post/${post.id}`,
          lastModified: post.created_at,
          changeFrequency: 'monthly' as const,
          priority: 0.7,
        }))

      const profileEntries: MetadataRoute.Sitemap = (profilesResult.data ?? [])
        .filter((profile) => Boolean(profile.username))
        .map((profile) => ({
          url: `${SITE_URL}/profile/${encodeURIComponent(profile.username)}`,
          lastModified: profile.updated_at ?? undefined,
          changeFrequency: 'weekly' as const,
          priority: 0.6,
        }))

      return [...STATIC_ENTRIES, ...postEntries, ...profileEntries]
    } catch {
      return STATIC_ENTRIES
    }
  }

  const publicClient = createPublicClient()
  if (!publicClient) return STATIC_ENTRIES

  try {
    const [postsResult, profilesResult] = await Promise.all([
      publicClient
        .from('posts')
        .select('id, created_at')
        .eq('hidden', false)
        .order('created_at', { ascending: false })
        .limit(MAX_POSTS),
      publicClient
        .from('profiles')
        .select('username, updated_at')
        .order('updated_at', { ascending: false })
        .limit(MAX_PROFILES),
    ])

    const postEntries: MetadataRoute.Sitemap = (postsResult.data ?? []).map((post) => ({
      url: `${SITE_URL}/post/${post.id}`,
      lastModified: post.created_at,
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    }))

    const profileEntries: MetadataRoute.Sitemap = (profilesResult.data ?? [])
      .filter((profile) => Boolean(profile.username))
      .map((profile) => ({
        url: `${SITE_URL}/profile/${encodeURIComponent(profile.username)}`,
        lastModified: profile.updated_at ?? undefined,
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      }))

    return [...STATIC_ENTRIES, ...postEntries, ...profileEntries]
  } catch {
    return STATIC_ENTRIES
  }
}
