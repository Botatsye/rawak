-- =====================================================================
-- رَواق — الملف 003: الدوال (الفلترة الأخلاقية، العدّادات، الخلاصات، الصلاحيات)
-- =====================================================================

-- ==================== 1) التطبيع العربي لتجاوز المرشّحات ====================

-- إزالة التشكيل والعلامات القرآنية والتطويل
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

-- إزالة المحارف غير المرئية (عرض الصفر وما شابه)
create or replace function public.strip_invisible(t text)
returns text
language sql
immutable
as $$
  select translate(
    coalesce(t, ''),
    chr(8203) || chr(8204) || chr(8205) || chr(8206) || chr(65279) || chr(8207),
    ''
  );
$$;

-- التطبيع الكامل: توحيد صور الألف والياء والتاء المربوطة، ضغط التكرار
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
                lower(public.strip_invisible(public.strip_diacritics(coalesce(t, '')))),
                -- أ إ آ ٱ  ←  ا   (U+0623, U+0625, U+0622, U+0671 ← U+0627)
                chr(1571) || chr(1573) || chr(1570) || chr(1649),
                chr(1575) || chr(1575) || chr(1575) || chr(1575)
              ),
              -- ؤ ← و   (U+0624 ← U+0648)
              chr(1572), chr(1608)
            ),
            -- ئ ← ي   (U+0626 ← U+064A)
            chr(1574), chr(1610)
          ),
          -- ى ← ي   (U+0649 ← U+064A)
          chr(1609), chr(1610)
        ),
        -- ة ← ه   (U+0629 ← U+0647)
        chr(1577), chr(1607)
      ),
      '(.)\1{2,}', '\1',
      'g'
    ),
    ''
  );
$$;

comment on function public.normalize_arabic_text(text) is
  'يوحّد صور الحروف العربية ويضغط التكرار لمنع الالتفاف على مرشّح المحتوى';

-- بناء نمط يتسامح مع الحروف المفرّقة (أ ح م د) — لقمة الحروف
create or replace function public.build_spaced_pattern(term text)
returns text
language sql
immutable
as $$
  select coalesce(
    (
      select string_agg(chr(92) || 's*' || ch, '' order by ord)
      from (
        select ch, ord
        from unnest(regexp_split_to_array(coalesce(term, ''), '')) with ordinality as u(ch, ord)
      ) s
    ),
    ''
  );
$$;

-- ==================== 2) محرك الفلترة الأخلاقية ========================

-- يفحص النص المعطّى ويعيد اسم الفئة المخالفة أو NULL إن كان النص سليماً
create or replace function public.moderation_violation(t text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  with sample as (
    select
      coalesce(t, '') as raw_text,
      public.normalize_arabic_text(t) as norm_text
  ),
  term_hit as (
    select bt.category
    from public.blocked_terms bt, sample s
    where length(bt.term) >= 3
      and (
        s.raw_text ~* bt.spaced_pattern
        or s.norm_text ~* bt.norm_pattern
      )
    limit 1
  ),
  domain_hit as (
    select bd.category
    from public.blocked_domains bd, sample s
    where exists (
      select 1
      from regexp_matches(s.raw_text, 'https?://[^\s]+', 'g') as m
      where lower(m[1]) like '%' || bd.domain || '%'
    )
    limit 1
  )
  select coalesce(
    (select category from term_hit),
    (select category from domain_hit)
  );
$$;

-- حارس قاعدة البيانات: يرفض أي نص مخالف قبل تخزينه
create or replace function public.guard_moderated_column()
returns trigger
language plpgsql
as $$
declare
  v_field    text;
  v_value    text;
  v_category text;
begin
  v_field := tg_argv[0];
  execute format('select ($1).%I', v_field) into v_value using new;
  if v_value is null or btrim(v_value) = '' then
    return new;
  end if;
  v_category := public.moderation_violation(v_value);
  if v_category is not null then
    raise exception 'محتوى مخالف لميثاق رَواق (%s)', v_category using errcode = '22023';
  end if;
  return new;
end;
$$;

-- ==================== 3) الصلاحيات والعلاقات ==========================

-- هل يوجد حظر بين حسابين (باتجاهين)؟
-- لا تُرجع «true» إلا إذا كان أحد الطرفين هو الحساب المستدعي،
-- حتى لا يتمكّن أي مستخدم من استكشاف علاقات الحظر بين حسابات لا تخصّه.
-- أمّا الزائر غير المسجَّل (auth.uid() = NULL) فلا يُمنع شيء عليه.
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (
      (select auth.uid()) is null
      or a = (select auth.uid())
      or b = (select auth.uid())
    )
    and exists (
      select 1 from public.blocks
      where (blocker_id = a and blocked_id = b)
         or (blocker_id = b and blocked_id = a)
    )
