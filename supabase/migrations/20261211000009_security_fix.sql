-- =====================================================================
-- رَواق — الملف 009: إصلاحات الأمان والعدّادات والأداء الشاملة
-- قابل لإعادة التشغيل بأمان (Idempotent).
-- =====================================================================

-- =====================================================================
-- 1.1) منع التلاعب بالحقول المحمية (Mass Assignment) — SEC-HIGH-01/02
-- =====================================================================

-- الملفات الشخصية: يعدّل المستخدم الأعمدة العامة فقط
revoke update on public.profiles from authenticated, anon;
grant update (full_name, bio, avatar_path, cover_path, dm_privacy)
  on public.profiles to authenticated;

-- التدوينات: يعدّل المستخدم النص والوسائط فقط
revoke update on public.posts from authenticated, anon;
grant update (body, media_paths) on public.posts to authenticated;

-- حارس الحقول المحمية في الملفات الشخصية.
-- ملاحظة: pg_trigger_depth() داخل مشغّل يساوي 1 على الأقل (المشغّل الحالي)،
-- لذلك نعتبر العمق > 1 مصدراً داخلياً (مشغّل عدّاد أو إخفاء تلقائي).
-- الدالة SECURITY INVOKER عمداً: داخل دالة SECURITY DEFINER يصبح current_user
-- هو مالك الدالة، فيمرّ كل تعديل بلا فحص.
create or replace function public.guard_profile_protected_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role')
     or pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.id             is distinct from old.id
     or new.username      is distinct from old.username
     or new.is_verified   is distinct from old.is_verified
     or new.follower_count is distinct from old.follower_count
     or new.following_count is distinct from old.following_count
     or new.post_count    is distinct from old.post_count
     or new.created_at    is distinct from old.created_at then
    raise exception 'لا يمكن تعديل الحقول المحمية في الملف الشخصي' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_columns on public.profiles;
create trigger profiles_guard_columns
  before update on public.profiles
  for each row execute function public.guard_profile_protected_columns();

-- حارس الحقول المحمية في التدوينات.
-- الاسم يرتّب قبل posts_sync_hashtags حتى تُقارن الوسوم قبل إعادة حسابها.
create or replace function public.guard_post_protected_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role')
     or pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.hidden        is distinct from old.hidden
     or new.hidden_at    is distinct from old.hidden_at
     or new.hidden_reason is distinct from old.hidden_reason
     or new.like_count   is distinct from old.like_count
     or new.reply_count  is distinct from old.reply_count
     or new.repost_count is distinct from old.repost_count
     or new.author_id    is distinct from old.author_id
     or new.parent_id    is distinct from old.parent_id
     or new.repost_of_id is distinct from old.repost_of_id
     or new.created_at   is distinct from old.created_at
     or new.hashtags     is distinct from old.hashtags then
    raise exception 'لا يمكن تعديل الحقول المحمية في التدوينة' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists posts_guard_columns on public.posts;
create trigger posts_guard_columns
  before update on public.posts
  for each row execute function public.guard_post_protected_columns();

-- =====================================================================
-- 1.2) قفل الدوال المكشوفة وصلاحيات التنفيذ — SEC-HIGH-03
-- =====================================================================

revoke execute on all functions in schema public from public, anon, authenticated;

-- دوال القراءة العامة (تحتاجها الصفحات العامة وسياسات RLS)
grant execute on function public.is_post_visible(uuid)          to anon, authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to anon, authenticated;
grant execute on function public.can_message(uuid, uuid)        to anon, authenticated;
grant execute on function public.get_for_you_feed(integer, double precision, timestamptz, uuid) to anon, authenticated;
grant execute on function public.get_hashtag_posts(text, integer, timestamptz, uuid) to anon, authenticated;
grant execute on function public.get_trending_hashtags(integer, integer) to anon, authenticated;
grant execute on function public.get_suggested_accounts(integer) to anon, authenticated;
grant execute on function public.extract_hashtags(text)          to anon, authenticated;
grant execute on function public.moderation_violation(text)      to anon, authenticated;
grant execute on function public.normalize_arabic_text(text)     to anon, authenticated;
grant execute on function public.strip_diacritics(text)          to anon, authenticated;
grant execute on function public.strip_invisible(text)           to anon, authenticated;

-- دوال المستخدمين المسجّلين
grant execute on function public.get_following_feed(integer, timestamptz, uuid) to authenticated;
grant execute on function public.get_unread_notification_count() to authenticated;
grant execute on function public.get_unread_dm_count()           to authenticated;
grant execute on function public.get_conversation_list()         to authenticated;
grant execute on function public.mark_conversation_read(uuid)    to authenticated;
grant execute on function public.open_conversation(uuid)         to authenticated;
grant execute on function public.can_message_many(uuid[])        to authenticated;
grant execute on function public.blocked_profile_ids()           to authenticated;
grant execute on function public.is_follow_allowed(uuid)         to authenticated;

