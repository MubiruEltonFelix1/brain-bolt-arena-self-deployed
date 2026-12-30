-- A seat token authorizes only its own lobby appearance or gesture.
create or replace function public.live_lobby_action(
 p_session_id uuid, p_participant_id uuid, p_secret_token text, p_action text, p_value text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  player_name text;
begin
  select p.nickname into player_name from public.participants p
    join public.sessions s on s.id=p.session_id
    join public.participant_secrets ps on ps.participant_id=p.id
    where s.id=p_session_id and s.status='lobby' and p.id=p_participant_id
      and ps.secret_token=p_secret_token and p_secret_token <> ''
    for share of s;
  if not found then return false; end if;
  if p_action='avatar' and (p_value ~ '^crew1-[0-7][0-5][0-6]$'
    or p_value in ('owl','panther','phoenix','rhino','fox','octopus','panda','robot','wolf','falcon')) then
    update public.participants set avatar_id=p_value where id=p_participant_id and session_id=p_session_id;
    perform realtime.send(jsonb_build_object('participant_id',p_participant_id),
      'lobby:appearance','session:'||p_session_id::text,true);
  elsif p_action='gesture' and p_value in ('wave','dance','cheer') then
    perform realtime.send(jsonb_build_object('participant_id',p_participant_id,'nickname',player_name,'reaction',p_value),
      'lobby:reaction','session:'||p_session_id::text,true);
  else return false;
  end if;
  return true;
end;
$$;
revoke all on function public.live_lobby_action(uuid,uuid,text,text,text) from public;
grant execute on function public.live_lobby_action(uuid,uuid,text,text,text) to anon, authenticated;
