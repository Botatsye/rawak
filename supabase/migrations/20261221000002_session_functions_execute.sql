-- =====================================================================
-- رَواق — إعادة منح EXECUTE لدوال المستخدم المسجّل بعد سحب 009 الشامل
-- قابل لإعادة التشغيل بأمان (Idempotent).
--
-- السبب:
--   ملف 009 (20261211000009_security_fix.sql) نفّذ:
--     revoke execute on all functions in schema public from public, anon, authenticated;
--   ثم منح EXECUTE لقائمة محددة فقط. الدوال التالية ليست في القائمة،
--   ففقد دور authenticated صلاحية تنفيذها.
--
-- تحقّق التعريفات:
--   * change_username(text)          — SECURITY DEFINER (sql/014 السطر 216)
--   * mark_hint_seen(text)           — SECURITY DEFINER (sql/014 السطر 318)
--   * reset_seen_hints()             — SECURITY DEFINER (sql/014 السطر 348)
--   * admin_set_gender(uuid, text, text) — SECURITY DEFINER (sql/014 السطر 175)
--   * get_my_account_state()         — SECURITY DEFINER (sql/015 السطر 73)
--
--   كلها SECURITY DEFINER وتعمل بصلاحيات مالكها، فلا تحتاج أي صلاحية
--   على الجداول. لا نغيّر هنا أي سياسة RLS ولا صلاحيات جداول.
--
-- سبب إضافة get_my_account_state():
--   الترويسة والجلسة (getSessionHeaderData في src/lib/supabase/server.ts)
--   تقرأ gender من هذه الدالة. بعد سحب 009 فشل استدعاؤها، فصار gender
--   يُقرأ null دائماً وتظهر نافذة «اختر الجنس» رغم أن القيمة محفوظة.
-- =====================================================================

revoke execute on function public.change_username(text) from public, anon;
grant execute on function public.change_username(text) to authenticated;

revoke execute on function public.mark_hint_seen(text) from public, anon;
grant execute on function public.mark_hint_seen(text) to authenticated;

revoke execute on function public.reset_seen_hints() from public, anon;
grant execute on function public.reset_seen_hints() to authenticated;

revoke execute on function public.admin_set_gender(uuid, text, text) from public, anon;
grant execute on function public.admin_set_gender(uuid, text, text) to authenticated;

revoke execute on function public.get_my_account_state() from public, anon;
grant execute on function public.get_my_account_state() to authenticated;
