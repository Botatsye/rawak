-- =====================================================================
-- رَواق — إصلاح EXECUTE لدوال مشغّلات/فهارس جدول public.posts
-- =====================================================================
-- السبب: الملف 009 يسحب EXECUTE عن كل دوال public ثم يمنح قائمة محددة.
-- دوال التطبيع المستخدمة في فهارس التعبير على public.posts ليست في تلك
-- القائمة، فتفشل عملية الإدراج/التحديث بـ:
--   42501 | permission denied for function normalize_hashtags_text
-- (والمستخدم المنفّذ authenticated، لأن تعبيرات الفهارس تُقيَّم بصلاحياته).
--
-- الدوال الثلاث آمنة: SQL immutable لا تقرأ جداول ولا تعدّلها.
-- لا تعدّل أي سياسة RLS ولا صلاحيات جداول ولا دوال admin_*.
-- الدالتان strip_invisible و strip_diacritics (تستدعيهما normalize_arabic)
-- مُمنوحتان أصلاً لـ anon, authenticated من الملف 009، وكذلك extract_hashtags.
-- =====================================================================

revoke execute on function public.normalize_hashtags_text(text[]) from public, anon, authenticated;
revoke execute on function public.normalize_arabic_array(text[])   from public, anon, authenticated;
revoke execute on function public.normalize_arabic(text)           from public, anon, authenticated;

grant execute on function public.normalize_hashtags_text(text[]) to authenticated;
grant execute on function public.normalize_arabic_array(text[])   to authenticated;
grant execute on function public.normalize_arabic(text)           to authenticated;
