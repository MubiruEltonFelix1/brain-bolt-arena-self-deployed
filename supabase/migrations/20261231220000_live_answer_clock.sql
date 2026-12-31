-- Keep the public RPC signatures and scoring formula. Measure from statement
-- arrival so a queued request does not lose speed points waiting for locks.
create or replace function private.live_elapsed_ms(room uuid, question uuid, duration_ms int)
returns int language plpgsql set search_path='' as $$
declare
  s record;
  reading int;
  elapsed numeric;
begin
  select status,paused_at,current_question_started_at as started,current_question_revealed as revealed,
         question_order->>current_question_index as current_id,live_controls,time_added_ms
    into s from public.sessions where id=room for share;
  if not found or s.status is distinct from 'active' or s.paused_at is not null or s.started is null
     or s.revealed is not false or s.current_id is distinct from question::text then
    raise exception 'Round unavailable';
  end if;
  reading := case when s.live_controls->>'reading' in ('4','6','8','10')
                  then (s.live_controls->>'reading')::int else 4 end;
  elapsed := floor(extract(epoch from (statement_timestamp()-s.started))*1000)-reading*1000;
  if elapsed<0 or elapsed>=duration_ms::bigint+greatest(0,s.time_added_ms) then
    raise exception 'Outside answer window';
  end if;
  return least(elapsed,duration_ms)::int;
end $$;
revoke all on function private.live_elapsed_ms(uuid,uuid,int) from public,anon,authenticated;

-- Patch only the timing expression. Fail atomically on missing or unfamiliar graders.
do $migration$
declare
  name text;
  body text;
  patched text;
begin
  foreach name in array array['submit_answer','submit_text_answer','submit_number_answer',
    'submit_geo_answer','submit_ordering_answer','submit_answer_confidence_replacement_v1']
  loop
    select pg_get_functiondef(oid) into strict body from pg_proc
      where pronamespace='public'::regnamespace and proname=name and prosecdef;
    if position('private.live_elapsed_ms(' in body)>0 then continue; end if;
    patched := regexp_replace(body,
      'GREATEST\(0, LEAST\(COALESCE\(p_response_ms, *0\), v_time_limit_ms\)\)',
      'private.live_elapsed_ms(v_session_id,p_question_id,v_time_limit_ms)');
    if patched=body then raise exception 'Unexpected timing logic in %',name; end if;
    execute patched;
  end loop;
end $migration$;
