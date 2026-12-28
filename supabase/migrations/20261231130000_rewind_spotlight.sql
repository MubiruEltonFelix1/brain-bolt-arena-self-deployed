create table public.rewind_editions(
 version integer generated always as identity primary key,
 questions jsonb not null check(jsonb_array_length(questions) between 1 and 60)
);
create table public.rewind_fans(
 version integer references public.rewind_editions,
 player uuid not null,
 badge bigint generated always as identity unique,
 run uuid not null default gen_random_uuid(),
 idx int not null default 0,
 deadline timestamptz not null,
 score int not null default 0,
 best int,
 reveal jsonb,
 primary key(version,player)
);
create index rewind_top on public.rewind_fans(version,best desc,badge) where best is not null;
alter table public.rewind_editions enable row level security;
alter table public.rewind_fans enable row level security;
revoke all on public.rewind_editions,public.rewind_fans from public,anon,authenticated;

-- Snapshot saved Library slides explicitly. Editing a draft never changes an active game.
create function public.publish_rewind() returns integer
language plpgsql security definer set search_path='' as $$
declare
 slide public.questions;
 deck jsonb:='[]';
 choices jsonb;
 answer jsonb;
 kind text;
 edition int;
begin
 lock table public.rewind_editions in exclusive mode;
 for slide in select * from public.questions where quiz_id='dcc9169e-b89c-48db-841e-4404e2691de3'
   and is_playable order by position,id loop
   choices:=slide.options;
   kind:=case slide.question_type
     when 'image_mcq' then 'Picture round' when 'mcq' then 'Pick one'
     when 'true_false' then 'True or false' when 'ordering' then 'Put in order'
     when 'type' then 'Type it' when 'number' then 'Number' end;
   if kind='Type it' then
     answer:=to_jsonb(slide.accepted_answers); choices:='[]';
   elsif kind='Number' then
     answer:=jsonb_build_array(slide.correct_number::text); choices:='[]';
   elsif kind='Put in order' then
     answer:=choices;
     select jsonb_agg(value order by random()) into choices from jsonb_array_elements(answer);
     if choices=answer then choices:=(answer-0)||jsonb_build_array(answer->0); end if;
   else
     answer:=jsonb_build_array(choices->slide.correct_index);
     if slide.correct_index<0 then raise exception 'Missing choice'; end if;
   end if;
   if kind is null or nullif(trim(slide.text),'') is null or coalesce(slide.time_limit_sec,0)<1
     or nullif(trim(answer->>0),'') is null
     or (kind='Picture round' and coalesce(slide.image_url,'') not like 'https://%')
     or (kind not in ('Number','Type it') and coalesce(jsonb_array_length(choices),0) not between 2 and 6)
     or exists(select 1 from jsonb_array_elements_text(choices) c where length(trim(c)) not between 1 and 100)
     then raise exception 'Incomplete or unsupported slide %',slide.position+1; end if;
   deck:=deck||jsonb_build_array(jsonb_build_object('prompt',slide.text,'options',choices,
     'key',answer,'kind',kind,'image',slide.image_url,'seconds',slide.time_limit_sec,
     'points',case when slide.double_points then 2 else 1 end));
 end loop;
 insert into public.rewind_editions(questions) values(deck) returning version into edition;
 return edition;
end $$;
revoke all on function public.publish_rewind() from public,anon,authenticated;
grant execute on function public.publish_rewind() to service_role;

