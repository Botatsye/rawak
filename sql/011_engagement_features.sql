-- =====================================================================
-- رَواق — الملف 011: منظومة التفاعل المتقدمة ومحركات الانتشار
-- الاقتباس، السلاسل المترابطة، الاستطلاعات، والتثبيت والتعديل.
-- آمن لإعادة التشغيل (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS / DROP POLICY IF EXISTS).
-- =====================================================================

-- ===================== توسيع التدوينات والملفات =====================
alter table public.posts
  add column if not exists quoted_post_id uuid references public.posts (id) on delete set null;

alter table public.posts
  add column if not exists thread_root_id uuid references public.posts (id) on delete cascade;

alter table public.posts
  add column if not exists thread_position smallint;

alter table public.posts
  add column if not exists edited_at timestamptz;

alter table public.profiles
  add column if not exists pinned_post_id uuid references public.posts (id) on delete set null;

-- قيود القيم: لا تقتبس التدوينة نفسها، ولا تتجاوز السلسلة ستة أجزاء
alter table public.posts drop constraint if exists posts_quote_not_self;
alter table public.posts
  add constraint posts_quote_not_self
  check (quoted_post_id is null or quoted_post_id <> id);

alter table public.posts drop constraint if exists posts_thread_position_range;
alter table public.posts
  add constraint posts_thread_position_range
  check (thread_position is null or (thread_position >= 1 and thread_position <= 6));

alter table public.posts drop constraint if exists posts_thread_root_not_self;
alter table public.posts
  add constraint posts_thread_root_not_self
  check (thread_root_id is null or thread_root_id <> id);

comment on column public.posts.quoted_post_id is 'التدوينة المقتبَسة داخل هذه التدوينة';
comment on column public.posts.thread_root_id is 'الجزء الأول من السلسلة التي ينتمي إليها هذا الجزء';
comment on column public.posts.thread_position is 'ترتيب الجزء داخل السلسلة (1..6)';
comment on column public.posts.edited_at is 'وقت آخر تعديل على نص التدوينة';
comment on column public.profiles.pinned_post_id is 'التدوينة المثبّتة أعلى الملف الشخصي';

-- صلاحيات الأعمدة الجديدة.
-- الملف 009 يقصر التحديث على أعمدة محددة (body, media_paths) و(full_name, bio, ...)،
-- فبدون هذين السطرين يفشل التعديل والتثبيت بالرمز 42501 permission denied.
grant update (edited_at) on public.posts to authenticated;
grant update (pinned_post_id) on public.profiles to authenticated;

-- =========================== الاستطلاعات ============================
create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  post_id uuid unique not null references public.posts (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  label text not null,
  position smallint not null,
  votes_count integer not null default 0,
  constraint poll_options_label_len check (char_length(btrim(label)) between 1 and 60),
  constraint poll_options_position_range check (position between 0 and 3),
  constraint poll_options_votes_nonneg check (votes_count >= 0),
  constraint poll_options_poll_position_key unique (poll_id, position)
);