$$;

-- هل التدوينة مرئية للمستخدم الحالي؟
create or replace function public.is_post_visible(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.posts p
    where p.id = p_post_id
      and (p.hidden = false or p.author_id = (select auth.uid()))
      and not public.is_blocked_between(p.author_id, (select auth.uid()))
  );
$$;

-- هل يحق للمستخدم بدء محادثة مع المستقبِل؟ (يراعي الخصوصية والحظر)
-- مثل الدالة أعلاه: لا تُرجع نتيجة إلا إذا كان أحد الطرفين هو الحساب المستدعي.
create or replace function public.can_message(p_sender uuid, p_recipient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_sender is not null
    and p_recipient is not null
    and p_sender <> p_recipient
    and (p_sender = (select auth.uid()) or p_recipient = (select auth.uid()))
    and not public.is_blocked_between(p_sender, p_recipient)
    and (
      (select dm_privacy from public.profiles where id = p_recipient) = 'everyone'
      or (
        (select dm_privacy from public.profiles where id = p_recipient) = 'following_only'
        and exists (
          select 1 from public.follows
          where follower_id = p_recipient and following_id = p_sender
        )
      )
    );
$$;

-- هل يحق للمستخدم الحالي متابعة الحساب المُمرَّر؟
-- تُستخدم لتفسير سبب رفض المتابعة بسبب حظر قائم.
create or replace function public.is_follow_allowed(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    (select auth.uid()) is not null
    and (select auth.uid()) <> p_other
    and not public.is_blocked_between((select auth.uid()), p_other)
$$;

-- هل يحق للمستخدم الحالي مراسلة عدة حسابات دفعةً واحدة؟ (تفادياً N+1)
create or replace function public.can_message_many(p_others uuid[])
returns table (id uuid, allowed boolean)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, public.can_message((select auth.uid()), p.id)
    from unnest(p_others) as p(id)
$$;

-- معرّفات الحسابات المحظورة في الاتجاهين (للمشاهد الحالي)
create or replace function public.blocked_profile_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select blocked_id from public.blocks where blocker_id = (select auth.uid())
  union
  select blocker_id from public.blocks where blocked_id = (select auth.uid());
$$;

-- ==================== 4) استخراج الوسوم ===============================

create or replace function public.extract_hashtags(t text)
returns text[]
language sql
immutable
as $$
  select coalesce(
    (
      select array_agg(distinct lower(tag) order by lower(tag))
      from (
        -- نمط مستقل عن الإعدادات المحلية: أحرف لاتينية وأرقام وشرطة سفلية + الكتلة العربية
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

-- مزامنة وسوم التدوينة عند الحفظ
create or replace function public.sync_post_hashtags()
returns trigger
language plpgsql
as $$
begin
  new.hashtags := public.extract_hashtags(new.body);
  return new;
end;
$$;

-- ==================== 5) ترتيب الخلاصة "لك" ============================

create or replace function public.compute_post_score(
  p_like integer,
  p_reply integer,
  p_repost integer,
  p_created timestamptz
)
returns double precision
language sql
stable
as $$
  select
    (coalesce(p_like, 0) * 1.0 + coalesce(p_reply, 0) * 3.0 + coalesce(p_repost, 0) * 2.0 + 1.0)
    * power(0.5, extract(epoch from (now() - p_created)) / 3600.0 / 36.0);
$$;

comment on function public.compute_post_score(integer, integer, integer, timestamptz) is
  'ترجيح النقاش على الإعجاب مع اضمحلال زمني بنصف عمر 36 ساعة';

-- ==================== 6) عدّادات التفاعل ==============================

create or replace function public.sync_like_counter()
returns trigger
language plpgsql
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
as $$
begin
  -- تُحتسب التدوينات الرئيسية فقط (لا الردود ولا إعادة النشر)
  if tg_op = 'INSERT' and new.parent_id is null and new.repost_of_id is null then
    update public.profiles set post_count = post_count + 1 where id = new.author_id;
  elsif tg_op = 'DELETE' and old.parent_id is null and old.repost_of_id is null then
    update public.profiles set post_count = greatest(0, post_count - 1) where id = old.author_id;
  end if;
  return null;
end;
$$;

-- ==================== 7) توليد الإشعارات ==============================

create or replace function public.push_notification(
  p_user uuid,
  p_actor uuid,
  p_type public.notification_type_enum,
  p_post uuid,
  p_snippet text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user is null or p_actor is null or p_user = p_actor then
    return;
  end if;
  if public.is_blocked_between(p_user, p_actor) then
    return;
  end if;
  insert into public.notifications (user_id, actor_id, type, post_id, snippet)
  values (p_user, p_actor, p_type, p_post, left(coalesce(p_snippet, ''), 300));
end;
$$;

create or replace function public.notify_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.push_notification(
    (select author_id from public.posts where id = new.post_id),
    new.user_id,
    'like',
    new.post_id,
    ''
  );
  return null;
end;
$$;

create or replace function public.notify_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mention text;
begin
  if new.parent_id is not null then
    perform public.push_notification(
      (select author_id from public.posts where id = new.parent_id),
      new.author_id,
      'reply',
      new.id,
      new.body
    );
  end if;
  if new.repost_of_id is not null then
    perform public.push_notification(
      (select author_id from public.posts where id = new.repost_of_id),
      new.author_id,
      'repost',
      new.repost_of_id,
      ''
    );
  end if;
  -- إشارات @المنشن
  for v_mention in
    select distinct lower(m[1]) as username
    from regexp_matches(coalesce(new.body, ''), '@([A-Za-z0-9_]{3,24})', 'g') as m
  loop
    perform public.push_notification(
      (select id from public.profiles where username = v_mention limit 1),
      new.author_id,
      'mention',
      new.id,
      new.body
    );
  end loop;
  return null;
end;
$$;

create or replace function public.notify_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.push_notification(
    new.following_id,
    new.follower_id,
    'follow',
    null,
    ''
  );
  return null;
end;
$$;

-- ==================== 8) الحظر والإخفاء التلقائي ======================

-- قطع علاقات المتابعة في الاتجاهين عند الحظر
create or replace function public.sever_follows_on_block()
returns trigger
language plpgsql
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and following_id = new.blocked_id)
     or (follower_id = new.blocked_id and following_id = new.blocker_id);
  return null;
