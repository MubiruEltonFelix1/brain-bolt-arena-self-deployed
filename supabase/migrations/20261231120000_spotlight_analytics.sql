-- Starts after installation only. Existing best scores are reported separately.
create table public.spotlight_runs (
  run uuid primary key,
  campaign text not null,
  edition integer not null,
  fan bigint not null,
  started timestamptz not null default clock_timestamp(),
  touched timestamptz not null default clock_timestamp(),
  score integer,
  x_clicks integer not null default 0,
  whatsapp_clicks integer not null default 0,
  downloads integer not null default 0,
  native_shares integer not null default 0
);
create index spotlight_period on public.spotlight_runs(campaign,started,edition);
create table public.spotlight_responses (
  run uuid references public.spotlight_runs on delete cascade,
  slide integer not null,
  correct boolean not null,
  expired boolean not null,
  seconds numeric not null,
  primary key(run,slide)
);
alter table public.spotlight_runs enable row level security;
alter table public.spotlight_responses enable row level security;
revoke all on public.spotlight_runs,public.spotlight_responses from public,anon,authenticated;

create function public.capture_baraka_run() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  slides jsonb;
  duration integer;
  took numeric;
begin
  if tg_op='INSERT' or old.run is distinct from new.run then
    insert into public.spotlight_runs(run,campaign,edition,fan)
    values(new.run,'baraka',new.version,new.badge);
  elsif new.reveal is null then
    update public.spotlight_runs set touched=clock_timestamp() where run=new.run;
  elsif old.reveal is null then
    select questions into slides from public.baraka_editions where version=new.version;
    duration:=(slides->new.idx->>'seconds')::int;
    took:=greatest(0,least(duration,duration+extract(epoch from clock_timestamp()-new.deadline)));
    update public.spotlight_runs set touched=clock_timestamp(),
      score=case when new.idx+1=jsonb_array_length(slides) then new.score end
    where run=new.run;
    if found then
      insert into public.spotlight_responses values
        (new.run,new.idx,coalesce((new.reveal->>'win')::boolean,false),
        (new.reveal->>'expired')::boolean,round(took,3));
    end if;
  end if;
  return new;
end $$;
revoke all on function public.capture_baraka_run() from public,anon,authenticated;
create trigger capture_baraka after insert or update on public.baraka_fans
for each row execute function public.capture_baraka_run();

create function public.baraka_engagement(p_run uuid,p_player uuid,p_kind text)
returns void language sql security definer set search_path='' as $$
  update public.spotlight_runs r set
    x_clicks=x_clicks+(p_kind='x')::int,
    whatsapp_clicks=whatsapp_clicks+(p_kind='whatsapp')::int,
    downloads=downloads+(p_kind='download')::int,
    native_shares=native_shares+(p_kind='native')::int
  from public.baraka_fans f where r.run=p_run and r.campaign='baraka'
    and r.score is not null and f.badge=r.fan and f.player=p_player
    and p_kind in ('x','whatsapp','download','native');
$$;
revoke all on function public.baraka_engagement(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.baraka_engagement(uuid,uuid,text) to service_role;

create function public.admin_spotlight_stats(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if public.is_admin() is not true then raise exception 'Admin required' using errcode='42501'; end if;
  if p_days not in (7,30,90) or p_days is null then raise exception 'Invalid period'; end if;
  with runs as materialized (
    select r.*, (started at time zone 'Africa/Kampala')::date as day
    from public.spotlight_runs r where campaign='baraka'
      and started >= (((now() at time zone 'Africa/Kampala')::date-(p_days-1))::timestamp at time zone 'Africa/Kampala')
  ), totals as (
    select edition,count(*) plays,count(distinct fan) fans,count(score) completed,
      count(*) filter(where score is null and touched<now()-interval '30 minutes') abandoned,
      round(avg(score),2) average,sum(x_clicks) x,sum(whatsapp_clicks) whatsapp,
      sum(downloads) downloads,sum(native_shares) native
    from runs group by edition
  ), daily as (
    select edition,day,count(*) plays,count(score) completed from runs group by edition,day
  ), distribution as (
    select edition,score,count(*) plays from runs where score is not null group by edition,score
  ), items as (
    select edition,slide,count(*) responses,count(*) filter(where correct) wins,
      count(*) filter(where expired) timeouts,round(avg(seconds) filter(where not expired),2) seconds
    from runs join public.spotlight_responses using(run) group by edition,slide
  ), history as (
    select version,count(*) started,count(best) finished,max(best) highest from public.baraka_fans group by version
  )
  select jsonb_build_object('today',(now() at time zone 'Africa/Kampala')::date,
  'editions',jsonb_agg(jsonb_build_object(
    'version',e.version,'size',jsonb_array_length(e.questions),'history',to_jsonb(h),
    'totals',to_jsonb(t),
    'daily',coalesce((select jsonb_agg(to_jsonb(d) order by day) from daily d where d.edition=e.version),'[]'),
    'scores',coalesce((select jsonb_agg(to_jsonb(s) order by score) from distribution s where s.edition=e.version),'[]'),
    'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('prompt',e.questions->i.slide->>'prompt')
      order by wins::numeric/responses,slide) from items i where i.edition=e.version),'[]')
  ) order by e.version desc)) into result
  from public.baraka_editions e left join totals t on t.edition=e.version left join history h on h.version=e.version;
  return result;
end $$;
revoke all on function public.admin_spotlight_stats(integer) from public,anon;
grant execute on function public.admin_spotlight_stats(integer) to authenticated;
