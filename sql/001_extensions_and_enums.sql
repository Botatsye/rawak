-- =====================================================================
-- رَواق — الملف 001: الامتدادات وأنواع البيانات (Enums)
-- ترتيب التنفيذ: نفّذ الملفات بالترتيب الرقمي من 001 إلى 007
-- الملف قابل لإعادة التنفيذ (Idempotent)
-- =====================================================================

-- trigram: بحث عربي جزئي سريع داخل النصوص (ILIKE '%...%') وفهرسة الوسوم
create extension if not exists pg_trgm with schema extensions;

-- pgcrypto: توليد معرّفات UUID عشوائية على مستوى قاعدة البيانات
create extension if not exists pgcrypto with schema extensions;

-- الأنواع المخصصة =====================================================

-- سياسة خصوصية الرسائل الخاصة (القيمة الإلزامية: من أتابعهم فقط)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'dm_privacy_enum') then
    create type public.dm_privacy_enum as enum (
      'following_only', -- من أتابعهم فقط (الافتراضي الإلزامي)
      'everyone',       -- الجميع
      'closed'          -- مغلقة تماماً
    );
  end if;
end
$$;

-- أنواع الإشعارات
do $$
begin
  if not exists (select 1 from pg_type where typname = 'notification_type_enum') then
    create type public.notification_type_enum as enum (
      'like',   -- أعجب
      'reply',  -- ردّ
      'repost', -- إعادة نشر
      'follow', -- متابعة
      'mention' -- إشارة
    );
  end if;
end
$$;

-- فئات الإبلاغ
do $$
begin
  if not exists (select 1 from pg_type where typname = 'report_category_enum') then
    create type public.report_category_enum as enum (
      'indecent',       -- محتوى غير لائق أو مخالف للضوابط الشرعية
      'abuse',          -- إساءة لفظية أو تحرش أو قذف
      'scam_gambling',  -- ترويج لقمار أو احتيال أو محرمات
      'spam'            -- محتوى مزعج أو متكرر
    );
  end if;
end
$$;

-- رموز حالة الإخفاء التلقائي
do $$
begin
  if not exists (select 1 from pg_type where typname = 'hidden_reason_enum') then
    create type public.hidden_reason_enum as enum (
      'reports',    -- بلاغات متكررة
      'moderation', -- فلترة آلية
      'deleted'     -- حذف من قِرصه
    );
  end if;
end
$$;
