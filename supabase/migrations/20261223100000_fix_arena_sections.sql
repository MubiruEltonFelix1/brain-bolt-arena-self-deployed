-- Fix the Arena sections that failed with 42702 "column reference is
-- ambiguous" (featured: is_featured, new: id, hard_mode: difficulty).
--
-- The function's RETURNS TABLE columns are also PL/pgSQL variables, so bare
-- column names in its queries were ambiguous. Every query now reads through
-- the alias g. 'new' also had a correlated subquery `q.id = id` that compared
-- q.id with itself; it now joins on g.id. Same signature, same columns.

CREATE OR REPLACE FUNCTION public.get_arena_quizzes_by_section(
  p_section text,
  p_profile_id uuid DEFAULT NULL
)
RETURNS TABLE(
  id uuid, title text, description text, difficulty text,
  estimated_duration_minutes integer, play_count integer, time_per_question integer,
  arena_featured_rank integer, last_updated timestamptz, question_count integer,
  avg_accuracy numeric, creator_name text,
  arena_category text, tags text, trend_score integer, is_featured boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF p_section = 'featured' THEN
    RETURN QUERY
      SELECT g.* FROM public.get_arena_quizzes() g
       WHERE g.is_featured = true
       ORDER BY g.arena_featured_rank ASC NULLS LAST
       LIMIT 12;
  ELSIF p_section = 'trending' THEN
    RETURN QUERY
      SELECT g.* FROM public.get_arena_quizzes() g
       ORDER BY g.trend_score DESC NULLS LAST, g.play_count DESC
       LIMIT 12;
  ELSIF p_section = 'new' THEN
    RETURN QUERY
      SELECT g.* FROM public.get_arena_quizzes() g
        JOIN public.quizzes qz ON qz.id = g.id
       ORDER BY qz.arena_published_at DESC NULLS LAST, qz.created_at DESC
       LIMIT 12;
  ELSIF p_section = 'quick_bolts' THEN
    RETURN QUERY
      SELECT g.* FROM public.get_arena_quizzes() g
       WHERE COALESCE(g.estimated_duration_minutes,
                      GREATEST(1, ROUND((g.question_count * g.time_per_question) / 60.0))) <= 8
       ORDER BY COALESCE(g.estimated_duration_minutes,
                         GREATEST(1, ROUND((g.question_count * g.time_per_question) / 60.0))) ASC
       LIMIT 12;
  ELSIF p_section = 'hard_mode' THEN
    RETURN QUERY
      SELECT g.* FROM public.get_arena_quizzes() g
       WHERE g.difficulty = 'hard'
       ORDER BY g.play_count DESC
       LIMIT 12;
  ELSIF p_section = 'continue_exploring' THEN
    IF p_profile_id IS NULL THEN RETURN; END IF;
    RETURN QUERY
      SELECT g.* FROM public.get_arena_quizzes() g
       WHERE NOT EXISTS (
         SELECT 1 FROM public.competition_results cr
          WHERE cr.profile_id = p_profile_id AND cr.quiz_id = g.id
       )
       ORDER BY g.play_count DESC
       LIMIT 6;
  ELSIF p_section = 'your_best' THEN
    IF p_profile_id IS NULL THEN RETURN; END IF;
    RETURN QUERY
      SELECT g.*
        FROM (SELECT cr.quiz_id, MAX(cr.final_score) AS best
                FROM public.competition_results cr
               WHERE cr.profile_id = p_profile_id AND cr.session_id IS NULL
               GROUP BY cr.quiz_id) bests
        JOIN public.get_arena_quizzes() g ON g.id = bests.quiz_id
       ORDER BY bests.best DESC
       LIMIT 6;
  END IF;
END; $$;

GRANT EXECUTE ON FUNCTION public.get_arena_quizzes_by_section(text, uuid) TO anon, authenticated;
