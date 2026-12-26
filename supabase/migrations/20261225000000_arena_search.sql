CREATE OR REPLACE FUNCTION public.search_arena_quizzes(
  p_query text,
  p_filters jsonb,
  p_limit int,
  p_offset int
)
RETURNS TABLE(
  id uuid, title text, description text, difficulty text,
  estimated_duration_minutes integer, play_count integer, time_per_question integer,
  arena_featured_rank integer, last_updated timestamptz, question_count integer,
  avg_accuracy numeric, creator_name text,
  arena_category text, tags text, trend_score integer, is_featured boolean,
  total_count bigint
)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO 'public'
AS $$
DECLARE
  v_limit int := LEAST(GREATEST(COALESCE(p_limit, 24), 1), 60);
  v_offset int := GREATEST(COALESCE(p_offset, 0), 0);
  v_difficulty text := NULLIF(p_filters ->> 'difficulty', '');
  v_duration_max int := NULLIF(p_filters ->> 'duration_max', '')::int;
  v_category text := NULLIF(p_filters ->> 'category', '');
  v_sort text := COALESCE(NULLIF(p_filters ->> 'sort', ''), 'featured');
BEGIN
  -- Use the same publication and visibility rules as Discover.
  RETURN QUERY
  SELECT g.*, count(*) OVER () AS total_count
  FROM public.get_arena_quizzes() g
  WHERE g.question_count > 0
    AND (v_difficulty IS NULL OR lower(g.difficulty) = lower(v_difficulty))
    AND (v_category IS NULL OR lower(trim(g.arena_category)) = lower(trim(v_category)))
    AND (v_duration_max IS NULL OR coalesce(g.estimated_duration_minutes,
      greatest(1,round(g.question_count * g.time_per_question / 60.0))) <= v_duration_max)
    AND strpos(lower(concat_ws(' ',g.title,g.description,g.arena_category,g.tags)),
      lower(trim(coalesce(p_query,'')))) > 0
  ORDER BY
    CASE WHEN v_sort='newest' THEN g.last_updated END DESC NULLS LAST,
    CASE WHEN v_sort='trending' THEN g.trend_score END DESC NULLS LAST,
    CASE WHEN v_sort='featured' THEN g.arena_featured_rank END ASC NULLS LAST,
    g.play_count DESC NULLS LAST, g.id
  LIMIT v_limit OFFSET v_offset;
END;
$$;
