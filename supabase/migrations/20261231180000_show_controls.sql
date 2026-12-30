-- Host UI state travels on the existing session update stream.
alter table public.sessions add column if not exists show_board_index integer,
 add column if not exists show_crowd boolean not null default true;
create schema if not exists private;
create table if not exists private.show_cooldown(
 seat uuid primary key references public.participants(id) on delete cascade,
 sent_at timestamptz not null
);
alter table private.show_cooldown enable row level security;
revoke all on private.show_cooldown from public,anon,authenticated;

create or replace function public.show_control(p_session uuid,p_round integer,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare game public.sessions%rowtype;
begin
 select * into game from public.sessions where id=p_session and host_id=auth.uid()
 and current_question_index=p_round and status='active' for update;
 if not found then return false; end if;
 if p_action in ('unmute','mute') then
  update public.sessions set show_crowd=(p_action='unmute') where id=p_session;
 elsif game.current_question_revealed and p_action in ('board','results') then
  update public.sessions set show_board_index=case when p_action='board' then p_round end where id=p_session;
 elsif game.current_question_revealed and p_action='advance' then
  perform public.advance_question(p_session);
 else return false;
 end if;
 return true;
end;
$$;
revoke all on function public.show_control(uuid,integer,text) from public,anon;
grant execute on function public.show_control(uuid,integer,text) to authenticated;

create or replace function public.show_reaction(p_session uuid,p_round integer,p_seat uuid,p_token text,p_kind text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_kind is null or p_kind not in ('clap','fire','wow','respect','laugh','celebrate') then return false; end if;
 perform 1 from public.sessions s join public.participants p on p.session_id=s.id
 join public.participant_secrets t on t.participant_id=p.id
 where s.id=p_session and s.status='active' and s.current_question_revealed and s.show_crowd
 and s.current_question_index=p_round and p.id=p_seat and t.secret_token=p_token and p_token<>'' for share of s;
 if not found then return false; end if;
 insert into private.show_cooldown as c values(p_seat,clock_timestamp())
 on conflict(seat) do update set sent_at=excluded.sent_at
 where c.sent_at<=excluded.sent_at-interval '3 seconds';
 if not found then return false; end if;
 perform realtime.send(jsonb_build_object('seat',p_seat,'kind',p_kind,'round',p_round),
 'show:reaction','session:'||p_session::text,true);
 return true;
end;
$$;
revoke all on function public.show_reaction(uuid,integer,uuid,text,text) from public;
grant execute on function public.show_reaction(uuid,integer,uuid,text,text) to anon,authenticated;
