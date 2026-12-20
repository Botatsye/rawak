-- =====================================================================
-- رَواق — الملف 013: المرحلة الثالثة + إصلاح العدّادات والبحث والإشراف
-- حظر/كتم، بلاغات قابلة للإدارة، أدوار وإيقاف، سجل إشراف،
-- تطبيع عربي وفهارس trigram، اقتراحات، وعرض توافق لجدول blocks.
-- آمن لإعادة التشغيل قدر الإمكان.
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

-- ======================= 1) أعمدة الحسابات والإشراف ====================
alter table public.profiles
  add column if not exists role text not null default 'user',
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspended_until timestamptz,
  add column if not exists suspend_reason text;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('user', 'moderator', 'admin'));

-- الأسماء الأحادية والأطول تُقبل في القاعدة (لحسابات الإدارة)، بينما يفرض
-- التسجيل العام 3..24 في التطبيق ومشغّل إنشاء الحساب.
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles
  add constraint profiles_username_format check (username ~ '^[a-z0-9_]{1,30}$');

alter table public.posts add column if not exists is_hidden boolean not null default false;
update public.posts set is_hidden = hidden where is_hidden is distinct from hidden;

alter table public.stories add column if not exists is_hidden boolean not null default false;

create table if not exists public.moderation_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles (id) on delete cascade,
  action text not null,
  target_type text not null,
  target_id uuid,
  reason text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists moderation_logs_created_idx on public.moderation_logs (created_at desc);
alter table public.moderation_logs enable row level security;
revoke all on public.moderation_logs from anon, authenticated;
grant select on public.moderation_logs to authenticated;
-- سياسة القراءة تُنشأ بعد تعريف is_staff في القسم 4.

-- ======================= 2) الحظر والكتم ==============================
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);
create table if not exists public.user_mutes (
  muter_id uuid not null references public.profiles (id) on delete cascade,
  muted_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  constraint user_mutes_not_self check (muter_id <> muted_id)
);

do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'blocks' and c.relkind = 'r'
  ) then
    insert into public.user_blocks (blocker_id, blocked_id, created_at)
    select blocker_id, blocked_id, created_at from public.blocks
    on conflict do nothing;
    drop table public.blocks cascade;
  end if;
end
$$;

drop view if exists public.blocks;
create view public.blocks with (security_invoker = true) as
  select blocker_id, blocked_id, created_at from public.user_blocks;

create or replace function public.blocks_view_insert()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.blocker_id is distinct from (select auth.uid()) then
    raise exception 'لا يمكن الحظر نيابة عن حساب آخر' using errcode = '42501';
  end if;
  insert into public.user_blocks (blocker_id, blocked_id, created_at)
  values (new.blocker_id, new.blocked_id, coalesce(new.created_at, now()))
  on conflict do nothing;
  return new;
end;
$$;
create or replace function public.blocks_view_delete()
returns trigger language plpgsql set search_path = public as $$
begin
  delete from public.user_blocks
   where blocker_id = old.blocker_id and blocked_id = old.blocked_id
     and blocker_id = (select auth.uid());
  return old;
end;
$$;
drop trigger if exists blocks_view_instead_insert on public.blocks;
create trigger blocks_view_instead_insert instead of insert on public.blocks
  for each row execute function public.blocks_view_insert();
drop trigger if exists blocks_view_instead_delete on public.blocks;
create trigger blocks_view_instead_delete instead of delete on public.blocks
  for each row execute function public.blocks_view_delete();

grant select, insert, delete on public.blocks to authenticated;
revoke all on public.blocks from anon;

create or replace function public.is_user_suspended(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_suspended and (p.suspended_until is null or p.suspended_until > now()) from public.profiles p where p.id = p_user), false);
$$;

revoke all on function public.is_user_suspended(uuid) from public;
grant execute on function public.is_user_suspended(uuid) to anon, authenticated;

alter table public.user_blocks enable row level security;
alter table public.user_mutes enable row level security;

drop policy if exists user_blocks_select_own on public.user_blocks;
create policy user_blocks_select_own on public.user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists user_blocks_insert_own on public.user_blocks;
create policy user_blocks_insert_own on public.user_blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid())));
drop policy if exists user_blocks_delete_own on public.user_blocks;
create policy user_blocks_delete_own on public.user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

drop policy if exists user_mutes_select_own on public.user_mutes;
create policy user_mutes_select_own on public.user_mutes
  for select to authenticated using (muter_id = (select auth.uid()));
drop policy if exists user_mutes_insert_own on public.user_mutes;
create policy user_mutes_insert_own on public.user_mutes
  for insert to authenticated with check (muter_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid())));
drop policy if exists user_mutes_delete_own on public.user_mutes;
create policy user_mutes_delete_own on public.user_mutes
  for delete to authenticated using (muter_id = (select auth.uid()));

grant select, insert, delete on public.user_blocks, public.user_mutes to authenticated;
revoke all on public.user_blocks, public.user_mutes from anon;

-- ======================= 3) البلاغات ===================================
alter table public.reports add column if not exists story_id uuid references public.stories (id) on delete cascade;
alter table public.reports add column if not exists status text not null default 'open';
alter table public.reports add column if not exists resolved_by uuid references public.profiles (id) on delete set null;
alter table public.reports add column if not exists resolved_at timestamptz;

update public.reports set status = 'open' where status is null;

alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports
  add constraint reports_status_check check (status in ('open', 'resolved', 'dismissed'));
