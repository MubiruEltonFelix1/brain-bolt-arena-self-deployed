-- Arena play tracking: every solo run counts, guests included.
--
-- Before: only signed-in runs were stored (competition_results with
-- session_id NULL), guest runs vanished unless claimed, play_count only grew
-- when a host started a live game, and no admin screen read Arena stats.
--
-- arena_plays is a log of one row per finished Arena run, filled by triggers
-- so the frozen scoring functions (submit_arena_run, score_arena_run,
-- create_arena_claim, claim_result) are untouched:
--   * guest run    -> create_arena_claim inserts result_claims(kind 'arena')
--                     -> one arena_plays row with claim_id, no profile;
--   * signed-in run -> submit_arena_run inserts competition_results
--                     (session_id NULL) -> one row with result_id;
--   * guest claims later -> claim_result inserts competition_results with the
--                     claim's id -> the existing row gains the profile, no
--                     second count.
-- Each new play adds 1 to quizzes.play_count. Guests stay anonymous.

CREATE TABLE IF NOT EXISTS public.arena_plays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  result_id uuid UNIQUE,
  claim_id uuid UNIQUE,
  score integer NOT NULL DEFAULT 0,
  accuracy numeric,
  played_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS arena_plays_quiz_time_idx ON public.arena_plays (quiz_id, played_at DESC);
CREATE INDEX IF NOT EXISTS arena_plays_time_idx ON public.arena_plays (played_at DESC);

ALTER TABLE public.arena_plays ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arena_plays FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.arena_plays TO service_role;

-- Guest run: one play per arena claim ticket.
CREATE OR REPLACE FUNCTION public.tg_arena_play_from_claim()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.kind = 'arena' AND NEW.quiz_id IS NOT NULL THEN
    INSERT INTO public.arena_plays (quiz_id, claim_id, score, accuracy, played_at)
    VALUES (NEW.quiz_id, NEW.id, COALESCE(NEW.score, 0), NEW.accuracy, NEW.created_at)
    ON CONFLICT (claim_id) DO NOTHING;
    IF FOUND THEN
      UPDATE public.quizzes SET play_count = COALESCE(play_count, 0) + 1 WHERE id = NEW.quiz_id;
    END IF;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS result_claims_arena_play ON public.result_claims;
CREATE TRIGGER result_claims_arena_play
AFTER INSERT ON public.result_claims
FOR EACH ROW EXECUTE FUNCTION public.tg_arena_play_from_claim();

-- Signed-in run, or a guest run being claimed (same id as its claim).
CREATE OR REPLACE FUNCTION public.tg_arena_play_from_result()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.session_id IS NOT NULL THEN RETURN NEW; END IF;

  UPDATE public.arena_plays
     SET profile_id = NEW.profile_id, result_id = NEW.id
   WHERE claim_id = NEW.id AND result_id IS NULL;
  IF FOUND THEN RETURN NEW; END IF;

  INSERT INTO public.arena_plays (quiz_id, profile_id, result_id, score, accuracy, played_at)
  VALUES (NEW.quiz_id, NEW.profile_id, NEW.id, COALESCE(NEW.final_score, 0), NEW.accuracy_percentage,
          COALESCE(NEW.completed_at, now()))
  ON CONFLICT (result_id) DO NOTHING;
  IF FOUND THEN
    UPDATE public.quizzes SET play_count = COALESCE(play_count, 0) + 1 WHERE id = NEW.quiz_id;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS competition_results_arena_play ON public.competition_results;
CREATE TRIGGER competition_results_arena_play
AFTER INSERT ON public.competition_results
FOR EACH ROW EXECUTE FUNCTION public.tg_arena_play_from_result();

REVOKE ALL ON FUNCTION public.tg_arena_play_from_claim() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tg_arena_play_from_result() FROM PUBLIC, anon, authenticated;

-- Backfill past runs once, and add them to play_count.
DO $$
DECLARE v_new int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.arena_plays) THEN RETURN; END IF;

  INSERT INTO public.arena_plays (quiz_id, profile_id, result_id, claim_id, score, accuracy, played_at)
  SELECT cr.quiz_id, cr.profile_id, cr.id,
         (SELECT rc.id FROM public.result_claims rc WHERE rc.id = cr.id),
         COALESCE(cr.final_score, 0), cr.accuracy_percentage, cr.completed_at
    FROM public.competition_results cr
   WHERE cr.session_id IS NULL
     AND EXISTS (SELECT 1 FROM public.quizzes q WHERE q.id = cr.quiz_id);

  INSERT INTO public.arena_plays (quiz_id, claim_id, score, accuracy, played_at)
  SELECT rc.quiz_id, rc.id, COALESCE(rc.score, 0), rc.accuracy, rc.created_at
    FROM public.result_claims rc
   WHERE rc.kind = 'arena' AND rc.quiz_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.quizzes q WHERE q.id = rc.quiz_id)
     AND NOT EXISTS (SELECT 1 FROM public.arena_plays ap WHERE ap.claim_id = rc.id);

  UPDATE public.quizzes q
     SET play_count = COALESCE(q.play_count, 0) + x.n
    FROM (SELECT quiz_id, count(*)::int AS n FROM public.arena_plays GROUP BY quiz_id) x
   WHERE x.quiz_id = q.id;
