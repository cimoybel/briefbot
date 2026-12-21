-- BriefBot v0.2 cloud pilot. Run ONCE in a fresh Supabase project SQL editor.
-- No anonymous table access; privileged functions expose only the needed operations.
begin;
create table public.projects(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 token text unique not null default (replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')),
 token_expires_at timestamptz not null default (now()+interval '14 days'),
 revision_no integer not null default 0 check(revision_no>=0),
 name text not null check(char_length(name) between 1 and 120),
 client text not null check(char_length(client) between 1 and 120),
 status text not null default 'draft' check(status in ('draft','locked')),
 version integer not null default 1 check(version>0),
 answers jsonb not null default '{}',
 approvals jsonb not null default '[]',
 assessments jsonb not null default '[]',
 revisions jsonb not null default '[]',
 created_at timestamptz not null default now()
);
create index projects_owner_idx on public.projects(owner_id);
alter table public.projects enable row level security;
create policy "Owner can read only own projects" on public.projects
 for select to authenticated using (owner_id=(select auth.uid()));
revoke all on public.projects from anon,authenticated;
grant select on public.projects to authenticated;

create function public._client_view(p public.projects) returns jsonb
 language sql stable set search_path='' as $$
 select jsonb_build_object('id',p.id,'name',p.name,'client',p.client,'status',p.status,
 'version',p.version,'revision_no',p.revision_no,'answers',p.answers,'approvals',
 case when p.status='locked' and jsonb_array_length(p.approvals)>0 then jsonb_build_array(p.approvals->-1) else '[]'::jsonb end,
 'created_at',p.created_at);
 $$;
create function public._answer_count(p_answers jsonb, p_full boolean) returns boolean
 language plpgsql immutable set search_path='' as $$
declare k text; a jsonb; max_choice int; ch numeric;
begin
 if jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text)>45000 then return false; end if;
 for k,a in select key,value from jsonb_each(p_answers) loop
  max_choice := case when k in ('philosophy','palette','anti_pattern') then 3 when k in ('goal','audience','value','persona','stress_test','ecosystem','governance') then 2 else -1 end;
  if max_choice<0 or jsonb_typeof(a) is distinct from 'object' or exists(select 1 from jsonb_object_keys(a) as keys(key) where key not in ('choice','note','defer')) then return false; end if;
  if a ? 'note' and (jsonb_typeof(a->'note') is distinct from 'string' or char_length(a->>'note')>2000) then return false; end if;
  if a ? 'defer' and jsonb_typeof(a->'defer') is distinct from 'boolean' then return false; end if;
  if a ? 'choice' then
   if jsonb_typeof(a->'choice') is distinct from 'number' then return false; end if;
   ch:=(a->>'choice')::numeric;
   if ch<>trunc(ch) or ch<0 or ch>max_choice then return false; end if;
  end if;
  if p_full then
   if not (a ? 'choice') or coalesce((a->>'defer')::boolean,false) then return false; end if;
   if (k in ('goal','audience','value','governance') or (k='anti_pattern' and a->>'choice'='3')) and char_length(trim(coalesce(a->>'note','')))<8 then return false; end if;
  end if;
 end loop;
 return not p_full or (select count(*) from jsonb_object_keys(p_answers))=10;
end $$;