alter table public.reports drop constraint if exists reports_target_present;
alter table public.reports
  add constraint reports_target_present check (
    ((post_id is not null)::int + (reported_user_id is not null)::int + (story_id is not null)::int) = 1
  );

drop index if exists public.reports_unique_post_per_user;
drop index if exists public.reports_unique_user_per_user;
create unique index if not exists reports_unique_open_post on public.reports (reporter_id, post_id) where post_id is not null and status = 'open';
create unique index if not exists reports_unique_open_user on public.reports (reporter_id, reported_user_id) where reported_user_id is not null and status = 'open';
create unique index if not exists reports_unique_open_story on public.reports (reporter_id, story_id) where story_id is not null and status = 'open';

-- ======================= 4) الدوال المساعدة ============================
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role in ('moderator', 'admin') and not public.is_user_suspended((select auth.uid()))
  );
$$;
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and not public.is_user_suspended((select auth.uid()))
  );
$$;
create or replace function public.is_user_suspended(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.is_suspended and (p.suspended_until is null or p.suspended_until > now())
    from public.profiles p where p.id = p_user
  ), false);
$$;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select ((select auth.uid()) is null or a = (select auth.uid()) or b = (select auth.uid()))
    and exists (
      select 1 from public.user_blocks
      where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
    );
$$;

create or replace function public.is_muted_between(muter uuid, muted uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_mutes where muter_id = muter and muted_id = muted);
$$;

create or replace function public.is_post_visible(p_post_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post_id
      and (p.hidden = false or p.author_id = (select auth.uid()))
      and not public.is_blocked_between(p.author_id, (select auth.uid()))
      and not public.is_muted_between((select auth.uid()), p.author_id)
      and (p.author_id = (select auth.uid()) or not public.is_user_suspended(p.author_id))
  );
$$;

create or replace function public.can_message(p_sender uuid, p_recipient uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_sender is not null and p_recipient is not null and p_sender <> p_recipient
    and (p_sender = (select auth.uid()) or p_recipient = (select auth.uid()))
    and not public.is_user_suspended(p_sender)
    and not public.is_user_suspended(p_recipient)
    and not public.is_blocked_between(p_sender, p_recipient)
    and (
      (select dm_privacy from public.profiles where id = p_recipient) = 'everyone'
      or (
        (select dm_privacy from public.profiles where id = p_recipient) = 'following_only'
        and exists (select 1 from public.follows where follower_id = p_recipient and following_id = p_sender)
      )
    );
$$;

create or replace function public.is_follow_allowed(p_other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (select auth.uid()) is not null
    and (select auth.uid()) <> p_other
    and not public.is_user_suspended((select auth.uid()))
    and not public.is_user_suspended(p_other)
    and not public.is_blocked_between((select auth.uid()), p_other);
$$;

create or replace function public.blocked_profile_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select blocked_id from public.user_blocks where blocker_id = (select auth.uid())
  union
  select blocker_id from public.user_blocks where blocked_id = (select auth.uid());
$$;
create or replace function public.muted_profile_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select muted_id from public.user_mutes where muter_id = (select auth.uid());
$$;

-- ======================= 5) حراس الأعمدة والصلاحيات ====================
create or replace function public.guard_profile_protected_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then return new; end if;
  if new.id is distinct from old.id
     or new.username is distinct from old.username
     or new.is_verified is distinct from old.is_verified
     or new.role is distinct from old.role
     or new.is_suspended is distinct from old.is_suspended
     or new.suspended_until is distinct from old.suspended_until
     or new.suspend_reason is distinct from old.suspend_reason
     or new.follower_count is distinct from old.follower_count
     or new.following_count is distinct from old.following_count
     or new.post_count is distinct from old.post_count
     or new.created_at is distinct from old.created_at then
    raise exception 'لا يمكن تعديل الحقول المحمية في الملف الشخصي' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.guard_post_protected_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then return new; end if;
  if new.hidden is distinct from old.hidden
     or new.is_hidden is distinct from old.is_hidden
     or new.hidden_at is distinct from old.hidden_at
     or new.hidden_reason is distinct from old.hidden_reason
     or new.like_count is distinct from old.like_count
     or new.reply_count is distinct from old.reply_count
     or new.repost_count is distinct from old.repost_count
     or new.author_id is distinct from old.author_id
     or new.parent_id is distinct from old.parent_id
     or new.repost_of_id is distinct from old.repost_of_id
     or new.created_at is distinct from old.created_at
     or new.hashtags is distinct from old.hashtags then
    raise exception 'لا يمكن تعديل الحقول المحمية في التدوينة' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.sync_post_hidden_columns()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.hidden is distinct from old.hidden then new.is_hidden := new.hidden;
  elsif new.is_hidden is distinct from old.is_hidden then new.hidden := new.is_hidden;
  end if;
  return new;
end;
$$;
drop trigger if exists posts_sync_hidden_columns on public.posts;
create trigger posts_sync_hidden_columns
  before update on public.posts
  for each row execute function public.sync_post_hidden_columns();

revoke insert, update on public.profiles from anon, authenticated;
grant update (full_name, bio, avatar_path, cover_path, dm_privacy, pinned_post_id) on public.profiles to authenticated;

revoke insert, update on public.posts from anon, authenticated;
grant insert (author_id, parent_id, repost_of_id, quoted_post_id, thread_root_id, thread_position, body, media_paths)
  on public.posts to authenticated;
grant update (body, media_paths, edited_at) on public.posts to authenticated;

revoke insert, update on public.stories from anon, authenticated;
grant insert (user_id, media_url, caption) on public.stories to authenticated;

revoke insert, update on public.reports from anon, authenticated;
grant insert (reporter_id, post_id, reported_user_id, story_id, category, notes) on public.reports to authenticated;
revoke update, delete on public.reports from anon, authenticated;
revoke update, delete on public.moderation_logs from anon, authenticated;

-- ======================= 6) العدّادات الذرّية ===========================
create or replace function public.sync_like_counter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = greatest(0, like_count + 1) where id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.posts set like_count = greatest(0, like_count - 1) where id = old.post_id;
  end if;
  return null;