-- حدّ المعدّل يُنشأ ويُمنح في القسم 1.5 أدناه.

-- ملاحظة: push_notification وnotify_* وauto_hide_on_reports وguard_* ودوال
-- العدّادات جميعها بلا صلاحية تنفيذ مباشرة؛ تعمل فقط كدوال مشغّلات أو عبر
-- دوال SECURITY DEFINER يملكها مالك القاعدة.

-- =====================================================================
-- 1.3) إصلاح العدّادات المعطّلة — DB-HIGH-01
-- =====================================================================

create or replace function public.sync_like_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts
       set like_count = like_count + 1
     where id = new.post_id
       and not exists (
         select 1 from public.posts where id = new.post_id and hidden
       );
  else
    update public.posts
       set like_count = greatest(0, like_count - 1)
     where id = old.post_id;
  end if;
  return null;
end;
$$;

create or replace function public.sync_repost_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts
       set repost_count = repost_count + 1
     where id = new.repost_of_id;
  elsif tg_op = 'DELETE' then
    update public.posts
       set repost_count = greatest(0, repost_count - 1)
     where id = old.repost_of_id;
  else
    if old.repost_of_id is distinct from new.repost_of_id then
      if old.repost_of_id is not null then
        update public.posts set repost_count = greatest(0, repost_count - 1) where id = old.repost_of_id;
      end if;
      if new.repost_of_id is not null then
        update public.posts set repost_count = repost_count + 1 where id = new.repost_of_id;
      end if;
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.sync_reply_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.parent_id is not null then
    update public.posts set reply_count = reply_count + 1 where id = new.parent_id;
  elsif tg_op = 'DELETE' and old.parent_id is not null then
    update public.posts set reply_count = greatest(0, reply_count - 1) where id = old.parent_id;
  elsif tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id then
    if old.parent_id is not null then
      update public.posts set reply_count = greatest(0, reply_count - 1) where id = old.parent_id;
    end if;
    if new.parent_id is not null then
      update public.posts set reply_count = reply_count + 1 where id = new.parent_id;
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.sync_follow_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    update public.profiles set follower_count  = follower_count + 1  where id = new.following_id;
  else
    update public.profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id;
    update public.profiles set follower_count  = greatest(0, follower_count - 1)  where id = old.following_id;
  end if;
  return null;
end;
$$;

create or replace function public.sync_post_counter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- تُحتسب التدوينات الرئيسية غير المخفية فقط (لا الردود ولا إعادة النشر)
  if tg_op = 'INSERT' and new.parent_id is null and new.repost_of_id is null and not new.hidden then
    update public.profiles set post_count = post_count + 1 where id = new.author_id;
  elsif tg_op = 'DELETE' and old.parent_id is null and old.repost_of_id is null and not old.hidden then
    update public.profiles set post_count = greatest(0, post_count - 1) where id = old.author_id;
  elsif tg_op = 'UPDATE' and new.parent_id is null and new.repost_of_id is null
        and new.hidden is distinct from old.hidden then
    if new.hidden then
      update public.profiles set post_count = greatest(0, post_count - 1) where id = new.author_id;
    else
      update public.profiles set post_count = post_count + 1 where id = new.author_id;
    end if;
  end if;
  return null;
end;
$$;

revoke execute on function public.sync_like_counter()    from public, anon, authenticated;
revoke execute on function public.sync_repost_counter()  from public, anon, authenticated;
revoke execute on function public.sync_reply_counter()   from public, anon, authenticated;
revoke execute on function public.sync_follow_counter()  from public, anon, authenticated;
revoke execute on function public.sync_post_counter()    from public, anon, authenticated;

-- مشغّل عدّاد التدوينات يجب أن يعمل عند تغيّر حالة الإخفاء أيضاً
drop trigger if exists posts_sync_post_counter on public.posts;
create trigger posts_sync_post_counter
  after insert or delete or update of hidden on public.posts
  for each row execute function public.sync_post_counter();

-- =====================================================================
-- 1.4) تحصين المحادثات والرسائل — SEC-MED-02 / SEC-MED-03
-- =====================================================================

drop policy if exists conversations_insert_participant on public.conversations;
create policy conversations_insert_participant on public.conversations
  for insert to authenticated
  with check (
    (user_a = (select auth.uid()) or user_b = (select auth.uid()))
    and public.can_message(
      (select auth.uid()),
      case when user_a = (select auth.uid()) then user_b else user_a end
    )
  );

