/**
 * أنواع قاعدة البيانات — مطابقةGenerated من مخطط Supabase (sql/002 .. sql/008).
 * تُستخدم مع عملاء @supabase/supabase-js للحصول على أنواع صارمة على كل استعلام.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type DmPrivacy = 'following_only' | 'everyone' | 'closed'
export type NotificationType = 'like' | 'reply' | 'repost' | 'follow' | 'mention'
export type ReportCategory = 'indecent' | 'abuse' | 'scam_gambling' | 'spam'
export type HiddenReason = 'reports' | 'moderation' | 'deleted'
export type UserRole = 'user' | 'moderator' | 'admin'
export type Gender = 'male' | 'female'
export type ReportStatus = 'open' | 'resolved' | 'dismissed'

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string
          full_name: string
          bio: string
          avatar_path: string | null
          cover_path: string | null
          dm_privacy: DmPrivacy
          is_verified: boolean
          /** الجنس: يُعيَّن مرة واحدة عبر set_initial_gender */
          gender: Gender | null
          /** وقت آخر تغيير لاسم المستخدم */
          username_changed_at: string | null
          /** معرّفات تلميحات الاستخدام التي شاهدها المستخدم */
          seen_hints: string[]
          follower_count: number
          following_count: number
          post_count: number
          /** التدوينة المثبّتة أعلى الملف الشخصي */
          pinned_post_id: string | null
          role: UserRole
          is_suspended: boolean
          suspended_until: string | null
          suspend_reason: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          username: string
          full_name?: string
          bio?: string
          avatar_path?: string | null
          cover_path?: string | null
          dm_privacy?: DmPrivacy
          is_verified?: boolean
          gender?: Gender | null
          username_changed_at?: string | null
          seen_hints?: string[]
          follower_count?: number
          following_count?: number
          post_count?: number
          pinned_post_id?: string | null
          role?: UserRole
          is_suspended?: boolean
          suspended_until?: string | null
          suspend_reason?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          username?: string
          full_name?: string
          bio?: string
          avatar_path?: string | null
          cover_path?: string | null
          dm_privacy?: DmPrivacy
          is_verified?: boolean
          gender?: Gender | null
          username_changed_at?: string | null
          seen_hints?: string[]
          follower_count?: number
          following_count?: number
          post_count?: number
          pinned_post_id?: string | null
          role?: UserRole
          is_suspended?: boolean
          suspended_until?: string | null
          suspend_reason?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      posts: {
        Row: {
          id: string
          author_id: string
          parent_id: string | null
          repost_of_id: string | null
          /** التدوينة المقتبَسة داخل هذه التدوينة */
          quoted_post_id: string | null
          /** الجزء الأول من السلسلة */
          thread_root_id: string | null
          /** ترتيب الجزء داخل السلسلة (1..6) */
          thread_position: number | null
          /** وقت آخر تعديل على النص */
          edited_at: string | null
          /** هل التعليقات مغلقة على هذه التدوينة؟ */
          comments_disabled: boolean
          body: string
          media_paths: string[]
          hashtags: string[]
          /** عمود محسوب: هل تحمل التدوينة وسائط؟ (لتسريع تبويب «الوسائط») */
          has_media: boolean
          hidden: boolean
          hidden_at: string | null
          hidden_reason: HiddenReason | null
          is_hidden: boolean
          like_count: number
          reply_count: number
          repost_count: number
          created_at: string
        }
        Insert: {
          id?: string
          author_id: string
          parent_id?: string | null
          repost_of_id?: string | null
          quoted_post_id?: string | null
          thread_root_id?: string | null
          thread_position?: number | null
          edited_at?: string | null
          comments_disabled?: boolean
          body?: string
          media_paths?: string[]
          hashtags?: string[]
          hidden?: boolean
          hidden_at?: string | null
          hidden_reason?: HiddenReason | null
          is_hidden?: boolean
          like_count?: number
          reply_count?: number
          repost_count?: number
          created_at?: string
        }
        Update: {
          body?: string
          quoted_post_id?: string | null
          thread_root_id?: string | null
          thread_position?: number | null
          edited_at?: string | null
          comments_disabled?: boolean
          media_paths?: string[]
          hashtags?: string[]
          hidden?: boolean
          hidden_at?: string | null
          hidden_reason?: HiddenReason | null
          is_hidden?: boolean
          like_count?: number
          reply_count?: number
          repost_count?: number
        }
        Relationships: []
      }
      likes: {
        Row: { post_id: string; user_id: string; created_at: string }
        Insert: { post_id: string; user_id: string; created_at?: string }
        Update: { post_id?: string; user_id?: string; created_at?: string }
        Relationships: []
      }
      bookmarks: {
        Row: { post_id: string; user_id: string; created_at: string }
        Insert: { post_id: string; user_id: string; created_at?: string }
        Update: { post_id?: string; user_id?: string; created_at?: string }
        Relationships: []
      }
      follows: {
        Row: { follower_id: string; following_id: string; created_at: string }
        Insert: { follower_id: string; following_id: string; created_at?: string }
        Update: { follower_id?: string; following_id?: string; created_at?: string }
        Relationships: []
      }
      blocks: {
        Row: { blocker_id: string; blocked_id: string; created_at: string }
        Insert: { blocker_id: string; blocked_id: string; created_at?: string }
        Update: { blocker_id?: string; blocked_id?: string; created_at?: string }
        Relationships: []
      }
      user_blocks: {
        Row: { blocker_id: string; blocked_id: string; created_at: string }
        Insert: { blocker_id: string; blocked_id: string; created_at?: string }
        Update: Record<string, never>
        Relationships: []
      }
      user_mutes: {
        Row: { muter_id: string; muted_id: string; created_at: string }
        Insert: { muter_id: string; muted_id: string; created_at?: string }
        Update: Record<string, never>
        Relationships: []
      }
      moderation_logs: {
        Row: {
          id: string
          actor_id: string
          action: string
          target_type: string
          target_id: string | null
          reason: string
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          actor_id: string
          action: string
          target_type: string
          target_id?: string | null
          reason?: string
          metadata?: Json
          created_at?: string
        }
        Update: Record<string, never>
        Relationships: []
      }
      reports: {
        Row: {
          id: string
          reporter_id: string
          post_id: string | null
          reported_user_id: string | null
          story_id: string | null
          category: ReportCategory
          notes: string
          status: ReportStatus
          resolved_by: string | null
          resolved_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          reporter_id: string
          post_id?: string | null
          reported_user_id?: string | null
          story_id?: string | null
          category: ReportCategory
          notes?: string
          status?: ReportStatus
          resolved_by?: string | null
          resolved_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          reporter_id?: string
          post_id?: string | null
          reported_user_id?: string | null
          story_id?: string | null
          category?: ReportCategory
          notes?: string
          status?: ReportStatus
          resolved_by?: string | null
          resolved_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          id: string
          user_a: string
          user_b: string
          last_message_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_a: string
          user_b: string
          last_message_at?: string | null
          created_at?: string
        }
        Update: { last_message_at?: string | null }
        Relationships: []
      }
      messages: {
        Row: {
          id: string
          conversation_id: string
          sender_id: string
          body: string
          created_at: string
          read_at: string | null
        }
        Insert: {
          id?: string
          conversation_id: string
          sender_id: string
          body: string
          created_at?: string
          read_at?: string | null
        }
        Update: { read_at?: string | null }
        Relationships: []
      }
      notifications: {
        Row: {
          id: string
          user_id: string
          actor_id: string
          type: NotificationType
          post_id: string | null
          snippet: string
          is_read: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          actor_id: string
          type: NotificationType
          post_id?: string | null
          snippet?: string
          is_read?: boolean
          created_at?: string
        }
        Update: { is_read?: boolean; snippet?: string }
        Relationships: []
      }
      stories: {
        Row: {
          id: string
          user_id: string
          media_url: string
          caption: string
          is_hidden: boolean
          created_at: string
          expires_at: string
        }
        Insert: {
          id?: string
          user_id: string
          media_url: string
          caption?: string
          is_hidden?: boolean
          created_at?: string
          expires_at?: string
        }
        Update: { media_url?: string; caption?: string; is_hidden?: boolean; expires_at?: string }
        Relationships: []
      }
      story_views: {
        Row: { story_id: string; viewer_id: string; viewed_at: string }
        Insert: { story_id: string; viewer_id: string; viewed_at?: string }
        Update: { viewed_at?: string }
        Relationships: []
      }
      polls: {
        Row: { id: string; post_id: string; expires_at: string; created_at: string }
        Insert: { id?: string; post_id: string; expires_at: string; created_at?: string }
        Update: { expires_at?: string }
        Relationships: []
      }
      poll_options: {
        Row: {
          id: string
          poll_id: string
          label: string
          position: number
          votes_count: number
        }
        Insert: {
          id?: string
          poll_id: string
          label: string
          position: number
          votes_count?: number
        }
        Update: { label?: string; votes_count?: number }
        Relationships: []
      }
      poll_votes: {
        Row: { poll_id: string; option_id: string; user_id: string; created_at: string }
        Insert: { poll_id: string; option_id: string; user_id: string; created_at?: string }
        Update: Record<string, never>
        Relationships: []
      }
      blocked_terms: {
        Row: {
          id: number
          term: string
          category: string
          spaced_pattern: string
          norm_pattern: string
          created_at: string
        }
        Insert: { term: string; category?: string; spaced_pattern: string; norm_pattern?: string; created_at?: string }
        Update: { term?: string; category?: string; spaced_pattern?: string; norm_pattern?: string }
        Relationships: []
      }
      blocked_domains: {
        Row: { domain: string; category: string }
        Insert: { domain: string; category?: string }
        Update: { domain?: string; category?: string }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          endpoint?: string
          p256dh?: string
          auth?: string
          user_agent?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      push_preferences: {
        Row: {
          user_id: string
          enabled: boolean
          on_reply: boolean
          on_mention: boolean
          on_message: boolean
          on_like: boolean
          on_follow: boolean
          updated_at: string
        }
        Insert: {
          user_id: string
          enabled?: boolean
          on_reply?: boolean
          on_mention?: boolean
          on_message?: boolean
          on_like?: boolean
          on_follow?: boolean
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          on_reply?: boolean
          on_mention?: boolean
          on_message?: boolean
          on_like?: boolean
          on_follow?: boolean
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      get_for_you_feed: {
        Args: {
          p_limit?: number
          p_cursor_score?: number | null
          p_cursor_created?: string | null
          p_cursor_id?: string | null
        }
        Returns: {
          id: string
          author_id: string
          parent_id: string | null
          repost_of_id: string | null
          body: string
          media_paths: string[]
          hashtags: string[]
          hidden: boolean
          hidden_at: string | null
          hidden_reason: HiddenReason | null
          like_count: number
          reply_count: number
          repost_count: number
          created_at: string
          score: number
        }[]
      }
      get_following_feed: {
        Args: { p_limit?: number; p_cursor_created?: string | null; p_cursor_id?: string | null }
        Returns: Database['public']['Tables']['posts']['Row'][]
      }
      get_hashtag_posts: {
        Args: { p_tag: string; p_limit?: number; p_cursor_created?: string | null; p_cursor_id?: string | null }
        Returns: Database['public']['Tables']['posts']['Row'][]
      }
      get_trending_hashtags: {
        Args: { p_window_days?: number; p_limit?: number }
        Returns: { tag: string; posts_count: number }[]
      }
      get_suggested_accounts: {
        Args: { p_limit?: number }
        Returns: Database['public']['Tables']['profiles']['Row'][]
      }
      get_suggested_feed: {
        Args: {
          p_limit?: number
          p_cursor_score?: number | null
          p_cursor_created?: string | null
          p_cursor_id?: string | null
        }
        Returns: {
          id: string
          author_id: string
          parent_id: string | null
          repost_of_id: string | null
          body: string
          media_paths: string[]
          hashtags: string[]
          hidden: boolean
          hidden_at: string | null
          hidden_reason: HiddenReason | null
          like_count: number
          reply_count: number
          repost_count: number
          created_at: string
          score: number
        }[]
      }
      search_posts: {
        Args: { p_query: string; p_limit?: number }
        Returns: Database['public']['Tables']['posts']['Row'][]
      }
      search_profiles: {
        Args: { p_query: string; p_limit?: number }
        Returns: Database['public']['Tables']['profiles']['Row'][]
      }
      search_hashtags: {
        Args: { p_query: string; p_limit?: number }
        Returns: { tag: string; posts_count: number }[]
      }
      normalize_arabic: { Args: { input: string }; Returns: string }
      normalize_arabic_array: { Args: { tags: string[] }; Returns: string[] }
      is_staff: { Args: Record<string, never>; Returns: boolean }
      is_admin: { Args: Record<string, never>; Returns: boolean }
      is_user_suspended: { Args: { p_user: string }; Returns: boolean }
      is_muted_between: { Args: { muter: string; muted: string }; Returns: boolean }
      muted_profile_ids: { Args: Record<string, never>; Returns: string[] }
      reconcile_all_counters: { Args: Record<string, never>; Returns: Json }
      admin_overview: {
        Args: Record<string, never>
        Returns: { users: number; posts: number; open_reports: number; suspended: number; active_stories: number }[]
      }
      admin_set_suspension: {
        Args: { p_user: string; p_until: string | null; p_reason: string }
        Returns: undefined
      }
      admin_clear_suspension: {
        Args: { p_user: string; p_reason?: string }
        Returns: undefined
      }
      admin_set_role: {
        Args: { p_user: string; p_role: UserRole; p_reason?: string }
        Returns: undefined
      }
      admin_moderate_report: {
        Args: { p_report_id: string; p_action: string; p_reason: string; p_until?: string | null }
        Returns: undefined
      }
      get_my_account_state: {
        Args: Record<string, never>
        Returns: {
          username: string
          full_name: string
          avatar_path: string | null
          role: UserRole
          gender: Gender | null
          username_changed_at: string | null
          seen_hints: string[]
          is_suspended: boolean
          suspended_until: string | null
          suspend_reason: string | null
        }[]
      }
      admin_list_users: {
        Args: { p_query?: string }
        Returns: {
          id: string
          username: string
          full_name: string
          role: UserRole
          is_suspended: boolean
          suspended_until: string | null
          suspend_reason: string | null
          created_at: string
          post_count: number
        }[]
      }
      get_unread_notification_count: { Args: Record<string, never>; Returns: number }
      get_unread_dm_count: { Args: Record<string, never>; Returns: number }
      get_conversation_list: {
        Args: Record<string, never>
        Returns: {
          id: string
          other_id: string
          other_username: string
          other_full_name: string
          other_avatar_path: string | null
          other_dm_privacy: DmPrivacy
          last_message: string
          last_message_at: string
          unread_count: number
        }[]
      }
      mark_conversation_read: { Args: { p_conversation_id: string }; Returns: number }
      consume_rate_limit: {
        Args: { p_bucket: string; p_window_seconds: number; p_max_hits: number }
        Returns: boolean
      }
      check_rate_limit: {
        Args: { p_bucket: string; p_window_seconds: number; p_max_hits: number }
        Returns: boolean
      }
      open_conversation: { Args: { p_other: string }; Returns: string }
      can_message: { Args: { p_sender: string; p_recipient: string }; Returns: boolean }
      can_message_many: {
        Args: { p_others: string[] }
        Returns: { id: string; allowed: boolean }[]
      }
      is_blocked_between: { Args: { a: string; b: string }; Returns: boolean }
      is_follow_allowed: { Args: { p_other: string }; Returns: boolean }
      blocked_profile_ids: { Args: Record<string, never>; Returns: string[] }
      is_post_visible: { Args: { p_post_id: string }; Returns: boolean }
      comments_allowed: { Args: { p_post_id: string }; Returns: boolean }
      set_initial_gender: { Args: { p_gender: string }; Returns: string }
      change_username: {
        Args: { p_new_username: string }
        Returns: { username: string; username_changed_at: string }[]
      }
      mark_hint_seen: { Args: { p_hint_id: string }; Returns: string[] }
      reset_seen_hints: { Args: Record<string, never>; Returns: string[] }
      admin_set_gender: {
        Args: { p_user: string; p_gender: string; p_reason?: string }
        Returns: undefined
      }
      moderation_violation: { Args: { t: string }; Returns: string | null }
      normalize_arabic_text: { Args: { t: string | null }; Returns: string | null }
      cast_poll_vote: {
        Args: { p_poll_id: string; p_option_id: string }
        Returns: {
          id: string
          label: string
          position: number
          votes_count: number
          percent: number
        }[]
      }
    }
    Enums: {
      dm_privacy_enum: DmPrivacy
      notification_type_enum: NotificationType
      report_category_enum: ReportCategory
      hidden_reason_enum: HiddenReason
    }
    CompositeTypes: Record<string, never>
  }
}

