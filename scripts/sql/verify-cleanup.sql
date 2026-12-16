-- التحقّق النهائي: نظافة القاعدة + سلامة بنية المخطط
select
  (select count(*) from auth.users where email like '%@rawak.local') as auth_users_leftover,
  (select count(*) from auth.users)                                as auth_users_total,
  (select count(*) from public.profiles)                           as profiles,
  (select count(*) from public.posts)                              as posts,
  (select count(*) from public.likes)                              as likes,
  (select count(*) from public.bookmarks)                          as bookmarks,
  (select count(*) from public.follows)                            as follows,
  (select count(*) from public.blocks)                             as blocks,
  (select count(*) from public.reports)                            as reports,
  (select count(*) from public.conversations)                      as conversations,
  (select count(*) from public.messages)                           as messages,
  (select count(*) from public.notifications)                      as notifications;

select
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r')                          as tables,
  (select count(*) from pg_policies where schemaname = 'public')              as rls_policies,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace)  as functions,
  (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid
     join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and not t.tgisinternal)                         as triggers,
  (select count(*) from pg_indexes where schemaname = 'public')               as indexes,
  (select count(*) from public.blocked_terms)                                 as blocked_terms,
  (select count(*) from public.blocked_domains)                               as blocked_domains;