create function public.create_project(p_name text,p_client text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 if auth.uid() is null then raise exception 'Login diperlukan'; end if;
 if char_length(trim(coalesce(p_name,''))) not between 1 and 120 or char_length(trim(coalesce(p_client,''))) not between 1 and 120 then raise exception 'Nama tidak valid'; end if;
 insert into public.projects(owner_id,name,client) values(auth.uid(),trim(p_name),trim(p_client)) returning * into p;
 return to_jsonb(p);
end $$;

create function public.client_project(p_token text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 select * into p from public.projects where token=p_token and token_expires_at>now();
 if not found then raise exception 'Tautan tidak valid'; end if;
 return public._client_view(p);
end $$;

create function public.save_interview(p_id uuid,p_token text,p_answers jsonb,p_expected_revision integer) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 if not public._answer_count(p_answers,false) then raise exception 'Jawaban tidak valid'; end if;
 select * into p from public.projects where
 (p_token is not null and token=p_token and token_expires_at>now()) or (p_token is null and id=p_id and owner_id=auth.uid()) for update;
 if not found then raise exception 'Proyek tidak valid'; end if;
 if p.revision_no is distinct from p_expected_revision then raise exception 'Versi data berubah' using errcode='PT409'; end if;
 if p.status<>'draft' then raise exception 'Brief terkunci'; end if;
 update public.projects set answers=p_answers,revision_no=revision_no+1 where id=p.id returning * into p;
 if p_token is not null then return public._client_view(p); end if;
 return to_jsonb(p);
end $$;

create function public.approve_brief(p_token text,p_approver text,p_expected_revision integer) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 if char_length(trim(coalesce(p_approver,''))) not between 1 and 120 then raise exception 'Nama penyetuju tidak valid'; end if;
 select * into p from public.projects where token=p_token and token_expires_at>now() for update;
 if not found then raise exception 'Tautan tidak valid'; end if;
 if p.revision_no is distinct from p_expected_revision then raise exception 'Versi data berubah' using errcode='PT409'; end if;
 if p.status<>'draft' then raise exception 'Brief sudah terkunci'; end if;
 if not public._answer_count(p.answers,true) then raise exception 'Lengkapi seluruh pertanyaan'; end if;
 update public.projects set status='locked', revision_no=revision_no+1, approvals=approvals||jsonb_build_array(jsonb_build_object(
 'version',p.version,'approver',trim(p_approver),'at',now(),'answers',p.answers
 )) where id=p.id returning * into p;
 return public._client_view(p);
end $$;

create function public.reopen_brief(p_id uuid,p_reason text,p_fee integer,p_expected_revision integer) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 if char_length(trim(coalesce(p_reason,''))) not between 1 and 2000 or p_fee is null or p_fee not between 0 and 1000000000 then raise exception 'Alasan/biaya tidak valid'; end if;
 select * into p from public.projects where id=p_id and owner_id=auth.uid() for update;
 if not found then raise exception 'Proyek tidak valid'; end if;
 if p.revision_no is distinct from p_expected_revision then raise exception 'Versi data berubah' using errcode='PT409'; end if;
 if p.status<>'locked' then raise exception 'Perlu brief terkunci'; end if;
 if p.version>=50 or jsonb_array_length(p.revisions)>=200 then raise exception 'Batas versi pilot tercapai'; end if;
 update public.projects set status='draft',version=version+1,revision_no=revision_no+1,token=(replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','')),token_expires_at=now()+interval '14 days',revisions=revisions||jsonb_build_array(jsonb_build_object(
 'id',gen_random_uuid(),'version',p.version,'request',trim(p_reason),'kind','Change order','fee',p_fee,'status','Disepakati (dicatat desainer)','at',now()
 )) where id=p.id returning * into p;
 return to_jsonb(p);
end $$;

create function public.add_assessment(p_id uuid,p_record jsonb,p_expected_revision integer) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects; keys text[]:=array['goal','audience','persona','palette','stress_test','anti_pattern']; weights int[]:=array[25,20,20,15,15,5]; i int; r jsonb; rating numeric; total numeric:=0;
begin
 if jsonb_typeof(p_record) is distinct from 'object' or octet_length(p_record::text)>30000 or coalesce(p_record->>'hard','') not in ('pass','fail') or char_length(trim(coalesce(p_record->>'name',''))) not between 1 and 120 then raise exception 'Penilaian tidak valid'; end if;
 if jsonb_typeof(p_record->'ratings') is distinct from 'object' or (select count(*) from jsonb_object_keys(p_record->'ratings'))<>6 then raise exception 'Rating tidak valid'; end if;
 for i in 1..6 loop
  r:=p_record->'ratings'->keys[i];
  if jsonb_typeof(r) is distinct from 'object' or exists(select 1 from jsonb_object_keys(r) as keys(k) where k not in ('value','note')) then raise exception 'Rating tidak valid'; end if;
  if jsonb_typeof(r->'value') is distinct from 'number' or char_length(trim(coalesce(r->>'note',''))) not between 1 and 2000 then raise exception 'Rating dan alasan wajib'; end if;
  rating:=(r->>'value')::numeric;
  if rating<>trunc(rating) or rating not between 0 and 5 then raise exception 'Rating tidak valid'; end if;
  total:=total+rating*weights[i]/5;
 end loop;
 select * into p from public.projects where id=p_id and owner_id=auth.uid() for update;
 if not found then raise exception 'Proyek tidak valid'; end if;
 if p.revision_no is distinct from p_expected_revision then raise exception 'Versi data berubah' using errcode='PT409'; end if;
 if p.status<>'locked' then raise exception 'Perlu brief terkunci'; end if;
 if jsonb_array_length(p.assessments)>=100 then raise exception 'Batas penilaian pilot tercapai'; end if;
 update public.projects set revision_no=revision_no+1,assessments=assessments||jsonb_build_array(jsonb_build_object('name',p_record->>'name','ratings',p_record->'ratings','hard',p_record->>'hard','score',round(total),'version',p.version,'at',now())) where id=p.id returning * into p;
 return to_jsonb(p);
end $$;

create function public.add_revision(p_id uuid,p_record jsonb,p_expected_revision integer) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 if jsonb_typeof(p_record) is distinct from 'object' or octet_length(p_record::text)>12000 or char_length(trim(coalesce(p_record->>'request',''))) not between 1 and 2000 or coalesce(p_record->>'kind','') not in ('Koreksi sesuai brief','Preferensi minor','Usulan perubahan arah') then raise exception 'Revisi tidak valid'; end if;
 select * into p from public.projects where id=p_id and owner_id=auth.uid() for update;
 if not found then raise exception 'Proyek tidak valid'; end if;
 if p.revision_no is distinct from p_expected_revision then raise exception 'Versi data berubah' using errcode='PT409'; end if;
 if p.status<>'locked' then raise exception 'Perlu brief terkunci'; end if;
 if jsonb_array_length(p.revisions)>=200 then raise exception 'Batas revisi pilot tercapai'; end if;
 update public.projects set revision_no=revision_no+1,revisions=revisions||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'request',p_record->>'request','kind',p_record->>'kind','fee',0,'status','Dicatat','version',p.version,'at',now())) where id=p.id returning * into p;
 return to_jsonb(p);