end;
$$;

create or replace function public.sync_follow_counter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set following_count = greatest(0, following_count + 1) where id = new.follower_id;
    update public.profiles set follower_count = greatest(0, follower_count + 1) where id = new.following_id;
  elsif tg_op = 'DELETE' then
    update public.profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id;
    update public.profiles set follower_count = greatest(0, follower_count - 1) where id = old.following_id;
  end if;
  return null;
end;
$$;

create or replace function public.sync_reply_counter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.parent_id is not null and not new.hidden then
      update public.posts set reply_count = greatest(0, reply_count + 1) where id = new.parent_id;
    end if;
  elsif tg_op = 'DELETE' then
    if old.parent_id is not null and not old.hidden then
      update public.posts set reply_count = greatest(0, reply_count - 1) where id = old.parent_id;
    end if;
  elsif tg_op = 'UPDATE' then
    if old.parent_id is not null and (old.hidden or old.parent_id is distinct from new.parent_id) and not old.hidden then
      update public.posts set reply_count = greatest(0, reply_count - 1) where id = old.parent_id;
    end if;
    if new.parent_id is not null and (new.hidden is distinct from old.hidden or new.parent_id is distinct from old.parent_id) and not new.hidden then
      update public.posts set reply_count = greatest(0, reply_count + 1) where id = new.parent_id;
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.sync_repost_counter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.repost_of_id is not null and not new.hidden then
      update public.posts set repost_count = greatest(0, repost_count + 1) where id = new.repost_of_id;
    end if;
  elsif tg_op = 'DELETE' then
    if old.repost_of_id is not null and not old.hidden then
      update public.posts set repost_count = greatest(0, repost_count - 1) where id = old.repost_of_id;
    end if;
  elsif tg_op = 'UPDATE' then
    if old.repost_of_id is not null and old.repost_of_id is distinct from new.repost_of_id and not old.hidden then
      update public.posts set repost_count = greatest(0, repost_count - 1) where id = old.repost_of_id;
    end if;
    if new.repost_of_id is not null
       and (new.repost_of_id is distinct from old.repost_of_id or new.hidden is distinct from old.hidden)
       and not new.hidden then
      update public.posts set repost_count = greatest(0, repost_count + 1) where id = new.repost_of_id;
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.sync_post_counter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.parent_id is null and new.repost_of_id is null and not new.hidden then
      update public.profiles set post_count = greatest(0, post_count + 1) where id = new.author_id;
    end if;
  elsif tg_op = 'DELETE' then
    if old.parent_id is null and old.repost_of_id is null and not old.hidden then
      update public.profiles set post_count = greatest(0, post_count - 1) where id = old.author_id;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.parent_id is null and new.repost_of_id is null and new.hidden is distinct from old.hidden then
      if new.hidden then
        update public.profiles set post_count = greatest(0, post_count - 1) where id = new.author_id;
      else
        update public.profiles set post_count = greatest(0, post_count + 1) where id = new.author_id;
      end if;
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists posts_sync_reply_counter on public.posts;
create trigger posts_sync_reply_counter
  after insert or delete or update of parent_id, hidden on public.posts
  for each row execute function public.sync_reply_counter();
drop trigger if exists posts_sync_repost_counter on public.posts;
create trigger posts_sync_repost_counter
  after insert or delete or update of repost_of_id, hidden on public.posts
  for each row execute function public.sync_repost_counter();
drop trigger if exists posts_sync_post_counter on public.posts;
create trigger posts_sync_post_counter
  after insert or delete or update of hidden on public.posts
  for each row execute function public.sync_post_counter();

revoke execute on function public.sync_like_counter() from public, anon, authenticated;
revoke execute on function public.sync_repost_counter() from public, anon, authenticated;
revoke execute on function public.sync_reply_counter() from public, anon, authenticated;
revoke execute on function public.sync_follow_counter() from public, anon, authenticated;
revoke execute on function public.sync_post_counter() from public, anon, authenticated;

