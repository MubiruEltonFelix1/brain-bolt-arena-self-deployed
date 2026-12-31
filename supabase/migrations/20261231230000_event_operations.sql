-- Event operations. No data backfill and no retroactive score changes.
create schema if not exists private;
alter table public.sessions add column recovery_version integer not null default 0, add column round_reset integer not null default 0;
create table private.live_ops(
 room uuid primary key references public.sessions on delete cascade,
 seen timestamptz not null, paired boolean not null, latency int, large boolean not null, faults integer not null, connected boolean not null);
create table private.live_actions(
 room uuid references public.sessions on delete cascade,actor uuid not null,at timestamptz default clock_timestamp(),
 action text not null,round_index int, successor uuid, affected int not null);
create index on private.live_actions(room,at desc);
create table private.live_baseline(
 room uuid primary key references public.sessions on delete cascade, idx int not null, scores jsonb not null);
create table private.live_queue(
 room uuid references public.sessions on delete cascade, seat uuid references public.participants on delete cascade,
 primary key(room,seat));
alter table private.live_actions enable row level security;
alter table private.live_ops enable row level security;
alter table private.live_baseline enable row level security;
alter table private.live_queue enable row level security;
revoke all on private.live_actions,private.live_ops,private.live_baseline,private.live_queue from public,anon,authenticated;

create function private.live_pause_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare s public.sessions;
begin
 select * into s from public.sessions where id=new.session_id for share nowait;
 if not s.autonomous and s.status='active' and (s.paused_at is not null or s.current_question_revealed or
 (s.question_order is not null and (s.question_order->>s.current_question_index) is distinct from new.question_id::text)
 or (s.round_reset>0 and s.current_question_started_at>transaction_timestamp())) then
 raise exception 'Round changed or paused'; end if;
 return new;
end $$;
create trigger live_pause_guard before insert on public.answers for each row execute function private.live_pause_guard();

create function private.round_baseline() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='active' and not new.autonomous and (old.status='lobby' or new.current_question_index is distinct from old.current_question_index) then
 insert into private.live_baseline select new.id,new.current_question_index,coalesce(jsonb_object_agg(id,jsonb_build_array(score,streak,confidence_streak)),'{}')
 from public.participants where session_id=new.id on conflict(room) do update set idx=excluded.idx,scores=excluded.scores;
 end if;
 return new;
end $$;
create trigger round_baseline after update of current_question_index,status on public.sessions
 for each row execute function private.round_baseline();

