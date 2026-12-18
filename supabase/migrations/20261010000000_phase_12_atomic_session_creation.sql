-- =============================================================================
-- Phase 12 — Quiz Sections: atomic categorized session creation
-- -----------------------------------------------------------------------------
-- Adds a single server-side RPC, `public.create_categorized_session`, that the
-- dashboard calls instead of the previous multi-request client-side flow.
--
-- The entire operation runs inside one PL/pgSQL transaction (PL/pgSQL functions
-- are atomic by default):
--
--   1. Lock the quiz row (`SELECT ... FOR UPDATE`) so no concurrent edit can
--      change sections/questions between the read and the insert.
--   2. Verify the caller owns the quiz (principal-aware, via
--      `public.principal_for_user(auth.uid())`).
--   3. Read `question_flow`, sections and playable questions inside the same
--      transaction.
--   4. Run the categorized validation rules (no scored question without a
--      section).
--   5. Build the immutable `section_snapshot` and the flat `question_order`
--      from the same consistent data.
--   6. Allocate a unique 6-digit join code.
--   7. Insert the session with `presentation_mode = 'categorized'`.
--   8. Return the session id and code.
--
-- No partial session can be created if validation or insertion fails.
-- Unauthorized callers are rejected before any data is read or written.
-- Flat-session creation is untouched (kept as the existing client-side path).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.create_categorized_session(
  p_quiz_id uuid,
  p_team_mode boolean DEFAULT false,
  p_league_id uuid DEFAULT NULL,
  p_branding_profile_id uuid DEFAULT NULL
)
RETURNS TABLE(session_id uuid, code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_quiz_owner uuid;
  v_flow text;
  v_code text;
  v_order jsonb;
  v_snapshot jsonb;
  v_session_id uuid;
  v_count int;
  v_attempt int := 0;
BEGIN
  -- 1. Lock the quiz row and read its owner + flow mode.
  SELECT owner_principal_id, question_flow
    INTO v_quiz_owner, v_flow
    FROM public.quizzes
    WHERE id = p_quiz_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found';
  END IF;

  -- 2. Authorization: only the quiz owner may start a session for it.
  --    principal_for_user(auth.uid()) resolves the caller's principal id.
  IF v_quiz_owner IS DISTINCT FROM public.principal_for_user(auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized to start this quiz';
  END IF;

  -- 3. This RPC is for categorized quizzes only.
  IF v_flow IS DISTINCT FROM 'categorized' THEN
    RAISE EXCEPTION 'Quiz is not in categorized mode';
  END IF;

  -- 4. At least one playable question must exist.
  SELECT count(*) INTO v_count
    FROM public.questions
   WHERE quiz_id = p_quiz_id AND is_playable;
  IF v_count = 0 THEN
    RAISE EXCEPTION 'Quiz has no playable questions';
  END IF;

  -- 5. Validation: no playable scored question may lack a section.
  --    (Feedback slides may be ungrouped; they play after the last section.)
  SELECT count(*) INTO v_count
    FROM public.questions
   WHERE quiz_id = p_quiz_id
     AND is_playable
     AND question_type <> 'feedback'
     AND section_id IS NULL;
  IF v_count > 0 THEN
    RAISE EXCEPTION 'Categorized quiz has playable questions not assigned to any section';
  END IF;

  -- 6. Build the immutable section snapshot: section ids, titles, positions
  --    and question ids. Sections are ordered canonically
  --    (position, created_at, id); questions within a section by
  --    (position, id). This matches the TypeScript buildSessionSnapshot()
  --    in src/lib/quiz/sections.ts.
  SELECT jsonb_build_object(
    'presentation_mode', 'categorized',
    'sections', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'title', s.title,
          'position', s.position,
          'question_ids', coalesce(sq.q_ids, '[]'::jsonb)
        )
        ORDER BY s.position, s.created_at, s.id
      )
      FROM public.quiz_sections s
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(q.id ORDER BY q.position, q.id) AS q_ids
        FROM public.questions q
        WHERE q.section_id = s.id AND q.is_playable
      ) sq ON true
      WHERE s.quiz_id = p_quiz_id
    ), '[]'::jsonb)
  ) INTO v_snapshot;

  -- 7. Build the flat question_order array in canonical section presentation
  --    order. Ungrouped questions (feedback without a section) sort after all
  --    sections.
  SELECT jsonb_agg(q.id ORDER BY
    COALESCE(s.position, 999999), s.created_at, s.id, q.position, q.id
  ) INTO v_order
  FROM public.questions q
  LEFT JOIN public.quiz_sections s ON q.section_id = s.id
  WHERE q.quiz_id = p_quiz_id AND q.is_playable;

  -- 8. Allocate a unique 6-digit join code.
  LOOP
    v_attempt := v_attempt + 1;
    v_code := lpad((100000 + floor(random() * 900000))::int::text, 6, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.sessions s WHERE s.code = v_code);
    IF v_attempt > 20 THEN
      RAISE EXCEPTION 'Could not allocate a join code';
    END IF;
  END LOOP;

  -- 9. Insert the session. host_id is the authenticated caller (auth.uid()),
  --    which equals the client's user.id — server-side so it cannot be spoofed.
  INSERT INTO public.sessions(
    quiz_id, host_id, code, status, team_mode, league_id,
    branding_profile_id, question_order, presentation_mode, section_snapshot
  )
  VALUES (
    p_quiz_id, auth.uid(), v_code, 'lobby', p_team_mode, p_league_id,
    p_branding_profile_id, v_order, 'categorized', v_snapshot
  )
  RETURNING id INTO v_session_id;

  -- 10. Return the created session id and join code.
  RETURN QUERY SELECT v_session_id, v_code;
END; $function$;

-- Authorization: only authenticated users may call; service_role retains all.
REVOKE ALL ON FUNCTION public.create_categorized_session(uuid, boolean, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_categorized_session(uuid, boolean, uuid, uuid)
  TO authenticated;

-- Post-application verification (read-only, safe to re-run):
--   The function exists and accepts the expected arguments:
--     SELECT to_regprocedure('public.create_categorized_session(uuid,boolean,uuid,uuid)') IS NOT NULL;
--   The function is SECURITY DEFINER (execute restricted):
--     SELECT prosecdef FROM pg_proc WHERE proname = 'create_categorized_session';
