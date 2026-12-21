-- =====================================================================
-- رَواق — إعادة منح EXECUTE لدوال .rpc() التي أسقطها الملف 009 ولم
-- تُمنح في الهجرات 20261221000001–20261221000004.
-- قابل لإعادة التشغيل بأمان (Idempotent).
--
-- السبب:
--   الملف 009 (20261211000009_security_fix.sql) ينفّذ:
--     revoke execute on all functions in schema public from public, anon, authenticated;
--   ثم يمنح قائمة محددة فقط. الدوال التالية ليست في القائمة، ففقدت
--   صلاحية التنفيذ رغم أن التطبيق يستدعيها عبر .rpc(...).
--
-- كل الدوال أدناه SECURITY DEFINER مع search_path = public.
-- لا تعديل على أي سياسة RLS ولا على صلاحيات الجداول.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) دوال البحث والقراءة العامة: يحتاجها الزائر والمستخدم المسجّل
--    (كلها SECURITY DEFINER وتفلتر داخلياً بـ auth.uid() و is_post_visible).
-- ---------------------------------------------------------------------
revoke execute on function public.search_posts(text, integer) from public, anon, authenticated;
revoke execute on function public.search_profiles(text, integer) from public, anon, authenticated;
revoke execute on function public.search_hashtags(text, integer) from public, anon, authenticated;
revoke execute on function public.get_suggested_feed(integer, double precision, timestamptz, uuid) from public, anon, authenticated;

grant execute on function public.search_posts(text, integer) to anon, authenticated;
grant execute on function public.search_profiles(text, integer) to anon, authenticated;
grant execute on function public.search_hashtags(text, integer) to anon, authenticated;
grant execute on function public.get_suggested_feed(integer, double precision, timestamptz, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2) دالة تصويت المستخدم المسجّل: ترفض anon داخلياً (auth.uid() is null).
-- ---------------------------------------------------------------------
revoke execute on function public.cast_poll_vote(uuid, uuid) from public, anon, authenticated;
grant execute on function public.cast_poll_vote(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3) دوال الإشراف والإدارة: للمستخدمين المسجّلين فقط، وكل واحدة تفحص
--    is_staff() أو is_admin() داخل جسمها قبل أي عمل.
-- ---------------------------------------------------------------------
revoke execute on function public.reconcile_all_counters() from public, anon, authenticated;
revoke execute on function public.admin_overview() from public, anon, authenticated;
revoke execute on function public.admin_list_users(text) from public, anon, authenticated;
revoke execute on function public.admin_set_suspension(uuid, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.admin_clear_suspension(uuid, text) from public, anon, authenticated;
revoke execute on function public.admin_set_role(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.admin_moderate_report(uuid, text, text, timestamptz) from public, anon, authenticated;

grant execute on function public.reconcile_all_counters() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_list_users(text) to authenticated;
grant execute on function public.admin_set_suspension(uuid, timestamptz, text) to authenticated;
grant execute on function public.admin_clear_suspension(uuid, text) to authenticated;
grant execute on function public.admin_set_role(uuid, text, text) to authenticated;
grant execute on function public.admin_moderate_report(uuid, text, text, timestamptz) to authenticated;
