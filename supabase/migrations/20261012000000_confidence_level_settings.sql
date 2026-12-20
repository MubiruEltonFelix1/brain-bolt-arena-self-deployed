-- Phase: Confidence Level game mode + user settings
--
-- Adds:
--   * sessions.game_mode          — 'standard' (default) | 'confidence_level'
--   * participants.confidence_streak — isolated streak for Confidence Level
--   * answers.confidence_level    — 'safe' | 'confident' | null (standard mode)
--   * user_preferences            — authenticated, user-scoped preference store
--   * submit_answer_confidence RPC — authoritative confidence-mode scoring

-- 1) sessions.game_mode
alter table public.sessions
  add column if not exists game_mode text not null default 'standard'
  check (game_mode in ('standard', 'confidence_level'));

create index if not exists sessions_game_mode_idx on public.sessions(game_mode);

-- 2) participants.confidence_streak (isolated from general `streak`)
alter table public.participants
  add column if not exists confidence_streak int not null default 0;

-- 3) answers.confidence_level
alter table public.answers
  add column if not exists confidence_level text
  check (confidence_level is null or confidence_level in ('safe', 'confident'));

-- 4) user_preferences table
create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, key)
);

create index if not exists user_preferences_user_idx on public.user_preferences(user_id);

alter table public.user_preferences enable row level security;
grant select, insert, update, delete on public.user_preferences to authenticated;
grant select on public.user_preferences to anon;

create policy "user_preferences read own"
  on public.user_preferences for select
  to authenticated
  using (auth.uid() = user_id);

create policy "user_preferences insert own"
  on public.user_preferences for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "user_preferences update own"
  on public.user_preferences for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "user_preferences delete own"
  on public.user_preferences for delete
  to authenticated
  using (auth.uid() = user_id);

-- 6) Extend the game-event broadcast trigger to carry confidence_streak
--    so host/player clients can update the confidence streak optimistically
--    during Confidence Level sessions without a full refetch.
create or replace function public.tg_broadcast_game_event()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_session uuid;
  v_payload jsonb;
  v_event text;
begin
  -- Broadcast must never break the write path.
  begin
    if tg_table_name = 'participants' then
      v_session := coalesce(new.session_id, old.session_id);
      if tg_op = 'INSERT' then
        v_event := 'game:join';
        v_payload := jsonb_build_object('participant_id', new.id);
      elsif tg_op = 'UPDATE' then
        -- Only genuine answer activity (score/streak/confidence_streak moved)
        -- is high-frequency. Team assignment, avatar edits etc. are refreshed
        -- by clients' coalesced refetch.
        if new.score is not distinct from old.score
           and new.streak is not distinct from old.streak
           and new.confidence_streak is not distinct from old.confidence_streak then
          return new;
        end if;
        v_event := 'game:answer';
        v_payload := jsonb_build_object(
          'participant_id', new.id,
          'score', new.score,
          'streak', new.streak,
          'confidence_streak', new.confidence_streak
        );
      else
        return new;
      end if;
    elsif tg_table_name = 'answers' then
      v_session := new.session_id;
      v_event := 'game:answer_row';
      v_payload := jsonb_build_object(
        'participant_id', new.participant_id,
        'question_id', new.question_id,
        'is_correct', new.is_correct,
        'confidence_level', new.confidence_level
      );
    elsif tg_table_name = 'teams' then
      v_session := coalesce(new.session_id, old.session_id);
      v_event := 'game:team';
      v_payload := jsonb_build_object('team_id', coalesce(new.id, old.id));
    else
      return new;
    end if;

    if v_session is not null then
      perform realtime.send(v_payload, v_event, 'session:' || v_session::text, true);
    end if;
  exception when others then
    null; -- never fail the write because a broadcast could not be sent
  end;

  return new;