export type Profile = Database['public']['Tables']['profiles']['Row']
export type Post = Database['public']['Tables']['posts']['Row']
export type Message = Database['public']['Tables']['messages']['Row']
export type Notification = Database['public']['Tables']['notifications']['Row']
export type Report = Database['public']['Tables']['reports']['Row']
export type Conversation = Database['public']['Tables']['conversations']['Row']
export type Story = Database['public']['Tables']['stories']['Row']
export type StoryView = Database['public']['Tables']['story_views']['Row']
export type Poll = Database['public']['Tables']['polls']['Row']
export type PollOption = Database['public']['Tables']['poll_options']['Row']
export type PollVote = Database['public']['Tables']['poll_votes']['Row']

/** خيار استطلاع بعد حساب النسب */
export type PollOptionView = {
  id: string
  label: string
  position: number
  votes_count: number
  percent: number
}

/** استطلاع جاهز للعرض */
export type PollView = {
  id: string
  post_id: string
  expires_at: string
  total_votes: number
  options: PollOptionView[]
  my_option_id: string | null
}

/** معاينة التدوينة المقتبَسة */
export type QuotedPostView = {
  id: string
  body: string
  media_paths: string[]
  created_at: string
  author: Pick<Profile, 'username' | 'full_name' | 'avatar_path' | 'is_verified'>
}

