-- ملخّص مدمج لبقايا البيانات (سطر واحد)
select
  'profiles=' || (select count(*) from public.profiles)
  || ' posts=' || (select count(*) from public.posts)
  || ' likes=' || (select count(*) from public.likes)
  || ' bookmarks=' || (select count(*) from public.bookmarks)
  || ' follows=' || (select count(*) from public.follows)
  || ' blocks=' || (select count(*) from public.blocks)
  || ' reports=' || (select count(*) from public.reports)
  || ' conversations=' || (select count(*) from public.conversations)
  || ' messages=' || (select count(*) from public.messages)
  || ' notifications=' || (select count(*) from public.notifications)
  || ' auth_users=' || (select count(*) from auth.users) as leftovers;
