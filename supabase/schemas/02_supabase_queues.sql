create extension if not exists pgmq;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
select pgmq.create('yi_imports');
select pgmq.create('yi_ai');

revoke all on schema pgmq from public, anon, authenticated;
grant usage on schema pgmq to service_role;
grant execute on all functions in schema pgmq to service_role;
revoke all on pgmq.q_yi_imports,pgmq.q_yi_ai,pgmq.a_yi_imports,pgmq.a_yi_ai from public,anon,authenticated;
grant select,insert,update,delete on pgmq.q_yi_imports,pgmq.q_yi_ai,pgmq.a_yi_imports,pgmq.a_yi_ai to service_role;
grant usage,select on sequence pgmq.q_yi_imports_msg_id_seq,pgmq.q_yi_ai_msg_id_seq to service_role;
alter table pgmq.q_yi_imports enable row level security;
alter table pgmq.q_yi_ai enable row level security;
alter table pgmq.a_yi_imports enable row level security;
alter table pgmq.a_yi_ai enable row level security;

create table public.yi_runtime (
 id text primary key check(id='maintenance'), maintenance_at timestamptz not null default '-infinity',
 wake_at timestamptz not null default '-infinity'
);
insert into public.yi_runtime(id) values('maintenance');
alter table public.yi_runtime enable row level security;
revoke all on public.yi_runtime from public,anon,authenticated;
grant select,update on public.yi_runtime to service_role;

create function public.yi_queue(operation text, queue text, value jsonb default null, message_id bigint default null, delay integer default 0)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r record; existing bigint;
begin
 if queue not in ('yi_imports','yi_ai') or operation not in ('send','read','delete','archive','retry') or delay not between 0 and 3600 then raise exception 'invalid_queue_operation';end if;
 if operation='send' then
  if jsonb_typeof(value)<>'object' or octet_length(value::text)>2048 or value->>'kind' not in ('import','classify','classify-page','ai-dispatch') or coalesce(length(value->>'id'),0) not between 1 and 100 then raise exception 'invalid_task';end if;
  perform pg_advisory_xact_lock(hashtextextended('yi_queue:'||queue||value::text,0));
  execute format('select msg_id from pgmq.%I where message=$1 and read_ct=0 limit 1','q_'||queue) into existing using value;
  if existing is null then select s into existing from pgmq.send(queue,value,delay) s;end if;
  return to_jsonb(existing);
 elsif operation='read' then
  select * into r from pgmq.read(queue,180,1);
  if not found then return null;end if;
  return jsonb_build_object('id',r.msg_id,'attempts',r.read_ct,'task',r.message);
 elsif operation='retry' then perform pgmq.set_vt(queue,message_id,delay);
 elsif operation='archive' then perform pgmq.archive(queue,message_id);
 else perform pgmq.delete(queue,message_id);
 end if;
 return 'true'::jsonb;
end $$;

create function public.yi_queue_maintenance() returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 update public.yi_runtime set maintenance_at=now() where id='maintenance' and maintenance_at<now()-interval '2 minutes';
 if not found then return false;end if;
 delete from pgmq.q_yi_imports where enqueued_at<now()-interval '29 days';
 delete from pgmq.q_yi_ai where enqueued_at<now()-interval '29 days';
 delete from pgmq.a_yi_imports where enqueued_at<now()-interval '29 days';
 delete from pgmq.a_yi_ai where enqueued_at<now()-interval '29 days';
 return true;
end $$;

grant usage on schema vault,net to service_role;
grant select on vault.decrypted_secrets,vault.secrets to service_role;
grant execute on function net.http_post(text,jsonb,jsonb,jsonb,integer) to service_role;
create function public.yi_wake() returns boolean
language plpgsql security invoker set search_path='' as $$
declare endpoint text; token text;
begin
 if not exists(select 1 from public.yi_workspaces where not released and expires_at>now()) then return false;end if;
 update public.yi_runtime set wake_at=now() where id='maintenance' and wake_at<now()-interval '10 seconds';
 if not found then return false;end if;
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='yi_jobs_url';
 select decrypted_secret into token from vault.decrypted_secrets where name='yi_runner_secret';
 if endpoint is null or token is null then return false;end if;
 perform net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-yi-runner',token),body:='{}'::jsonb,timeout_milliseconds:=10000);
 return true;
end $$;
revoke all on function public.yi_queue(text,text,jsonb,bigint,integer),public.yi_queue_maintenance(),public.yi_wake() from public,anon,authenticated;
grant execute on function public.yi_queue(text,text,jsonb,bigint,integer),public.yi_queue_maintenance(),public.yi_wake() to service_role;
select cron.schedule('yi-research-dispatch','30 seconds','select public.yi_wake()');
select cron.schedule('yi-research-retention','5 3 * * *','select public.yi_expire(); select public.yi_queue_maintenance();');
