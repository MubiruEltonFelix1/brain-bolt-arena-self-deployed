alter table public.baraka_editions
  drop constraint baraka_editions_questions_check,
  add constraint baraka_editions_questions_check check (jsonb_array_length(questions) between 1 and 60);

create or replace function public.baraka_game(action text, player_id uuid, payload jsonb)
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
       best=case when idx=jsonb_array_length(e.questions)-1 then greatest(best,score+case when right_answer then 1 else 0 end) else best end,
       reveal=jsonb_build_object('win',right_answer,'expired',expired,'key',q->'key','fact',q->'fact','source',q->'source')
       where badge=f.badge returning * into f;
   elsif action='next' and f.idx=(payload->>'index')::int and f.reveal is not null and f.idx<jsonb_array_length(e.questions)-1 then
     update public.baraka_fans set idx=idx+1,reveal=null,
       deadline=clock_timestamp()+make_interval(secs=>(e.questions->(f.idx+1)->>'seconds')::int)
       where badge=f.badge returning * into f;
   end if;
 end if;
 if action='board' or (f.idx=jsonb_array_length(e.questions)-1 and f.reveal is not null) then
   select count(*),count(*) filter(where best<f.score),1+count(*) filter(where best>f.best)
     into others,beaten,place from public.baraka_fans
     where version=e.version and best is not null and player<>player_id;
   select coalesce(jsonb_agg(t order by t.best desc,t.badge),'[]') into board from
    (select badge,best,rank() over(order by best desc) as rank from public.baraka_fans
     where version=e.version and best is not null order by best desc,badge limit 10) t;
 end if;
 return jsonb_build_object('total',jsonb_array_length(e.questions),'version',e.version,'badge',f.badge,'run',f.run,'index',f.idx,
 'question',(e.questions->f.idx)-array['key','fact','source'],'score',f.score,'reveal',f.reveal,
 'remaining',floor(extract(epoch from f.deadline-clock_timestamp())*1000),
 'board',board,'others',others,'percent',floor(100.0*beaten/nullif(others,0)),
 'best',f.best,'rank',case when f.best is not null then place end);
end $$;
revoke all on function public.baraka_game(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.baraka_game(text,uuid,jsonb) to service_role;
