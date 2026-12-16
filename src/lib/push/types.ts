export interface PushPreferences {
  enabled: boolean
  on_reply: boolean
  on_mention: boolean
  on_message: boolean
  on_like: boolean
  on_follow: boolean
}

/** صف جدول push_preferences كما يعيده Supabase. */
export interface PushPreferencesRow extends PushPreferences {
  user_id: string
  updated_at: string
}

/** صف جدول push_subscriptions كما يعيده Supabase. */
export interface PushSubscriptionRow {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  user_agent: string | null
  created_at: string
  updated_at: string
}

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  enabled: true,
  on_reply: true,
  on_mention: true,
  on_message: true,
  on_like: false,
  on_follow: true,
}

export type PushEvent = 'reply' | 'mention' | 'message' | 'follow' | 'like'

export type PushPreferenceKey =
  | 'on_reply'
  | 'on_mention'
  | 'on_message'
  | 'on_like'
  | 'on_follow'

export const PUSH_EVENT_PREFERENCE: Record<PushEvent, PushPreferenceKey> = {
  reply: 'on_reply',
  mention: 'on_mention',
  message: 'on_message',
  follow: 'on_follow',
  like: 'on_like',
}
