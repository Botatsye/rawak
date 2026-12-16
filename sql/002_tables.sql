-- =====================================================================
-- رَواق — الملف 002: جداول البيانات الأساسية
-- =====================================================================

-- ============================ الملفات الشخصية ========================
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      text not null,
  full_name     text not null default '',
  bio           text not null default '',
  avatar_path   text,
  cover_path    text,
  dm_privacy    public.dm_privacy_enum not null default 'following_only',
  is_verified   boolean not null default false,
  follower_count  integer not null default 0,
  following_count integer not null default 0,
  post_count      integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  constraint profiles_username_lower  check (username = lower(username)),
  constraint profiles_full_name_len   check (char_length(full_name) <= 80),
  constraint profiles_bio_len         check (char_length(bio) <= 200),
  constraint profiles_counters_nonneg check (
    follower_count >= 0 and following_count >= 0 and post_count >= 0
  )
);

comment on table public.profiles is 'الملفات الشخصية linked بحسابات المصادقة';
comment on column public.profiles.dm_privacy is 'سياسة خصوصية الرسائل الخاصة';

-- ============================== التدوينات ===========================
create table if not exists public.posts (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles (id) on delete cascade,
  parent_id    uuid references public.posts (id) on delete cascade,
  repost_of_id uuid references public.posts (id) on delete cascade,
  body         text not null default '',
  media_paths  text[] not null default '{}',
  hashtags     text[] not null default '{}',
  hidden       boolean not null default false,
  hidden_at    timestamptz,
  hidden_reason public.hidden_reason_enum,
  like_count   integer not null default 0,
  reply_count  integer not null default 0,
  repost_count integer not null default 0,
  created_at   timestamptz not null default now(),
  constraint posts_body_len      check (char_length(body) <= 500),
  constraint posts_body_present  check (
    repost_of_id is not null
    or char_length(btrim(body)) > 0
    or cardinality(media_paths) > 0
  ),
  constraint posts_media_max     check (cardinality(media_paths) <= 4),
  constraint posts_parent_not_self check (parent_id is null or parent_id <> id),
  constraint posts_repost_not_self check (repost_of_id is null or repost_of_id <> id),
  constraint posts_repost_no_body  check (repost_of_id is null or char_length(btrim(body)) = 0),
  constraint posts_counters_nonneg check (
    like_count >= 0 and reply_count >= 0 and repost_count >= 0
  )
);

comment on table public.posts is 'التدوينات والردود وإعادة النشر';
comment on column public.posts.parent_id is 'الرد الأصلي إن كانت التدوينة رداً';
comment on column public.posts.repost_of_id is 'التدوينة المُعاد نشرها';

-- إعادة تطبيق قيد «presence المحتوى» ليُبقي إعادة النشر ممكنة
-- (صفّ إعادة النشر فارغ النص وبلا وسائط، فلا يجوز أن يرفضه القيد).
alter table public.posts drop constraint if exists posts_body_present;
alter table public.posts
  add constraint posts_body_present check (
    repost_of_id is not null
    or char_length(btrim(body)) > 0
    or cardinality(media_paths) > 0
  );

-- عمود محسوب: هل تحمل التدوينة وسائط؟
-- يتيح فلترة تبويب «الوسائط» داخل قاعدة البيانات بدل جلب أحدث 40 تدوينة وتصفيتها في التطبيق.
alter table public.posts
  add column if not exists has_media boolean
  generated always as (cardinality(media_paths) > 0) stored;

-- ========================== الإعجابات والحفظ =========================
create table if not exists public.likes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.bookmarks (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ============================ المتابعة =============================
create table if not exists public.follows (
  follower_id  uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);

-- ============================= الحظر ===============================
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

-- ============================== البلاغات ===========================
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  post_id    uuid references public.posts (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete cascade,
  category   public.report_category_enum not null,
  notes      text not null default '',
  created_at timestamptz not null default now(),
  constraint reports_notes_len check (char_length(notes) <= 500),
  constraint reports_target_present check (post_id is not null or reported_user_id is not null)
);

-- =========================== المحادثات =============================
create table if not exists public.conversations (
  id             uuid primary key default gen_random_uuid(),
  user_a         uuid not null references public.profiles (id) on delete cascade,
  user_b         uuid not null references public.profiles (id) on delete cascade,
  last_message_at timestamptz,
  created_at     timestamptz not null default now(),
  constraint conversations_not_self check (user_a <> user_b),
  constraint conversations_pair_order check (user_a < user_b),
  constraint conversations_unique_pair unique (user_a, user_b)
);

comment on column public.conversations.user_a is 'المستخدمان مرتّبان تصاعدياً لضمان عدم تكرار المحادثة';

-- ============================ الرسائل ==============================
create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null,
  created_at      timestamptz not null default now(),
  read_at         timestamptz,
  constraint messages_body_len check (char_length(body) between 1 and 2000)
);

-- =========================== الإشعارات =============================
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  actor_id   uuid not null references public.profiles (id) on delete cascade,
  type       public.notification_type_enum not null,
  post_id    uuid references public.posts (id) on delete cascade,
  snippet    text not null default '',
  is_read    boolean not null default false,
  created_at timestamptz not null default now(),
  constraint notifications_no_self check (user_id <> actor_id),
  constraint notifications_snippet_len check (char_length(snippet) <= 300)
);

-- ====================== قاموس الفلترة الأخلاقية =====================
-- كلمات وعبارات محظورة (قابلة للتوسعة دون تعديل الكود)
create table if not exists public.blocked_terms (
  id             serial primary key,
  term           text not null unique,
  category       text not null default 'عام',
  spaced_pattern text not null,
  norm_pattern   text not null default '',
  created_at     timestamptz not null default now()
);

comment on table public.blocked_terms is 'قاموس الفلترة الأخلاقية: يُطابَق بعد تطبيع النص العربي';

-- نطاقات محظورة (محتوى إباحي، قمار، برمجيات خبيثة)
create table if not exists public.blocked_domains (
  domain   text primary key,
  category text not null default 'عام'
);
