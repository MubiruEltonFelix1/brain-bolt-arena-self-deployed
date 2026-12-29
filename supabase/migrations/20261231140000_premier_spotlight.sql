create table public.premier_editions(
 version integer generated always as identity primary key,
 questions jsonb not null check(jsonb_array_length(questions) between 1 and 60)
);
create table public.premier_fans(
 version integer references public.premier_editions,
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
create index premier_top on public.premier_fans(version,best desc,badge) where best is not null;
alter table public.premier_editions enable row level security;
alter table public.premier_fans enable row level security;
revoke all on public.premier_editions,public.premier_fans from public,anon,authenticated;

-- Match results (including half-time scores) through 27 December 2026:
-- https://www.football-data.co.uk/mmz4281/2526/E0.csv
-- https://www.football-data.co.uk/mmz4281/2627/E0.csv
insert into public.premier_editions(questions) values ($deck$
[
  {
    "prompt": "Old Trafford, January. City had the ball. Who had the last laugh in the Manchester derby?",
    "options": [
      "Manchester City",
      "Manchester United",
      "Neither, it ended level"
    ],
    "key": [
      "Manchester United"
    ],
    "fact": "United scored twice after half-time to win 2–0 on 17 January.",
    "kind": "Pick one",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "The Emirates fell silent on 25 January. Which scoreline belongs to Arsenal vs Manchester United?",
    "options": [
      "2–2",
      "3–2",
      "1–2",
      "2–3"
    ],
    "key": [
      "2–3"
    ],
    "fact": "Eight days after beating City, United won again, this time away at Arsenal.",
    "kind": "Pick one",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "Chelsea were 0–2 down to West Ham at half-time on 31 January. Did they leave with all three points?",
    "options": [
      "Yes",
      "No"
    ],
    "key": [
      "Yes"
    ],
    "fact": "Chelsea hit three without reply after the break. Final score: 3–2.",
    "kind": "True or false",
    "seconds": 10,
    "points": 1
  },
  {
    "prompt": "North London derby, 22 February. Spurs scored once. How many did Arsenal put past them?",
    "options": [],
    "key": [
      "4"
    ],
    "fact": "It finished 1–4 at Tottenham. Five goals, one very happy away end.",
    "kind": "Number",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "Two seven-goal thrillers on 28 February. Pick BOTH winning teams.",
    "options": [
      "Burnley",
      "West Ham",
      "Liverpool",
      "Brentford"
    ],
    "key": [
      "Liverpool",
      "Brentford"
    ],
    "fact": "Burnley 3–4 Brentford and Liverpool 5–2 West Ham. Fourteen goals across two grounds.",
    "kind": "Pick two",
    "seconds": 20,
    "points": 1
  },
  {
    "prompt": "The Tyne–Wear derby turned upside down in March. Newcastle led at the break. Who won 2–1? Type the club’s city.",
    "options": [],
    "key": [
      "Sunderland"
    ],
    "fact": "Sunderland came from behind at St James’ Park on 22 March.",
    "kind": "Type it",
    "seconds": 20,
    "points": 1
  },
  {
    "prompt": "Aston Villa 4–3 Sunderland in April. Everton 3–3 Man City in May. How many goals across both games?",
    "options": [],
    "key": [
      "13"
    ],
    "fact": "Seven at Villa Park on 19 April, then six at Everton on 4 May.",
    "kind": "Number",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "Final day, 24 May. Arsenal won 2–1 away. Which ground hosted the champions?",
    "options": [
      "Craven Cottage",
      "Selhurst Park",
      "Old Trafford",
      "Anfield"
    ],
    "key": [
      "Selhurst Park"
    ],
    "fact": "Crystal Palace hosted Arsenal. The Gunners signed off with three points.",
    "kind": "Pick one",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "Man City led at half-time on the final day. Which club flipped it to win 2–1 at the Etihad?",
    "options": [
      "Everton",
      "Chelsea",
      "Aston Villa",
      "Brentford"
    ],
    "key": [
      "Aston Villa"
    ],
    "fact": "Villa scored both of their goals after the interval on 24 May.",
    "kind": "Pick one",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "New season, same champions. Who visited Arsenal for the opening match on 21 August?",
    "options": [
      "Hull City",
      "Coventry City",
      "Ipswich Town",
      "Leeds United"
    ],
    "key": [
      "Coventry City"
    ],
    "fact": "Arsenal welcomed Coventry back to the top flight with a 3–0 defeat.",
    "kind": "Pick one",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "Hull City beat Manchester United without conceding on their opening weekend. Real result or group-chat fiction?",
    "options": [
      "Real result",
      "Fiction"
    ],
    "key": [
      "Real result"
    ],
    "fact": "Hull won 2–0 on 22 August. Both goals came before half-time.",
    "kind": "True or false",
    "seconds": 10,
    "points": 1
  },
  {
    "prompt": "Manchester City 5–3 Sunderland. Manchester United 4–4 Aston Villa. Which game had more FIRST-half goals?",
    "options": [
      "United vs Villa",
      "They were level",
      "City vs Sunderland"
    ],
    "key": [
      "City vs Sunderland"
    ],
    "fact": "City led 3–2 in September. United and Villa went in at 2–2 in November.",
    "kind": "Pick one",
    "seconds": 20,
    "points": 1
  },
  {
    "prompt": "5 December. Palace lead Villa 3–0 at the break. You check your phone at full-time. What do you see?",
    "options": [
      "Villa 2–3 Palace",
      "Villa 3–3 Palace",
      "Villa 4–3 Palace",
      "Villa 0–4 Palace"
    ],
    "key": [
      "Villa 3–3 Palace"
    ],
    "fact": "Villa scored three unanswered goals to rescue a point.",
    "kind": "Pick one",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "Back to Selhurst Park on 27 December. Did Arsenal repeat their May win against Palace?",
    "options": [
      "Yes, another 2–1",
      "Yes, this time 1–0",
      "No, Palace won",
      "No, it finished level"
    ],
    "key": [
      "No, it finished level"
    ],
    "fact": "Palace led 1–0 at the break, but Arsenal salvaged a 1–1 draw.",
    "kind": "Pick one",
    "seconds": 15,
    "points": 1
  },
  {
    "prompt": "Double points. Put these Premier League moments in calendar order, earliest first.",
    "options": [
      "Hull beat United",
      "Villa draw 4–4 at Old Trafford",
      "Chelsea turn 0–2 into 3–2 vs West Ham",
      "Arsenal win at Palace on the final day"
    ],
    "key": [
      "Chelsea turn 0–2 into 3–2 vs West Ham",
      "Arsenal win at Palace on the final day",
      "Hull beat United",
      "Villa draw 4–4 at Old Trafford"
    ],
    "fact": "31 January → 24 May → 22 August → 8 November. That’s the full-time whistle!",
    "kind": "Put in order",
    "seconds": 35,
    "points": 2
  }
]
$deck$::jsonb);
create or replace function public.premier_game(action text, player_id uuid, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 e public.premier_editions;
 f public.premier_fans;
 q jsonb;
 a jsonb:=payload->'picks';
 right_answer boolean:=false;
 expired boolean;
 board jsonb;
 others int;
 beaten int;
 place int;
begin
 select * into e from public.premier_editions order by version desc limit 1;
 if not found then return jsonb_build_object('total',0,'board','[]'::jsonb); end if;
 if action='start' then
   insert into public.premier_fans(version,player,deadline)
   values(e.version,player_id,clock_timestamp()+make_interval(secs=>(e.questions->0->>'seconds')::int))
   on conflict(version,player) do update set run=excluded.run,idx=0,score=0,reveal=null,deadline=excluded.deadline
   returning * into f;
 elsif action='board' then
   select * into f from public.premier_fans where version=e.version and player=player_id;
 else
   select * into strict f from public.premier_fans where player=player_id and run=(payload->>'run')::uuid for update;
   select * into strict e from public.premier_editions where version=f.version;
   q:=e.questions->f.idx;
   if action='answer' and f.idx=(payload->>'index')::int and f.reveal is null then
     expired:=clock_timestamp()>f.deadline+interval '750 milliseconds' or a='[]';
     if not expired then
       right_answer:=case q->>'kind'
       when 'Pick two' then jsonb_array_length(a)=2 and a @> (q->'key')
       when 'Type it' then exists(select from jsonb_array_elements_text(q->'key') k where lower(trim(a->>0))=lower(trim(k)))
       when 'Number' then case when a->>0 ~ '^-?[0-9]+([.][0-9]+)?$' then (a->>0)::numeric=(q->'key'->>0)::numeric else false end
       else a=q->'key' end;
     end if;
     update public.premier_fans set score=score+case when right_answer then (q->>'points')::int else 0 end,
       best=case when idx=jsonb_array_length(e.questions)-1 then greatest(best,score+case when right_answer then (q->>'points')::int else 0 end) else best end,
       reveal=jsonb_build_object('win',right_answer,'expired',expired,'key',q->'key','fact',q->'fact','source',q->'source')
       where badge=f.badge returning * into f;
   elsif action='next' and f.idx=(payload->>'index')::int and f.reveal is not null and f.idx<jsonb_array_length(e.questions)-1 then
     update public.premier_fans set idx=idx+1,reveal=null,
       deadline=clock_timestamp()+make_interval(secs=>(e.questions->(f.idx+1)->>'seconds')::int)
       where badge=f.badge returning * into f;
   end if;
 end if;
 if action='board' or (f.idx=jsonb_array_length(e.questions)-1 and f.reveal is not null) then
   select count(*),count(*) filter(where best<f.score),1+count(*) filter(where best>f.best)
     into others,beaten,place from public.premier_fans
     where version=e.version and best is not null and player<>player_id;
   select coalesce(jsonb_agg(t order by t.best desc,t.badge),'[]') into board from
    (select badge,best,rank() over(order by best desc) as rank from public.premier_fans
     where version=e.version and best is not null order by best desc,badge limit 10) t;
 end if;
 return jsonb_build_object('premier',true,'maximum',(select sum((v->>'points')::int) from jsonb_array_elements(e.questions) v),
 'total',jsonb_array_length(e.questions),'version',e.version,'badge',f.badge,'run',f.run,'index',f.idx,
 'question',(e.questions->f.idx)-array['key','fact','source'],'score',f.score,'reveal',f.reveal,
 'remaining',floor(extract(epoch from f.deadline-clock_timestamp())*1000),
 'board',board,'others',others,'percent',floor(100.0*beaten/nullif(others,0)),
 'best',f.best,'rank',case when f.best is not null then place end);
end $$;
revoke all on function public.premier_game(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.premier_game(text,uuid,jsonb) to service_role;

create function public.capture_premier_run() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  slides jsonb;
  duration integer;
  took numeric;
begin
  if tg_op='INSERT' or old.run is distinct from new.run then
    insert into public.spotlight_runs(run,campaign,edition,fan)
    values(new.run,'premier',new.version,new.badge);
  elsif new.reveal is null then
    update public.spotlight_runs set touched=clock_timestamp() where run=new.run;
  elsif old.reveal is null then
    select questions into slides from public.premier_editions where version=new.version;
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
revoke all on function public.capture_premier_run() from public,anon,authenticated;
create trigger capture_premier after insert or update on public.premier_fans
for each row execute function public.capture_premier_run();

create function public.premier_engagement(p_run uuid,p_player uuid,p_kind text)
returns void language sql security definer set search_path='' as $$
  update public.spotlight_runs r set
    x_clicks=x_clicks+(p_kind='x')::int,
    whatsapp_clicks=whatsapp_clicks+(p_kind='whatsapp')::int,
    downloads=downloads+(p_kind='download')::int,
    native_shares=native_shares+(p_kind='native')::int
  from public.premier_fans f where r.run=p_run and r.campaign='premier'
    and r.score is not null and f.badge=r.fan and f.player=p_player
    and p_kind in ('x','whatsapp','download','native');
$$;
revoke all on function public.premier_engagement(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.premier_engagement(uuid,uuid,text) to service_role;

create function public.admin_premier_stats(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if public.is_admin() is not true then raise exception 'Admin required' using errcode='42501'; end if;
  if p_days not in (7,30,90) or p_days is null then raise exception 'Invalid period'; end if;
  with runs as materialized (
    select r.*, (started at time zone 'Africa/Kampala')::date as day
    from public.spotlight_runs r where campaign='premier'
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
    select version,count(*) started,count(best) finished,max(best) highest from public.premier_fans group by version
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
  from public.premier_editions e left join totals t on t.edition=e.version left join history h on h.version=e.version;
  return jsonb_set(result,'{editions}',coalesce(nullif(result->'editions','null'::jsonb),'[]'));
end $$;
revoke all on function public.admin_premier_stats(integer) from public,anon;
grant execute on function public.admin_premier_stats(integer) to authenticated;
