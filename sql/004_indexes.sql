-- =====================================================================
-- رَواق — الملف 004: الفهارس (Indexes) لتسريع الاستعلامات
-- =====================================================================

-- الملفات الشخصية
-- قيد التفرّد: يمنع انتحال أسماء المستخدمين وتكرار الإشارات
create unique index if not exists profiles_username_unique on public.profiles (lower(username));
create index if not exists profiles_full_name_trgm_idx on public.profiles using gin (full_name extensions.gin_trgm_ops);
create index if not exists profiles_bio_trgm_idx on public.profiles using gin (bio extensions.gin_trgm_ops);
create index if not exists profiles_created_idx on public.profiles (created_at desc);

-- التدوينات
create index if not exists posts_author_created_idx on public.posts (author_id, created_at desc);
create index if not exists posts_parent_created_idx on public.posts (parent_id, created_at desc) where parent_id is not null;
create index if not exists posts_repost_created_idx on public.posts (repost_of_id) where repost_of_id is not null;
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_body_trgm_idx on public.posts using gin (body extensions.gin_trgm_ops);
create index if not exists posts_hashtags_gin_idx on public.posts using gin (hashtags);
create index if not exists posts_visible_idx on public.posts (created_at desc) where hidden = false;

-- تبويب «الوسائط» في الملف الشخصي
create index if not exists posts_has_media_idx
  on public.posts (author_id, created_at desc)
  where has_media = true;

-- لا يُسمح بإعادة نشر التدوينة نفسها أكثر من مرة من الحساب نفسه
-- (حماية عدّاد إعادة النشر من التكرار)
create unique index if not exists posts_unique_repost_per_author
  on public.posts (author_id, repost_of_id)
  where repost_of_id is not null;

-- التفاعلات
create index if not exists likes_user_created_idx on public.likes (user_id, created_at desc);
create index if not exists bookmarks_user_created_idx on public.bookmarks (user_id, created_at desc);
create index if not exists follows_following_idx on public.follows (following_id);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

-- لا يُسمح بالإبلاغ عن نفس التدوينة أو الحساب أكثر من مرة من الحساب نفسه
create unique index if not exists reports_unique_post_per_user
  on public.reports (reporter_id, post_id) where post_id is not null;
create unique index if not exists reports_unique_user_per_user
  on public.reports (reporter_id, reported_user_id) where reported_user_id is not null;

-- المحادثات والرسائل
create index if not exists conversations_user_a_idx on public.conversations (user_a, last_message_at desc);
create index if not exists conversations_user_b_idx on public.conversations (user_b, last_message_at desc);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at);
create index if not exists messages_unread_idx on public.messages (conversation_id, read_at) where read_at is null;

-- الإشعارات
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where is_read = false;
