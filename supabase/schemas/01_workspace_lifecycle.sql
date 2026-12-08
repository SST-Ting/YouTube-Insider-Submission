create table public.yi_workspaces (
  id uuid primary key default gen_random_uuid(), actor text not null,
  expires_at timestamptz not null default now()+interval '90 seconds',
  released boolean not null default false, revision integer not null default 0, updated_at timestamptz not null default now()
);
create index yi_workspaces_actor on public.yi_workspaces(actor);
create index yi_workspaces_expiry on public.yi_workspaces(expires_at);
create table public.yi_workspace_channels (
  workspace_id uuid not null references public.yi_workspaces(id) on delete cascade,
  channel_id text not null references public.yi_channels(id) on delete cascade,
  target integer not null check(target in (500,2000)), primary key(workspace_id,channel_id)
);
create index yi_workspace_channels_channel on public.yi_workspace_channels(channel_id,workspace_id);
create table public.yi_ai_schedule (
  channel_id text primary key references public.yi_channels(id) on delete cascade,
  dispatched_at timestamptz not null default 'epoch'
);
create index yi_ai_schedule_order on public.yi_ai_schedule(dispatched_at,channel_id);
create index yi_classifications_leases on public.yi_classifications(lease_until) where not complete;

create function public.yi_lifecycle_ready() returns boolean
language sql security invoker set search_path='' as $$ select true $$;

create function public.yi_workspace(operation text, actor text, workspace uuid default null, channel text default null, requested integer default 500, expected_revision integer default null) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare w public.yi_workspaces;
begin
  if operation='create' then
    perform pg_advisory_xact_lock(hashtextextended(actor,11));
    if (select count(*) from public.yi_workspaces where yi_workspaces.actor=yi_workspace.actor and not released and expires_at>now())>=10 then
      raise exception 'workspace_limit';
    end if;
    insert into public.yi_workspaces(actor) values(actor) returning * into w;
  else
    select * into w from public.yi_workspaces where id=workspace and yi_workspaces.actor=yi_workspace.actor for update;
    if not found then return null; end if;
    if operation='heartbeat' then
      if w.released then return null; end if;
      update public.yi_workspaces set expires_at=now()+interval '90 seconds',updated_at=now() where id=w.id returning * into w;
    elsif operation='release' then
      if channel is null then
        update public.yi_workspaces set released=true,expires_at=now(),updated_at=now() where id=w.id returning * into w;
      else
        delete from public.yi_workspace_channels where workspace_id=w.id and channel_id=channel;
        update public.yi_workspaces set revision=revision+1 where id=w.id returning * into w;
      end if;
    elsif operation='subscribe' then
      if w.released or w.expires_at<=now() or (expected_revision is not null and w.revision<>expected_revision) then return '"inactive"'; end if;
      if requested not in (500,2000) then raise exception 'invalid_target'; end if;
      if not exists(select 1 from public.yi_workspace_channels where workspace_id=w.id and channel_id=channel)
        and (select count(*) from public.yi_workspace_channels where workspace_id=w.id)>=3 then return '"full"'; end if;
      insert into public.yi_workspace_channels values(w.id,channel,requested)
        on conflict(workspace_id,channel_id) do update set target=excluded.target;
      insert into public.yi_ai_schedule(channel_id) values(channel) on conflict do nothing;
      return '"ok"';
    elsif operation<>'read' then raise exception 'invalid_operation';
    end if;
  end if;
  return jsonb_build_object('id',w.id,'expiresAt',w.expires_at,'released',w.released,'revision',w.revision);
end $$;

create function public.yi_demand(channel text) returns integer
language sql stable security invoker set search_path='' as $$
 select coalesce(max(c.target),0) from public.yi_workspace_channels c
 join public.yi_workspaces w on w.id=c.workspace_id
 where c.channel_id=channel and not w.released and w.expires_at>now();
$$;

create function public.yi_release_class(video text, claim uuid) returns void
language sql security invoker set search_path='' as $$
 update public.yi_classifications set lease=null,lease_until=null where video_id=video and lease=claim and not complete;
$$;

