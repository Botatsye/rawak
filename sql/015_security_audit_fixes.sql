-- =====================================================================
-- رَواق — الملف 015: إصلاحات التدقيق الأمني (C-1, C-2, C-3)
-- قابل لإعادة التشغيل بأمان (Idempotent).
-- =====================================================================

-- =====================================================================
-- C-2) سحب تنفيذ دوال حدّ المعدّل من anon/authenticated
--      تُستدعى الآن من الخادم فقط بعميل service_role.
-- =====================================================================
revoke execute on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated;
revoke execute on function public.check_rate_limit(text, integer, integer)
  from public, anon, authenticated;

grant execute on function public.consume_rate_limit(text, integer, integer)
  to service_role;
grant execute on function public.check_rate_limit(text, integer, integer)
  to service_role;

-- =====================================================================
-- C-3) comments_allowed تتحقق من رؤية التدوينة قبل كشف حالتها
-- =====================================================================
create or replace function public.comments_allowed(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select not p.comments_disabled
      from public.posts p
      where p.id = p_post_id
        and public.is_post_visible(p_post_id)
    ),
    false
  );
$$;

revoke execute on function public.comments_allowed(uuid) from public, anon;
grant execute on function public.comments_allowed(uuid) to authenticated;

-- =====================================================================
-- C-1) تقييد أعمدة profiles المقروءة علناً
--      الأعمدة الحساسة المسحوبة: role, is_suspended, suspended_until,
--      suspend_reason, seen_hints.
--      تبقى gender وdm_privacy وusername_changed_at لأن الواجهة العامة
--      الحالية تعرضها/تستخدمها.
-- =====================================================================
revoke select on public.profiles from anon, authenticated;

grant select (
  id,
  username,
  full_name,
  bio,
  avatar_path,
  cover_path,
  dm_privacy,
  is_verified,
  gender,
  username_changed_at,
  follower_count,
  following_count,
  post_count,
  created_at,
  updated_at,
  pinned_post_id
) on public.profiles to anon, authenticated;

-- حالة الحساب الحالية لصاحبه فقط (بديل قراءة الأعمدة الحساسة مباشرة)
create or replace function public.get_my_account_state()
returns table (
  username text,
  full_name text,
  avatar_path text,
  role text,
  gender text,
  username_changed_at timestamptz,
  seen_hints text[],
  is_suspended boolean,
  suspended_until timestamptz,
  suspend_reason text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.username,
    p.full_name,
    p.avatar_path,
    p.role,
    p.gender,
    p.username_changed_at,
    p.seen_hints,
    p.is_suspended,
    p.suspended_until,
    p.suspend_reason
  from public.profiles p
  where p.id = (select auth.uid());
$$;

revoke execute on function public.get_my_account_state() from public, anon;
grant execute on function public.get_my_account_state() to authenticated;

-- قائمة الحسابات للوحة الإشراف (تتحقق من is_staff داخل القاعدة)
create or replace function public.admin_list_users(p_query text default '')
returns table (
  id uuid,
  username text,
  full_name text,
  role text,
  is_suspended boolean,
  suspended_until timestamptz,
  suspend_reason text,
  created_at timestamptz,
  post_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_q text := btrim(coalesce(p_query, ''));
begin
  if not public.is_staff() then
    raise exception 'يتطلب صلاحية الإشراف' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.username,
    p.full_name,
    p.role,
    p.is_suspended,
    p.suspended_until,
    p.suspend_reason,
    p.created_at,
    p.post_count
  from public.profiles p
  where v_q = ''
     or p.username ilike '%' || v_q || '%'
     or p.full_name ilike '%' || v_q || '%'
  order by p.created_at desc
  limit 80;
end;
$$;

revoke execute on function public.admin_list_users(text) from public, anon;
grant execute on function public.admin_list_users(text) to authenticated;

-- search_profiles: إرجاع الأعمدة العامة صراحةً بدل p.*
drop function if exists public.search_profiles(text, integer);
create function public.search_profiles(p_query text, p_limit integer default 20)
returns table (
  id uuid,
  username text,
  full_name text,
  bio text,
  avatar_path text,
  cover_path text,
  dm_privacy public.dm_privacy_enum,
  is_verified boolean,
  gender text,
  username_changed_at timestamptz,
  follower_count integer,
  following_count integer,
  post_count integer,
  created_at timestamptz,
  updated_at timestamptz,
  pinned_post_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  with q as (select public.normalize_arabic(coalesce(p_query, '')) as n)
  select
    p.id,
    p.username,
    p.full_name,
    p.bio,
    p.avatar_path,
    p.cover_path,
    p.dm_privacy,
    p.is_verified,
    p.gender,
    p.username_changed_at,
    p.follower_count,
    p.following_count,
    p.post_count,
    p.created_at,
    p.updated_at,
    p.pinned_post_id
  from public.profiles p, q
  where q.n <> ''
    and p.id is distinct from (select auth.uid())
    and not public.is_user_suspended(p.id)
    and not public.is_blocked_between(p.id, (select auth.uid()))
    and not exists (
      select 1 from public.user_mutes m
      where m.muter_id = (select auth.uid()) and m.muted_id = p.id
    )
    and (
      public.normalize_arabic(p.username) like '%' || q.n || '%'
      or public.normalize_arabic(p.full_name) like '%' || q.n || '%'
    )
  order by
    case when public.normalize_arabic(p.username) = q.n then 0
         when public.normalize_arabic(p.username) like q.n || '%' then 1
         when public.normalize_arabic(p.full_name) like q.n || '%' then 2
         else 3 end,
    p.follower_count desc,
    p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

revoke execute on function public.search_profiles(text, integer) from public, anon;
grant execute on function public.search_profiles(text, integer) to anon, authenticated;

-- get_suggested_accounts: إرجاع الأعمدة العامة صراحةً بدل p.*
drop function if exists public.get_suggested_accounts(integer);
create function public.get_suggested_accounts(p_limit integer default 5)
returns table (
  id uuid,
  username text,
  full_name text,
  bio text,
  avatar_path text,
  cover_path text,
  dm_privacy public.dm_privacy_enum,
  is_verified boolean,
  gender text,
  username_changed_at timestamptz,
  follower_count integer,
  following_count integer,
  post_count integer,
  created_at timestamptz,
  updated_at timestamptz,
  pinned_post_id uuid
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.username,
    p.full_name,
    p.bio,
    p.avatar_path,
    p.cover_path,
    p.dm_privacy,
    p.is_verified,
    p.gender,
    p.username_changed_at,
    p.follower_count,
    p.following_count,
    p.post_count,
    p.created_at,
    p.updated_at,
    p.pinned_post_id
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
    and not exists (
      select 1 from public.user_mutes um
      where um.muter_id = (select auth.uid()) and um.muted_id = p.id
    )
    and not exists (
      select 1 from public.follows f
      where f.follower_id = (select auth.uid()) and f.following_id = p.id
    )
  order by m.mutual desc, p.follower_count desc, p.post_count desc, p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

revoke execute on function public.get_suggested_accounts(integer) from public, anon;
grant execute on function public.get_suggested_accounts(integer) to anon, authenticated;

-- =====================================================================
-- Hardening: لم نسحب EXECUTE عن anon من is_user_suspended() وis_staff()
-- لأن سياسات RLS على posts/stories تستدعيهما أثناء قراءة الزائر، وسحبها
-- يكسر القراءة العامة. تبقى الصلاحية للزوار كما هي.
-- =====================================================================
