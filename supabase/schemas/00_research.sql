create table public.yi_channels (
  id text primary key, payload jsonb not null, cursor text, pending_ids text[] not null default '{}',
  exhausted boolean not null default false, imported integer not null default 0,
  updated_at timestamptz not null default now(), expires_at timestamptz not null
);
create table public.yi_videos (
  id text primary key, channel_id text not null references public.yi_channels(id) on delete cascade,
  published_at timestamptz not null, payload jsonb not null, input_hash text not null,
  fetched_at timestamptz not null, expires_at timestamptz not null
);
create index yi_videos_channel_date on public.yi_videos(channel_id, published_at desc, id);
create index yi_videos_expiry on public.yi_videos(expires_at);
create index yi_videos_refresh on public.yi_videos(channel_id, fetched_at);
create table public.yi_taxonomy (
  version text primary key, payload jsonb not null
);
create table public.yi_classifications (
  video_id text primary key references public.yi_videos(id) on delete cascade,
  input_hash text not null, payload jsonb,
  complete boolean not null default false, lease uuid, lease_until timestamptz, failures integer not null default 0,
  expires_at timestamptz not null
);
create table public.yi_jobs (
  id uuid primary key, channel_id text not null references public.yi_channels(id) on delete cascade,
  payload jsonb not null, status text not null check (status in ('queued','running','completed','failed')),
  lease uuid, lease_until timestamptz, failures integer not null default 0, created_at timestamptz not null default now()
);
create unique index yi_jobs_active_channel on public.yi_jobs(channel_id) where status in ('queued','running');
create index yi_jobs_recovery on public.yi_jobs(status, lease_until);
create table public.yi_job_access (
  job_id uuid not null references public.yi_jobs(id) on delete cascade,
  session_hash text not null, primary key (job_id, session_hash)
);
create index yi_access_session on public.yi_job_access(session_hash);
create table public.yi_request_limits (
  id text primary key, window_start timestamptz not null default now(), requests integer not null default 1
);
create table public.yi_usage (
  day date not null, provider text not null, operation text not null,
  calls bigint not null default 0, input_tokens bigint not null default 0, output_tokens bigint not null default 0,
  primary key (day, provider, operation)
);

create function public.yi_has_access(channel text, actor text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.yi_job_access a join public.yi_jobs j on a.job_id=j.id
    where j.channel_id=channel and a.session_hash=actor);
$$;