create or replace function public.reconcile_all_counters()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_posts integer; v_profiles integer;
begin
  if (select auth.uid()) is not null and not public.is_staff() then
    raise exception 'هذه الدالة الإدارية تتطلب صلاحية الإشراف' using errcode = '42501';
  end if;

  update public.posts p set like_count = c.n
  from (select p2.id, count(l.post_id)::int n from public.posts p2 left join public.likes l on l.post_id = p2.id group by p2.id) c
  where p.id = c.id and p.like_count is distinct from c.n;
  get diagnostics v_posts = row_count;

  update public.posts p set reply_count = c.n
  from (select p2.id, count(r.id)::int n from public.posts p2 left join public.posts r on r.parent_id = p2.id and r.hidden = false group by p2.id) c
  where p.id = c.id and p.reply_count is distinct from c.n;

  update public.posts p set repost_count = c.n
  from (select p2.id, count(r.id)::int n from public.posts p2 left join public.posts r on r.repost_of_id = p2.id and r.hidden = false group by p2.id) c
  where p.id = c.id and p.repost_count is distinct from c.n;

  update public.profiles pr set follower_count = c.n
  from (select pr2.id, count(f.follower_id)::int n from public.profiles pr2 left join public.follows f on f.following_id = pr2.id group by pr2.id) c
  where pr.id = c.id and pr.follower_count is distinct from c.n;
  get diagnostics v_profiles = row_count;

  update public.profiles pr set following_count = c.n
  from (select pr2.id, count(f.following_id)::int n from public.profiles pr2 left join public.follows f on f.follower_id = pr2.id group by pr2.id) c
  where pr.id = c.id and pr.following_count is distinct from c.n;

  update public.profiles pr set post_count = c.n
  from (select pr2.id, count(p.id)::int n from public.profiles pr2 left join public.posts p on p.author_id = pr2.id and p.parent_id is null and p.repost_of_id is null and p.hidden = false group by pr2.id) c
  where pr.id = c.id and pr.post_count is distinct from c.n;

  return jsonb_build_object('ok', true, 'posts_touched', v_posts, 'profiles_touched', v_profiles);
end;
$$;
revoke execute on function public.reconcile_all_counters() from public, anon;
grant execute on function public.reconcile_all_counters() to authenticated;

-- ======================= 7) الحظر: قطع العلاقات والإشعارات =============
create or replace function public.sever_follows_on_block()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and following_id = new.blocked_id)
      or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.notifications
   where (user_id = new.blocker_id and actor_id = new.blocked_id)
      or (user_id = new.blocked_id and actor_id = new.blocker_id);
  return null;
end;
$$;
drop trigger if exists user_blocks_sever on public.user_blocks;
create trigger user_blocks_sever
  after insert on public.user_blocks
  for each row execute function public.sever_follows_on_block();

create or replace function public.push_notification(
  p_user uuid, p_actor uuid, p_type public.notification_type_enum, p_post uuid, p_snippet text
) returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_actor is null or p_user = p_actor then return; end if;
  if public.is_blocked_between(p_user, p_actor) then return; end if;
  if exists (select 1 from public.user_mutes where muter_id = p_user and muted_id = p_actor) then return; end if;
  insert into public.notifications (user_id, actor_id, type, post_id, snippet)
  values (p_user, p_actor, p_type, p_post, left(coalesce(p_snippet, ''), 300));
end;
$$;
revoke execute on function public.push_notification(uuid, uuid, public.notification_type_enum, uuid, text) from public, anon, authenticated;

-- ======================= 8) تطبيع البحث والفهارس =======================
create or replace function public.normalize_arabic(input text)
returns text language sql immutable as $$
  select btrim(
    translate(
      lower(public.strip_invisible(public.strip_diacritics(coalesce(input, '')))),
      'أإآٱةىؤئ',
      'ااااهيوي'
    )
  );
$$;

create or replace function public.normalize_arabic_array(tags text[])
returns text[] language sql immutable as $$
  select coalesce(array_agg(public.normalize_arabic(t) order by ord), '{}'::text[])
  from unnest(coalesce(tags, '{}'::text[])) with ordinality as x(t, ord);
$$;

create or replace function public.normalize_hashtags_text(tags text[])
returns text language sql immutable as $$
  select public.normalize_arabic(array_to_string(coalesce(tags, '{}'::text[]), ' '));
$$;

create index if not exists posts_body_arabic_trgm_idx on public.posts using gin (public.normalize_arabic(body) extensions.gin_trgm_ops);
create index if not exists profiles_full_name_arabic_trgm_idx on public.profiles using gin (public.normalize_arabic(full_name) extensions.gin_trgm_ops);
create index if not exists profiles_username_arabic_trgm_idx on public.profiles using gin (public.normalize_arabic(username) extensions.gin_trgm_ops);
create index if not exists posts_hashtags_norm_trgm_idx on public.posts using gin (public.normalize_hashtags_text(hashtags) extensions.gin_trgm_ops);
create index if not exists posts_hashtags_norm_gin_idx on public.posts using gin (public.normalize_arabic_array(hashtags));
create index if not exists user_mutes_muter_idx on public.user_mutes (muter_id, muted_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
create index if not exists stories_active_visible_idx on public.stories (expires_at desc) where is_hidden = false;

-- ======================= 9) دوال القراءة والبحث ========================
create or replace function public.search_posts(p_query text, p_limit integer default 30)
returns setof public.posts language sql stable security definer set search_path = public as $$
  with q as (select public.normalize_arabic(coalesce(p_query, '')) as n)
  select p.* from public.posts p, q
  where q.n <> '' and (p.hidden = false or p.author_id = (select auth.uid()))
    and public.is_post_visible(p.id)
    and (
      public.normalize_arabic(p.body) like '%' || q.n || '%'
      or public.normalize_hashtags_text(p.hashtags) like '%' || q.n || '%'
    )
  order by p.created_at desc, p.id desc
  limit greatest(1, least(coalesce(p_limit, 30), 60));
$$;