create function public.event_control(room_id uuid,idx int,revision int,started timestamptz,op text,recipient text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.sessions; target uuid; q uuid; saved jsonb; affected int:=0;
begin
 select * into s from public.sessions where id=room_id and host_id=auth.uid() and not autonomous for update;
 if not found or s.status not in ('lobby','active') or s.current_question_index is distinct from idx
 or s.recovery_version is distinct from revision or s.current_question_started_at is distinct from started then
 raise exception 'Room changed or access denied. Refresh and try again.'; end if;
 if op='export' then
  select jsonb_agg(jsonb_build_array(nickname,score,streak,team_id) order by score desc,joined_at,id) into saved from public.participants where session_id=s.id;
  insert into private.live_actions(room,actor,action,round_index,affected) values(s.id,auth.uid(),op,idx,coalesce(jsonb_array_length(saved),0));
  return coalesce(saved,'[]');
 elsif op='recover' then null;
 elsif op='transfer' then
  select id into strict target from public.profiles where lower(username)=lower(trim(recipient));
  if target=s.host_id or public.can(target,'session.host',null) is not true
    or s.league_id is not null or exists(select 1 from public.competitions where session_id=s.id)
    then raise exception 'Choose another authorised host for an independent game.'; end if;
  update public.sessions set host_id=target where id=s.id;
  delete from private.live_ops where room=s.id;
 elsif s.status<>'active' then raise exception 'Start the game first';
 elsif op='freeze' and s.paused_at is null then perform public.pause_session(s.id);
 elsif op='resume' and s.paused_at is not null then perform public.resume_session(s.id);
 elsif op='recalculate' and s.current_question_revealed then
  q:=(s.question_order->>idx)::uuid;
  select scores into strict saved from private.live_baseline b where b.room=s.id and b.idx=$2;
  perform 1 from public.participants where session_id=s.id for update nowait;
  update public.participants p set score=coalesce((saved->p.id::text->>0)::int,0)+coalesce((select sum(a.points) from public.answers a where a.participant_id=p.id and a.question_id=q and a.session_id=s.id),0)
  where p.session_id=s.id;
  get diagnostics affected=row_count;
 elsif op in ('restart','void','reopen') then
  q:=(s.question_order->>idx)::uuid;
  if q is null then raise exception 'No current question'; end if;
  if op='reopen' then
    if not s.current_question_revealed then raise exception 'Only a revealed round can reopen'; end if;
  else
    select scores into strict saved from private.live_baseline b where b.room=s.id and b.idx=$2;
    -- Fail rather than race an in-flight grader.
    perform 1 from public.participants where session_id=s.id for update nowait;
    update public.participants p set score=coalesce((saved->p.id::text->>0)::int,0),
     streak=coalesce((saved->p.id::text->>1)::int,0),confidence_streak=coalesce((saved->p.id::text->>2)::int,0)
     where p.session_id=s.id and exists(select from public.answers a where a.session_id=s.id and a.question_id=q and a.participant_id=p.id);
    delete from public.answers where session_id=s.id and question_id=q;
    get diagnostics affected=row_count;
  end if;
  delete from private.live_queue where room=s.id;
  update public.sessions set round_reset=round_reset+1,show_board_index=null,paused_at=null,time_added_ms=0,current_question_revealed=false,
    current_question_started_at=clock_timestamp() where id=s.id;
  if op='void' then perform public.skip_current_question(s.id); end if;
 else raise exception 'Action unavailable'; end if;
 update public.sessions set recovery_version=recovery_version+1 where id=s.id;
 insert into private.live_actions(room,actor,action,round_index,successor,affected) values(s.id,auth.uid(),op,idx,target,affected);
 return jsonb_build_object('ok',true,'affected',affected);
end $$;

-- A transferred host may read only questions in this session, without gaining Library edit access.
create function public.event_deck(room_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_agg(to_jsonb(q) order by q.position) from public.sessions s join public.questions q on q.quiz_id=s.quiz_id
 where s.id=room_id and s.host_id=auth.uid() and s.status in ('active','lobby')
 and s.question_order ? q.id::text and exists(select from private.live_actions where room=s.id and successor=auth.uid())
$$;

create function public.event_pulse(room_id uuid,remote_connected boolean,api_ms int,large_room boolean,issues int,display_connected boolean)
returns void language plpgsql security definer set search_path='' as $$
declare s public.sessions; q uuid; batch jsonb;
begin
 select * into s from public.sessions where id=room_id and host_id=auth.uid() and status in ('lobby','active');
 if not found then raise exception 'Not the current host'; end if;
 insert into private.live_ops values(s.id,clock_timestamp(),remote_connected,api_ms,large_room,issues,display_connected)
 on conflict(room) do update set seen=excluded.seen,paired=excluded.paired,latency=excluded.latency,large=excluded.large,faults=excluded.faults,connected=excluded.connected;
 q:=(s.question_order->>s.current_question_index)::uuid;
 with pending as (delete from private.live_queue where room=s.id returning seat)
 select jsonb_agg(jsonb_build_array(p.id,p.score,p.streak,p.confidence_streak,a.participant_id is not null,a.is_correct))
 into batch from pending join public.participants p on p.id=pending.seat
 left join public.answers a on a.session_id=s.id and a.participant_id=p.id and a.question_id=q;
 if batch is not null then
 perform realtime.send(jsonb_build_object('q',q,'rows',batch,'version',s.recovery_version),'game:batch','session:'||s.id::text,true);
 end if;
end $$;

-- Leave legacy rooms and rooms without a current large-room display heartbeat untouched.
do $$
declare olddef text; anchor text:='if v_session is not null then';
begin
 select pg_get_functiondef('public.tg_broadcast_game_event()'::regprocedure) into olddef;
 if strpos(olddef,anchor)=0 then raise exception 'Unexpected broadcast trigger'; end if;
 execute replace(olddef,anchor,$patch$
    if v_event in ('game:answer','game:answer_row') and exists(
       select 1 from private.live_ops where room=v_session and large and seen>clock_timestamp()-interval '4 seconds') then
      insert into private.live_queue values(v_session,(v_payload->>'participant_id')::uuid)
      on conflict(room,seat) do update set seat=excluded.seat;
      return new;
    end if;
    if v_session is not null then$patch$);
end $$;

create function public.event_monitor() returns jsonb language plpgsql security definer stable set search_path='' as $$
begin
 if public.is_admin() is not true then raise exception 'Admin required'; end if;
 return jsonb_build_object('rooms',coalesce((select jsonb_agg(jsonb_build_object('code',s.code,'status',s.status,
 'seats',(select count(*) from public.participants p where p.session_id=s.id),'seen',o.seen,'remote',o.paired,'connected',o.connected,
 'ms',o.latency,'large',o.large,'issues',o.faults,'paused',s.paused_at is not null))
 from private.live_ops o join public.sessions s on s.id=o.room where s.status in ('active','lobby') and o.seen>now()-interval '1 hour'),'[]'),
 'events',coalesce((select jsonb_agg(x) from (select s.code,a.at,a.action,a.affected,a.round_index from private.live_actions a join public.sessions s on s.id=a.room order by a.at desc limit 15)x),'[]'));
end $$;
revoke all on function public.event_control(uuid,int,int,timestamptz,text,text),public.event_deck(uuid),public.event_pulse(uuid,boolean,int,boolean,int,boolean),public.event_monitor() from public,anon;
grant execute on function public.event_control(uuid,int,int,timestamptz,text,text),public.event_deck(uuid),public.event_pulse(uuid,boolean,int,boolean,int,boolean),public.event_monitor() to authenticated;
