-- =====================================================================
-- رَواق — الملف 014: ميزات المرحلة الرابعة
--   1) إغلاق التعليقات على التدوينة (comments_disabled)
--   2) تحديد الجنس الإجباري وحمايته (gender)
--   3) تغيير اسم المستخدم مع فترة انتظار (username_changed_at)
--   4) تلميحات الاستخدام (seen_hints)
-- قابل لإعادة التشغيل بأمان (Idempotent).
-- كل دالة جديدة: set search_path = public، وسحب execute من public و anon
-- عن كل دالة SECURITY DEFINER خاصة بالمستخدمين المسجّلين.
-- =====================================================================

-- =====================================================================
-- 1) إغلاق التعليقات على التدوينة
-- =====================================================================
alter table public.posts
  add column if not exists comments_disabled boolean not null default false;

comment on column public.posts.comments_disabled is 'هل التعليقات مغلقة على هذه التدوينة؟';

grant insert (comments_disabled) on public.posts to authenticated;
grant update (comments_disabled) on public.posts to authenticated;

-- هل يُسمح بالتعليق على تدوينة؟ (تُستخدم في سياسة الإدراج دون تعارض مع RLS)
create or replace function public.comments_allowed(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select not p.comments_disabled from public.posts p where p.id = p_post_id),
    false
  );
$$;

revoke execute on function public.comments_allowed(uuid) from public, anon;
grant execute on function public.comments_allowed(uuid) to authenticated;

-- منع إدراج أي رد على تدوينة أُغلقت تعليقاتها
drop policy if exists posts_insert_own on public.posts;
create policy posts_insert_own on public.posts
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (parent_id is null or (public.is_post_visible(parent_id) and public.comments_allowed(parent_id)))
    and (repost_of_id is null or public.is_post_visible(repost_of_id))
  );

-- =====================================================================
-- 2) الجنس الإجباري + حمايته
-- =====================================================================
alter table public.profiles
  add column if not exists gender text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_gender_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_gender_check
      check (gender is null or gender in ('male', 'female'));
  end if;
end
$$;

comment on column public.profiles.gender is 'الجنس: male أو female — يُعيَّن مرة واحدة عبر set_initial_gender';

-- مشغّل إنشاء الحساب: يقرأ الجنس من بيانات التسجيل
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_fullname text;
  v_gender text;
begin
  -- الموافقة الإلزامية على ميثاق رَواق الأخلاقي
  if coalesce(new.raw_user_meta_data ->> 'charter_accepted', '') <> 'true' then
    raise exception 'يلزم الموافقة على ميثاق رَواق الأخلاقي' using errcode = '22023';
  end if;

  v_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  v_fullname := coalesce(new.raw_user_meta_data ->> 'full_name', '');
  v_gender := nullif(lower(btrim(coalesce(new.raw_user_meta_data ->> 'gender', ''))), '');

  if v_username !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'اسم المستخدم يجب أن يتكون من 3 إلى 24 حرفاً أو رقماً أو شرطة سفلية' using errcode = '22023';
  end if;

  if v_gender is not null and v_gender not in ('male', 'female') then
    raise exception 'قيمة الجنس غير صالحة' using errcode = '22023';
  end if;

  insert into public.profiles (id, username, full_name, gender)
  values (new.id, v_username, left(v_fullname, 80), v_gender);

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- حارس الحقول المحمية: يضيف gender و username_changed_at
create or replace function public.guard_profile_protected_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then return new; end if;
  if new.id is distinct from old.id
     or new.username is distinct from old.username
     or new.gender is distinct from old.gender
     or new.username_changed_at is distinct from old.username_changed_at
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

