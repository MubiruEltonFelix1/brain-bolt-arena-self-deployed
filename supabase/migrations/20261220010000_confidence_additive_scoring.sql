-- Confidence Level keeps the standard game-engine score and applies a fixed
-- confidence adjustment on top:
--   Play Safe:  +0 regardless of correctness
--   Confident: +40 correct / -40 wrong
--
-- The previous JSON overload already owns authentication, payload validation,
-- answer persistence, and confidence-streak updates. Rename it to an internal
-- implementation, then reconcile its replacement score to the additive score
-- atomically in the public wrapper.
ALTER FUNCTION public.submit_answer_confidence(uuid, text, uuid, jsonb, text, integer)
  RENAME TO submit_answer_confidence_replacement_v1;

REVOKE ALL ON FUNCTION public.submit_answer_confidence_replacement_v1(uuid, text, uuid, jsonb, text, integer)
  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_answer_confidence_replacement_v1(uuid, text, uuid, jsonb, text, integer)
  FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_answer_confidence(
  p_participant_id uuid,
  p_secret_token text,
  p_question_id uuid,
  p_answer jsonb,
  p_confidence_level text,
  p_response_ms integer
)
RETURNS TABLE (
  accepted boolean,
  is_correct boolean,
  points integer,
  new_score integer,
  new_confidence_streak integer,
  correct_index integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_previous record;
  v_base_points integer;
  v_adjustment integer;
  v_final_points integer;
  v_new_score integer;
BEGIN
  SELECT *
    INTO v_previous
    FROM public.submit_answer_confidence_replacement_v1(
      p_participant_id,
      p_secret_token,
      p_question_id,
      p_answer,
      p_confidence_level,
      p_response_ms
    );

  SELECT e.points
    INTO v_base_points
    FROM public.evaluate_question_answer(
      p_question_id,
      p_answer,
      p_response_ms,
      0
    ) e;

  IF v_base_points IS NULL THEN
    RAISE EXCEPTION 'Could not calculate the standard question score';
  END IF;

  v_adjustment := CASE
    WHEN p_confidence_level = 'confident' AND v_previous.is_correct THEN 40
    WHEN p_confidence_level = 'confident' THEN -40
    ELSE 0
  END;
  v_final_points := v_base_points + v_adjustment;

  UPDATE public.answers a
     SET points = v_final_points,
         answer_value = COALESCE(a.answer_value, '{}'::jsonb) || jsonb_build_object(
           'base_points', v_base_points,
           'confidence_adjustment', v_adjustment
         )
   WHERE a.participant_id = p_participant_id
     AND a.question_id = p_question_id;

  UPDATE public.participants p
     SET score = p.score + (v_final_points - v_previous.points)
   WHERE p.id = p_participant_id
   RETURNING p.score INTO v_new_score;

  RETURN QUERY
  SELECT v_previous.accepted,
         v_previous.is_correct,
         v_final_points,
         v_new_score,
         v_previous.new_confidence_streak,
         v_previous.correct_index;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_answer_confidence(uuid, text, uuid, jsonb, text, integer)
  TO anon, authenticated;

-- Keep the original choice-index overload behavior aligned for older clients.
CREATE OR REPLACE FUNCTION public.submit_answer_confidence(
  p_participant_id uuid,
  p_secret_token text,
  p_question_id uuid,
  p_selected_index integer,
  p_confidence_level text,
  p_response_ms integer
)
RETURNS TABLE (
  accepted boolean,
  is_correct boolean,
  points integer,
  new_score integer,
  new_confidence_streak integer,
  correct_index integer
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT *
    FROM public.submit_answer_confidence(
      p_participant_id,
      p_secret_token,
      p_question_id,
      jsonb_build_object('selected_index', p_selected_index),
      p_confidence_level,
      p_response_ms
    );
$$;

GRANT EXECUTE ON FUNCTION public.submit_answer_confidence(uuid, text, uuid, integer, text, integer)
  TO anon, authenticated;