END $$;

-- Trending and average accuracy on Arena cards now read real Arena plays.
-- Same signature and columns as before.
CREATE OR REPLACE FUNCTION public.get_arena_quizzes()
RETURNS TABLE(
  id uuid, title text, description text, difficulty text,
  estimated_duration_minutes integer, play_count integer, time_per_question integer,
  arena_featured_rank integer, last_updated timestamptz, question_count integer,
  avg_accuracy numeric, creator_name text,
  arena_category text, tags text, trend_score integer, is_featured boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT
    q.id, q.title, q.description, q.difficulty,
    q.estimated_duration_minutes, q.play_count, q.time_per_question,
    q.arena_featured_rank,
    GREATEST(q.created_at, COALESCE((SELECT MAX(qq.created_at) FROM public.questions qq WHERE qq.quiz_id = q.id), q.created_at)) AS last_updated,
    (SELECT count(*)::int FROM public.questions qq WHERE qq.quiz_id = q.id AND qq.is_playable) AS question_count,
    (SELECT ROUND(AVG(ap.accuracy), 1) FROM public.arena_plays ap WHERE ap.quiz_id = q.id) AS avg_accuracy,
    (SELECT p.display_name FROM public.profiles p WHERE p.id = q.owner_principal_id) AS creator_name,
    q.arena_category, q.tags,
    (SELECT count(*)::int FROM public.arena_plays ap
       WHERE ap.quiz_id = q.id AND ap.played_at > now() - interval '14 days') AS trend_score,
    (q.arena_featured_rank IS NOT NULL) AS is_featured
  FROM public.quizzes q
  WHERE q.arena_publication_status = 'published'
    AND q.arena_admin_status       = 'visible'
    AND q.archived_at IS NULL
  ORDER BY
    (q.arena_featured_rank IS NULL),
    q.arena_featured_rank ASC NULLS LAST,
    q.play_count DESC;
$$;
GRANT EXECUTE ON FUNCTION public.get_arena_quizzes() TO anon, authenticated;

-- Admin: everything the Arena Stats page shows, for the last p_days days.
CREATE OR REPLACE FUNCTION public.admin_arena_stats(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_since timestamptz := now() - make_interval(days => GREATEST(1, LEAST(COALESCE(p_days, 30), 365)));
  v_totals jsonb; v_daily jsonb; v_quizzes jsonb; v_hard jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'not_authorized'; END IF;

  SELECT jsonb_build_object(
           'runs', count(*),
           'guest_runs', count(*) FILTER (WHERE profile_id IS NULL),
           'signed_in_runs', count(*) FILTER (WHERE profile_id IS NOT NULL),
           'signed_in_players', count(DISTINCT profile_id),
           'quizzes_played', count(DISTINCT quiz_id),
           'avg_score', ROUND(AVG(score), 0),
           'avg_accuracy', ROUND(AVG(accuracy), 1))
    INTO v_totals
    FROM public.arena_plays WHERE played_at >= v_since;

  SELECT COALESCE(jsonb_agg(d ORDER BY d.day), '[]'::jsonb) INTO v_daily
    FROM (SELECT played_at::date AS day, count(*)::int AS runs,
                 count(*) FILTER (WHERE profile_id IS NULL)::int AS guest_runs
            FROM public.arena_plays WHERE played_at >= v_since
           GROUP BY 1) d;

  SELECT COALESCE(jsonb_agg(t ORDER BY t.runs DESC), '[]'::jsonb) INTO v_quizzes
    FROM (SELECT q.id, q.title, q.arena_category AS category, count(*)::int AS runs,
                 count(*) FILTER (WHERE ap.profile_id IS NULL)::int AS guest_runs,
                 ROUND(AVG(ap.score), 0) AS avg_score, ROUND(AVG(ap.accuracy), 1) AS avg_accuracy,
                 MAX(ap.played_at) AS last_played
            FROM public.arena_plays ap JOIN public.quizzes q ON q.id = ap.quiz_id
           WHERE ap.played_at >= v_since
           GROUP BY q.id, q.title, q.arena_category
           ORDER BY count(*) DESC
           LIMIT 50) t;

  -- Per-question answers are only stored for signed-in runs.
  SELECT COALESCE(jsonb_agg(h ORDER BY h.correct_rate ASC, h.attempts DESC), '[]'::jsonb) INTO v_hard
    FROM (SELECT ara.question_id, qz.title AS quiz_title, qn.text,
                 count(*)::int AS attempts,
                 ROUND(100.0 * count(*) FILTER (WHERE ara.is_correct) / count(*), 1) AS correct_rate
            FROM public.arena_run_answers ara
            JOIN public.questions qn ON qn.id = ara.question_id
            JOIN public.quizzes qz ON qz.id = ara.quiz_id
           WHERE ara.created_at >= v_since
           GROUP BY ara.question_id, qz.title, qn.text
          HAVING count(*) >= 3
           ORDER BY 5 ASC, 4 DESC
           LIMIT 15) h;

  RETURN jsonb_build_object('days', p_days, 'totals', v_totals, 'daily', v_daily,
                            'quizzes', v_quizzes, 'hard_questions', v_hard);
END; $$;

REVOKE ALL ON FUNCTION public.admin_arena_stats(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_arena_stats(integer) TO authenticated;