create function public.yi_create_job(channel text, requested integer, operation text, actor text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare r public.yi_jobs; c public.yi_channels; data jsonb; new_id uuid; ready boolean;
begin
  if requested not in (500,2000) or operation not in ('import','refresh') then raise exception 'invalid import'; end if;
  perform pg_advisory_xact_lock(hashtextextended(channel, 0));
  select * into c from public.yi_channels where id=channel;
  if not found then raise exception 'channel missing'; end if;
  select * into r from public.yi_jobs where channel_id=channel and status in ('queued','running') limit 1;
  if found then
    if operation='import' and r.payload->>'kind'='import' and requested>(r.payload->>'target')::integer then
      update public.yi_jobs set payload=jsonb_set(payload,'{target}',to_jsonb(requested)) where id=r.id returning * into r;
    end if;
    insert into public.yi_job_access values(r.id,actor) on conflict do nothing;
    return r.payload;
  end if;
  ready := operation='import' and c.updated_at>now()-interval '24 hours' and (c.imported>=requested or c.exhausted);
  new_id := gen_random_uuid();
  data := jsonb_build_object('id',new_id,'channelId',channel,'target',requested,'kind',operation,
    'status',case when ready then 'completed' else 'queued' end,
    'processed',case when operation='import' then c.imported else 0 end,'skipped',0,
    'cursor',case when operation='import' then c.cursor else null end,'error',null,'retryable',false,'createdAt',now(),'updatedAt',now());
  insert into public.yi_jobs(id,channel_id,payload,status) values(new_id,channel,data,data->>'status');
  insert into public.yi_job_access values(new_id,actor);
  return data;
end $$;

create function public.yi_claim_job(job uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare r public.yi_jobs;
begin
  update public.yi_jobs set lease=gen_random_uuid(),lease_until=now()+interval '3 minutes',status='running',
    payload=payload||jsonb_build_object('status','running','updatedAt',now())
    where id=job and (status='queued' or (status='running' and lease_until<now())) returning * into r;
  if not found then return null; end if;
  return r.payload||jsonb_build_object('lease',r.lease);
end $$;

create function public.yi_finish_job_step(job uuid, lease uuid, patch jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if patch->>'status'='completed' and exists(select 1 from public.yi_jobs j join public.yi_channels c on j.channel_id=c.id where j.id=job and j.payload->>'kind'='import' and (j.payload->>'target')::integer>(patch->>'processed')::integer and not c.exhausted) then
    patch := jsonb_set(patch,'{status}','"queued"'::jsonb);
  end if;
  update public.yi_jobs j set payload=j.payload||patch||jsonb_build_object('updatedAt',now()),
    status=coalesce(patch->>'status',j.status),lease=null,lease_until=null,
    failures=case when patch->>'error' is null then 0 else j.failures end
    where j.id=job and j.lease=yi_finish_job_step.lease;
  if not found then raise exception 'lease lost'; end if;
end $$;

create function public.yi_requeue(job uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.yi_jobs set status='queued',payload=payload||'{"status":"queued"}'::jsonb
  where id=job and status='failed' and (payload->>'retryable')::boolean;
$$;

create function public.yi_fail_class(video text, reason text) returns void
language sql security invoker set search_path = '' as $$
  update public.yi_classifications c set complete=true,lease=null,lease_until=null,
    payload=coalesce(c.payload,jsonb_build_object('videoId',video,'hash',c.input_hash,'pipeline','{}'::jsonb))||
      jsonb_build_object('data',jsonb_build_object('topic','unknown','format','unknown','reason',reason,
        'evidence','[]'::jsonb,'sources','[]'::jsonb,'status','review','version','content-v1','model','deepseek-flash','updatedAt',now()))
  where c.video_id=video and not c.complete;
$$;

create function public.yi_admit(actor text, address text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare n integer; p integer;
begin
  insert into public.yi_request_limits(id) values('session:'||actor)
    on conflict(id) do update set requests=case when yi_request_limits.window_start<now()-interval '1 hour' then 1 else yi_request_limits.requests+1 end,
    window_start=case when yi_request_limits.window_start<now()-interval '1 hour' then now() else yi_request_limits.window_start end returning requests into n;
  insert into public.yi_request_limits(id) values('ip:'||address)
    on conflict(id) do update set requests=case when yi_request_limits.window_start<now()-interval '1 hour' then 1 else yi_request_limits.requests+1 end,
    window_start=case when yi_request_limits.window_start<now()-interval '1 hour' then now() else yi_request_limits.window_start end returning requests into p;
  return n<=10 and p<=30;
end $$;

create function public.yi_claim_class(video text, input_hash text) returns text
language plpgsql security invoker set search_path = '' as $$
declare token uuid := gen_random_uuid(); result uuid;
begin
  insert into public.yi_classifications(video_id,input_hash,lease,lease_until,expires_at)
    select id,yi_claim_class.input_hash,token,now()+interval '3 minutes',expires_at from public.yi_videos where id=video
    on conflict(video_id) do update set input_hash=excluded.input_hash,lease=token,lease_until=now()+interval '3 minutes',
    complete=false,expires_at=excluded.expires_at,failures=case when yi_classifications.input_hash=excluded.input_hash then yi_classifications.failures else 0 end,
    payload=case when yi_classifications.input_hash=excluded.input_hash then yi_classifications.payload else null end
    where (yi_classifications.lease_until is null or yi_classifications.lease_until<now())
      and (not yi_classifications.complete or yi_classifications.input_hash<>excluded.input_hash)
    returning lease into result;
  return result::text;
end $$;

create function public.yi_save_class(video text, claim uuid, value jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare done boolean := value->'data'->>'status' in ('classified','review');
begin
  update public.yi_classifications c set payload=value,complete=done,
    lease=case when done then null else c.lease end,lease_until=case when done then null else now()+interval '3 minutes' end
    where c.video_id=video and c.lease=claim and c.input_hash=value->>'hash'
      and exists(select 1 from public.yi_videos v where v.id=video and v.input_hash=c.input_hash);
  if not found then raise exception 'classification lease or input changed'; end if;
end $$;

create function public.yi_usage(provider_name text, operation_name text, input_count bigint, output_count bigint) returns void
language sql security invoker set search_path = '' as $$
  insert into public.yi_usage values(current_date,provider_name,operation_name,1,input_count,output_count)
  on conflict(day,provider,operation) do update set calls=yi_usage.calls+1,
    input_tokens=yi_usage.input_tokens+excluded.input_tokens,output_tokens=yi_usage.output_tokens+excluded.output_tokens;
$$;

create function public.yi_recover() returns jsonb
language sql security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(t),'[]'::jsonb) from (
    select 'import' as kind,id::text from public.yi_jobs where status='queued' or (status='running' and lease_until<now())
    union all select 'classify' as kind,video_id from public.yi_classifications where not complete and lease_until<now()
    limit 100
  ) t;
$$;

create function public.yi_expire() returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.yi_classifications where expires_at<=now();
  delete from public.yi_videos where expires_at<=now();
  delete from public.yi_channels where expires_at<=now();
  delete from public.yi_request_limits where window_start<now()-interval '1 day';
  delete from public.yi_jobs where status in ('completed','failed') and created_at<now()-interval '7 days';
end $$;

alter table public.yi_channels enable row level security;
alter table public.yi_videos enable row level security;
alter table public.yi_taxonomy enable row level security;
alter table public.yi_classifications enable row level security;
alter table public.yi_jobs enable row level security;
alter table public.yi_job_access enable row level security;
alter table public.yi_request_limits enable row level security;
alter table public.yi_usage enable row level security;
revoke all on public.yi_channels,public.yi_videos,public.yi_taxonomy,public.yi_classifications,public.yi_jobs,public.yi_job_access,public.yi_request_limits,public.yi_usage from anon,authenticated;
grant all on public.yi_channels,public.yi_videos,public.yi_taxonomy,public.yi_classifications,public.yi_jobs,public.yi_job_access,public.yi_request_limits,public.yi_usage to service_role;
revoke all on function public.yi_has_access(text,text),public.yi_create_job(text,integer,text,text),public.yi_claim_job(uuid),public.yi_finish_job_step(uuid,uuid,jsonb),public.yi_admit(text,text),public.yi_claim_class(text,text),public.yi_save_class(text,uuid,jsonb),public.yi_usage(text,text,bigint,bigint),public.yi_recover(),public.yi_expire() from public,anon,authenticated;
grant execute on function public.yi_has_access(text,text),public.yi_create_job(text,integer,text,text),public.yi_claim_job(uuid),public.yi_finish_job_step(uuid,uuid,jsonb),public.yi_admit(text,text),public.yi_claim_class(text,text),public.yi_save_class(text,uuid,jsonb),public.yi_usage(text,text,bigint,bigint),public.yi_recover(),public.yi_expire() to service_role;
revoke all on function public.yi_requeue(uuid),public.yi_fail_class(text,text) from public,anon,authenticated;
grant execute on function public.yi_requeue(uuid),public.yi_fail_class(text,text) to service_role;

create function public.yi_task_failure(task_kind text, task_id text, reason text, can_retry boolean) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare n integer; retry boolean;
begin
  if task_kind='import' then
    update public.yi_jobs set failures=failures+1 where id=task_id::uuid returning failures into n;
    retry := can_retry and n<=3;
    update public.yi_jobs set status=case when retry then 'queued' else 'failed' end,
      payload=payload||jsonb_build_object('status',case when retry then 'queued' else 'failed' end,'error',reason,'retryable',can_retry),lease=null,lease_until=null where id=task_id::uuid;
  elsif task_kind='classify' then
    update public.yi_classifications set failures=failures+1,lease=null,lease_until=now()+interval '185 seconds'
      where video_id=task_id and not complete returning failures into n;
    retry := can_retry and n<=3;
    if not coalesce(retry,false) then perform public.yi_fail_class(task_id,reason); end if;
  end if;
  return coalesce(retry,false);
end $$;
revoke all on function public.yi_task_failure(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.yi_task_failure(text,text,text,boolean) to service_role;