end;
$function$;
-- Authoritative scoring for Confidence Level. Validates token, session state,
-- question currency, and duplicate submission — all server-side. Calculates
-- points using pre-answer confidence streak, updates score + confidence_streak
-- atomically, and records the answer with its confidence selection.
create or replace function public.submit_answer_confidence(
  p_participant_id uuid,
  p_secret_token text,
  p_question_id uuid,
  p_selected_index int,
  p_confidence_level text,
  p_response_ms int
)
returns table (
  accepted boolean,
  is_correct boolean,
  points int,
  new_score int,
  new_confidence_streak int,
  correct_index int
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id uuid;
  v_old_score int;
  v_old_confidence_streak int;
  v_status text;
  v_current_idx int;
  v_order jsonb;
  v_quiz_default int;
  v_correct int;
  v_point_value int;
  v_time_limit_sec int;
  v_time_limit_ms int;
  v_resp int;
  v_is_correct boolean;
  v_game_mode text;
  v_points int;
  v_new_confidence_streak int;
  v_new_score int;
begin
  -- Authenticate the seat.
  if not exists (
    select 1 from public.participant_secrets
    where participant_id = p_participant_id and secret_token = p_secret_token
  ) then
    raise exception 'Unauthorized';
  end if;

  -- Validate confidence level.
  if p_confidence_level not in ('safe', 'confident') then
    raise exception 'Invalid confidence level';
  end if;

  -- Load participant + session state, locking the participant row for the
  -- duration of the transaction so concurrent submissions serialize.
  select p.session_id, p.score, p.confidence_streak
    into v_session_id, v_old_score, v_old_confidence_streak
    from public.participants p
   where p.id = p_participant_id
   for update;

  select s.status, s.current_question_index, s.question_order, q.time_per_question
    into v_status, v_current_idx, v_order, v_quiz_default
    from public.sessions s
    join public.quizzes q on q.id = s.quiz_id
    where s.id = v_session_id;

  if v_status <> 'active' then
    raise exception 'Session not active';
  end if;

  -- Game mode must be confidence_level for this RPC.
  select s.game_mode into v_game_mode
    from public.sessions s
    where s.id = v_session_id;
  if v_game_mode <> 'confidence_level' then
    raise exception 'Session is not a Confidence Level session';
  end if;

  if v_order is null or v_current_idx < 0
     or (v_order ->> v_current_idx)::uuid <> p_question_id then
    raise exception 'Not the current question';
  end if;

  -- Duplicate submission guard.
  if exists (
    select 1 from public.answers
    where participant_id = p_participant_id and question_id = p_question_id
  ) then
    raise exception 'Already answered';
  end if;

  select correct_index, point_value, coalesce(time_limit_sec, v_quiz_default)
    into v_correct, v_point_value, v_time_limit_sec
    from public.questions where id = p_question_id;

  v_time_limit_ms := greatest(v_time_limit_sec, 1) * 1000;
  v_resp := greatest(0, least(p_response_ms, v_time_limit_ms));
  v_is_correct := (p_selected_index = v_correct);

  -- Scoring bands keyed by pre-answer confidence streak.
  if v_old_confidence_streak >= 8 then
    if v_is_correct then
      case when p_confidence_level = 'confident' then v_points := 250; else v_points := 100; end case;
      v_new_confidence_streak := v_old_confidence_streak + 1;
    else
      case when p_confidence_level = 'confident' then v_points := -250; else v_points := 0; end case;
      v_new_confidence_streak := 0;
    end if;
  elsif v_old_confidence_streak >= 5 then
    if v_is_correct then
      case when p_confidence_level = 'confident' then v_points := 200; else v_points := 80; end case;
      v_new_confidence_streak := v_old_confidence_streak + 1;
    else
      case when p_confidence_level = 'confident' then v_points := -200; else v_points := 0; end case;
      v_new_confidence_streak := 0;
    end if;
  elsif v_old_confidence_streak >= 3 then
    if v_is_correct then
      case when p_confidence_level = 'confident' then v_points := 150; else v_points := 60; end case;
      v_new_confidence_streak := v_old_confidence_streak + 1;
    else
      case when p_confidence_level = 'confident' then v_points := -150; else v_points := 0; end case;
      v_new_confidence_streak := 0;
    end if;
  else
    -- streak 0-2
    if v_is_correct then
      case when p_confidence_level = 'confident' then v_points := 100; else v_points := 40; end case;
      v_new_confidence_streak := v_old_confidence_streak + 1;
    else
      case when p_confidence_level = 'confident' then v_points := -100; else v_points := 0; end case;
      v_new_confidence_streak := 0;
    end if;
  end if;

  v_new_score := v_old_score + v_points;

  insert into public.answers (
    session_id, participant_id, question_id, selected_index,
    is_correct, response_ms, points, confidence_level
  )
  values (
    v_session_id, p_participant_id, p_question_id, p_selected_index,
    v_is_correct, v_resp, v_points, p_confidence_level
  );

  update public.participants
    set score = v_new_score, confidence_streak = v_new_confidence_streak
    where id = p_participant_id;

  return query select
    true as accepted,
    v_is_correct as is_correct,
    v_points as points,
    v_new_score as new_score,
    v_new_confidence_streak as new_confidence_streak,
    v_correct as correct_index;
end;
$$;

grant execute on function public.submit_answer_confidence(uuid, text, uuid, int, text, int) to anon, authenticated;
