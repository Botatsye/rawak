-- =====================================================================
-- رَواق — الملف 007: التخزين (Storage) ونشر Realtime
-- =====================================================================

-- ============================ دلاء التخزين ==========================
-- post-media : صور التدوينات (4 ميجابايت كحد أقصى للصورة)
-- avatars    : صور الملف الشخصي (2 ميجابايت)
-- covers     : صور الغلاف (2 ميجابايت)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ========================= سياسات التخزين ===========================
-- القراءة: عامة لوسائط رَواق المعتمدة فقط
drop policy if exists storage_media_read on storage.objects;
create policy storage_media_read on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('post-media', 'avatars', 'covers'));

-- الرفع: داخل مساحة المستخدم الخاصة فقط (المجلد الأول = معرّف المستخدم)
drop policy if exists storage_media_insert_own on storage.objects;
create policy storage_media_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('post-media', 'avatars', 'covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- التعديل والحذف: داخل مساحة المستخدم الخاصة فقط
drop policy if exists storage_media_update_own on storage.objects;
create policy storage_media_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id in ('post-media', 'avatars', 'covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists storage_media_delete_own on storage.objects;
create policy storage_media_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('post-media', 'avatars', 'covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ====================== نشر الجداول على Realtime ======================
-- مطلوب: الرسائل، المحادثات، الإشعارات، التدوينات

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'posts'
  ) then
    alter publication supabase_realtime add table public.posts;
  end if;
end
$$;

-- نسخة كاملة من الصفوف Enables detecting updates (read_at) في بث Realtime
alter table public.messages      replica identity full;
alter table public.notifications replica identity full;
alter table public.conversations replica identity full;
