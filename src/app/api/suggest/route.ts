import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { sanitizeFilterValue } from '@/lib/utils'

export const dynamic = 'force-dynamic'

interface Suggestion {
  value: string
  label: string
  secondary?: string
  avatar_path?: string | null
  is_verified?: boolean
}

/**
 * اقتراحات الإكمال التلقائي لـ @ (حسابات) و # (وسوم نشطة).
 * الحسابات تُبحَث بالمعرّف أو الاسم، والوسوم من الأكثر نشاطاً في آخر سبعة أيام.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const type = url.searchParams.get('type')
  const raw = (url.searchParams.get('q') ?? '').trim()

  if ((type !== 'mention' && type !== 'hashtag') || raw.length < 1 || raw.length > 24) {
    return NextResponse.json({ items: [] })
  }

  const supabase = await createClient()

  if (type === 'mention') {
    const username = sanitizeFilterValue(raw).toLowerCase()
    if (!username) return NextResponse.json({ items: [] })

    const { data, error } = await supabase
      .from('profiles')
      .select('username, full_name, avatar_path, is_verified')
      .or(`username.ilike.${username}%,full_name.ilike.%${sanitizeFilterValue(raw)}%`)
      .order('follower_count', { ascending: false })
      .limit(5)

    if (error) {
      console.error('تعذّر جلب اقتراحات الحسابات:', error.message)
      return NextResponse.json({ items: [] })
    }

    const items: Suggestion[] = (data ?? []).map((profile) => ({
      value: profile.username,
      label: profile.full_name,
      secondary: `@${profile.username}`,
      avatar_path: profile.avatar_path,
      is_verified: profile.is_verified,
    }))

    return NextResponse.json({ items })
  }

  const tag = sanitizeFilterValue(raw).replace(/^#/, '').toLowerCase()
  if (!tag) return NextResponse.json({ items: [] })

  const { data, error } = await supabase.rpc('get_trending_hashtags', {
    p_window_days: 7,
    p_limit: 50,
  })

  if (error) {
    return NextResponse.json({ items: [] })
  }

  const items: Suggestion[] = (data ?? [])
    .map((row) => row.tag as string)
    .filter((value) => value.startsWith(tag))
    .slice(0, 5)
    .map((value) => ({ value, label: `#${value}` }))

  return NextResponse.json({ items })
}
