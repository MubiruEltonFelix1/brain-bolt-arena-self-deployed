-- Confidence Level must accept the same answer payloads as the live game engine.
-- This overload keeps the previous choice-index RPC available to already-built
-- clients while new clients send an answer-shaped JSON payload.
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
  v_session_id uuid;
  v_old_score integer;
  v_old_confidence_streak integer;
  v_status text;
  v_current_idx integer;
  v_order jsonb;
  v_revealed boolean;
  v_game_mode text;
  v_quiz_default integer;
  v_question public.questions%ROWTYPE;
  v_question_type text;
  v_time_limit_ms integer;
  v_response_ms integer;
  v_selected_index integer := -1;
  v_options_count integer;
  v_numeric_value numeric;
  v_lat numeric;
  v_lng numeric;
  v_distance numeric;
  v_border_distance numeric;
  v_inside_region boolean := false;
  v_answer_order jsonb;
  v_order_length integer;
  v_order_item_text text;
  v_order_item integer;
  v_seen_order integer[] := ARRAY[]::integer[];
  v_correct_positions integer := 0;
  v_text_submission text;
  v_answer_value jsonb;
  v_is_correct boolean;
  v_points integer;
  v_new_confidence_streak integer;
  v_new_score integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.participant_secrets
     WHERE participant_id = p_participant_id
       AND secret_token = p_secret_token
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_confidence_level NOT IN ('safe', 'confident') THEN
    RAISE EXCEPTION 'Invalid confidence level';
  END IF;

  IF p_answer IS NULL OR jsonb_typeof(p_answer) <> 'object' THEN
    RAISE EXCEPTION 'Answer payload must be an object';
  END IF;

  SELECT p.session_id, p.score, p.confidence_streak
    INTO v_session_id, v_old_score, v_old_confidence_streak
    FROM public.participants p
   WHERE p.id = p_participant_id
   FOR UPDATE;

  IF v_session_id IS NULL THEN
    RAISE EXCEPTION 'Participant not found';
  END IF;

  SELECT s.status,
         s.current_question_index,
         s.question_order,
         s.current_question_revealed,
         s.game_mode,
         q.time_per_question
    INTO v_status,
         v_current_idx,
         v_order,
         v_revealed,
         v_game_mode,
         v_quiz_default
    FROM public.sessions s
    JOIN public.quizzes q ON q.id = s.quiz_id
   WHERE s.id = v_session_id;

  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'Session not active';
  END IF;
  IF v_revealed THEN
    RAISE EXCEPTION 'Round already closed';
  END IF;
  IF v_game_mode <> 'confidence_level' THEN
    RAISE EXCEPTION 'Session is not a Confidence Level session';
  END IF;
  IF v_order IS NULL OR v_current_idx < 0
     OR (v_order ->> v_current_idx)::uuid <> p_question_id THEN
    RAISE EXCEPTION 'Not the current question';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.answers a
     WHERE a.participant_id = p_participant_id
       AND a.question_id = p_question_id
  ) THEN
    RAISE EXCEPTION 'Already answered';
  END IF;

  SELECT q.*
    INTO v_question
    FROM public.questions q
    JOIN public.sessions s ON s.quiz_id = q.quiz_id
   WHERE s.id = v_session_id
     AND q.id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question is not part of this session';
  END IF;

  v_question_type := v_question.question_type;
  v_time_limit_ms := GREATEST(COALESCE(v_question.time_limit_sec, v_quiz_default, 30), 1) * 1000;
  v_response_ms := GREATEST(0, LEAST(COALESCE(p_response_ms, 0), v_time_limit_ms));

  CASE v_question_type
    WHEN 'mcq', 'true_false', 'image_mcq', 'image_reveal', 'audio' THEN
      IF COALESCE(p_answer ->> 'selected_index', '') !~ '^-?\d+$' THEN
        RAISE EXCEPTION 'Choice answer must include an option index';
      END IF;
      v_selected_index := (p_answer ->> 'selected_index')::integer;
      v_options_count := jsonb_array_length(COALESCE(v_question.options, '[]'::jsonb));
      IF v_selected_index < 0 OR v_selected_index >= v_options_count THEN
        RAISE EXCEPTION 'Choice index is outside the available options';
      END IF;

    WHEN 'number' THEN
      IF COALESCE(p_answer ->> 'value', '') !~ '^-?(?:\d+(?:\.\d+)?|\.\d+)$' THEN
        RAISE EXCEPTION 'Numeric answer must include a finite value';
      END IF;
      v_numeric_value := (p_answer ->> 'value')::numeric;
      IF (v_question.number_min IS NOT NULL AND v_numeric_value < v_question.number_min)
         OR (v_question.number_max IS NOT NULL AND v_numeric_value > v_question.number_max) THEN
        RAISE EXCEPTION 'Numeric answer is outside the allowed range';
      END IF;
      v_answer_value := p_answer || jsonb_build_object(
        'diff', ABS(v_numeric_value - v_question.correct_number)
      );

    WHEN 'map_pin' THEN
      IF COALESCE(p_answer ->> 'lat', '') !~ '^-?(?:\d+(?:\.\d+)?|\.\d+)$'
         OR COALESCE(p_answer ->> 'lng', '') !~ '^-?(?:\d+(?:\.\d+)?|\.\d+)$' THEN
        RAISE EXCEPTION 'Map answer must include latitude and longitude';
      END IF;
      v_lat := (p_answer ->> 'lat')::numeric;
      v_lng := (p_answer ->> 'lng')::numeric;
      IF v_lat < -90 OR v_lat > 90 OR v_lng < -180 OR v_lng > 180 THEN
        RAISE EXCEPTION 'Map answer is outside valid latitude or longitude bounds';
      END IF;
      v_distance := public.haversine_km(v_question.correct_lat, v_question.correct_lng, v_lat, v_lng);
      IF v_question.geo_region IS NOT NULL THEN
        v_inside_region := public.geo_point_in_region(v_lat, v_lng, v_question.geo_region);
        IF v_inside_region THEN
          v_border_distance := 0;
        ELSE
          v_border_distance := public.geo_region_border_km(v_lat, v_lng, v_question.geo_region);
        END IF;
        v_answer_value := p_answer || jsonb_build_object(
          'distance_km', v_border_distance,
          'inside_region', v_inside_region,
          'border_distance_km', v_border_distance
        );
      ELSE
        v_answer_value := p_answer || jsonb_build_object('distance_km', v_distance);
      END IF;

    WHEN 'type', 'feedback' THEN
      IF jsonb_typeof(p_answer -> 'text') <> 'string'
         OR btrim(COALESCE(p_answer ->> 'text', '')) = '' THEN
        RAISE EXCEPTION 'Text answer must not be empty';
      END IF;
      v_text_submission := p_answer ->> 'text';

    WHEN 'ordering' THEN
      v_answer_order := p_answer -> 'order';
      IF jsonb_typeof(v_answer_order) <> 'array' THEN
        RAISE EXCEPTION 'Ordering answer must include an order array';
      END IF;
      v_options_count := jsonb_array_length(COALESCE(v_question.options, '[]'::jsonb));
      v_order_length := jsonb_array_length(v_answer_order);
      IF v_options_count < 2 OR v_order_length <> v_options_count THEN
        RAISE EXCEPTION 'Ordering answer has the wrong number of items';
      END IF;
      FOR i IN 0..v_order_length - 1 LOOP
        v_order_item_text := v_answer_order ->> i;
        IF v_order_item_text IS NULL OR v_order_item_text !~ '^\d+$' THEN
          RAISE EXCEPTION 'Ordering answer contains an invalid item';
        END IF;
        v_order_item := v_order_item_text::integer;
        IF v_order_item < 0 OR v_order_item >= v_options_count
           OR v_order_item = ANY(v_seen_order) THEN
          RAISE EXCEPTION 'Ordering answer must be a permutation of the available items';
        END IF;
        v_seen_order := array_append(v_seen_order, v_order_item);
        IF v_order_item = i THEN
          v_correct_positions := v_correct_positions + 1;
        END IF;
      END LOOP;
      v_answer_value := p_answer || jsonb_build_object(
        'correct_positions', v_correct_positions,
        'total', v_options_count
      );

    ELSE
      RAISE EXCEPTION 'Unsupported question type: %', v_question_type;
  END CASE;

  IF v_question_type = 'feedback' THEN
    -- Feedback is intentionally unscored and must not change a confidence streak.
    v_is_correct := false;
    v_points := 0;
    v_new_confidence_streak := v_old_confidence_streak;
  ELSE
    SELECT e.is_correct
      INTO v_is_correct
      FROM public.evaluate_question_answer(p_question_id, p_answer, v_response_ms, 0) e;

    IF v_is_correct IS NULL THEN
      RAISE EXCEPTION 'Could not evaluate the answer';
    END IF;

    IF v_old_confidence_streak >= 8 THEN
      IF v_is_correct THEN
        v_points := CASE WHEN p_confidence_level = 'confident' THEN 250 ELSE 100 END;
        v_new_confidence_streak := v_old_confidence_streak + 1;
      ELSE
        v_points := CASE WHEN p_confidence_level = 'confident' THEN -250 ELSE 0 END;
        v_new_confidence_streak := 0;
      END IF;
    ELSIF v_old_confidence_streak >= 5 THEN
      IF v_is_correct THEN
        v_points := CASE WHEN p_confidence_level = 'confident' THEN 200 ELSE 80 END;
        v_new_confidence_streak := v_old_confidence_streak + 1;
      ELSE
        v_points := CASE WHEN p_confidence_level = 'confident' THEN -200 ELSE 0 END;
        v_new_confidence_streak := 0;
      END IF;
    ELSIF v_old_confidence_streak >= 3 THEN
      IF v_is_correct THEN
        v_points := CASE WHEN p_confidence_level = 'confident' THEN 150 ELSE 60 END;
        v_new_confidence_streak := v_old_confidence_streak + 1;
      ELSE
        v_points := CASE WHEN p_confidence_level = 'confident' THEN -150 ELSE 0 END;
        v_new_confidence_streak := 0;
      END IF;
    ELSE
      IF v_is_correct THEN
        v_points := CASE WHEN p_confidence_level = 'confident' THEN 100 ELSE 40 END;
        v_new_confidence_streak := v_old_confidence_streak + 1;
      ELSE
        v_points := CASE WHEN p_confidence_level = 'confident' THEN -100 ELSE 0 END;
        v_new_confidence_streak := 0;
      END IF;
    END IF;
  END IF;

  v_new_score := v_old_score + v_points;

  INSERT INTO public.answers (
    session_id,
    participant_id,
    question_id,
    selected_index,
    is_correct,
    response_ms,
    points,
    confidence_level,
    answer_value,
    text_submission
  )
  VALUES (
    v_session_id,
    p_participant_id,
    p_question_id,
    v_selected_index,
    v_is_correct,
    v_response_ms,
    v_points,
    CASE WHEN v_question_type = 'feedback' THEN NULL ELSE p_confidence_level END,
    v_answer_value,
    v_text_submission
  );

  UPDATE public.participants
     SET score = v_new_score,
         confidence_streak = v_new_confidence_streak
   WHERE id = p_participant_id;

  RETURN QUERY
  SELECT true,
         v_is_correct,
         v_points,
         v_new_score,
         v_new_confidence_streak,
         v_question.correct_index;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_answer_confidence(uuid, text, uuid, jsonb, text, integer)
  TO anon, authenticated;