create or replace function public.search_profiles(p_query text, p_limit integer default 20)
returns setof public.profiles language sql stable security definer set search_path = public as $$
  with q as (select public.normalize_arabic(coalesce(p_query, '')) as n)
  select p.* from public.profiles p, q
  where q.n <> ''
    and p.id is distinct from (select auth.uid())
    and not public.is_user_suspended(p.id)
    and not public.is_blocked_between(p.id, (select auth.uid()))
    and not exists (select 1 from public.user_mutes m where m.muter_id = (select auth.uid()) and m.muted_id = p.id)
    and (
      public.normalize_arabic(p.username) like '%' || q.n || '%'
      or public.normalize_arabic(p.full_name) like '%' || q.n || '%'
    )
  order by
    case when public.normalize_arabic(p.username) = q.n then 0
         when public.normalize_arabic(p.username) like q.n || '%' then 1
         when public.normalize_arabic(p.full_name) like q.n || '%' then 2 else 3 end,
    p.follower_count desc, p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

create or replace function public.search_hashtags(p_query text, p_limit integer default 20)
returns table(tag text, posts_count bigint) language sql stable security definer set search_path = public as $$
  with q as (select public.normalize_arabic(replace(coalesce(p_query, ''), '#', '')) as n),
  ranked as (
    select lower(t.tag) as tag, public.normalize_arabic(t.tag) as ntag, p.id
    from public.posts p
    cross join lateral unnest(p.hashtags) as t(tag)
    where p.hidden = false and p.parent_id is null and public.is_post_visible(p.id)
  )
  select min(r.tag) as tag, count(distinct r.id) as posts_count
  from ranked r, q
  where q.n <> '' and r.ntag like '%' || q.n || '%'
  group by r.ntag
  order by posts_count desc, min(r.tag) asc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

create or replace function public.get_trending_hashtags(p_window_days integer default 7, p_limit integer default 12)
returns table(tag text, posts_count bigint) language sql stable security definer set search_path = public as $$
  select lower(t.tag) as tag,
         round(sum(1 + case when p.created_at > now() - interval '24 hours' then 1.5 else 0 end))::bigint as posts_count
  from public.posts p
  cross join lateral unnest(p.hashtags) as t(tag)
  where p.hidden = false and p.parent_id is null
    and p.created_at > now() - make_interval(days => greatest(1, coalesce(p_window_days, 7)))
    and public.is_post_visible(p.id)
  group by lower(t.tag)
  order by posts_count desc, tag asc
  limit greatest(1, least(coalesce(p_limit, 12), 50));
$$;

create or replace function public.get_hashtag_posts(
  p_tag text, p_limit integer default 20, p_cursor_created timestamptz default null, p_cursor_id uuid default null
) returns setof public.posts language sql stable security definer set search_path = public as $$
  select p.* from public.posts p
  where public.normalize_arabic_array(p.hashtags) @> array[public.normalize_arabic(replace(coalesce(p_tag, ''), '#', ''))]
    and p.parent_id is null and p.hidden = false and public.is_post_visible(p.id)
    and (p_cursor_id is null or (p.created_at, p.id) < (p_cursor_created, p_cursor_id))
  order by p.created_at desc, p.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

create or replace function public.get_for_you_feed(
  p_limit integer default 20, p_cursor_score double precision default null,
  p_cursor_created timestamptz default null, p_cursor_id uuid default null
) returns table (
  id uuid, author_id uuid, parent_id uuid, repost_of_id uuid, body text, media_paths text[], hashtags text[],
  hidden boolean, hidden_at timestamptz, hidden_reason public.hidden_reason_enum,
  like_count integer, reply_count integer, repost_count integer, created_at timestamptz, score double precision
) language sql stable security definer set search_path = public as $$
  with scored as (
    select p.*, public.compute_post_score(p.like_count, p.reply_count, p.repost_count, p.created_at) as score
    from public.posts p
    where p.parent_id is null and p.hidden = false and public.is_post_visible(p.id)
  ), filtered as (
    select * from scored s
    where p_cursor_id is null or (s.score, s.created_at, s.id) < (p_cursor_score, p_cursor_created, p_cursor_id)
  )
  select f.id, f.author_id, f.parent_id, f.repost_of_id, f.body, f.media_paths, f.hashtags,
    f.hidden, f.hidden_at, f.hidden_reason, f.like_count, f.reply_count, f.repost_count, f.created_at, f.score
  from filtered f
  order by f.score desc, f.created_at desc, f.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

create or replace function public.get_suggested_feed(
  p_limit integer default 20, p_cursor_score double precision default null,
  p_cursor_created timestamptz default null, p_cursor_id uuid default null
) returns table (
  id uuid, author_id uuid, parent_id uuid, repost_of_id uuid, body text, media_paths text[], hashtags text[],
  hidden boolean, hidden_at timestamptz, hidden_reason public.hidden_reason_enum,
  like_count integer, reply_count integer, repost_count integer, created_at timestamptz, score double precision
) language sql stable security definer set search_path = public as $$
  with affinity as (
    select f2.following_id as author_id, count(distinct f1.following_id) as mutual
    from public.follows f1
    join public.follows f2 on f2.follower_id = f1.following_id
    where f1.follower_id = (select auth.uid())
    group by f2.following_id
  ), scored as (
    select p.*,
      (public.compute_post_score(p.like_count, p.reply_count, p.repost_count, p.created_at)
       * (1 + 0.2 * least(3, coalesce(a.mutual, 0))) + least(3, coalesce(a.mutual, 0)) * 0.15) as score
    from public.posts p
    left join affinity a on a.author_id = p.author_id
    where p.parent_id is null and p.hidden = false and public.is_post_visible(p.id)
      and not exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = p.author_id)
  ), filtered as (
    select * from scored s
    where p_cursor_id is null or (s.score, s.created_at, s.id) < (p_cursor_score, p_cursor_created, p_cursor_id)
  )
  select f.id, f.author_id, f.parent_id, f.repost_of_id, f.body, f.media_paths, f.hashtags,
    f.hidden, f.hidden_at, f.hidden_reason, f.like_count, f.reply_count, f.repost_count, f.created_at, f.score
  from filtered f order by f.score desc, f.created_at desc, f.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

