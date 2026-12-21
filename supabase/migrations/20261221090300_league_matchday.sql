-- Individual leagues, part 4 of 4: matchday hosting and league-aware joining.
--
-- A matchday is a hidden `competitions` row (mode 'hosted', private,
-- metadata.source = 'matchday') opened immediately through the existing
-- prepare_competition_session_internal(id, true). The session ends through the
-- normal host flow; record_competition_results writes the canonical results
-- and tg_sync_competition_from_session marks the competition completed, which
-- is exactly what league standings read. No frozen function body changes.
--
-- Security fix (approved): prepare_competition_session_internal was granted to
-- `authenticated` (20261009000000), so any signed-in user could open a lobby
-- for any competition and spend the owner's host credit, skipping the owner
-- check in prepare_competition_session. Only the grant changes. Its callers
-- are SECURITY DEFINER (prepare_competition_session, run_autonomous_tick, and
-- start_league_matchday below) or pg_cron, all running as the owner role; no
-- app or MCP code calls it directly.

-- ---------------------------------------------------------------------------
-- 1. Start or resume a matchday
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_league_matchday(
  p_league_id uuid,
  p_quiz_id uuid,
  p_game_mode text DEFAULT 'standard'
)
RETURNS TABLE(competition_id uuid, session_id uuid, code text, created boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_league public.leagues%ROWTYPE;
  v_open_competition uuid;
  v_open_session uuid;
  v_new_competition uuid;
  v_number int;
  v_session uuid;
  v_code text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'league.sign_in_required'; END IF;
  IF p_game_mode IS NULL OR p_game_mode NOT IN ('standard', 'confidence_level') THEN
    RAISE EXCEPTION 'league.game_mode_invalid';
  END IF;

  -- Serialises concurrent starts for the same league, so two taps open one lobby.
  SELECT * INTO v_league FROM public.leagues lg WHERE lg.id = p_league_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'league.not_found'; END IF;

  -- Owner AND allowed to host (same rule as every other host action).
  IF NOT public.can(public.principal_for_user(v_uid), 'league.manage', p_league_id) THEN
    RAISE EXCEPTION 'league.not_owner' USING ERRCODE = '42501';
  END IF;

  -- One open matchday per league: starting again resumes it.
  SELECT c.id, c.session_id INTO v_open_competition, v_open_session
    FROM public.competitions c
   WHERE c.league_id = p_league_id
     AND c.metadata ->> 'source' = 'matchday'
     AND c.status IN ('lobby_open', 'running')
     AND c.session_id IS NOT NULL
   ORDER BY c.created_at DESC
   LIMIT 1;
  IF v_open_competition IS NOT NULL THEN
    RETURN QUERY
      SELECT v_open_competition, s.id, s.code, false
        FROM public.sessions s
       WHERE s.id = v_open_session;
    RETURN;
  END IF;

  IF v_league.archived_at IS NOT NULL
     OR public.league_effective_status(v_league.status, v_league.end_date) <> 'active' THEN
    RAISE EXCEPTION 'league.not_active';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.quizzes q
     WHERE q.id = p_quiz_id
       AND q.owner_principal_id = v_league.owner_principal_id
       AND q.archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'league.quiz_invalid';
  END IF;

  SELECT count(*)::int + 1 INTO v_number
    FROM public.competitions c
   WHERE c.league_id = p_league_id AND c.status <> 'cancelled';

  INSERT INTO public.competitions (
    owner_principal_id, quiz_id, title, mode, status, visibility,
    scheduled_start_at, league_id, autonomous, metadata
  ) VALUES (
    v_league.owner_principal_id,
    p_quiz_id,
    left(v_league.name, 80) || ' · Matchday ' || v_number,
    'hosted',
    'scheduled',
    'private',
    now(),
    p_league_id,
    false,
    jsonb_build_object('source', 'matchday', 'matchday', v_number)
  )
  RETURNING id INTO v_new_competition;

  -- Raises (and rolls everything back) when the quiz has no playable
  -- questions or the owner has no hosting credit left.
  SELECT p.session_id, p.code INTO v_session, v_code
    FROM public.prepare_competition_session_internal(v_new_competition, true) p;

  UPDATE public.sessions s SET game_mode = p_game_mode WHERE s.id = v_session;

  RETURN QUERY SELECT v_new_competition, v_session, v_code, true;
END;
$$;

REVOKE ALL ON FUNCTION public.start_league_matchday(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_league_matchday(uuid, uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Cancel a matchday that has not started
-- ---------------------------------------------------------------------------
-- The lobby session itself is left alone (runtime data; see DEFERRED_WORK).
-- A cancelled competition never counts: the sync trigger never moves a
-- cancelled competition to completed, and standings read completed only.
CREATE OR REPLACE FUNCTION public.cancel_league_matchday(p_competition_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_comp public.competitions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'league.sign_in_required'; END IF;

  SELECT * INTO v_comp FROM public.competitions c WHERE c.id = p_competition_id FOR UPDATE;
  IF NOT FOUND OR v_comp.league_id IS NULL
     OR (v_comp.metadata ->> 'source') IS DISTINCT FROM 'matchday' THEN
    RAISE EXCEPTION 'league.not_found';
  END IF;
  IF NOT (public.is_league_owner(v_comp.league_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'league.not_owner';
  END IF;
  IF v_comp.status NOT IN ('scheduled', 'lobby_open') THEN
    RAISE EXCEPTION 'league.matchday_started';
  END IF;

  UPDATE public.competitions c
     SET status = 'cancelled', cancelled_at = now()
   WHERE c.id = v_comp.id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_league_matchday(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_league_matchday(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Which league (if any) a game counts for, for the join and lobby screens
-- ---------------------------------------------------------------------------
-- Only games backed by a non-cancelled league competition count, so legacy
-- sessions that carry sessions.league_id without a competition return nothing.
CREATE OR REPLACE FUNCTION public.get_session_league_context(p_session_id uuid)
RETURNS TABLE(
  league_id uuid,
  league_name text,
  visibility public.league_visibility,
  effective_status public.league_status,
  viewer_registration_status text,
  registration_open boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT l.id,
         l.name,
         l.visibility,
         public.league_effective_status(l.status, l.end_date),
         (SELECT r.status FROM public.league_registrations r
           WHERE r.league_id = l.id AND r.profile_id = auth.uid()),
         (l.archived_at IS NULL
           AND public.league_effective_status(l.status, l.end_date) IN ('registration_open', 'active'))
    FROM public.competitions c
    JOIN public.leagues l ON l.id = c.league_id
   WHERE c.session_id = p_session_id
     AND c.status <> 'cancelled'
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_session_league_context(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_session_league_context(uuid) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Game-code lookup: a hosted competition (a matchday) is a live hosted
--    lobby, not a "scheduled game". Same signature and columns.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.lookup_game_code(p_code text)
RETURNS TABLE (
  session_id uuid,
  code text,
  session_status text,
  quiz_title text,
  team_mode boolean,
  kind text,
  competition_title text,
  scheduled_start_at timestamptz,
  lobby_opens_at timestamptz,
  autonomous boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.id,
    s.code,
    s.status,
    q.title,
    s.team_mode,
    CASE WHEN c.id IS NULL OR c.mode = 'hosted' THEN 'hosted' ELSE 'scheduled' END,
    c.title,
    c.scheduled_start_at,
    CASE WHEN c.scheduled_start_at IS NULL OR c.mode = 'hosted' THEN NULL
         ELSE c.scheduled_start_at - make_interval(secs => c.lobby_duration_seconds) END,
    COALESCE(c.autonomous, false)
  FROM public.sessions s
  JOIN public.quizzes q ON q.id = s.quiz_id
  LEFT JOIN public.competitions c ON c.session_id = s.id
  WHERE s.code = p_code
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.lookup_game_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.lookup_game_code(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Security fix: the internal preparer is no longer callable by clients.
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.prepare_competition_session_internal(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_competition_session_internal(uuid, boolean) TO service_role;

-- Post-application verification (read-only, safe to re-run):
--   SELECT has_function_privilege('authenticated',
--     'public.prepare_competition_session_internal(uuid,boolean)', 'EXECUTE');  -- false
--   SELECT to_regprocedure('public.start_league_matchday(uuid,uuid,text)') IS NOT NULL; -- true
