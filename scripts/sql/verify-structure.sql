-- فحص حيّ سريع لبنية قاعدة «رَواق» (استعلام واحد يُعيد ملخّصاً)
select
  (select count(*)::int from pg_tables where schemaname = 'public')                      as public_tables,
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity)              as rls_enabled,
  (select count(*)::int from pg_policies where schemaname = 'public')                    as rls_policies,
  (select count(*)::int from pg_policies where schemaname = 'storage')                   as storage_policies,
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public')                                                        as functions,
  (select count(*)::int from pg_trigger t join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and not t.tgisinternal)                                 as triggers,
  (select count(*)::int from pg_indexes where schemaname = 'public')                     as indexes,
  (select count(*)::int from storage.buckets)                                           as buckets,
  (select count(*)::int from public.blocked_terms)                                      as blocked_terms,
  (select count(*)::int from public.blocked_domains)                                    as blocked_domains,
  (select count(*)::int from pg_publication where pubname = 'supabase_realtime')         as realtime_pub,
  (select count(*)::int from pg_publication_rel r
     join pg_publication p on p.oid = r.prpubid
     join pg_class c on c.oid = r.prrelid
     join pg_namespace n on n.oid = c.relnamespace
     where p.pubname = 'supabase_realtime' and n.nspname = 'public')                    as realtime_tables,
  (select count(*)::int from pg_attribute a join pg_class c on c.oid = a.attrelid
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = 'posts' and a.attname = 'has_media')   as has_media_col,
  (select count(*)::int from pg_constraint k join pg_class c on c.oid = k.conrelid
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and k.conname = 'posts_body_present')                   as body_present_c,
  (select count(*)::int from pg_trigger t join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'auth' and c.relname = 'users' and not t.tgisinternal)          as auth_triggers,
  (select string_agg(b.name, ', ' order by b.name) from storage.buckets b)               as bucket_names,
  (select string_agg(c.relname, ', ' order by c.relname) from pg_publication_rel r
     join pg_publication p on p.oid = r.prpubid
     join pg_class c on c.oid = r.prrelid
     join pg_namespace n on n.oid = c.relnamespace
     where p.pubname = 'supabase_realtime' and n.nspname = 'public')                    as realtime_list,
  (select string_agg(t.tablename, ', ' order by t.tablename) from pg_tables t
     where t.schemaname = 'public')                                                     as table_list,
  (select public.moderation_violation('هذا محتوى فيه قمار واحتيال') is not null)        as moderation_works,
  (select public.moderation_violation('تدوينة نظيفة تماماً') is null)                   as clean_allowed;