create table if not exists public.poll_votes (
  poll_id uuid not null references public.polls (id) on delete cascade,
  option_id uuid not null references public.poll_options (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

comment on table public.polls is 'استطلاعات مرتبطة بتدوينة واحدة';
comment on table public.poll_options is 'خيارات الاستطلاع (2..4) مع عدّاد ذرّي';
comment on table public.poll_votes is 'تصويت واحد لكل مستخدم لكل استطلاع';

-- ============================= الفهارس ==============================
create index if not exists idx_posts_quoted_post_id on public.posts (quoted_post_id);
create index if not exists idx_posts_thread_root_id on public.posts (thread_root_id, thread_position);
create index if not exists idx_profiles_pinned_post_id on public.profiles (pinned_post_id);
create index if not exists idx_polls_post_id on public.polls (post_id);
create index if not exists idx_poll_options_poll_id on public.poll_options (poll_id, position);
create index if not exists idx_poll_votes_user_poll on public.poll_votes (user_id, poll_id);

-- ======================= الدالة الذرّية للتصويت ======================
create or replace function public.cast_poll_vote(p_poll_id uuid, p_option_id uuid)
returns table (
  id uuid,
  label text,
  "position" smallint,
  votes_count integer,
  percent numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_expires timestamptz;
  v_total integer;
begin
  if v_user is null then
    raise exception 'يلزم تسجيل الدخول للتصويت.' using errcode = '42501';
  end if;

  select pl.expires_at into v_expires from public.polls pl where pl.id = p_poll_id;
  if not found then
    raise exception 'الاستطلاع غير موجود.' using errcode = 'P0002';
  end if;

  if v_expires <= now() then
    raise exception 'انتهى وقت التصويت على هذا الاستطلاع.' using errcode = 'P0001';
  end if;

  perform 1
  from public.poll_options po
  where po.id = p_option_id and po.poll_id = p_poll_id;

  if not found then
    raise exception 'الخيار غير صالح لهذا الاستطلاع.' using errcode = '22023';
  end if;

  begin
    insert into public.poll_votes (poll_id, option_id, user_id)
    values (p_poll_id, p_option_id, v_user);
  exception
    when unique_violation then
      raise exception 'لقد صوّتت في هذا الاستطلاع من قبل.' using errcode = 'P0001';
  end;

  update public.poll_options po
  set votes_count = po.votes_count + 1
  where po.id = p_option_id;

  select coalesce(sum(po.votes_count), 0)::integer
  into v_total
  from public.poll_options po
  where po.poll_id = p_poll_id;

  return query
  select
    po.id,
    po.label,
    po.position as "position",
    po.votes_count,
    case
      when v_total > 0 then round(po.votes_count::numeric * 100 / v_total, 1)
      else 0
    end
  from public.poll_options po
  where po.poll_id = p_poll_id
  order by po.position asc;
end;
$$;

revoke all on function public.cast_poll_vote(uuid, uuid) from public;
grant execute on function public.cast_poll_vote(uuid, uuid) to authenticated;

-- ======================= حماية الصفوف (RLS) =========================
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;

-- القراءة حسب رؤية التدوينة
drop policy if exists polls_select_visible on public.polls;
create policy polls_select_visible on public.polls
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.posts p
      where p.id = polls.post_id
        and (p.hidden = false or p.author_id = (select auth.uid()))
    )
  );

drop policy if exists poll_options_select_visible on public.poll_options;
create policy poll_options_select_visible on public.poll_options
  for select to anon, authenticated
  using (
    exists (
      select 1
      from public.polls pl
      join public.posts p on p.id = pl.post_id
      where pl.id = poll_options.poll_id
        and (p.hidden = false or p.author_id = (select auth.uid()))
    )
  );

drop policy if exists poll_votes_select_visible on public.poll_votes;
create policy poll_votes_select_visible on public.poll_votes
  for select to authenticated
  using (
    exists (
      select 1
      from public.polls pl
      join public.posts p on p.id = pl.post_id
      where pl.id = poll_votes.poll_id
        and (p.hidden = false or p.author_id = (select auth.uid()))
    )
  );

-- الإنشاء: صاحب التدوينة فقط
drop policy if exists polls_insert_owner on public.polls;
create policy polls_insert_owner on public.polls
  for insert to authenticated
  with check (
    exists (
      select 1 from public.posts p
      where p.id = polls.post_id and p.author_id = (select auth.uid())
    )
  );

drop policy if exists poll_options_insert_owner on public.poll_options;
create policy poll_options_insert_owner on public.poll_options
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.polls pl
      join public.posts p on p.id = pl.post_id
      where pl.id = poll_options.poll_id and p.author_id = (select auth.uid())
    )
  );

-- لا سياسة UPDATE على poll_options: تعديل العدّاد عبر الدالة الذرّية فقط
drop policy if exists poll_options_delete_owner on public.poll_options;
create policy poll_options_delete_owner on public.poll_options
  for delete to authenticated
  using (
    exists (
      select 1
      from public.polls pl
      join public.posts p on p.id = pl.post_id
      where pl.id = poll_options.poll_id and p.author_id = (select auth.uid())
    )
  );

-- التصويت: صاحب التصويت فقط، لاستطلاع نشط وتدوينة مرئية
drop policy if exists poll_votes_insert_own on public.poll_votes;
create policy poll_votes_insert_own on public.poll_votes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.polls pl
      join public.posts p on p.id = pl.post_id
      where pl.id = poll_votes.poll_id
        and pl.expires_at > now()
        and (p.hidden = false or p.author_id = (select auth.uid()))
    )
  );
