-- Amounts are integer micro-USD. The shared experiment allocation never resets automatically.
create table public.ai_lab_settings (
 singleton boolean primary key default true check(singleton),
 cap integer not null default 25000000 check(cap between 0 and 25000000),
 disabled text[] not null default '{}',
 profiles jsonb not null default '{}',
 revision integer not null default 0,
 updated_by uuid
);
insert into public.ai_lab_settings default values;
create table public.ai_lab_runs (
 batch uuid not null, model text not null, actor uuid not null, task text not null,
 started timestamptz not null default clock_timestamp(),
 reserved integer not null check(reserved>0), cost integer check(cost>=0),
 outcome text not null default 'pending', input_tokens int, output_tokens int, latency int,
 grade text, primary key(batch,model)
);
create index ai_lab_time on public.ai_lab_runs(started desc);
alter table public.ai_lab_settings enable row level security;
alter table public.ai_lab_runs enable row level security;
revoke all on public.ai_lab_settings,public.ai_lab_runs from public,anon,authenticated;

-- Only the authenticated, admin-checked server function supplies the actor and amounts.
create function public.ai_lab(action text,actor_id uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cfg public.ai_lab_settings;
 used bigint;
 paused boolean;
begin
 if actor_id is null then raise exception 'Missing actor'; end if;
 select * into strict cfg from public.ai_lab_settings where singleton for update;
 select coalesce(sum(coalesce(cost,reserved)),0) into used from public.ai_lab_runs;
 select coalesce((select estimated_cost_usd=1 from public.ai_usage_log
   where capability='ai.kill_switch_toggled' order by created_at desc limit 1),false) into paused;
 if action='reserve' then
   if paused then return '{"error":"AI is paused."}'; end if;
   if cfg.revision is distinct from (p->>'revision')::int then return '{"error":"Settings changed. Refresh before testing."}'; end if;
   if jsonb_array_length(p->'entries') not between 1 and 4 or exists(
     select from jsonb_array_elements(p->'entries') e where (e->>'model')=any(cfg.disabled)
   ) then return '{"error":"Check model selection."}'; end if;
   if exists(select from public.ai_lab_runs where started>clock_timestamp()-interval '10 seconds')
     then return '{"error":"Wait ten seconds between comparisons."}'; end if;
   if used+(select sum((e->>'reserved')::int) from jsonb_array_elements(p->'entries') e)>cfg.cap
     then return '{"error":"Comparison exceeds the remaining lab budget."}'; end if;
   insert into public.ai_lab_runs(batch,model,actor,task,reserved)
     select (p->>'batch')::uuid,e->>'model',actor_id,p->>'task',(e->>'reserved')::int
     from jsonb_array_elements(p->'entries') e;
   return '{"ok":true}';
 elsif action='finish' then
   update public.ai_lab_runs set cost=(p->>'cost')::int,outcome=p->>'outcome',
     input_tokens=(p->>'input')::int,output_tokens=(p->>'output')::int,
     latency=(p->>'latency')::int,grade=p->>'grade'
     where batch=(p->>'batch')::uuid and model=p->>'model' and actor=actor_id and outcome='pending';
   if not found then raise exception 'Unknown or settled test'; end if;
   return '{"ok":true}';
 elsif action='settings' then
   update public.ai_lab_settings set cap=(p->>'cap')::int,disabled=array(select jsonb_array_elements_text(p->'disabled')),
     profiles=p->'profiles',updated_by=actor_id,revision=revision+1
     where singleton and revision=(p->>'revision')::int returning * into cfg;
   if not found then return '{"error":"Settings changed. Refresh before saving."}'; end if;
 elsif action<>'status' then raise exception 'Invalid operation'; end if;
 return jsonb_build_object('cap',cfg.cap,'revision',cfg.revision,'disabled',cfg.disabled,'profiles',cfg.profiles,
 'paused',paused,'used',used,'held',(select coalesce(sum(reserved),0) from public.ai_lab_runs where cost is null),
 'recent',coalesce((select jsonb_agg(to_jsonb(t)-'actor' order by started desc) from
  (select * from public.ai_lab_runs order by started desc limit 30) t),'[]'),
 'stats',coalesce((select jsonb_agg(to_jsonb(t)) from (select model,count(*) tests,
 count(*) filter(where outcome='ok') successes,round(avg(latency) filter(where outcome='ok')) ms,
 sum(coalesce(cost,reserved)) spend from public.ai_lab_runs group by model)t),'[]'));
end $$;
revoke all on function public.ai_lab(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.ai_lab(text,uuid,jsonb) to service_role;