create function public.yi_video_wanted(video text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.yi_videos v cross join lateral
   (select x.id from public.yi_videos x where x.channel_id=v.channel_id and x.expires_at>now()
     order by x.published_at desc,x.id limit public.yi_demand(v.channel_id)) scope
   where v.id=video and scope.id=video);
$$;
create function public.yi_refresh_page(channel text,before_time timestamptz,requested integer) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(t.payload),'[]'::jsonb) from (
  select v.payload from (select * from public.yi_videos where channel_id=channel and expires_at>now()
    order by published_at desc,id limit least(greatest(requested,0),public.yi_demand(channel))) v
  where v.fetched_at<before_time order by v.published_at desc,v.id limit 50
 ) t;
$$;

create or replace function public.yi_finish_job_step(job uuid,lease uuid,patch jsonb) returns void
language plpgsql security invoker set search_path='' as $$
begin
 if patch->>'status'='completed' and exists(select 1 from public.yi_jobs j join public.yi_channels c on c.id=j.channel_id
   where j.id=job and j.payload->>'kind'='import' and public.yi_demand(j.channel_id)>(patch->>'processed')::integer and not c.exhausted) then
   patch:=jsonb_set(patch,'{status}','"queued"'::jsonb);
 end if;
 update public.yi_jobs j set payload=j.payload||patch||jsonb_build_object('updatedAt',now()),status=coalesce(patch->>'status',j.status),lease=null,lease_until=null,
 failures=case when patch->>'error' is null then 0 else j.failures end where j.id=job and j.lease=yi_finish_job_step.lease;
 if not found then raise exception 'lease lost'; end if;
end $$;

create or replace function public.yi_claim_class(video text, input_hash text) returns text
language plpgsql security invoker set search_path='' as $$
declare token uuid:=gen_random_uuid(); result uuid;
begin
 insert into public.yi_classifications(video_id,input_hash,lease,lease_until,expires_at)
 select id,yi_claim_class.input_hash,token,now()+interval '3 minutes',expires_at from public.yi_videos where id=video
 on conflict(video_id) do update set input_hash=excluded.input_hash,lease=token,lease_until=now()+interval '3 minutes',complete=false,
 expires_at=excluded.expires_at,
 failures=case when yi_classifications.input_hash=excluded.input_hash and yi_classifications.expires_at>now() then yi_classifications.failures else 0 end,
 payload=case when yi_classifications.input_hash=excluded.input_hash and yi_classifications.expires_at>now() and yi_classifications.payload->'data'->>'version'='content-v1' then yi_classifications.payload else null end
 where (yi_classifications.lease_until is null or yi_classifications.lease_until<now())
 and (not yi_classifications.complete or yi_classifications.expires_at<=now() or yi_classifications.input_hash<>excluded.input_hash or yi_classifications.payload->'data'->>'version' is distinct from 'content-v1')
 returning lease into result;
 return result::text;
end $$;

create function public.yi_next_class() returns jsonb
language plpgsql security invoker set search_path='' as $$
declare candidate record; token text;
begin
 perform pg_advisory_xact_lock(73935001);
 if (select count(*) from public.yi_classifications where not complete and lease is not null and lease_until>now())>=5 then return null; end if;
 for candidate in
   select v.id,v.channel_id from public.yi_ai_schedule s
   cross join lateral (
     select x.* from public.yi_videos x where x.channel_id=s.channel_id and x.expires_at>now()
     order by x.published_at desc,x.id limit public.yi_demand(s.channel_id)
   ) v
   left join public.yi_classifications c on c.video_id=v.id
   where public.yi_demand(s.channel_id)>0
     and not exists(select 1 from public.yi_classifications busy join public.yi_videos b on b.id=busy.video_id
       where b.channel_id=s.channel_id and not busy.complete and busy.lease is not null and busy.lease_until>now())
     and (c.video_id is null or ((c.lease_until is null or c.lease_until<now()) and
       (not c.complete or c.expires_at<=now() or c.input_hash<>v.input_hash or c.payload->'data'->>'version' is distinct from 'content-v1')))
   order by s.dispatched_at,s.channel_id,v.published_at desc,v.id
 loop
   token:=public.yi_claim_class(candidate.id,(select input_hash from public.yi_videos where id=candidate.id));
   if token is not null then
     update public.yi_ai_schedule set dispatched_at=clock_timestamp() where channel_id=candidate.channel_id;
     return jsonb_build_object('videoId',candidate.id,'channelId',candidate.channel_id,'lease',token);
   end if;
 end loop;
 return null;