/** بطاقة التدوينة بعد ضمّ بيانات صاحبها */
export type PostWithAuthor = Post & {
  author: Pick<
    Profile,
    'id' | 'username' | 'full_name' | 'avatar_path' | 'is_verified' | 'dm_privacy' | 'gender'
  >
  /** صاحب إعادة النشر (إن وُجدت) */
  reposter?: Pick<Profile, 'id' | 'username' | 'full_name'> | null
  /** كل من أعاد نشر التدوينة (قد يعيدها أكثر من حساب) */
  reposters?: Array<Pick<Profile, 'id' | 'username' | 'full_name'>> | null
  /** معرّف صف إعادة النشر (لإلغاء إعادة النشر) */
  repost_row_id?: string | null
  /** التدوينة الأصلية عند إعادة النشر */
  original?: Post | null
  /** صاحب التدوينة الأصلية عند عرض ردّ */
  parent_author?: Pick<Profile, 'username' | 'full_name'> | null
  liked_by_me?: boolean
  bookmarked_by_me?: boolean
  reposted_by_me?: boolean
  blocked_by_me?: boolean
  muted_by_me?: boolean
  score?: number
  /** التدوينة المقتبَسة (null إن حُذفت أو تعذّر جلبها) */
  quoted?: QuotedPostView | null
  /** هل يشير هذا الحقل إلى تدوينة مقتبَسة غير متاحة؟ */
  quoted_missing?: boolean
  /** استطلاع هذه التدوينة */
  poll?: PollView | null
  /** عدد أجزاء السلسلة عند هذا الجزء الأول */
  thread_count?: number
}