end;
$$;

-- الإخفاء التلقائي عند بلاغات 3 حسابات فريدة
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
    select count(distinct reporter_id) from public.reports where post_id = new.post_id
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

-- ==================== 9) دوال القراءة (الخلاصات) =====================

-- خلاصة "لك": مرتبة بالتفاعل مع اضمحلال زمني
create or replace function public.get_for_you_feed(
  p_limit integer default 20,
  p_cursor_score double precision default null,
  p_cursor_created timestamptz default null,
  p_cursor_id uuid default null
)
returns table (
  id uuid,
  author_id uuid,
  parent_id uuid,
  repost_of_id uuid,
  body text,
  media_paths text[],
  hashtags text[],
  hidden boolean,
  hidden_at timestamptz,
  hidden_reason public.hidden_reason_enum,
  like_count integer,
  reply_count integer,
  repost_count integer,
  created_at timestamptz,
  score double precision
)
language sql
stable
security definer
set search_path = public
as $$
  with scored as (
    select
      p.*,
      public.compute_post_score(p.like_count, p.reply_count, p.repost_count, p.created_at) as score
    from public.posts p
    where p.parent_id is null
      and p.hidden = false
      and public.is_post_visible(p.id)
  ),
  filtered as (
    select *
    from scored s
    where p_cursor_id is null
       or (s.score, s.created_at, s.id) < (p_cursor_score, p_cursor_created, p_cursor_id)
  )
  select
    f.id, f.author_id, f.parent_id, f.repost_of_id, f.body, f.media_paths, f.hashtags,
    f.hidden, f.hidden_at, f.hidden_reason, f.like_count, f.reply_count, f.repost_count,
    f.created_at, f.score
  from filtered f
  order by f.score desc, f.created_at desc, f.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

-- خلاصة "أتابعهم": زمنية بحتة مع تنبيه إعادة النشر
create or replace function public.get_following_feed(
  p_limit integer default 20,
  p_cursor_created timestamptz default null,
  p_cursor_id uuid default null
)
returns setof public.posts
language sql
stable
security definer
set search_path = public
as $$
  select p.*
  from public.posts p
  where p.parent_id is null
    and p.hidden = false
    and (
      p.author_id = (select auth.uid())
      or exists (
        select 1 from public.follows f
        where f.follower_id = (select auth.uid()) and f.following_id = p.author_id
      )
    )
    and public.is_post_visible(p.id)
    and (p_cursor_id is null or (p.created_at, p.id) < (p_cursor_created, p_cursor_id))
  order by p.created_at desc, p.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