drop function if exists public.get_suggested_accounts(integer);
create function public.get_suggested_accounts(p_limit integer default 5)
returns setof public.profiles language sql stable security definer set search_path = public as $$
  select p.*
  from public.profiles p
  left join lateral (
    select count(distinct f1.following_id) as mutual
    from public.follows f1
    join public.follows f2 on f2.follower_id = f1.following_id
    where f1.follower_id = (select auth.uid()) and f2.following_id = p.id
  ) m on true
  where p.id is distinct from (select auth.uid())
    and not public.is_user_suspended(p.id)
    and not public.is_blocked_between(p.id, (select auth.uid()))
    and not exists (select 1 from public.user_mutes um where um.muter_id = (select auth.uid()) and um.muted_id = p.id)
    and not exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.following_id = p.id)
  order by m.mutual desc, p.follower_count desc, p.post_count desc, p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

create or replace function public.get_conversation_list()
returns table (
  id uuid, other_id uuid, other_username text, other_full_name text, other_avatar_path text,
  other_dm_privacy public.dm_privacy_enum, last_message text, last_message_at timestamptz, unread_count integer
) language sql stable security definer set search_path = public as $$
  select c.id,
    case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end,
    op.username, op.full_name, op.avatar_path, op.dm_privacy,
    coalesce((select m.body from public.messages m where m.conversation_id = c.id order by m.created_at desc limit 1), ''),
    coalesce(c.last_message_at, c.created_at),
    (select count(*)::int from public.messages m where m.conversation_id = c.id and m.sender_id <> (select auth.uid()) and m.read_at is null)
  from public.conversations c
  join public.profiles op on op.id = case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
  where (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    and not public.is_blocked_between(c.user_a, c.user_b)
  order by coalesce(c.last_message_at, c.created_at) desc;
$$;

create or replace function public.get_unread_notification_count()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.notifications n
  where n.user_id = (select auth.uid()) and n.is_read = false
    and not public.is_blocked_between(n.actor_id, (select auth.uid()))
    and not public.is_muted_between((select auth.uid()), n.actor_id);
$$;

create or replace function public.get_unread_dm_count()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    and not public.is_blocked_between(c.user_a, c.user_b)
    and m.sender_id <> (select auth.uid()) and m.read_at is null;
$$;

-- ======================= 10) سياسات RLS المحدّثة ========================
drop policy if exists posts_select_visible on public.posts;
create policy posts_select_visible on public.posts for select to anon, authenticated
  using (
    (hidden = false or author_id = (select auth.uid()) or public.is_staff())
    and (author_id = (select auth.uid()) or (not public.is_blocked_between(author_id, (select auth.uid())) and not public.is_muted_between((select auth.uid()), author_id) and not public.is_user_suspended(author_id)))
  );
drop policy if exists posts_insert_own on public.posts;
create policy posts_insert_own on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid()))
    and (parent_id is null or public.is_post_visible(parent_id))
    and (repost_of_id is null or public.is_post_visible(repost_of_id))
    and (quoted_post_id is null or public.is_post_visible(quoted_post_id))
  );

drop policy if exists likes_insert_own on public.likes;
create policy likes_insert_own on public.likes for insert to authenticated
  with check (user_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid())) and public.is_post_visible(post_id));
drop policy if exists bookmarks_insert_own on public.bookmarks;
create policy bookmarks_insert_own on public.bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid())));
drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and public.is_follow_allowed(following_id));

drop policy if exists reports_select_own on public.reports;
create policy reports_select_own on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_staff());
drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid()))
    and (
      (post_id is not null and status = 'open' and public.is_post_visible(post_id))
      or (story_id is not null and status = 'open' and exists (select 1 from public.stories s where s.id = story_id and s.expires_at > now() and s.is_hidden = false))
      or (reported_user_id is not null and reported_user_id <> (select auth.uid()) and status = 'open')
    )
  );

drop policy if exists conversations_insert_participant on public.conversations;
create policy conversations_insert_participant on public.conversations for insert to authenticated
  with check (
    (user_a = (select auth.uid()) or user_b = (select auth.uid()))
    and not public.is_user_suspended((select auth.uid()))
    and public.can_message((select auth.uid()), case when user_a = (select auth.uid()) then user_b else user_a end)
  );
drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
        and not public.is_blocked_between(c.user_a, c.user_b)
    )
  );
drop policy if exists messages_insert_participant on public.messages;
create policy messages_insert_participant on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid()))
    and exists (select 1 from public.conversations c where c.id = messages.conversation_id and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid())))
    and public.can_message(sender_id, (select case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end from public.conversations c where c.id = messages.conversation_id))
  );

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and not public.is_blocked_between(actor_id, (select auth.uid())) and not public.is_muted_between((select auth.uid()), actor_id));

