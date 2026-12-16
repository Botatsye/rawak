import { createClient } from '@/lib/supabase/server'
import {
  DEFAULT_PUSH_PREFERENCES,
  type PushPreferences,
  type PushPreferencesRow,
} from '@/lib/push/types'

export interface PushPreferencesResult {
  ready: boolean
  preferences: PushPreferences
}

/** يقرأ تفضيلات Push، ويعود إلى الافتراضي بهدوء قبل تطبيق sql/012. */
export async function fetchPushPreferences(userId: string): Promise<PushPreferencesResult> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('push_preferences')
      .select('*')
      .eq('user_id', userId)
      .returns<PushPreferencesRow[]>()
      .maybeSingle()

    const row = (data ?? null) as PushPreferencesRow | null
    if (error || !row) {
      return { ready: !error, preferences: DEFAULT_PUSH_PREFERENCES }
    }

    return {
      ready: true,
      preferences: {
        enabled: row.enabled,
        on_reply: row.on_reply,
        on_mention: row.on_mention,
        on_message: row.on_message,
        on_like: row.on_like,
        on_follow: row.on_follow,
      },
    }
  } catch {
    return { ready: false, preferences: DEFAULT_PUSH_PREFERENCES }
  }
}
