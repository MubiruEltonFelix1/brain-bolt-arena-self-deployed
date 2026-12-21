-- Individual leagues, part 3 of 4: one standings implementation, two views.
--
-- FROZEN-FUNCTION CHANGE (approved by the product owner, 2026-12-21):
-- docs/ARCHITECTURE_CONSTITUTION.md section 20 lists get_league_standings as
-- frozen. Its BODY changes here; its signature and its 10 output columns do
-- not, so mcp_league_standings (20260818090000), which runs
-- `SELECT * FROM get_league_standings(...)` against a copied column list, and
-- that migration's marker keep working untouched.
--
-- get_league_table(league, registered_only) is now the only place league
-- points are computed. It reads the canonical competition_results rows
-- (record_competition_results / claim_result are untouched):
--
--   registered_only = false  "All players": every profile-linked result in a
--                            completed league game, points by the session's
--                            final_rank (guests take positions but have no
--                            row, so they never appear).
--   registered_only = true   "Registered only" (OFFICIAL): only players with
--                            an active registration, each game re-ranked among
--                            them, so the best-placed registered player in a
--                            game earns first-place points.
--
-- Registration is retroactive by design: once a player registers, every league
-- result of theirs this season counts, including claimed guest results.
-- Removal or withdrawal drops them from the official table; re-registering
-- restores them. Point values are read live, so editing them recalculates.

CREATE OR REPLACE FUNCTION public.get_league_table(p_league_id uuid, p_registered_only boolean DEFAULT true)
RETURNS TABLE(
  standing_position integer,
  profile_id uuid,
  display_name text,
  avatar_id text,
  league_points integer,
  competitions_played integer,
  wins integer,
  podiums integer,
  total_score integer,
  avg_accuracy numeric,
  is_registered boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  p1 int; p2 int; p3 int; pp int;
BEGIN
  IF NOT public.can_view_league(p_league_id) THEN RAISE EXCEPTION 'Not authorized'; END IF;

  SELECT lg.points_first, lg.points_second, lg.points_third, lg.points_participation
    INTO p1, p2, p3, pp
    FROM public.leagues lg
   WHERE lg.id = p_league_id;

  RETURN QUERY
  WITH base AS (
    SELECT cr.profile_id AS pid,
           cr.session_id AS sid,
           cr.final_rank AS session_rank,
           cr.final_score AS score,
           cr.accuracy_percentage AS acc,
           (reg.profile_id IS NOT NULL) AS registered
      FROM public.competition_results cr
      JOIN public.competitions c ON c.session_id = cr.session_id
      LEFT JOIN public.league_registrations reg
             ON reg.league_id = p_league_id
            AND reg.profile_id = cr.profile_id
            AND reg.status = 'active'
     WHERE c.league_id = p_league_id
       AND c.status = 'completed'
       AND cr.session_id IS NOT NULL
  ), eligible AS (
    SELECT b.* FROM base b WHERE b.registered OR NOT p_registered_only
  ), ranked AS (
    SELECT e.pid,
           e.score,
           e.acc,
           e.registered,
           CASE WHEN p_registered_only
                THEN (rank() OVER (PARTITION BY e.sid ORDER BY e.session_rank))::int
                ELSE e.session_rank
           END AS rnk
      FROM eligible e
  ), agg AS (
    SELECT rk.pid,
           SUM(CASE rk.rnk WHEN 1 THEN p1 WHEN 2 THEN p2 WHEN 3 THEN p3 ELSE pp END)::int AS pts,
           COUNT(*)::int AS played,
           (COUNT(*) FILTER (WHERE rk.rnk = 1))::int AS n_wins,
           (COUNT(*) FILTER (WHERE rk.rnk <= 3))::int AS n_podiums,
           SUM(rk.score)::int AS score_sum,
           ROUND(AVG(rk.acc), 1) AS avg_acc,
           bool_or(rk.registered) AS registered
      FROM ranked rk
     GROUP BY rk.pid
  )
  -- Same tie-break chain as the original get_league_standings.
  SELECT (ROW_NUMBER() OVER (
            ORDER BY a.pts DESC, a.n_wins DESC, a.n_podiums DESC, a.score_sum DESC,
                     a.avg_acc DESC NULLS LAST, COALESCE(p.display_name, '') ASC
          ))::int,
         a.pid,
         COALESCE(p.display_name, 'Player'),
         p.avatar_id,
         a.pts,
         a.played,
         a.n_wins,
         a.n_podiums,
         a.score_sum,
         a.avg_acc,
         a.registered
    FROM agg a
    LEFT JOIN public.profiles p ON p.id = a.pid
   ORDER BY 1;
END;
$$;

REVOKE ALL ON FUNCTION public.get_league_table(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_league_table(uuid, boolean) TO anon, authenticated, service_role;

-- Signature and columns unchanged (see header). Now the official view.
CREATE OR REPLACE FUNCTION public.get_league_standings(p_league_id uuid)
RETURNS TABLE(
  standing_position integer,
  profile_id uuid,
  display_name text,
  avatar_id text,
  league_points integer,
  competitions_played integer,
  wins integer,
  podiums integer,
  total_score integer,
  avg_accuracy numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  SELECT t.standing_position, t.profile_id, t.display_name, t.avatar_id, t.league_points,
         t.competitions_played, t.wins, t.podiums, t.total_score, t.avg_accuracy
    FROM public.get_league_table(p_league_id, true) t
   ORDER BY t.standing_position;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_league_standings(uuid) TO anon, authenticated;

-- Columns unchanged (profile page contract). Now: the leagues the caller is
-- actively registered in, with the official position (NULL before their first
-- game) and the effective status, so a season that ran past its end date
-- reads as completed.
CREATE OR REPLACE FUNCTION public.get_my_leagues()
RETURNS TABLE(
  league_id uuid,
  name text,
  status public.league_status,
  archived_at timestamp with time zone,
  standing_position integer,
  league_points integer,
  competitions_played integer,
  last_played_at timestamp with time zone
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
  IF v_uid IS NULL THEN RETURN; END IF;

  RETURN QUERY
  SELECT l.id,
         l.name,
         public.league_effective_status(l.status, l.end_date),
         l.archived_at,
         t.standing_position,
         COALESCE(t.league_points, 0),
         COALESCE(t.competitions_played, 0),
         lp.last_played
    FROM public.league_registrations r
    JOIN public.leagues l ON l.id = r.league_id
    LEFT JOIN LATERAL (
      SELECT gt.standing_position, gt.league_points, gt.competitions_played
        FROM public.get_league_table(l.id, true) gt
       WHERE gt.profile_id = v_uid
    ) t ON true
    LEFT JOIN LATERAL (
      SELECT max(cr.completed_at) AS last_played
        FROM public.competition_results cr
        JOIN public.competitions c ON c.session_id = cr.session_id
       WHERE c.league_id = l.id
         AND c.status = 'completed'
         AND cr.profile_id = v_uid
    ) lp ON true
   WHERE r.profile_id = v_uid
     AND r.status = 'active'
   ORDER BY lp.last_played DESC NULLS LAST, r.registered_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_leagues() TO authenticated;

-- Post-application verification (read-only, safe to re-run):
--   SELECT pg_get_functiondef('public.get_league_standings(uuid)'::regprocedure)
--          LIKE '%get_league_table%';                                   -- true
--   SELECT to_regprocedure('public.mcp_league_standings(uuid,uuid)') IS NOT NULL; -- true
