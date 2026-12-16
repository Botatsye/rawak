-- =====================================================================
-- رَواق — الملف 012: Realtime وإشعارات الدفع
-- آمن لإعادة التشغيل. لا يعدّل أي ملف سابق.
-- =====================================================================

-- ===================== اشتراكات إشعارات الدفع ======================
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ===================== تفضيلات إشعارات الدفع =======================
create table if not exists public.push_preferences (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  enabled    boolean not null default true,
  on_reply   boolean not null default true,
  on_mention boolean not null default true,
  on_message boolean not null default true,
  on_like    boolean not null default false,
  on_follow  boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.push_preferences enable row level security;

drop policy if exists push_preferences_select_own on public.push_preferences;
create policy push_preferences_select_own on public.push_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists push_preferences_insert_own on public.push_preferences;
create policy push_preferences_insert_own on public.push_preferences
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists push_preferences_update_own on public.push_preferences;
create policy push_preferences_update_own on public.push_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists push_preferences_delete_own on public.push_preferences;
create policy push_preferences_delete_own on public.push_preferences
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ===================== حالة قراءة الرسائل ==========================
alter table public.messages
  add column if not exists read_at timestamptz;

-- التوقيع الحالي في sql/009 هو (uuid) returns integer. نحافظ عليه حرفياً.
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
begin
  if v_uid is null or p_conversation_id is null then
    return 0;
  end if;

  if not exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and (c.user_a = v_uid or c.user_b = v_uid)
  ) then
    return 0;
  end if;

  update public.messages
     set read_at = now()
   where conversation_id = p_conversation_id
     and sender_id <> v_uid
     and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- ===================== نشر Realtime بأمان ===========================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
    ) then
      alter publication supabase_realtime add table public.messages;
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
  end if;
end
$$;

-- ملاحظة: لا نضبط replica identity full على posts لأنها تحمل عموداً مولّداً
-- (has_media)، وهذا يمنع تغيير الصفوف على الجداول المنشورة. نحتاج INSERT فقط.
alter table public.messages      replica identity full;
alter table public.notifications replica identity full;

-- ============================ الفهارس ===============================
create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

create index if not exists messages_unread_cursor_idx
  on public.messages (conversation_id, created_at)
  where read_at is null;

create index if not exists posts_feed_cursor_idx
  on public.posts (created_at desc, id desc);
