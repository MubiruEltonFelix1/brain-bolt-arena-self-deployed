create table public.baraka_editions(
 version integer generated always as identity primary key,
 questions jsonb not null check(jsonb_array_length(questions)=15)
);
create table public.baraka_fans(
 version integer references public.baraka_editions,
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
create index baraka_top on public.baraka_fans(version,best desc,badge) where best is not null;
alter table public.baraka_editions enable row level security;
alter table public.baraka_fans enable row level security;
revoke all on public.baraka_editions,public.baraka_fans from public,anon,authenticated;
insert into public.baraka_editions(questions) values ($seed$
[
  {
    "prompt": "The crowd is chanting four letters. Which hit put Baraka on the map in 2023?",
    "options": [
      "DALA",
      "NANA",
      "NONO",
      "DREAMS"
    ],
    "key": [
      "NANA"
    ],
    "fact": "NANA took off across East Africa. The remix brought three more countries to the party.",
    "source": 1,
    "kind": "Pick one",
    "seconds": 25
  },
  {
    "prompt": "Drop a pin within 60 km of Baraka’s home city in Uganda.",
    "options": [],
    "key": [
      "0.3476",
      "32.5825"
    ],
    "fact": "Baraka told OkayAfrica that Kampala and his travels both shaped his mixtape Recess.",
    "source": 2,
    "kind": "Map pin",
    "seconds": 45
  },
  {
    "prompt": "True or false? Baraka can play both piano and guitar.",
    "options": [
      "True",
      "False"
    ],
    "key": [
      "True"
    ],
    "fact": "Add drums to that list. He also writes and produces music.",
    "source": 0,
    "kind": "True or false",
    "seconds": 25
  },
  {
    "prompt": "Who led the church choir that shaped his earliest memories of music?",
    "options": [
      "His mother",
      "His uncle",
      "His brother",
      "His father"
    ],
    "key": [
      "His mother"
    ],
    "fact": "He credits his mum’s choir leadership for making music part of everyday life.",
    "source": 0,
    "kind": "Pick one",
    "seconds": 25
  },
  {
    "prompt": "Finish the title of his debut EP. Baby ____",
    "options": [],
    "key": [
      "Steps"
    ],
    "fact": "Baby Steps arrived in 2021, two years before his breakout hit.",
    "source": 0,
    "kind": "Type it",
    "seconds": 25
  },
  {
    "prompt": "Which song almost felt too personal for Baraka, then did better than he expected?",
    "options": [
      "Wrong Places",
      "Nana",
      "Be Me",
      "Dalilah"
    ],
    "key": [
      "Be Me"
    ],
    "fact": "He described Be Me as an open letter asking the world to let him be himself.",
    "source": 0,
    "kind": "Pick one",
    "seconds": 25
  },
  {
    "prompt": "Bien is already on stage. Pick the two other guests we need for the NANA remix.",
    "options": [
      "KiDi",
      "Joeboy",
      "Bensoul",
      "King Promise"
    ],
    "key": [
      "Joeboy",
      "King Promise"
    ],
    "fact": "Joeboy represented Nigeria, King Promise brought Ghana and Bien joined from Kenya.",
    "source": 3,
    "kind": "Pick two",
    "seconds": 25
  },
  {
    "prompt": "Before the big stages, where did Baraka finish A-level?",
    "options": [
      "Makerere College",
      "Mengo Senior School",
      "King’s College Budo",
      "Namilyango College"
    ],
    "key": [
      "Mengo Senior School"
    ],
    "fact": "He finished primary at Kitante, went to Makerere College for O-level and then moved to Mengo.",
    "source": 0,
    "kind": "Pick one",
    "seconds": 25
  },
  {
    "prompt": "Drag the names beside their countries. Who brought each sound to Baraka’s collaborations?",
    "options": [
      "Bensoul",
      "Joeboy",
      "KiDi"
    ],
    "key": [
      "KiDi",
      "Bensoul",
      "Joeboy"
    ],
    "fact": "Recess paired Baraka with Kenya’s Bensoul and Ghana’s KiDi.",
    "source": 2,
    "kind": "Match",
    "seconds": 40,
    "targets": [
      "Ghana",
      "Kenya",
      "Nigeria"
    ]
  },
  {
    "prompt": "Whose European shows did Baraka open?",
    "options": [
      "Tems",
      "Rema",
      "Bien",
      "Fireboy DML"
    ],
    "key": [
      "Bien"
    ],
    "fact": "The NANA remix connection travelled from the studio to stages across Europe.",
    "source": 1,
    "kind": "Pick one",
    "seconds": 25
  },
  {
    "prompt": "In which year did Spotify spotlight Baraka through RADAR Africa?",
    "options": [],
    "key": [
      "2024"
    ],
    "fact": "That year also brought a deluxe edition of Growing Pains.",
    "source": 2,
    "kind": "Number",
    "seconds": 25
  },
  {
    "prompt": "Baraka was in a recording booth when he decided to focus on music. True or false?",
    "options": [
      "True",
      "False"
    ],
    "key": [
      "False"
    ],
    "fact": "He told OkayAfrica the turning point came on a boda boda ride home from school.",
    "source": 2,
    "kind": "True or false",
    "seconds": 25
  },
  {
    "prompt": "You’ve queued up the entire Recess mixtape. How many tracks are in the queue?",
    "options": [],
    "key": [
      "7"
    ],
    "fact": "Seven tracks. Baraka described Recess as a bridge between Growing Pains and his next album.",
    "source": 2,
    "kind": "Number",
    "seconds": 25
  },
  {
    "prompt": "Who produced the dreamy beat behind Wrong Places?",
    "options": [
      "P.Priime",
      "JAE5",
      "Sarz",
      "Nessim"
    ],
    "key": [
      "JAE5"
    ],
    "fact": "The upbeat production contrasts with a story about enabling drug use in a relationship.",
    "source": 1,
    "kind": "Pick one",
    "seconds": 25
  },
  {
    "prompt": "Last track! Drag these releases from earliest to latest.",
    "options": [
      "Recess",
      "Wrong Places",
      "Baby Steps",
      "NANA"
    ],
    "key": [
      "Baby Steps",
      "NANA",
      "Recess",
      "Wrong Places"
    ],
    "fact": "From the 2021 debut EP to the 2023 breakout, then December 2024’s mixtape and a 2025 single.",
    "source": 3,
    "kind": "Put in order",
    "seconds": 45
  }
]$seed$);

-- Server-only RPC. Only the authenticated admin handler can issue read/edit.
create function public.baraka_game(action text, player_id uuid, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 e public.baraka_editions;
 f public.baraka_fans;
 q jsonb;
 a jsonb:=payload->'picks';
 right_answer boolean:=false;
 expired boolean;
 board jsonb;
 others int;
 beaten int;
 place int;
begin
 if action='edit' then lock table public.baraka_editions in exclusive mode; end if;
 select * into strict e from public.baraka_editions order by version desc limit 1;
 if action='edit' then
   if (payload->>'version')::int is distinct from e.version then raise exception 'stale edition'; end if;
   insert into public.baraka_editions(questions) values(payload->'questions') returning * into e;
 end if;
 if action in ('edit','read') then return to_jsonb(e); end if;
 if action='start' then
   insert into public.baraka_fans(version,player,deadline)
   values(e.version,player_id,clock_timestamp()+make_interval(secs=>(e.questions->0->>'seconds')::int))
   on conflict(version,player) do update set run=excluded.run,idx=0,score=0,reveal=null,deadline=excluded.deadline
   returning * into f;
 elsif action='board' then
   select * into f from public.baraka_fans where version=e.version and player=player_id;
 else
   select * into strict f from public.baraka_fans where player=player_id and run=(payload->>'run')::uuid for update;
   select * into strict e from public.baraka_editions where version=f.version;
   q:=e.questions->f.idx;
   if action='answer' and f.idx=(payload->>'index')::int and f.reveal is null then
     expired:=clock_timestamp()>f.deadline+interval '750 milliseconds' or a='[]';
     if not expired then
       right_answer:=case q->>'kind'
       when 'Map pin' then jsonb_array_length(a)=2 and
        12742*asin(sqrt(least(1,power(sin(radians((a->>0)::float-(q->'key'->>0)::float)/2),2)
         +cos(radians((a->>0)::float))*cos(radians((q->'key'->>0)::float))*power(sin(radians((a->>1)::float-(q->'key'->>1)::float)/2),2))))<=60
       when 'Pick two' then a @> (q->'key') and jsonb_array_length(a)=2
       when 'Type it' then lower(trim(a->>0))=lower(q->'key'->>0)
       else a=q->'key' end;
     end if;
     update public.baraka_fans set score=score+case when right_answer then 1 else 0 end,
       best=case when idx=14 then greatest(best,score+case when right_answer then 1 else 0 end) else best end,
       reveal=jsonb_build_object('win',right_answer,'expired',expired,'key',q->'key','fact',q->'fact','source',q->'source')
       where badge=f.badge returning * into f;
   elsif action='next' and f.idx=(payload->>'index')::int and f.reveal is not null and f.idx<14 then
     update public.baraka_fans set idx=idx+1,reveal=null,
       deadline=clock_timestamp()+make_interval(secs=>(e.questions->(f.idx+1)->>'seconds')::int)
       where badge=f.badge returning * into f;
   end if;
 end if;
 if action='board' or (f.idx=14 and f.reveal is not null) then
   select count(*),count(*) filter(where best<f.score),1+count(*) filter(where best>f.best)
     into others,beaten,place from public.baraka_fans
     where version=e.version and best is not null and player<>player_id;
   select coalesce(jsonb_agg(t order by t.best desc,t.badge),'[]') into board from
    (select badge,best,rank() over(order by best desc) as rank from public.baraka_fans
     where version=e.version and best is not null order by best desc,badge limit 10) t;
 end if;
 return jsonb_build_object('version',e.version,'badge',f.badge,'run',f.run,'index',f.idx,
 'question',(e.questions->f.idx)-array['key','fact','source'],'score',f.score,'reveal',f.reveal,
 'remaining',floor(extract(epoch from f.deadline-clock_timestamp())*1000),
 'board',board,'others',others,'percent',floor(100.0*beaten/nullif(others,0)),
 'best',f.best,'rank',case when f.best is not null then place end);
end $$;
revoke all on function public.baraka_game(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.baraka_game(text,uuid,jsonb) to service_role;