create or replace function public.rewind_game(action text, player_id uuid, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 e public.rewind_editions;
 f public.rewind_fans;
 q jsonb;
 a jsonb:=payload->'picks';
 right_answer boolean:=false;
 expired boolean;
 board jsonb;
 others int;
 beaten int;
 place int;
begin
 select * into e from public.rewind_editions order by version desc limit 1;
 if not found then return jsonb_build_object('total',0,'board','[]'::jsonb); end if;
 if action='start' then
   insert into public.rewind_fans(version,player,deadline)
   values(e.version,player_id,clock_timestamp()+make_interval(secs=>(e.questions->0->>'seconds')::int))
   on conflict(version,player) do update set run=excluded.run,idx=0,score=0,reveal=null,deadline=excluded.deadline
   returning * into f;
 elsif action='board' then
   select * into f from public.rewind_fans where version=e.version and player=player_id;
 else
   select * into strict f from public.rewind_fans where player=player_id and run=(payload->>'run')::uuid for update;
   select * into strict e from public.rewind_editions where version=f.version;
   q:=e.questions->f.idx;
   if action='answer' and f.idx=(payload->>'index')::int and f.reveal is null then
     expired:=clock_timestamp()>f.deadline+interval '750 milliseconds' or a='[]';
     if not expired then
       right_answer:=case q->>'kind'
       when 'Type it' then exists(select from jsonb_array_elements_text(q->'key') k where lower(trim(a->>0))=lower(trim(k)))
       when 'Number' then case when a->>0 ~ '^-?[0-9]+([.][0-9]+)?$' then (a->>0)::numeric=(q->'key'->>0)::numeric else false end
       else a=q->'key' end;
     end if;
     update public.rewind_fans set score=score+case when right_answer then (q->>'points')::int else 0 end,
       best=case when idx=jsonb_array_length(e.questions)-1 then greatest(best,score+case when right_answer then (q->>'points')::int else 0 end) else best end,
       reveal=jsonb_build_object('win',right_answer,'expired',expired,'key',q->'key','fact',q->'fact','source',q->'source')
       where badge=f.badge returning * into f;
   elsif action='next' and f.idx=(payload->>'index')::int and f.reveal is not null and f.idx<jsonb_array_length(e.questions)-1 then
     update public.rewind_fans set idx=idx+1,reveal=null,
       deadline=clock_timestamp()+make_interval(secs=>(e.questions->(f.idx+1)->>'seconds')::int)
       where badge=f.badge returning * into f;
   end if;
 end if;
 if action='board' or (f.idx=jsonb_array_length(e.questions)-1 and f.reveal is not null) then
   select count(*),count(*) filter(where best<f.score),1+count(*) filter(where best>f.best)
     into others,beaten,place from public.rewind_fans
     where version=e.version and best is not null and player<>player_id;
   select coalesce(jsonb_agg(t order by t.best desc,t.badge),'[]') into board from
    (select badge,best,rank() over(order by best desc) as rank from public.rewind_fans
     where version=e.version and best is not null order by best desc,badge limit 10) t;
 end if;
 return jsonb_build_object('maximum',(select sum((v->>'points')::int) from jsonb_array_elements(e.questions) v),
 'total',jsonb_array_length(e.questions),'version',e.version,'badge',f.badge,'run',f.run,'index',f.idx,
 'question',(e.questions->f.idx)-array['key','fact','source'],'score',f.score,'reveal',f.reveal,
 'remaining',floor(extract(epoch from f.deadline-clock_timestamp())*1000),
 'board',board,'others',others,'percent',floor(100.0*beaten/nullif(others,0)),
 'best',f.best,'rank',case when f.best is not null then place end);
end $$;
revoke all on function public.rewind_game(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rewind_game(text,uuid,jsonb) to service_role;

create function public.capture_rewind_run() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  slides jsonb;
  duration integer;
  took numeric;
begin
  if tg_op='INSERT' or old.run is distinct from new.run then
    insert into public.spotlight_runs(run,campaign,edition,fan)
    values(new.run,'rewind',new.version,new.badge);
  elsif new.reveal is null then
    update public.spotlight_runs set touched=clock_timestamp() where run=new.run;
  elsif old.reveal is null then
    select questions into slides from public.rewind_editions where version=new.version;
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
revoke all on function public.capture_rewind_run() from public,anon,authenticated;
create trigger capture_rewind after insert or update on public.rewind_fans
for each row execute function public.capture_rewind_run();

create function public.rewind_engagement(p_run uuid,p_player uuid,p_kind text)
returns void language sql security definer set search_path='' as $$
  update public.spotlight_runs r set
    x_clicks=x_clicks+(p_kind='x')::int,
    whatsapp_clicks=whatsapp_clicks+(p_kind='whatsapp')::int,
    downloads=downloads+(p_kind='download')::int,
    native_shares=native_shares+(p_kind='native')::int
  from public.rewind_fans f where r.run=p_run and r.campaign='rewind'
    and r.score is not null and f.badge=r.fan and f.player=p_player
    and p_kind in ('x','whatsapp','download','native');
$$;
revoke all on function public.rewind_engagement(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.rewind_engagement(uuid,uuid,text) to service_role;

create function public.admin_rewind_stats(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if public.is_admin() is not true then raise exception 'Admin required' using errcode='42501'; end if;
  if p_days not in (7,30,90) or p_days is null then raise exception 'Invalid period'; end if;
  with runs as materialized (
    select r.*, (started at time zone 'Africa/Kampala')::date as day
    from public.spotlight_runs r where campaign='rewind'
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
    select version,count(*) started,count(best) finished,max(best) highest from public.rewind_fans group by version
  )
  select jsonb_build_object('today',(now() at time zone 'Africa/Kampala')::date,
  'editions',jsonb_agg(jsonb_build_object(
    'version',e.version,'maximum',(select sum((v->>'points')::int) from jsonb_array_elements(e.questions) v),'size',jsonb_array_length(e.questions),'history',to_jsonb(h),
    'totals',to_jsonb(t),
    'daily',coalesce((select jsonb_agg(to_jsonb(d) order by day) from daily d where d.edition=e.version),'[]'),
    'scores',coalesce((select jsonb_agg(to_jsonb(s) order by score) from distribution s where s.edition=e.version),'[]'),
    'items',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object('prompt',e.questions->i.slide->>'prompt')
      order by wins::numeric/responses,slide) from items i where i.edition=e.version),'[]')
  ) order by e.version desc)) into result
  from public.rewind_editions e left join totals t on t.edition=e.version left join history h on h.version=e.version;
  return jsonb_set(result,'{editions}',coalesce(nullif(result->'editions','null'::jsonb),'[]'));
end $$;
revoke all on function public.admin_rewind_stats(integer) from public,anon;
grant execute on function public.admin_rewind_stats(integer) to authenticated;
