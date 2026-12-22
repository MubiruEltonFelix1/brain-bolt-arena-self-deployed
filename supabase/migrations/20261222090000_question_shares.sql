-- Host collaboration: send ticked questions to another host by username.
--
-- Model: an inbox of snapshots. Sending stores a copy of the chosen question
-- rows (as they are at send time); accepting inserts NEW rows into a quiz the
-- recipient owns. Nothing is shared live, so the one-owner-per-quiz rule
-- (owner_principal_id) and the frozen game engine are untouched.
--
-- Rules:
--   * hosts only: the sender must own the quiz and be able to host; the
--     recipient must be able to host (can(..., 'quiz.create', NULL::uuid));
--   * recipients are found by username only, never by email;
--   * 1-200 questions per share, a 280-character note, 20 shares per sender
--     per 24 hours;
--   * the table is reachable only through these SECURITY DEFINER functions.
-- Media (image_url, audio_url) is copied as a link: the file stays owned by
-- the sender, and quiz-images storage only lets its owner delete it.

CREATE TABLE IF NOT EXISTS public.question_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_quiz_title text NOT NULL,
  source_time_per_question integer NOT NULL DEFAULT 20,
  note text CHECK (note IS NULL OR char_length(note) <= 280),
  questions jsonb NOT NULL CHECK (jsonb_typeof(questions) = 'array'),
  question_count integer NOT NULL CHECK (question_count BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  accepted_quiz_id uuid REFERENCES public.quizzes(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT question_shares_not_self CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS question_shares_inbox_idx
  ON public.question_shares (recipient_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS question_shares_sender_idx
  ON public.question_shares (sender_id, created_at DESC);

ALTER TABLE public.question_shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.question_shares FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.question_shares TO service_role;

-- "@Alice " -> "alice". Usernames are unique case-insensitively.
CREATE OR REPLACE FUNCTION public.normalize_username(p_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT lower(regexp_replace(btrim(coalesce(p_raw, '')), '^@+', ''));
$$;

-- ---------------------------------------------------------------------------
-- Find a host to send to. No row = no such host (or it is the caller).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.find_share_recipient(p_username text)
RETURNS TABLE(profile_id uuid, username text, display_name text, avatar_id text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_name text := public.normalize_username(p_username);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'share.sign_in_required'; END IF;
  IF NOT public.can(public.principal_for_user(v_uid), 'quiz.create', NULL::uuid) THEN
    RAISE EXCEPTION 'share.not_host';
  END IF;
  IF v_name = '' THEN RETURN; END IF;

  RETURN QUERY
  SELECT p.id, p.username, COALESCE(p.display_name, p.username), p.avatar_id
    FROM public.profiles p
   WHERE lower(p.username) = v_name
     AND p.id <> v_uid
     AND public.can(public.principal_for_user(p.id), 'quiz.create', NULL::uuid)
   LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.find_share_recipient(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_share_recipient(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Send ticked questions from a quiz the caller owns.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.send_question_share(
  p_username text,
  p_quiz_id uuid,
  p_question_ids uuid[],
  p_note text DEFAULT NULL
)
RETURNS TABLE(share_id uuid, recipient_name text, question_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_quiz public.quizzes%ROWTYPE;
  v_recipient record;
  v_ids uuid[];
  v_count int;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_snapshot jsonb;
  v_share uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'share.sign_in_required'; END IF;

  SELECT * INTO v_quiz FROM public.quizzes q WHERE q.id = p_quiz_id;
  IF NOT FOUND OR NOT public.can(public.principal_for_user(v_uid), 'quiz.edit', p_quiz_id) THEN
    RAISE EXCEPTION 'share.not_owner';
  END IF;

  SELECT * INTO v_recipient FROM public.find_share_recipient(p_username);
  IF NOT FOUND THEN RAISE EXCEPTION 'share.recipient_not_found'; END IF;

  SELECT array_agg(DISTINCT x) INTO v_ids FROM unnest(p_question_ids) AS x WHERE x IS NOT NULL;
  v_count := coalesce(array_length(v_ids, 1), 0);
  IF v_count = 0 THEN RAISE EXCEPTION 'share.questions_invalid'; END IF;
  IF v_count > 200 THEN RAISE EXCEPTION 'share.too_many'; END IF;
  IF (SELECT count(*) FROM public.questions q WHERE q.quiz_id = p_quiz_id AND q.id = ANY (v_ids)) <> v_count THEN
    RAISE EXCEPTION 'share.questions_invalid';
  END IF;

  IF v_note IS NOT NULL AND char_length(v_note) > 280 THEN RAISE EXCEPTION 'share.note_too_long'; END IF;

  IF (SELECT count(*) FROM public.question_shares s
       WHERE s.sender_id = v_uid AND s.created_at > now() - interval '24 hours') >= 20 THEN
    RAISE EXCEPTION 'share.rate_limited';
  END IF;

  -- Every column except identity, placement and timestamps, in quiz order.
  SELECT jsonb_agg(
           to_jsonb(q) - 'id' - 'quiz_id' - 'section_id' - 'position' - 'created_at' - 'updated_at'
           ORDER BY q.position, q.id)
    INTO v_snapshot
    FROM public.questions q
   WHERE q.quiz_id = p_quiz_id AND q.id = ANY (v_ids);

  INSERT INTO public.question_shares (
    sender_id, recipient_id, source_quiz_title, source_time_per_question, note, questions, question_count
  ) VALUES (
    v_uid, v_recipient.profile_id, left(v_quiz.title, 200), coalesce(v_quiz.time_per_question, 20),
    v_note, v_snapshot, v_count
  )
  RETURNING id INTO v_share;

  RETURN QUERY SELECT v_share, v_recipient.display_name, v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.send_question_share(text, uuid, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_question_share(text, uuid, uuid[], text) TO authenticated;

-- ---------------------------------------------------------------------------
-- The caller's pending shares, newest first, with a short preview.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_question_inbox()
RETURNS TABLE(
  share_id uuid,
  sender_name text,
  sender_username text,
  sender_avatar_id text,
  source_quiz_title text,
  note text,
  question_count integer,
  preview jsonb,
  created_at timestamptz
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
  SELECT s.id,
         COALESCE(p.display_name, p.username, 'A host'),
         p.username,
         p.avatar_id,
         s.source_quiz_title,
         s.note,
         s.question_count,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('text', e.item ->> 'text', 'question_type', e.item ->> 'question_type') ORDER BY e.ord), '[]'::jsonb)
            FROM jsonb_array_elements(s.questions) WITH ORDINALITY AS e(item, ord)
           WHERE e.ord <= 3),
         s.created_at
    FROM public.question_shares s
    LEFT JOIN public.profiles p ON p.id = s.sender_id
   WHERE s.recipient_id = v_uid AND s.status = 'pending'
   ORDER BY s.created_at DESC
   LIMIT 50;
END;
$$;

REVOKE ALL ON FUNCTION public.list_question_inbox() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_question_inbox() TO authenticated;

-- ---------------------------------------------------------------------------
-- Accept: copy into an owned quiz, or into a new quiz when no target is given.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_question_share(
  p_share_id uuid,
  p_target_quiz_id uuid DEFAULT NULL,
  p_new_quiz_title text DEFAULT NULL
)
RETURNS TABLE(quiz_id uuid, added integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_me uuid;
  s public.question_shares%ROWTYPE;
  v_quiz uuid;
  v_flow text;
  v_section uuid;
  v_base int;
  v_sender text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'share.sign_in_required'; END IF;
  v_me := public.principal_for_user(v_uid);

  SELECT * INTO s FROM public.question_shares qs
   WHERE qs.id = p_share_id AND qs.recipient_id = v_uid
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'share.not_found'; END IF;
  IF s.status <> 'pending' THEN RAISE EXCEPTION 'share.already_handled'; END IF;

  IF p_target_quiz_id IS NULL THEN
    IF NOT public.can(v_me, 'quiz.create', NULL::uuid) THEN RAISE EXCEPTION 'share.not_host'; END IF;
    INSERT INTO public.quizzes (owner_principal_id, title, time_per_question)
    VALUES (v_me, left(coalesce(nullif(btrim(p_new_quiz_title), ''), s.source_quiz_title), 120), s.source_time_per_question)
    RETURNING id INTO v_quiz;
  ELSE
    IF NOT public.can(v_me, 'quiz.edit', p_target_quiz_id)
       OR EXISTS (SELECT 1 FROM public.quizzes q WHERE q.id = p_target_quiz_id AND q.archived_at IS NOT NULL) THEN
      RAISE EXCEPTION 'share.target_invalid';
    END IF;
    v_quiz := p_target_quiz_id;
  END IF;

  -- A categorized quiz only plays grouped questions, so the copies arrive in
  -- their own section, named after the sender.
  SELECT q.question_flow INTO v_flow FROM public.quizzes q WHERE q.id = v_quiz;
  IF v_flow = 'categorized' THEN
    SELECT coalesce('From @' || p.username, 'From ' || p.display_name, 'Shared questions') INTO v_sender
      FROM public.profiles p WHERE p.id = s.sender_id;
    INSERT INTO public.quiz_sections (quiz_id, title, position)
    VALUES (v_quiz, left(coalesce(v_sender, 'Shared questions'), 80),
            coalesce((SELECT max(qs.position) + 1 FROM public.quiz_sections qs WHERE qs.quiz_id = v_quiz), 0))
    RETURNING id INTO v_section;
  END IF;

  SELECT coalesce(max(q.position) + 1, 0) INTO v_base FROM public.questions q WHERE q.quiz_id = v_quiz;

  -- Unknown keys (dropped columns) are ignored; identity and placement are new.
  INSERT INTO public.questions
  SELECT (jsonb_populate_record(
            NULL::public.questions,
            e.item || jsonb_build_object(
              'id', gen_random_uuid(),
              'quiz_id', v_quiz,
              'section_id', v_section,
              'position', v_base + e.ord - 1,
              'created_at', now()
            )
          )).*
    FROM jsonb_array_elements(s.questions) WITH ORDINALITY AS e(item, ord);

  UPDATE public.question_shares qs
     SET status = 'accepted', responded_at = now(), accepted_quiz_id = v_quiz
   WHERE qs.id = s.id;

  RETURN QUERY SELECT v_quiz, s.question_count;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_question_share(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_question_share(uuid, uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.decline_question_share(p_share_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'share.sign_in_required'; END IF;
  UPDATE public.question_shares qs
     SET status = 'declined', responded_at = now()
   WHERE qs.id = p_share_id AND qs.recipient_id = auth.uid() AND qs.status = 'pending';
  IF NOT FOUND THEN RAISE EXCEPTION 'share.not_found'; END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.decline_question_share(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decline_question_share(uuid) TO authenticated;