drop policy if exists stories_select_active on public.stories;
create policy stories_select_active on public.stories for select to anon, authenticated
  using (
    expires_at > now() and is_hidden = false
    and (user_id = (select auth.uid()) or public.is_staff() or (not public.is_blocked_between(user_id, (select auth.uid())) and not public.is_muted_between((select auth.uid()), user_id) and not public.is_user_suspended(user_id)))
  );
drop policy if exists stories_insert_own on public.stories;
create policy stories_insert_own on public.stories for insert to authenticated
  with check ((select auth.uid()) = user_id and not public.is_user_suspended((select auth.uid())));

drop policy if exists poll_votes_insert_own on public.poll_votes;
create policy poll_votes_insert_own on public.poll_votes for insert to authenticated
  with check (
    user_id = (select auth.uid()) and not public.is_user_suspended((select auth.uid()))
    and exists (select 1 from public.polls pl join public.posts p on p.id = pl.post_id where pl.id = poll_votes.poll_id and pl.expires_at > now() and (p.hidden = false or p.author_id = (select auth.uid())))
  );

-- ======================= 11) دوال الإشراف ===============================
create or replace function public.admin_overview()
returns table(users bigint, posts bigint, open_reports bigint, suspended bigint, active_stories bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'يتطلب صلاحية الإشراف' using errcode = '42501'; end if;
  return query select
    (select count(*) from public.profiles),
    (select count(*) from public.posts where hidden = false),
    (select count(*) from public.reports where status = 'open'),
    (select count(*) from public.profiles where public.is_user_suspended(id)),
    (select count(*) from public.stories where expires_at > now() and is_hidden = false);
end;
$$;

create or replace function public.admin_log(p_actor uuid, p_action text, p_target_type text, p_target_id uuid, p_reason text, p_meta jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.moderation_logs (actor_id, action, target_type, target_id, reason, metadata)
  values (p_actor, p_action, p_target_type, p_target_id, coalesce(p_reason, ''), coalesce(p_meta, '{}'::jsonb));
$$;

create or replace function public.admin_set_suspension(p_user uuid, p_until timestamptz, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_actor uuid := (select auth.uid()); v_role text; v_admin boolean := public.is_admin();
begin
  if not public.is_staff() then raise exception 'يتطلب صلاحية الإشراف' using errcode = '42501'; end if;
  if p_user = v_actor then raise exception 'لا يمكن إيقاف حسابك' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'سبب الإيقاف مطلوب' using errcode = '22023'; end if;
  select role into v_role from public.profiles where id = p_user;
  if v_role is null then raise exception 'الحساب غير موجود' using errcode = 'P0002'; end if;
  if v_role = 'admin' or (v_role = 'moderator' and not v_admin) then
    raise exception 'لا تملك صلاحية إيقاف هذا الحساب' using errcode = '42501';
  end if;
  update public.profiles set is_suspended = true, suspended_until = p_until, suspend_reason = left(btrim(p_reason), 500) where id = p_user;
  perform public.admin_log(v_actor, 'suspend_user', 'user', p_user, p_reason, jsonb_build_object('until', p_until));
end;
$$;

create or replace function public.admin_clear_suspension(p_user uuid, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_actor uuid := (select auth.uid()); v_role text;
begin
  if not public.is_staff() then raise exception 'يتطلب صلاحية الإشراف' using errcode = '42501'; end if;
  select role into v_role from public.profiles where id = p_user;
  if v_role is null then raise exception 'الحساب غير موجود' using errcode = 'P0002'; end if;
  if v_role = 'admin' or (v_role = 'moderator' and not public.is_admin()) then raise exception 'لا تملك صلاحية رفع الإيقاف' using errcode = '42501'; end if;
  update public.profiles set is_suspended = false, suspended_until = null, suspend_reason = null where id = p_user;
  perform public.admin_log(v_actor, 'unsuspend_user', 'user', p_user, coalesce(p_reason, ''), '{}'::jsonb);
end;
$$;

create or replace function public.admin_set_role(p_user uuid, p_role text, p_reason text default '')
returns void language plpgsql security definer set search_path = public as $$
declare v_actor uuid := (select auth.uid()); v_old text;
begin
  if not public.is_admin() then raise exception 'تغيير الأدوار متاح للمدير فقط' using errcode = '42501'; end if;
  if p_role not in ('user', 'moderator', 'admin') then raise exception 'الدور غير صالح' using errcode = '22023'; end if;
  select role into v_old from public.profiles where id = p_user;
  if v_old is null then raise exception 'الحساب غير موجود' using errcode = 'P0002'; end if;
  if v_old = 'admin' and p_role <> 'admin' and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'لا يمكن سحب صلاحية آخر مدير' using errcode = '22023';
  end if;
  update public.profiles set role = p_role where id = p_user;
  perform public.admin_log(v_actor, 'set_role', 'user', p_user, coalesce(p_reason, ''), jsonb_build_object('from', v_old, 'to', p_role));
end;
$$;

create or replace function public.admin_moderate_report(
  p_report_id uuid, p_action text, p_reason text, p_until timestamptz default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_actor uuid := (select auth.uid()); r public.reports%rowtype; v_author uuid;
begin
  if not public.is_staff() then raise exception 'يتطلب صلاحية الإشراف' using errcode = '42501'; end if;
  if p_action not in ('dismiss', 'resolve', 'hide', 'delete', 'suspend_user') then raise exception 'الإجراء غير صالح' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'سبب الإجراء مطلوب' using errcode = '22023'; end if;
  select * into r from public.reports where id = p_report_id for update;
  if not found then raise exception 'البلاغ غير موجود' using errcode = 'P0002'; end if;

  perform public.admin_log(v_actor, 'report_' || p_action, case when r.post_id is not null then 'post' when r.story_id is not null then 'story' else 'user' end,
    coalesce(r.post_id, r.story_id, r.reported_user_id), p_reason, jsonb_build_object('report_id', r.id, 'category', r.category));

  if p_action = 'dismiss' then
    update public.reports set status = 'dismissed', resolved_by = v_actor, resolved_at = now() where id = r.id;
  elsif p_action = 'resolve' then
    update public.reports set status = 'resolved', resolved_by = v_actor, resolved_at = now() where id = r.id;
  elsif p_action = 'hide' then
    if r.post_id is not null then update public.posts set hidden = true, is_hidden = true, hidden_at = now(), hidden_reason = 'moderation' where id = r.post_id; end if;
    if r.story_id is not null then update public.stories set is_hidden = true where id = r.story_id; end if;
    update public.reports set status = 'resolved', resolved_by = v_actor, resolved_at = now() where id = r.id;
  elsif p_action = 'delete' then
    if r.post_id is not null then delete from public.posts where id = r.post_id; end if;
    if r.story_id is not null then delete from public.stories where id = r.story_id; end if;
    update public.reports set status = 'resolved', resolved_by = v_actor, resolved_at = now() where id = r.id;
  elsif p_action = 'suspend_user' then
    if r.reported_user_id is not null then v_author := r.reported_user_id;
    elsif r.post_id is not null then select author_id into v_author from public.posts where id = r.post_id;
    else select user_id into v_author from public.stories where id = r.story_id; end if;
    if v_author is null then raise exception 'تعذّر تحديد صاحب المحتوى' using errcode = 'P0002'; end if;
    perform public.admin_set_suspension(v_author, p_until, p_reason);
    update public.reports set status = 'resolved', resolved_by = v_actor, resolved_at = now() where id = r.id;
  end if;
end;
$$;

create or replace function public.auto_hide_on_reports()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.post_id is not null and (
    select count(distinct r.reporter_id) from public.reports r join public.profiles p on p.id = r.reporter_id
    where r.post_id = new.post_id and r.status = 'open' and p.created_at < now() - interval '24 hours'
  ) >= 3 then
    update public.posts set hidden = true, is_hidden = true, hidden_at = now(), hidden_reason = 'reports'
    where id = new.post_id and hidden = false;
  end if;
  return null;
end;
$$;

revoke execute on function public.is_staff() from public;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_user_suspended(uuid) from public, anon;
revoke execute on function public.is_muted_between(uuid, uuid) from public, anon;
revoke execute on function public.admin_log(uuid, text, text, uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_set_suspension(uuid, timestamptz, text) from public, anon;
revoke execute on function public.admin_clear_suspension(uuid, text) from public, anon;
revoke execute on function public.admin_set_role(uuid, text, text) from public, anon;
revoke execute on function public.admin_moderate_report(uuid, text, text, timestamptz) from public, anon;

grant execute on function public.is_staff() to anon, authenticated;
drop policy if exists moderation_logs_select_staff on public.moderation_logs;
create policy moderation_logs_select_staff on public.moderation_logs
  for select to authenticated using (public.is_staff());
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_user_suspended(uuid) to anon, authenticated;
grant execute on function public.is_muted_between(uuid, uuid) to anon, authenticated;
grant execute on function public.muted_profile_ids() to anon, authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_set_suspension(uuid, timestamptz, text) to authenticated;
grant execute on function public.admin_clear_suspension(uuid, text) to authenticated;
grant execute on function public.admin_set_role(uuid, text, text) to authenticated;
grant execute on function public.admin_moderate_report(uuid, text, text, timestamptz) to authenticated;
grant execute on function public.normalize_arabic(text) to anon, authenticated;
grant execute on function public.normalize_arabic_array(text[]) to anon, authenticated;
grant execute on function public.search_posts(text, integer) to anon, authenticated;
grant execute on function public.search_profiles(text, integer) to anon, authenticated;
grant execute on function public.search_hashtags(text, integer) to anon, authenticated;
grant execute on function public.get_suggested_feed(integer, double precision, timestamptz, uuid) to anon, authenticated;
grant execute on function public.get_suggested_accounts(integer) to anon, authenticated;

-- وظائف المشغّلات لا يحتاجها أي عميل، والدوال المخصّصة للمسجّلين فقط
-- تُسحب من anon صراحةً (صلاحيات الجداول للكتابة أيضًا).
revoke execute on function public.blocks_view_insert() from public, anon, authenticated;
revoke execute on function public.blocks_view_delete() from public, anon, authenticated;
revoke execute on function public.muted_profile_ids() from public, anon;
grant execute on function public.muted_profile_ids() to authenticated;
revoke execute on function public.can_message(uuid, uuid) from public, anon;
grant execute on function public.can_message(uuid, uuid) to authenticated;
revoke insert, update, delete, truncate on public.posts, public.profiles, public.stories, public.likes, public.bookmarks, public.follows, public.notifications, public.messages, public.conversations from anon;

-- ======================= 12) مصالحة نهائية ==============================
select public.reconcile_all_counters();