-- الرسائل: لا تعديل مباشر من العميل. تُعلَّم كمقروءة عبر mark_conversation_read فقط.
drop policy if exists messages_update_participant on public.messages;
revoke update on public.messages from authenticated, anon;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.messages
     set read_at = now()
   where conversation_id = p_conversation_id
     and sender_id <> (select auth.uid())
     and read_at is null
     and exists (
       select 1 from public.conversations c
       where c.id = p_conversation_id
         and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
     );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_conversation_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- =====================================================================
-- 1.5) مكافحة إساءة الإبلاغ + حدّ المعدّل — SEC-HIGH-04 / SEC-HIGH-05
-- =====================================================================

-- لا تُحتسب بلاغات الحسابات الأحدث من 24 ساعة في الإخفاء التلقائي
create or replace function public.auto_hide_on_reports()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.post_id is null then
    return null;
  end if;
  if (
    select count(distinct r.reporter_id)
    from public.reports r
    join public.profiles p on p.id = r.reporter_id
    where r.post_id = new.post_id
      and p.created_at < now() - interval '24 hours'
  ) >= 3 then
    update public.posts
       set hidden = true,
           hidden_at = now(),
           hidden_reason = 'reports'
     where id = new.post_id
       and hidden = false;
  end if;
  return null;
end;
$$;

revoke execute on function public.auto_hide_on_reports() from public, anon, authenticated;
revoke execute on function public.push_notification(uuid, uuid, public.notification_type_enum, uuid, text)
  from public, anon, authenticated;

-- جدول حدّ المعدّل: وصول مباشر ممنوع تماماً
create table if not exists public.rate_limits (
  bucket       text primary key,
  hits         integer not null default 0,
  window_start timestamptz not null default now()
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.consume_rate_limit(
  p_bucket text,
  p_window_seconds integer,
  p_max_hits integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hits integer;
  v_window integer := greatest(1, coalesce(p_window_seconds, 60));
  v_max    integer := greatest(1, coalesce(p_max_hits, 1));
begin
  if p_bucket is null or btrim(p_bucket) = '' then
    return false;
  end if;

  insert into public.rate_limits as rl (bucket, hits, window_start)
  values (left(p_bucket, 200), 1, now())
  on conflict (bucket) do update
    set hits = case
                 when rl.window_start < now() - make_interval(secs => v_window) then 1
                 else rl.hits + 1
               end,
        window_start = case
                 when rl.window_start < now() - make_interval(secs => v_window) then now()
                 else rl.window_start
               end
  returning hits into v_hits;

  -- تنظيف دوري للصفوف المنتهية
  delete from public.rate_limits
   where window_start < now() - interval '1 day'
     and bucket <> left(p_bucket, 200);

  return v_hits <= v_max;
end;
$$;

revoke execute on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer)
  to anon, authenticated;

-- فحص بلا زيادة: يمنع محاولة الدخول بعد استنفاد المحاولات الفاشلة
create or replace function public.check_rate_limit(
  p_bucket text,
  p_window_seconds integer,
  p_max_hits integer
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select rl.hits < greatest(1, coalesce(p_max_hits, 1))
      from public.rate_limits rl
     where rl.bucket = left(p_bucket, 200)
       and rl.window_start >= now() - make_interval(secs => greatest(1, coalesce(p_window_seconds, 60)))
  ), true);
$$;

revoke execute on function public.check_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer)
  to anon, authenticated;

-- =====================================================================
-- 1.6) الفلتر العربي، الحقول غير المفلترة، تقليل كشف البيانات
-- =====================================================================

-- تطبيع عربي موحّد: الفارسية/الأردية، الأرقام، الكشيدة، المحارف الخفية
create or replace function public.normalize_arabic_text(t text)
returns text
language sql
immutable
as $$
  select nullif(
    regexp_replace(
      translate(
        translate(
          translate(
            translate(
              translate(
                translate(
                  translate(
                    lower(public.strip_invisible(public.strip_diacritics(coalesce(t, '')))),
                    'ﻻﻼ', 'لا'            -- ligature lam-alef
                  ),
                  'ی', 'ي'                  -- U+06CC → U+064A
                ),
                'ک', 'ك'                    -- U+06A9 → U+0643
              ),
              'ہۀ', 'هه'                    -- U+06C1 / U+06C0 → U+0647
            ),
            '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩',      -- الفارسية + الهندية
            '01234567890123456789'
          ),
          'أإآٱ', 'اااا'
        ),
        'ؤ', 'و'
      ),
      '(.)\1{2,}', '\1',
      'g'
    ),
    ''
  );
$$;

-- إزالة أوسع للمحارف الخفية ومحارف اتجاه النص
create or replace function public.strip_invisible(t text)
returns text
language sql
immutable
as $$
  select regexp_replace(
    coalesce(t, ''),
    '[' || chr(8203) || '-' || chr(8207)
        || chr(65279)
        || chr(8234) || '-' || chr(8238)
        || chr(8294) || '-' || chr(8297)
        || chr(8288) || ']',
    '',
    'g'
  );