end $$;

create function public.yi_work_state(channel text, workspace uuid default null, actor text default null, ai boolean default true) returns text
language plpgsql stable security invoker set search_path='' as $$
declare scope integer; c public.yi_channels; j public.yi_jobs;
begin
 scope:=public.yi_demand(channel);
 if workspace is not null then
   select m.target into scope from public.yi_workspace_channels m join public.yi_workspaces w on w.id=m.workspace_id
   where w.id=workspace and w.actor=yi_work_state.actor and m.channel_id=channel and not w.released and w.expires_at>now();
 end if;
 if coalesce(scope,0)=0 then return 'paused'; end if;
 select * into c from public.yi_channels where id=channel;
 select * into j from public.yi_jobs where channel_id=channel order by created_at desc limit 1;
 if j.status='failed' then return 'failed'; end if;
 if (c.imported<scope and not c.exhausted) or (j.payload->>'kind'='refresh' and j.status in ('queued','running')) then
   return case when j.status='running' and j.lease_until>now() then 'importing' else 'waiting' end;
 end if;
 if ai and exists(select 1 from (select * from public.yi_videos where channel_id=channel and expires_at>now() order by published_at desc,id limit scope) v
 left join public.yi_classifications r on r.video_id=v.id where r.video_id is null or not r.complete or r.expires_at<=now() or r.input_hash<>v.input_hash or r.payload->'data'->>'version' is distinct from 'content-v1') then
   if exists(select 1 from public.yi_classifications r join public.yi_videos v on v.id=r.video_id where v.channel_id=channel and not r.complete and r.lease is not null and r.lease_until>now()) then return 'analysing'; end if;
   return 'waiting';
 end if;
 return 'completed';
end $$;

create or replace function public.yi_recover() returns jsonb
language sql security invoker set search_path='' as $$
 select coalesce(jsonb_agg(t),'[]'::jsonb) from (
  select 'import' as kind,id::text from public.yi_jobs where public.yi_demand(channel_id)>0
    and (status='queued' or (status='running' and lease_until<now()))
  union all select 'ai-dispatch','scheduler' where exists(select 1 from public.yi_workspace_channels c where public.yi_demand(c.channel_id)>0)
  limit 100
 ) t;
$$;

create or replace function public.yi_expire() returns void
language plpgsql security invoker set search_path='' as $$
begin
 delete from public.yi_classifications where expires_at<=now();
 delete from public.yi_videos where expires_at<=now();
 delete from public.yi_channels where expires_at<=now();
 delete from public.yi_workspaces where updated_at<now()-interval '1 day' and expires_at<=now();
 delete from public.yi_request_limits where window_start<now()-interval '1 day';
 delete from public.yi_jobs where status in ('completed','failed') and created_at<now()-interval '7 days';
end $$;

alter table public.yi_workspaces enable row level security;
alter table public.yi_workspace_channels enable row level security;
alter table public.yi_ai_schedule enable row level security;
revoke all on public.yi_workspaces,public.yi_workspace_channels,public.yi_ai_schedule from public,anon,authenticated;
grant all on public.yi_workspaces,public.yi_workspace_channels,public.yi_ai_schedule to service_role;
revoke all on function public.yi_lifecycle_ready(),public.yi_workspace(text,text,uuid,text,integer,integer),public.yi_demand(text),public.yi_release_class(text,uuid),public.yi_next_class(),public.yi_work_state(text,uuid,text,boolean),public.yi_video_wanted(text),public.yi_refresh_page(text,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.yi_lifecycle_ready(),public.yi_workspace(text,text,uuid,text,integer,integer),public.yi_demand(text),public.yi_release_class(text,uuid),public.yi_next_class(),public.yi_work_state(text,uuid,text,boolean),public.yi_video_wanted(text),public.yi_refresh_page(text,timestamptz,integer) to service_role;
