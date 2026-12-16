-- =====================================================================
-- رَواق — الملف 010: الستوريات (قصص 24 ساعة) ومشاهداتها وتخزينها
-- آمن لإعادة التشغيل (IF NOT EXISTS / DROP POLICY IF EXISTS).
-- =====================================================================

-- ============================ الجداول ===============================
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_url text not null,
  caption text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

-- ============================ الفهارس ===============================
create index if not exists idx_stories_expires_at on public.stories (expires_at desc);
create index if not exists idx_stories_user_id on public.stories (user_id, created_at desc);
create index if not exists idx_story_views_story on public.story_views (story_id);
create index if not exists idx_story_views_viewer on public.story_views (viewer_id);

-- ======================= حماية الصفوف (RLS) =========================
alter table public.stories enable row level security;
alter table public.story_views enable row level security;

-- القراءة: القصص غير المنتهية فقط
drop policy if exists stories_select_active on public.stories;
create policy stories_select_active on public.stories
  for select to anon, authenticated
  using (expires_at > now());

-- الإضافة: المالك فقط
drop policy if exists stories_insert_own on public.stories;
create policy stories_insert_own on public.stories
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- الحذف: المالك فقط
drop policy if exists stories_delete_own on public.stories;
create policy stories_delete_own on public.stories
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- تسجيل المشاهدة: المستخدم المسجّل لنفسه فقط، ولقصة غير منتهية
drop policy if exists story_views_insert_self on public.story_views;
create policy story_views_insert_self on public.story_views
  for insert to authenticated
  with check (
    (select auth.uid()) = viewer_id
    and exists (
      select 1 from public.stories s
      where s.id = story_id and s.expires_at > now()
    )
  );

-- قراءة المشاهدات: المشاهد لنفسه، وصاحب القصة لمشاهدي قصصه
drop policy if exists story_views_select_own on public.story_views;
create policy story_views_select_own on public.story_views
  for select to authenticated
  using (
    (select auth.uid()) = viewer_id
    or exists (
      select 1 from public.stories s
      where s.id = story_id and s.user_id = (select auth.uid())
    )
  );

-- ======================== حاوية التخزين ============================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'stories',
  'stories',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- القراءة العامة لصور القصص
drop policy if exists storage_stories_read on storage.objects;
create policy storage_stories_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'stories');

-- الرفع والحذف: داخل مجلد المستخدم فقط (المجلد الأول = auth.uid())
drop policy if exists storage_stories_insert_own on storage.objects;
create policy storage_stories_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'stories'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists storage_stories_update_own on storage.objects;
create policy storage_stories_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'stories'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists storage_stories_delete_own on storage.objects;
create policy storage_stories_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'stories'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
