-- فحص تفصيلي لبنية قاعدة «رَواق» (نص واحد موجز)
select concat_ws(E'\n', 
  'دلاء التخزين: ' || coalesce((select string_agg(b.name, ', ' order by b.name) from storage.buckets b), 'لا شيء'),
  'سياسات storage: ' || (select count(*)::int from pg_policies where schemaname = 'storage')::text,
  'جداول Realtime: ' || coalesce((select string_agg(c.relname, ', ' order by c.relname) from pg_publication_rel r join pg_publication p on p.oid = r.prpubid join pg_class c on c.oid = r.prrelid join pg_namespace n on n.oid = c.relnamespace where p.pubname = 'supabase_realtime' and n.nspname = 'public'), 'لا شيء'),
  'عمود has_media: ' || (select count(*)::int from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'posts' and a.attname = 'has_media')::text,
  'قيد posts_body_present: ' || (select count(*)::int from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and k.conname = 'posts_body_present')::text,
  'مشغّل auth.users: ' || coalesce((select string_agg(tg.tgname, ', ') from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'auth' and c.relname = 'users' and not tg.tgisinternal), 'لا شيء'),
  'مشغّلات public: ' || (select count(*)::int from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not tg.tgisinternal)::text,
  'محرك الفلترة يرفض المخالف: ' || (select public.moderation_violation('هذا فيه قمار واحتيال') is not null)::text,
  'محرك الفلترة يمرّر السليم: ' || (select public.moderation_violation('تدوينة نظيفة تماماً') is null)::text,
  'مصطلحات القاموس: ' || (select count(*)::int from public.blocked_terms)::text,
  'نطاقات القاموس: ' || (select count(*)::int from public.blocked_domains)::text
) as النتيجة;
