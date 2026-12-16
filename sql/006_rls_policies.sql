-- =====================================================================
-- رَواق — الملف 006: سياسات الأمان على مستوى الصفوف (Row-Level Security)
-- القاعدة الذهبية: لا يُمنح أي وصول لم يُذكر صراحةً.
-- =====================================================================

alter table public.profiles        enable row level security;
alter table public.posts          enable row level security;
alter table public.likes          enable row level security;
alter table public.bookmarks      enable row level security;
alter table public.follows        enable row level security;
alter table public.blocks         enable row level security;
alter table public.reports        enable row level security;
alter table public.conversations  enable row level security;
alter table public.messages       enable row level security;
alter table public.notifications  enable row level security;
alter table public.blocked_terms  enable row level security;
alter table public.blocked_domains enable row level security;

-- ============================ الملفات الشخصية ========================
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to anon, authenticated
  using (true);

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists profiles_delete_self on public.profiles;
create policy profiles_delete_self on public.profiles
  for delete to authenticated
  using (id = (select auth.uid()));

-- ============================== التدوينات ===========================
-- ملاحظة مهمة: لا نستخدم هنا public.is_post_visible(id) لأنّها دالة STABLE
-- تستعلم من الجدول نفسه؛ فمع «INSERT … RETURNING» لا تكون الصفوف المُدرجة
-- حديثاً مرئيةً في لقطة الاستعلام، فيرفض PostgreSQL الإدراج.
-- لذلك يُكتب الشرط مباشرةً على الصفّ نفسه.
drop policy if exists posts_select_visible on public.posts;
create policy posts_select_visible on public.posts
  for select to anon, authenticated
  using (
    (hidden = false or author_id = (select auth.uid()))
    and not public.is_blocked_between(author_id, (select auth.uid()))
  );

drop policy if exists posts_insert_own on public.posts;
create policy posts_insert_own on public.posts
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (parent_id is null or public.is_post_visible(parent_id))
    and (repost_of_id is null or public.is_post_visible(repost_of_id))
  );

drop policy if exists posts_update_own on public.posts;
create policy posts_update_own on public.posts
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

drop policy if exists posts_delete_own on public.posts;
create policy posts_delete_own on public.posts
  for delete to authenticated
  using (author_id = (select auth.uid()));

-- ========================== الإعجابات والحفظ =========================
drop policy if exists likes_select_visible on public.likes;
create policy likes_select_visible on public.likes
  for select to authenticated
  using (public.is_post_visible(post_id));

drop policy if exists likes_insert_own on public.likes;
create policy likes_insert_own on public.likes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_post_visible(post_id)
  );

drop policy if exists likes_delete_own on public.likes;
create policy likes_delete_own on public.likes
  for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists bookmarks_select_own on public.bookmarks;
create policy bookmarks_select_own on public.bookmarks
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists bookmarks_insert_own on public.bookmarks;
create policy bookmarks_insert_own on public.bookmarks
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists bookmarks_delete_own on public.bookmarks;
create policy bookmarks_delete_own on public.bookmarks
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ============================== المتابعة ============================
drop policy if exists follows_select on public.follows;
create policy follows_select on public.follows
  for select to authenticated
  using (true);

drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows
  for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and not public.is_blocked_between(follower_id, following_id)
  );

drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows
  for delete to authenticated
  using (follower_id = (select auth.uid()));

-- =============================== الحظر =============================
drop policy if exists blocks_select_own on public.blocks;
create policy blocks_select_own on public.blocks
  for select to authenticated
  using (blocker_id = (select auth.uid()));

drop policy if exists blocks_insert_own on public.blocks;
create policy blocks_insert_own on public.blocks
  for insert to authenticated
  with check (blocker_id = (select auth.uid()));

drop policy if exists blocks_delete_own on public.blocks;
create policy blocks_delete_own on public.blocks
  for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- ============================== البلاغات ============================
drop policy if exists reports_select_own on public.reports;
create policy reports_select_own on public.reports
  for select to authenticated
  using (reporter_id = (select auth.uid()));

drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (
      (post_id is not null and public.is_post_visible(post_id))
      or reported_user_id is not null
    )
  );

-- ============================ المحادثات =============================
drop policy if exists conversations_select_participant on public.conversations;
create policy conversations_select_participant on public.conversations
  for select to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

drop policy if exists conversations_insert_participant on public.conversations;
create policy conversations_insert_participant on public.conversations
  for insert to authenticated
  with check (user_a = (select auth.uid()) or user_b = (select auth.uid()));

drop policy if exists conversations_update_participant on public.conversations;
create policy conversations_update_participant on public.conversations
  for update to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()))
  with check (user_a = (select auth.uid()) or user_b = (select auth.uid()));

drop policy if exists conversations_delete_participant on public.conversations;
create policy conversations_delete_participant on public.conversations
  for delete to authenticated
  using (user_a = (select auth.uid()) or user_b = (select auth.uid()));

-- ============================== الرسائل =============================
drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant on public.messages
  for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    )
  );

drop policy if exists messages_insert_participant on public.messages;
create policy messages_insert_participant on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    )
    and public.can_message(sender_id, (
      select case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
      from public.conversations c where c.id = messages.conversation_id
    ))
  );

drop policy if exists messages_update_participant on public.messages;
create policy messages_update_participant on public.messages
  for update to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    )
  )
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.user_a = (select auth.uid()) or c.user_b = (select auth.uid()))
    )
  );

-- ============================= الإشعارات ============================
drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ==================== قاموس الفلترة (قراءة خدمة فقط) ==================
-- لا تُمنح أي سياسة للعميل: الجدولان يقرآن فقط بواسطة service_role
-- ودوال SECURITY DEFINER (محرك الفلترة) — حفاظاً على سرّية القاموس.
