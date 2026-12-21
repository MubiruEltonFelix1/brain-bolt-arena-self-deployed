-- Individual leagues, part 2 of 4: league page, registration and code RPCs.
--
-- Every function here is SECURITY DEFINER with a pinned search_path and does
-- its own authorization. Failures raise stable `league.<reason>` messages that
-- the app maps to plain copy (src/lib/leagues/errors.ts); nothing here relies
-- on the caller to filter rows.
--
-- Registration rules (product decisions):
--   * players must be signed in;
--   * open while the effective status is registration_open or active and the
--     league is not archived;
--   * public leagues accept self-registration, private leagues need the code
--     (the owner never needs it);
--   * a removed player cannot self-register again (the host can reinstate);
--     a withdrawn player can;
--   * registering is idempotent.

-- ---------------------------------------------------------------------------
-- League page
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_league_public(p_league_id uuid)
RETURNS TABLE(
  id uuid,
  name text,
  description text,
  season text,
  visibility public.league_visibility,
  status public.league_status,
  effective_status public.league_status,
  start_date date,
  end_date date,
  cover_image_url text,
  points_first integer,
  points_second integer,
  points_third integer,
  points_participation integer,
  archived_at timestamptz,
  is_owner boolean,
  registered_count integer,
  matchdays_played integer,
  viewer_registration_status text,
  registration_open boolean,
  requires_code boolean,
  live_pin text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- An invisible league and a missing league look the same: no row.
  IF NOT public.can_view_league(p_league_id) THEN RETURN; END IF;

  RETURN QUERY
  SELECT
    l.id,
    l.name,
    l.description,
    l.season,
    l.visibility,
    l.status,
    public.league_effective_status(l.status, l.end_date),
    l.start_date,
    l.end_date,
    l.cover_image_url,
    l.points_first,
    l.points_second,
    l.points_third,
    l.points_participation,
    l.archived_at,
    (v_uid IS NOT NULL AND l.owner_principal_id = public.principal_for_user(v_uid)),
    (SELECT count(*)::int FROM public.league_registrations r
      WHERE r.league_id = l.id AND r.status = 'active'),
    (SELECT count(*)::int FROM public.competitions c
      WHERE c.league_id = l.id AND c.status = 'completed'),
    (SELECT r.status FROM public.league_registrations r
      WHERE r.league_id = l.id AND r.profile_id = v_uid),
    (l.archived_at IS NULL
      AND public.league_effective_status(l.status, l.end_date) IN ('registration_open', 'active')),
    (l.visibility = 'private'
      AND NOT (v_uid IS NOT NULL AND l.owner_principal_id = public.principal_for_user(v_uid))),
    public.league_live_pin(l.id)
  FROM public.leagues l
  WHERE l.id = p_league_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_league_public(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_league_public(uuid) TO anon, authenticated, service_role;

-- Every non-cancelled game played in the league, oldest first. Matchday
-- numbers are positions in this list, so they stay gap-free.
CREATE OR REPLACE FUNCTION public.get_league_matchdays(p_league_id uuid)
RETURNS TABLE(
  competition_id uuid,
  matchday integer,
  quiz_id uuid,
  quiz_title text,
  status public.competition_status,
  is_matchday boolean,
  player_count integer,
  scheduled_start_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
BEGIN
  IF NOT public.can_view_league(p_league_id) THEN RETURN; END IF;

  RETURN QUERY
  SELECT
    c.id,
    (row_number() OVER (ORDER BY c.created_at, c.id))::int,
    c.quiz_id,
    q.title,
    c.status,
    COALESCE(c.metadata ->> 'source', '') = 'matchday',
    CASE WHEN c.session_id IS NULL THEN 0
         ELSE (SELECT count(*)::int FROM public.participants p WHERE p.session_id = c.session_id) END,
    c.scheduled_start_at,
    c.started_at,
    c.completed_at
  FROM public.competitions c
  LEFT JOIN public.quizzes q ON q.id = c.quiz_id
  WHERE c.league_id = p_league_id
    AND c.status <> 'cancelled'
  ORDER BY c.created_at, c.id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_league_matchdays(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_league_matchdays(uuid) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Player registration
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_for_league(p_league_id uuid, p_code text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  l public.leagues%ROWTYPE;
  v_existing text;
  v_is_owner boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'league.sign_in_required'; END IF;

  SELECT * INTO l FROM public.leagues WHERE id = p_league_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'league.not_found'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_uid) THEN
    RAISE EXCEPTION 'league.profile_missing';
  END IF;

  SELECT r.status INTO v_existing
    FROM public.league_registrations r
   WHERE r.league_id = l.id AND r.profile_id = v_uid
   FOR UPDATE;

  IF v_existing = 'active' THEN RETURN 'active'; END IF;
  IF v_existing = 'removed' THEN RAISE EXCEPTION 'league.removed'; END IF;

  IF l.archived_at IS NOT NULL
     OR public.league_effective_status(l.status, l.end_date) NOT IN ('registration_open', 'active') THEN
    RAISE EXCEPTION 'league.registration_closed';
  END IF;

  v_is_owner := l.owner_principal_id = public.principal_for_user(v_uid);
  IF l.visibility = 'private' AND NOT v_is_owner THEN
    IF p_code IS NULL OR btrim(p_code) = '' THEN RAISE EXCEPTION 'league.code_required'; END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.league_codes lc
       WHERE lc.league_id = l.id AND lc.code = public.normalize_league_code(p_code)
    ) THEN
      RAISE EXCEPTION 'league.code_invalid';
    END IF;
  END IF;

  INSERT INTO public.league_registrations AS r (league_id, profile_id)
  VALUES (l.id, v_uid)
  ON CONFLICT (league_id, profile_id) DO UPDATE
     SET status = 'active', status_changed_at = now()
   WHERE r.status = 'withdrawn';

  RETURN 'active';
END;
$$;

REVOKE ALL ON FUNCTION public.register_for_league(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_for_league(uuid, text) TO authenticated;

-- Final standings stay final: no withdrawing once the season has ended.
CREATE OR REPLACE FUNCTION public.withdraw_from_league(p_league_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
  l public.leagues%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'league.sign_in_required'; END IF;

  SELECT * INTO l FROM public.leagues WHERE id = p_league_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'league.not_found'; END IF;

  IF public.league_effective_status(l.status, l.end_date) = 'completed' THEN
    RAISE EXCEPTION 'league.season_ended';
  END IF;

  UPDATE public.league_registrations r
     SET status = 'withdrawn', status_changed_at = now()
   WHERE r.league_id = l.id AND r.profile_id = v_uid AND r.status = 'active';

  RETURN 'withdrawn';
END;
$$;

REVOKE ALL ON FUNCTION public.withdraw_from_league(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_from_league(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Host: registrants
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_league_registrants(p_league_id uuid)
RETURNS TABLE(
  profile_id uuid,
  display_name text,
  avatar_id text,
  status text,
  registered_at timestamptz,
  status_changed_at timestamptz,
  games_played integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
BEGIN
  IF NOT (public.is_league_owner(p_league_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'league.not_owner';
  END IF;

  RETURN QUERY
  SELECT
    r.profile_id,
    COALESCE(p.display_name, 'Player'),
    p.avatar_id,
    r.status,
    r.registered_at,
    r.status_changed_at,
    (SELECT count(*)::int
       FROM public.competition_results cr
       JOIN public.competitions c ON c.session_id = cr.session_id
      WHERE c.league_id = p_league_id
        AND c.status = 'completed'
        AND cr.profile_id = r.profile_id)
  FROM public.league_registrations r
  LEFT JOIN public.profiles p ON p.id = r.profile_id
  WHERE r.league_id = p_league_id
  ORDER BY CASE r.status WHEN 'active' THEN 0 WHEN 'withdrawn' THEN 1 ELSE 2 END,
           r.registered_at;
END;
$$;

REVOKE ALL ON FUNCTION public.get_league_registrants(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_league_registrants(uuid) TO authenticated;

-- 'removed' works from active or withdrawn (so a withdrawn player cannot
-- rejoin either). 'active' only reinstates a removed player: withdrawing is
-- the player's own choice and the host does not override it.
CREATE OR REPLACE FUNCTION public.set_league_registrant_status(p_league_id uuid, p_profile_id uuid, p_status text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_status text;
BEGIN
  IF NOT (public.is_league_owner(p_league_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'league.not_owner';
  END IF;
  IF p_status NOT IN ('active', 'removed') THEN RAISE EXCEPTION 'league.invalid_status'; END IF;

  IF p_status = 'removed' THEN
    UPDATE public.league_registrations r
       SET status = 'removed', status_changed_at = now()
     WHERE r.league_id = p_league_id AND r.profile_id = p_profile_id
       AND r.status IN ('active', 'withdrawn');
  ELSE
    UPDATE public.league_registrations r
       SET status = 'active', status_changed_at = now()
     WHERE r.league_id = p_league_id AND r.profile_id = p_profile_id
       AND r.status = 'removed';
  END IF;

  SELECT r.status INTO v_status
    FROM public.league_registrations r
   WHERE r.league_id = p_league_id AND r.profile_id = p_profile_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'league.registrant_not_found'; END IF;
  RETURN v_status;
END;
$$;

REVOKE ALL ON FUNCTION public.set_league_registrant_status(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_league_registrant_status(uuid, uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Host: league code
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_league_code(p_league_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT (public.is_league_owner(p_league_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'league.not_owner';
  END IF;
  RETURN public.ensure_league_code(p_league_id);
END;
$$;

REVOKE ALL ON FUNCTION public.get_league_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_league_code(uuid) TO authenticated;

-- The old code stops working immediately. Existing registrations are kept.
CREATE OR REPLACE FUNCTION public.rotate_league_code(p_league_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_code text;
  v_attempt int := 0;
BEGIN
  IF NOT (public.is_league_owner(p_league_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'league.not_owner';
  END IF;
  PERFORM public.ensure_league_code(p_league_id);

  LOOP
    v_attempt := v_attempt + 1;
    BEGIN
      UPDATE public.league_codes lc
         SET code = public.generate_league_code(), rotated_at = now()
       WHERE lc.league_id = p_league_id
       RETURNING lc.code INTO v_code;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 10 THEN RAISE EXCEPTION 'league.code_unavailable'; END IF;
    END;
  END LOOP;

  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_league_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_league_code(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Code lookup and discovery
-- ---------------------------------------------------------------------------
-- Holding the code is the permission to preview, so this works for private
-- leagues and for anon. An unknown or malformed code returns no row.
CREATE OR REPLACE FUNCTION public.resolve_league_code(p_code text)
RETURNS TABLE(
  league_id uuid,
  code text,
  name text,
  description text,
  cover_image_url text,
  visibility public.league_visibility,
  effective_status public.league_status,
  start_date date,
  end_date date,
  registered_count integer,
  viewer_registration_status text,
  registration_open boolean,
  live_pin text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_code text := public.normalize_league_code(p_code);
BEGIN
  IF v_code !~ '^[2-9A-HJ-NP-Z]{8}$' THEN RETURN; END IF;

  RETURN QUERY
  SELECT
    l.id,
    lc.code,
    l.name,
    l.description,
    l.cover_image_url,
    l.visibility,
    public.league_effective_status(l.status, l.end_date),
    l.start_date,
    l.end_date,
    (SELECT count(*)::int FROM public.league_registrations r
      WHERE r.league_id = l.id AND r.status = 'active'),
    (SELECT r.status FROM public.league_registrations r
      WHERE r.league_id = l.id AND r.profile_id = v_uid),
    (l.archived_at IS NULL
      AND public.league_effective_status(l.status, l.end_date) IN ('registration_open', 'active')),
    public.league_live_pin(l.id)
  FROM public.league_codes lc
  JOIN public.leagues l ON l.id = lc.league_id
  WHERE lc.code = v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_league_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_league_code(text) TO anon, authenticated, service_role;

-- Public leagues past draft and not archived. Live and open seasons first.
CREATE OR REPLACE FUNCTION public.list_public_leagues()
RETURNS TABLE(
  id uuid,
  name text,
  description text,
  cover_image_url text,
  effective_status public.league_status,
  start_date date,
  end_date date,
  registered_count integer,
  matchdays_played integer,
  viewer_registration_status text,
  is_live boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  RETURN QUERY
  SELECT x.id, x.name, x.description, x.cover_image_url, x.eff, x.start_date, x.end_date,
         x.registered_count, x.matchdays_played, x.viewer_status, x.is_live
  FROM (
    SELECT
      l.id,
      l.name,
      l.description,
      l.cover_image_url,
      public.league_effective_status(l.status, l.end_date) AS eff,
      l.start_date,
      l.end_date,
      (SELECT count(*)::int FROM public.league_registrations r
        WHERE r.league_id = l.id AND r.status = 'active') AS registered_count,
      (SELECT count(*)::int FROM public.competitions c
        WHERE c.league_id = l.id AND c.status = 'completed') AS matchdays_played,
      (SELECT r.status FROM public.league_registrations r
        WHERE r.league_id = l.id AND r.profile_id = v_uid) AS viewer_status,
      (public.league_live_pin(l.id) IS NOT NULL) AS is_live,
      l.created_at
    FROM public.leagues l
    WHERE l.visibility = 'public'
      AND l.archived_at IS NULL
      AND l.status <> 'draft'
  ) x
  ORDER BY x.is_live DESC,
           CASE x.eff WHEN 'active' THEN 0 WHEN 'registration_open' THEN 1 ELSE 2 END,
           x.created_at DESC
  LIMIT 60;
END;
$$;

REVOKE ALL ON FUNCTION public.list_public_leagues() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_leagues() TO anon, authenticated, service_role;
