-- Run after schema.sql in SQL Editor. Read-only checks, no data mutations.
-- Expected: each row below has passed=true. This checks configuration, not actual cross-account behavior.
with checks as (
 select 'projects has RLS' as test, coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.projects')),false) as passed
 union all select 'anon cannot select projects', not has_table_privilege('anon','public.projects','SELECT')
 union all select 'authenticated may select own rows via RLS', has_table_privilege('authenticated','public.projects','SELECT')
 union all select 'authenticated cannot directly insert', not has_table_privilege('authenticated','public.projects','INSERT')
 union all select 'authenticated cannot directly update', not has_table_privilege('authenticated','public.projects','UPDATE')
 union all select 'authenticated cannot directly delete', not has_table_privilege('authenticated','public.projects','DELETE')
 union all select 'owner select policy exists', exists(select 1 from pg_policies where schemaname='public' and tablename='projects' and cmd='SELECT' and 'authenticated'=any(roles))
 union all select 'anon cannot create project', not has_function_privilege('anon','public.create_project(text,text)','EXECUTE')
 union all select 'anon cannot rotate invites', not has_function_privilege('anon','public.rotate_invite(uuid)','EXECUTE')
 union all select 'anon cannot reopen brief', not has_function_privilege('anon','public.reopen_brief(uuid,text,integer,integer)','EXECUTE')
 union all select 'anon can open token-protected client project', has_function_privilege('anon','public.client_project(text)','EXECUTE')
 union all select 'anon can save token-protected answers', has_function_privilege('anon','public.save_interview(uuid,text,jsonb,integer)','EXECUTE')
 union all select 'anon may approve via token only', has_function_privilege('anon','public.approve_brief(text,text,integer)','EXECUTE')
 union all select 'anon cannot call private helper', not has_function_privilege('anon','public._client_view(public.projects)','EXECUTE')
 union all select 'authenticated cannot call private helper', not has_function_privilege('authenticated','public._answer_count(jsonb,boolean)','EXECUTE')
 union all select 'token expiry field exists', exists(select 1 from information_schema.columns where table_schema='public' and table_name='projects' and column_name='token_expires_at')
 union all select 'optimistic concurrency field exists', exists(select 1 from information_schema.columns where table_schema='public' and table_name='projects' and column_name='revision_no')
)
select * from checks order by test;
