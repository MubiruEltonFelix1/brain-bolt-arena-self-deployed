-- =============================================================================
-- Phase 9B Reconciliation — Remove legacy is_arena / featured_rank
-- =============================================================================
-- Eliminates the duplicate source of truth between the legacy `quizzes.is_arena`
-- boolean and the Phase 9B publication model
--   (arena_publication_status, arena_admin_status, archived_at).
--
-- Repair order within this file:
--   1. Public read policy: replace is_arena predicate with the effective 9B formula
--   2. get_arena_publication_state: stop reading the dropped/legacy is_arena column
--   3. admin_top_quizzes: DROP + CREATE (return type changes — cannot use
--      CREATE OR REPLACE) to remove is_arena from the result shape
--   4. Drop quizzes_is_arena_idx (no longer needed)
--   5. Drop quizzes.is_arena column (all readers/writers migrated)
--
-- Historical migrations are NOT modified. This is a forward-only repair.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Public read policy — replace legacy is_arena predicate with 9B formula
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Arena quizzes are publicly readable" ON public.quizzes;
CREATE POLICY "Arena quizzes are publicly readable"
  ON public.quizzes
  FOR SELECT
  TO anon, authenticated
  USING (
    arena_publication_status = 'published'
    AND arena_admin_status   = 'visible'
    AND archived_at IS NULL
  );

-- ---------------------------------------------------------------------------
-- 2. get_arena_publication_state — remove q.is_arena from the SELECT list
--    (column still exists at this point; removing the reference breaks the
--    dependency before the column is dropped in step 5)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_arena_publication_state(p_quiz_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_quiz record;
  v_playable int;
  v_supported text[];
  v_errors jsonb := '[]'::jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_is_eligible boolean := true;
BEGIN
  SELECT q.id, q.title, q.description, q.arena_publication_status, q.arena_admin_status,
         q.archived_at, q.arena_category, q.tags
    INTO v_quiz
    FROM public.quizzes q
   WHERE q.id = p_quiz_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'quiz_not_found');
  END IF;

  SELECT count(*)::int INTO v_playable
    FROM public.questions
   WHERE quiz_id = p_quiz_id AND is_playable AND question_type <> 'feedback';

  SELECT array_agg(DISTINCT question_type ORDER BY question_type)
    INTO v_supported
    FROM public.questions
   WHERE quiz_id = p_quiz_id AND is_playable AND question_type <> 'feedback';

  IF v_quiz.title IS NULL OR trim(v_quiz.title) = '' THEN
    v_errors := v_errors || jsonb_build_object('field','title','message','Title is required');
    v_is_eligible := false;
  END IF;
  IF v_quiz.description IS NULL OR trim(v_quiz.description) = '' THEN
    v_errors := v_errors || jsonb_build_object('field','description','message','Description is required');
    v_is_eligible := false;
  END IF;
  IF v_quiz.arena_category IS NULL OR trim(v_quiz.arena_category) = '' THEN
    v_errors := v_errors || jsonb_build_object('field','arena_category','message','Category is required');
    v_is_eligible := false;
  END IF;
  IF v_playable < 3 THEN
    v_errors := v_errors || jsonb_build_object(
      'field','playable_questions',
      'message','At least 3 playable questions are required for a meaningful Arena run');
    v_is_eligible := false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.questions
     WHERE quiz_id = p_quiz_id AND is_playable
       AND question_type = 'type'
       AND (accepted_answers IS NULL OR array_length(accepted_answers, 1) IS NULL OR array_length(accepted_answers, 1) = 0)
  ) THEN
    v_errors := v_errors || jsonb_build_object(
      'field','type_questions',
      'message','One or more text-answer questions have no accepted answers');
    v_is_eligible := false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.questions
     WHERE quiz_id = p_quiz_id AND is_playable
       AND question_type = 'map_pin'
       AND geo_region IS NULL
       AND (correct_lat IS NULL OR correct_lng IS NULL)
  ) THEN
    v_errors := v_errors || jsonb_build_object(
      'field','map_pin_questions',
      'message','Map-pin questions need either a region or coordinates');
    v_is_eligible := false;
  END IF;

  IF v_quiz.tags IS NULL OR trim(v_quiz.tags) = '' THEN
    v_warnings := v_warnings || jsonb_build_object('field','tags','message','Add tags to make the quiz easier to discover');
  END IF;

  RETURN jsonb_build_object(
    'current_status', v_quiz.arena_publication_status,
    'current_admin_status', v_quiz.arena_admin_status,
    'archived', v_quiz.archived_at IS NOT NULL,
    'is_eligible', v_is_eligible AND v_quiz.archived_at IS NULL,
    'errors', v_errors,
    'warnings', v_warnings,
    'playable_question_count', v_playable,
    'supported_types', COALESCE(v_supported, ARRAY[]::text[]),
    'arena_category', v_quiz.arena_category,
    'tags', v_quiz.tags
  );
END; $$;

-- ---------------------------------------------------------------------------
-- 3. admin_top_quizzes — DROP + CREATE to remove is_arena from return type.
--    Replaced with arena_publication_status so callers can still determine
--    whether a quiz is publicly playable under the 9B model.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_top_quizzes(integer);
CREATE FUNCTION public.admin_top_quizzes(p_limit integer DEFAULT 5)
RETURNS TABLE (
  id uuid,
  title text,
  plays bigint,
  arena_publication_status text,
  arena_admin_status text,
  avg_score numeric,
  avg_accuracy numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO public
AS $$
  SELECT
    q.id,
    q.title,
    COALESCE(q.play_count, 0)::bigint,
    q.arena_publication_status,
    q.arena_admin_status,
    (SELECT ROUND(avg(r.final_score), 0) FROM public.competition_results r WHERE r.quiz_id = q.id),
    (SELECT ROUND(avg(r.accuracy_percentage), 1) FROM public.competition_results r WHERE r.quiz_id = q.id)
  FROM public.quizzes q
  WHERE q.archived_at IS NULL AND public.is_admin()
  ORDER BY COALESCE(q.play_count, 0) DESC, q.created_at DESC
  LIMIT p_limit;
$$;

REVOKE ALL ON FUNCTION public.admin_top_quizzes(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_top_quizzes(integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Drop the legacy partial index on is_arena
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS public.quizzes_is_arena_idx;

-- ---------------------------------------------------------------------------
-- 5. Drop the legacy is_arena column.
--    Safe at this point because:
--      * public read policy no longer references it
--      * score_arena_run already uses the 9B formula (verified live)
--      * submit_arena_run already uses the 9B formula (verified live)
--      * get_arena_publication_state no longer reads it (step 2 above)
--      * admin_top_quizzes no longer returns it (step 3 above)
--      * admin_platform_stats already uses the 9B formula (fixed in 20261005000000)
--      * All application code updated to use arena_publication_status
--    featured_rank was already dropped by an earlier partial application of 9B.
-- ---------------------------------------------------------------------------
ALTER TABLE public.quizzes DROP COLUMN IF EXISTS is_arena;
