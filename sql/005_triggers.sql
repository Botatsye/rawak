-- =====================================================================
-- رَواق — الملف 005: المشغّلات (Triggers)
-- =====================================================================

-- ---------- الملف الشخصي ----------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- حارس الفلترة الأخلاقية على اسم المستخدم
drop trigger if exists profiles_guard_username on public.profiles;
create trigger profiles_guard_username
  before insert or update of username on public.profiles
  for each row execute function public.guard_moderated_column('username');

-- حارس الفلترة الأخلاقية على الاسم الكامل
drop trigger if exists profiles_guard_full_name on public.profiles;
create trigger profiles_guard_full_name
  before insert or update of full_name on public.profiles
  for each row execute function public.guard_moderated_column('full_name');

-- حارس الفلترة الأخلاقية على النبذة
drop trigger if exists profiles_guard_bio on public.profiles;
create trigger profiles_guard_bio
  before insert or update of bio on public.profiles
  for each row execute function public.guard_moderated_column('bio');

-- ---------- إنشاء الحساب ----------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
  v_fullname text;
begin
  -- الموافقة الإلزامية على ميثاق رَواق الأخلاقي
  if coalesce(new.raw_user_meta_data ->> 'charter_accepted', '') <> 'true' then
    raise exception 'يلزم الموافقة على ميثاق رَواق الأخلاقي' using errcode = '22023';
  end if;

  v_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  v_fullname := coalesce(new.raw_user_meta_data ->> 'full_name', '');

  if v_username !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'اسم المستخدم يجب أن يتكون من 3 إلى 24 حرفاً أو رقماً أو شرطة سفلية' using errcode = '22023';
  end if;

  insert into public.profiles (id, username, full_name)
  values (new.id, v_username, left(v_fullname, 80));

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- التدوينات ----------

drop trigger if exists posts_sync_hashtags on public.posts;
create trigger posts_sync_hashtags
  before insert or update of body on public.posts
  for each row execute function public.sync_post_hashtags();

drop trigger if exists posts_guard_body on public.posts;
create trigger posts_guard_body
  before insert or update of body on public.posts
  for each row execute function public.guard_moderated_column('body');

drop trigger if exists posts_sync_reply_counter on public.posts;
create trigger posts_sync_reply_counter
  after insert or update of parent_id or delete on public.posts
  for each row execute function public.sync_reply_counter();

drop trigger if exists posts_sync_repost_counter on public.posts;
create trigger posts_sync_repost_counter
  after insert or update of repost_of_id or delete on public.posts
  for each row execute function public.sync_repost_counter();

drop trigger if exists posts_sync_post_counter on public.posts;
create trigger posts_sync_post_counter
  after insert or delete on public.posts
  for each row execute function public.sync_post_counter();

drop trigger if exists posts_notify on public.posts;
create trigger posts_notify
  after insert on public.posts
  for each row execute function public.notify_reply();

-- ---------- الإعجابات ----------

drop trigger if exists likes_sync_counter on public.likes;
create trigger likes_sync_counter
  after insert or delete on public.likes
  for each row execute function public.sync_like_counter();

drop trigger if exists likes_notify on public.likes;
create trigger likes_notify
  after insert on public.likes
  for each row execute function public.notify_like();

-- ---------- المتابعة ----------

drop trigger if exists follows_sync_counter on public.follows;
create trigger follows_sync_counter
  after insert or delete on public.follows
  for each row execute function public.sync_follow_counter();

drop trigger if exists follows_notify on public.follows;
create trigger follows_notify
  after insert on public.follows
  for each row execute function public.notify_follow();

-- ---------- الحظر ----------

drop trigger if exists blocks_sever_follows on public.blocks;
create trigger blocks_sever_follows
  after insert on public.blocks
  for each row execute function public.sever_follows_on_block();

-- ---------- البلاغات ----------

drop trigger if exists reports_auto_hide on public.reports;
create trigger reports_auto_hide
  after insert on public.reports
  for each row execute function public.auto_hide_on_reports();

-- ---------- الرسائل ----------

create or replace function public.guard_message_immutable()
returns trigger
language plpgsql
as $$
begin
  if new.body is distinct from old.body
     or new.sender_id is distinct from old.sender_id
     or new.conversation_id is distinct from old.conversation_id then
    raise exception 'لا يمكن تعديل محتوى الرسائل المرسلة' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_guard_body on public.messages;
create trigger messages_guard_body
  before insert on public.messages
  for each row execute function public.guard_moderated_column('body');

drop trigger if exists messages_guard_immutable on public.messages;
create trigger messages_guard_immutable
  before update on public.messages
  for each row execute function public.guard_message_immutable();

create or replace function public.sync_conversation_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
     set last_message_at = new.created_at
   where id = new.conversation_id;
  return null;
end;
$$;

drop trigger if exists messages_sync_conversation on public.messages;
create trigger messages_sync_conversation
  after insert on public.messages
  for each row execute function public.sync_conversation_activity();