-- تعيين الجنس مرة واحدة فقط (للحسابات القديمة)
create or replace function public.set_initial_gender(p_gender text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_new text;
  v_current text;
begin
  if v_uid is null then
    raise exception 'يلزم تسجيل الدخول' using errcode = '42501';
  end if;
  if public.is_user_suspended(v_uid) then
    raise exception 'الحساب موقوف؛ لا يمكن تعديل البيانات' using errcode = '42501';
  end if;

  v_new := lower(btrim(coalesce(p_gender, '')));
  if v_new not in ('male', 'female') then
    raise exception 'يجب اختيار الجنس: ذكر أو أنثى' using errcode = '22023';
  end if;

  select p.gender into v_current from public.profiles p where p.id = v_uid for update;
  if not found then
    raise exception 'الحساب غير موجود' using errcode = 'P0002';
  end if;
  if v_current is not null then
    raise exception 'سبق تعيين الجنس ولا يمكن تغييره إلا من الإدارة' using errcode = '22023';
  end if;

  update public.profiles set gender = v_new where id = v_uid;
  return v_new;
end;
$$;

-- تصحيح الجنس للمدير فقط
create or replace function public.admin_set_gender(p_user uuid, p_gender text, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := (select auth.uid());
  v_new text;
  v_old text;
begin
  if not public.is_admin() then
    raise exception 'تصحيح الجنس متاح للمدير فقط' using errcode = '42501';
  end if;

  v_new := lower(btrim(coalesce(p_gender, '')));
  if v_new not in ('male', 'female') then
    raise exception 'قيمة الجنس غير صالحة' using errcode = '22023';
  end if;

  select p.gender into v_old from public.profiles p where p.id = p_user;
  if not found then
    raise exception 'الحساب غير موجود' using errcode = 'P0002';
  end if;

  update public.profiles set gender = v_new where id = p_user;
  perform public.admin_log(
    v_actor, 'set_gender', 'user', p_user, coalesce(p_reason, ''),
    jsonb_build_object('from', v_old, 'to', v_new)
  );
end;
$$;

-- =====================================================================
-- 3) تغيير اسم المستخدم
-- =====================================================================
alter table public.profiles
  add column if not exists username_changed_at timestamptz;

comment on column public.profiles.username_changed_at is 'وقت آخر تغيير لاسم المستخدم (فترة انتظار 14 يوماً)';

create or replace function public.change_username(p_new_username text)
returns table (username text, username_changed_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_new text;
  v_current text;
  v_role text;
  v_changed timestamptz;
  v_email text;
  v_days integer;
  v_result_changed timestamptz;
begin
  if v_uid is null then
    raise exception 'يلزم تسجيل الدخول لتغيير اسم المستخدم' using errcode = '42501';
  end if;

  if public.is_user_suspended(v_uid) then
    raise exception 'الحساب موقوف؛ لا يمكن تغيير اسم المستخدم' using errcode = '42501';
  end if;

  v_new := lower(btrim(coalesce(p_new_username, '')));

  if v_new !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'اسم المستخدم يجب أن يتكون من 3 إلى 24 حرفاً أو رقماً أو شرطة سفلية' using errcode = '22023';
  end if;

  if v_new = any (array[
    'admin', 'login', 'signup', 'settings', 'explore', 'search',
    'messages', 'notifications', 'api', 'rawaq', 'rawak', 'support', 'mod'
  ]) then
    raise exception 'اسم المستخدم هذا محجوز؛ اختر اسماً آخر' using errcode = '22023';
  end if;

  select p.username, p.username_changed_at, p.role
    into v_current, v_changed, v_role
    from public.profiles p
    where p.id = v_uid
    for update;

  if v_current is null then
    raise exception 'الحساب غير موجود' using errcode = 'P0002';
  end if;

  if v_new = v_current then
    raise exception 'هذا اسم المستخدم الحالي؛ اختر اسماً مختلفاً' using errcode = '22023';
  end if;

  -- فترة الانتظار 14 يوماً للمستخدم العادي فقط
  if v_role <> 'admin' and v_changed is not null then
    if v_changed > now() - interval '14 days' then
      v_days := ceil(extract(epoch from ((v_changed + interval '14 days') - now())) / 86400.0)::integer;
      if v_days < 1 then v_days := 1; end if;
      raise exception 'يمكنك تغيير اسم المستخدم مرة كل 14 يوماً. الأيام المتبقية: %', v_days
        using errcode = '22023';
    end if;
  end if;

  if exists (select 1 from public.profiles p where p.username = v_new and p.id <> v_uid) then
    raise exception 'اسم المستخدم مسجّل مسبقاً' using errcode = '23505';
  end if;

  v_email := v_new || '@rawak.local';

  if exists (select 1 from auth.users u where lower(u.email) = v_email and u.id <> v_uid) then
    raise exception 'اسم المستخدم مسجّل مسبقاً' using errcode = '23505';
  end if;

  update auth.users
     set email = v_email,
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
           || jsonb_build_object('username', v_new)
   where id = v_uid;

  if to_regclass('auth.identities') is not null then
    execute 'update auth.identities set provider_id = $1, identity_data = jsonb_set(coalesce(identity_data, ''{}''::jsonb), ''{email}'', to_jsonb($1::text)) where user_id = $2 and provider = ''email'''
      using v_email, v_uid;
  end if;

  update public.profiles p
     set username = v_new,
         username_changed_at = now()
   where p.id = v_uid
   returning p.username_changed_at into v_result_changed;

  username := v_new;
  username_changed_at := v_result_changed;
  return next;
end;
$$;

-- =====================================================================
-- 4) تلميحات الاستخدام (seen_hints)
-- =====================================================================
alter table public.profiles
  add column if not exists seen_hints text[] not null default '{}'::text[];

comment on column public.profiles.seen_hints is 'معرّفات التلميحات التي شاهدها المستخدم';

create or replace function public.mark_hint_seen(p_hint_id text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id text;
  v_hints text[];
begin
  if v_uid is null then
    raise exception 'يلزم تسجيل الدخول' using errcode = '42501';
  end if;

  v_id := btrim(coalesce(p_hint_id, ''));
  if v_id !~ '^[a-z0-9_]{1,64}$' then
    raise exception 'معرّف التلميح غير صالح' using errcode = '22023';
  end if;

  update public.profiles p
     set seen_hints = array_append(p.seen_hints, v_id)
   where p.id = v_uid
     and not (v_id = any (p.seen_hints));

  select p.seen_hints into v_hints from public.profiles p where p.id = v_uid;
  return coalesce(v_hints, '{}'::text[]);
end;
$$;

create or replace function public.reset_seen_hints()
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'يلزم تسجيل الدخول' using errcode = '42501';
  end if;

  update public.profiles p set seen_hints = '{}'::text[] where p.id = v_uid;
  return '{}'::text[];
end;
$$;

-- =====================================================================
-- 5) الصلاحيات: سحب execute من public و anon عن دوال المسجّلين
-- =====================================================================
revoke execute on function public.set_initial_gender(text) from public, anon;
grant execute on function public.set_initial_gender(text) to authenticated;

revoke execute on function public.change_username(text) from public, anon;
grant execute on function public.change_username(text) to authenticated;

revoke execute on function public.mark_hint_seen(text) from public, anon;
grant execute on function public.mark_hint_seen(text) to authenticated;

revoke execute on function public.reset_seen_hints() from public, anon;
grant execute on function public.reset_seen_hints() to authenticated;

revoke execute on function public.admin_set_gender(uuid, text, text) from public, anon;
grant execute on function public.admin_set_gender(uuid, text, text) to authenticated;

revoke execute on function public.comments_allowed(uuid) from public, anon;
grant execute on function public.comments_allowed(uuid) to authenticated;