end $$;

create function public.rotate_invite(p_id uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 update public.projects set token=(replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','')),token_expires_at=now()+interval '14 days'
 where id=p_id and owner_id=auth.uid() returning * into p;
 if not found then raise exception 'Proyek tidak valid'; end if;
 return to_jsonb(p);
end $$;
create function public.revoke_invite(p_id uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare p public.projects;
begin
 update public.projects set token_expires_at=now() where id=p_id and owner_id=auth.uid() returning * into p;
 if not found then raise exception 'Proyek tidak valid'; end if;
 return to_jsonb(p);
end $$;

revoke all on function public._client_view(public.projects),public._answer_count(jsonb,boolean),public.create_project(text,text),public.client_project(text),public.save_interview(uuid,text,jsonb,integer),public.approve_brief(text,text,integer),public.reopen_brief(uuid,text,integer,integer),public.add_assessment(uuid,jsonb,integer),public.add_revision(uuid,jsonb,integer),public.rotate_invite(uuid),public.revoke_invite(uuid) from public,anon,authenticated;
grant execute on function public.create_project(text,text),public.reopen_brief(uuid,text,integer,integer),public.add_assessment(uuid,jsonb,integer),public.add_revision(uuid,jsonb,integer),public.rotate_invite(uuid),public.revoke_invite(uuid) to authenticated;
grant execute on function public.client_project(text),public.save_interview(uuid,text,jsonb,integer),public.approve_brief(text,text,integer) to anon,authenticated;
commit;