-- تدوينات الوسم
create or replace function public.get_hashtag_posts(
  p_tag text,
  p_limit integer default 20,
  p_cursor_created timestamptz default null,
  p_cursor_id uuid default null
)
returns setof public.posts
language sql
stable
security definer
set search_path = public
as $$
  select p.*
  from public.posts p
  where p.hashtags @> array[lower(p_tag)]
    and p.parent_id is null
    and p.hidden = false
    and public.is_post_visible(p.id)
    and (p_cursor_id is null or (p.created_at, p.id) < (p_cursor_created, p_cursor_id))
  order by p.created_at desc, p.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

-- الوسوم النشطة خلال نافذة 7 أيام
create or replace function public.get_trending_hashtags(
  p_window_days integer default 7,
  p_limit integer default 12
)
returns table (tag text, posts_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    lower(t.tag) as tag,
    count(distinct p.id) as posts_count
  from public.posts p
  cross join lateral unnest(p.hashtags) as t(tag)
  where p.hidden = false
    and p.parent_id is null
    and p.created_at > now() - make_interval(days => greatest(1, coalesce(p_window_days, 7)))
    and public.is_post_visible(p.id)
  group by lower(t.tag)
  order by posts_count desc, tag asc
  limit greatest(1, least(coalesce(p_limit, 12), 50));
$$;

-- حسابات مقترحة: نشطة، غير متابَعة، غير محظورة
create or replace function public.get_suggested_accounts(p_limit integer default 5)
returns table (
  id uuid,
  username text,
  full_name text,
  bio text,
  avatar_path text,
  cover_path text,
  dm_privacy public.dm_privacy_enum,
  is_verified boolean,
  follower_count integer,
  following_count integer,
  post_count integer,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id, p.username, p.full_name, p.bio, p.avatar_path, p.cover_path,
    p.dm_privacy, p.is_verified, p.follower_count, p.following_count, p.post_count,
    p.created_at, p.updated_at
  from public.profiles p
  where p.id <> (select auth.uid())
    and not exists (
      select 1 from public.follows f
      where f.follower_id = (select auth.uid()) and f.following_id = p.id
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.id)
         or (b.blocked_id = (select auth.uid()) and b.blocker_id = p.id)
    )
  order by p.follower_count desc, p.post_count desc, p.created_at asc
  limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

-- عدّادات الشارات
create or replace function public.get_unread_notification_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.notifications
  where user_id = (select auth.uid()) and is_read = false;
$$;

create or replace function public.get_unread_dm_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    and m.sender_id <> (select auth.uid())
    and m.read_at is null;
$$;

-- قائمة المحادثات مع آخر رسالة وعدّاد غير المقروء
create or replace function public.get_conversation_list()
returns table (
  id uuid,
  other_id uuid,
  other_username text,
  other_full_name text,
  other_avatar_path text,
  other_dm_privacy public.dm_privacy_enum,
  last_message text,
  last_message_at timestamptz,
  unread_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id,
    case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end as other_id,
    op.username,
    op.full_name,
    op.avatar_path,
    op.dm_privacy,
    coalesce(
      (select m.body from public.messages m
        where m.conversation_id = c.id
        order by m.created_at desc limit 1),
      ''
    ) as last_message,
    coalesce(c.last_message_at, c.created_at) as last_message_at,
    (
      select count(*)::integer from public.messages m
      where m.conversation_id = c.id
        and m.sender_id <> (select auth.uid())
        and m.read_at is null
    ) as unread_count
  from public.conversations c
  join public.profiles op
    on op.id = case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
  where c.user_a = (select auth.uid()) or c.user_b = (select auth.uid())
  order by coalesce(c.last_message_at, c.created_at) desc;
$$;

-- تعليم رسائل محادثة كمقروءة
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

-- فتح محادثة أو إنشاؤها مع مستخدم (يراعي سياسة الخصوصية)
create or replace function public.open_conversation(p_other uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me   uuid := (select auth.uid());
  v_conv uuid;
begin
  if v_me is null then
    raise exception 'يلزم تسجيل الدخول' using errcode = '28000';
  end if;
  if not public.can_message(v_me, p_other) then
    raise exception 'لا يمكن بدء محادثة مع هذا المستخدم' using errcode = '22023';
  end if;
  select id into v_conv
  from public.conversations
  where (user_a = least(v_me, p_other) and user_b = greatest(v_me, p_other))
     or (user_a = greatest(v_me, p_other) and user_b = least(v_me, p_other));
  if v_conv is null then
    insert into public.conversations (user_a, user_b)
    values (least(v_me, p_other), greatest(v_me, p_other))
    returning id into v_conv;
  end if;
  return v_conv;
end;
$$;
