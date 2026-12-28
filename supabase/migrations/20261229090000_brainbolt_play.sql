-- Private snapshots keep both duel seats on the same questions. Only the
-- current prompt and choices cross the RPC boundary.
create table public.bolt_games (
 id uuid primary key default gen_random_uuid(),
 mode text not null check(mode in ('quick','friend','blitz','survival')),
 host_id uuid not null references auth.users on delete cascade,
 guest_id uuid references auth.users on delete cascade,
 deck jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 last_seen timestamptz not null default clock_timestamp(),
 starts timestamptz,
 expires timestamptz not null,
 seat_a jsonb not null default '{"step":0,"points":0,"lives":3,"done":false}',
 seat_b jsonb not null default '{"step":0,"points":0,"lives":3,"done":false}',
 check (guest_id is distinct from host_id)
);
alter table public.bolt_games enable row level security;
revoke all on public.bolt_games from public, anon, authenticated;
create index bolt_wait on public.bolt_games(mode,expires) where starts is null;
create index bolt_host on public.bolt_games(host_id,expires);
create index bolt_guest on public.bolt_games(guest_id,expires);
create index bolt_modes on public.bolt_games(mode,expires) where starts is not null;

create function public.bolt_play(action text, game uuid default null, step integer default null, choice integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 me uuid := auth.uid();
 g public.bolt_games;
 t timestamptz := clock_timestamp();
 mine jsonb; rival jsonb; prompt jsonb; pack jsonb; board jsonb; recent jsonb;
 pos int; pts int; hearts int; correct boolean; finished boolean; paired boolean;
begin
 if me is null then raise exception 'Sign in to play'; end if;
 if not exists(select from public.platform_settings where id=1 and arena_open) then raise exception 'Arena closed'; end if;
 if action in ('boards','quick_board','blitz_board','survival_board') then
   with games as (
     select * from public.bolt_games b where b.mode=case action when 'blitz_board' then 'blitz' when 'survival_board' then 'survival' else 'quick' end
     and b.starts is not null and (b.expires<=t or
       ((b.seat_a->>'done')::boolean and (b.guest_id is null or (b.seat_b->>'done')::boolean)))
   ), seats as (
     select mode,host_id player,(seat_a->>'points')::int a,(seat_b->>'points')::int b from games
     union all select mode,guest_id,(seat_b->>'points')::int,(seat_a->>'points')::int from games where guest_id is not null
   ), scores as (
     select player, case when mode='quick' then count(*) filter(where a>b) else max(a) end value from seats group by player,mode
   ), ranks as (
     select rank() over(order by value desc) place, value, player from scores where value>0
   )
   select coalesce(jsonb_agg(jsonb_build_object('name',coalesce(nullif(p.username,''),'Player'),'me',r.player=me,'rank',r.place,'value',r.value) order by r.place,r.player),'[]')
    into board from ranks r left join public.profiles p on p.id=r.player where r.place<=10 or r.player=me;
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'mode',mode,'live',expires>t) order by created_at desc),'[]')
    into recent from (select * from public.bolt_games where (host_id=me or guest_id=me)
     and (starts is not null or expires>t) order by created_at desc limit 5) h;
   return jsonb_build_object('board',board,'recent',recent);
 end if;
 if action in ('quick','friend','blitz','survival','join') then
   -- Serialize admission so two simultaneous searches cannot miss one another.
   perform pg_advisory_xact_lock(152901);
   t:=clock_timestamp();
   -- No scores exist for expired, unpaired invitations.
   delete from public.bolt_games where starts is null and expires<=t and host_id=me;
   if action='join' then
     if exists(select from public.bolt_games where mode='friend' and expires>t and (host_id=me or guest_id=me)
        and not (case when host_id=me then seat_a else seat_b end->>'done')::boolean)
       then raise exception 'Finish your current duel first'; end if;
     select * into g from public.bolt_games where id=game and mode='friend' for update;
     if g.id is null or g.host_id=me or g.guest_id is not null or g.expires<=t then raise exception 'Invitation unavailable'; end if;
   else
     select * into g from public.bolt_games where mode=action and (host_id=me or guest_id=me) and expires>t
       and not (case when host_id=me then seat_a else seat_b end->>'done')::boolean
       order by created_at desc limit 1 for update;
     if g.id is null and action='quick' then
       select * into g from public.bolt_games where mode='quick' and starts is null and last_seen>t-interval '7 seconds' and host_id<>me and expires>t order by created_at limit 1 for update;
     end if;
   end if;
   if g.id is null then
     select jsonb_agg(jsonb_build_object('text',x.text,'options',x.options,'key',x.correct_index) order by x.shuffle)
       into pack from (
        select q.text,q.options,q.correct_index,random() shuffle from public.questions q
        join public.get_arena_quizzes() a on a.id=q.quiz_id
        where q.is_playable and q.question_type='mcq' and length(trim(q.text))>0
         and case when jsonb_typeof(q.options)='array' then jsonb_array_length(q.options) between 2 and 6
           and q.correct_index between 0 and jsonb_array_length(q.options)-1 else false end
        order by shuffle limit case when action in ('friend','quick') then 5 else 30 end
       ) x;
     if coalesce(jsonb_array_length(pack),0)<5 then raise exception 'Insufficient questions'; end if;
     t:=clock_timestamp();
     insert into public.bolt_games(mode,host_id,deck,starts,expires)
     values(action,me,pack,case when action in ('blitz','survival') then t+interval '3 seconds' end,
       t+case action when 'friend' then interval '10 minutes' when 'quick' then interval '60 seconds'
         when 'blitz' then interval '33 seconds' else interval '93 seconds' end) returning * into g;
   elsif g.starts is null and g.host_id<>me then
     update public.bolt_games set guest_id=me, starts=t+interval '5 seconds',expires=t+interval '65 seconds' where id=g.id returning * into g;
   end if;
 elsif action in ('read','answer','cancel') then
   select * into g from public.bolt_games where id=game for update;
   t:=clock_timestamp();
   if g.id is null then raise exception 'Game unavailable'; end if;
   if g.host_id<>me and g.guest_id is distinct from me then
     if action='read' and g.mode='friend' and g.starts is null and g.expires>t then return jsonb_build_object('status','invite','id',game); end if;
     raise exception 'Game unavailable';
   end if;
   if action='cancel' and g.starts is null then
     delete from public.bolt_games where id=g.id;
     return jsonb_build_object('status','expired');
   end if;
 else raise exception 'Unknown action'; end if;
 if g.starts is null then
   if g.mode='quick' and g.expires>t then
     update public.bolt_games set last_seen=t where id=g.id;
   end if;
   return jsonb_build_object('id',g.id,'mode',g.mode,'status',case when g.expires<=t then 'expired' else 'waiting' end,
     'remaining',extract(epoch from g.expires-t));
 end if;
 paired:=g.guest_id is not null;
 mine:=case when g.host_id=me then g.seat_a else g.seat_b end;
 rival:=case when g.host_id=me then g.seat_b else g.seat_a end;
 pos:=(mine->>'step')::int; pts:=(mine->>'points')::int; hearts:=(mine->>'lives')::int;
 finished:=(mine->>'done')::boolean or t>=g.expires;
 if action='answer' and not finished and t>=g.starts and step=pos then
   prompt:=g.deck->pos;
   if choice is null or choice<0 or choice>=jsonb_array_length(prompt->'options') then raise exception 'Invalid choice'; end if;
   correct:=choice=(prompt->>'key')::int;
   if correct then
     pts:=pts+100;
   elsif g.mode='survival' then hearts:=hearts-1; end if;
   pos:=pos+1;
   finished:=pos>=jsonb_array_length(g.deck) or hearts=0;
   mine:=jsonb_build_object('step',pos,'points',pts,'lives',hearts,'done',finished);
   if g.host_id=me then update public.bolt_games set seat_a=mine where id=g.id;
   else update public.bolt_games set seat_b=mine where id=g.id; end if;
 end if;
 return jsonb_build_object('id',g.id,'mode',g.mode,'step',pos,'points',pts,'lives',hearts,
   'total',jsonb_array_length(g.deck),'correct',correct,'remaining',greatest(0,extract(epoch from g.expires-t)),
   'countdown',greatest(0,extract(epoch from g.starts-t)),
   'status',case when t<g.starts then 'ready' when not finished then 'playing'
     when paired and t<g.expires and not (rival->>'done')::boolean then 'pending' else 'done' end,
   'opponent',case when paired then (rival->>'points')::int end,
   'question',case when not finished and t>=g.starts then (g.deck->pos)-'key' end);
end $$;
revoke all on function public.bolt_play(text,uuid,integer,integer) from public,anon;
grant execute on function public.bolt_play(text,uuid,integer,integer) to authenticated;