$$;

-- كانت translate القديمة تعتمد chr()؛ نُبقيها متوافقة بإزالة الأحرف الخفية
create or replace function public.strip_diacritics(t text)
returns text
language sql
immutable
as $$
  select regexp_replace(
    coalesce(t, ''),
    '[' || chr(1611) || '-' || chr(1618) || chr(1619) || chr(1620) || chr(1621)
      || chr(1648) || chr(1600)
      || chr(1752) || '-' || chr(1757) || chr(1759) || '-' || chr(1773)
      || chr(1780) || '-' || chr(1784) || ']',
    '',
    'g'
  );
$$;

-- فلترة ملاحظات البلاغ
drop trigger if exists reports_guard_notes on public.reports;
create trigger reports_guard_notes
  before insert or update of notes on public.reports
  for each row execute function public.guard_moderated_column('notes');

-- المتابعة: للمستخدمين المسجّلين فقط (كانت كذلك؛ نؤكدها)
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows
  for select to authenticated
  using (true);

-- التخزين: لا تعداد لملفات الدلاء العامة للزوار
drop policy if exists storage_media_read on storage.objects;
create policy storage_media_read on storage.objects
  for select to authenticated
  using (bucket_id in ('post-media', 'avatars', 'covers'));

-- =====================================================================
-- 1.7) الفهارس، الأداء، وتحسين الدوال
-- =====================================================================

create index if not exists idx_reports_post_id       on public.reports (post_id);
create index if not exists idx_notifications_actor_id on public.notifications (actor_id);
create index if not exists idx_messages_sender_id    on public.messages (sender_id);

-- نافذة مرشّحي خلاصة «لك»: التدوينات الجذرية المرئية
create index if not exists posts_root_visible_created_idx
  on public.posts (created_at desc, id desc)
  where hidden = false and parent_id is null;

-- search_path ثابت لدالة updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- حدّ أقصى 10 وسوم لكل تدوينة
create or replace function public.extract_hashtags(t text)
returns text[]
language sql
immutable
as $$
  select coalesce(
    (
      select (array_agg(distinct lower(tag) order by lower(tag)))[1:10]
      from (
        select regexp_replace(
                 m[1],
                 '[^A-Za-z0-9_' || chr(1536) || '-' || chr(1791) || ']',
                 '',
                 'g'
               ) as tag
        from regexp_matches(coalesce(t, ''), '#([^\s#]+)', 'g') as m
      ) x
      where length(tag) between 1 and 40
    ),
    '{}'::text[]
  );
$$;

grant execute on function public.extract_hashtags(text) to anon, authenticated;

-- =====================================================================
-- 1.8) إعادة مزامنة شاملة (Backfill)
-- =====================================================================

update public.posts p
   set like_count = coalesce(sub.c, 0)
  from (
    select p2.id, (select count(*) from public.likes l where l.post_id = p2.id) as c
    from public.posts p2
  ) sub
 where sub.id = p.id
   and p.like_count is distinct from coalesce(sub.c, 0);

update public.posts p
   set reply_count = coalesce(sub.c, 0)
  from (
    select p2.id, (select count(*) from public.posts r where r.parent_id = p2.id and r.hidden = false) as c
    from public.posts p2
  ) sub
 where sub.id = p.id
   and p.reply_count is distinct from coalesce(sub.c, 0);

update public.posts p
   set repost_count = coalesce(sub.c, 0)
  from (
    select p2.id, (select count(*) from public.posts r where r.repost_of_id = p2.id) as c
    from public.posts p2
  ) sub
 where sub.id = p.id
   and p.repost_count is distinct from coalesce(sub.c, 0);

update public.profiles pr
   set follower_count = coalesce(sub.c, 0)
  from (
    select pr2.id, (select count(*) from public.follows f where f.following_id = pr2.id) as c
    from public.profiles pr2
  ) sub
 where sub.id = pr.id
   and pr.follower_count is distinct from coalesce(sub.c, 0);

update public.profiles pr
   set following_count = coalesce(sub.c, 0)
  from (
    select pr2.id, (select count(*) from public.follows f where f.follower_id = pr2.id) as c
    from public.profiles pr2
  ) sub
 where sub.id = pr.id
   and pr.following_count is distinct from coalesce(sub.c, 0);

update public.profiles pr
   set post_count = coalesce(sub.c, 0)
  from (
    select pr2.id,
           (select count(*) from public.posts p
             where p.author_id = pr2.id
               and p.parent_id is null
               and p.repost_of_id is null
               and p.hidden = false) as c
    from public.profiles pr2
  ) sub
 where sub.id = pr.id
   and pr.post_count is distinct from coalesce(sub.c, 0);
