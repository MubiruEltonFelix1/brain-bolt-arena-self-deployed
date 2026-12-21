-- scripts/league-rehearsal.sql — rollback-only rehearsal of the league migrations.
--
-- Runs the four 20261221 league migrations inside ONE transaction, checks the
-- result against the real data, then ROLLS BACK. Nothing is kept, but the
-- transaction does hold DDL locks on public.leagues for its duration (seconds).
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/league-rehearsal.sql
--
-- Any failed check raises, psql stops, and the transaction is discarded.
-- Success prints "league rehearsal: all checks passed" before the ROLLBACK.

\set ON_ERROR_STOP 1
BEGIN;

-- 1. Snapshot today's standings for every league, as its owner.
CREATE TEMP TABLE _old (
  league_id uuid,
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
) ON COMMIT DROP;

DO $$
DECLARE l record;
BEGIN
  FOR l IN SELECT id, owner_principal_id FROM public.leagues WHERE owner_principal_id IS NOT NULL LOOP
    PERFORM set_config('request.jwt.claim.sub', l.owner_principal_id::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', l.owner_principal_id, 'role', 'authenticated')::text, true);
    INSERT INTO _old SELECT l.id, s.* FROM public.get_league_standings(l.id) s;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
END $$;

-- 2. Apply the migrations (same order as scripts/migrate.mjs).
\ir ../supabase/migrations/20261221090000_league_foundation.sql
\ir ../supabase/migrations/20261221090100_league_registration_rpcs.sql
\ir ../supabase/migrations/20261221090200_league_official_standings.sql
\ir ../supabase/migrations/20261221090300_league_matchday.sql

-- Acting as a user: auth.uid() reads these settings. Role switches happen
-- with SET LOCAL ROLE at the top level so RLS and grants are really checked.
CREATE FUNCTION pg_temp.act(p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  PERFORM set_config('request.jwt.claims',
    CASE WHEN p_uid IS NULL THEN '' ELSE json_build_object('sub', p_uid, 'role', 'authenticated')::text END, true);
END $$;

-- 3. C1: the "All players" view reproduces the old standings exactly.
DO $$
DECLARE l record; n int;
BEGIN
  FOR l IN SELECT id, owner_principal_id FROM public.leagues WHERE owner_principal_id IS NOT NULL LOOP
    PERFORM pg_temp.act(l.owner_principal_id);
    SELECT count(*) INTO n FROM (
      (SELECT standing_position, profile_id, display_name, avatar_id, league_points, competitions_played, wins, podiums, total_score, avg_accuracy
         FROM _old WHERE league_id = l.id
       EXCEPT
       SELECT standing_position, profile_id, display_name, avatar_id, league_points, competitions_played, wins, podiums, total_score, avg_accuracy
         FROM public.get_league_table(l.id, false))
      UNION ALL
      (SELECT standing_position, profile_id, display_name, avatar_id, league_points, competitions_played, wins, podiums, total_score, avg_accuracy
         FROM public.get_league_table(l.id, false)
       EXCEPT
       SELECT standing_position, profile_id, display_name, avatar_id, league_points, competitions_played, wins, podiums, total_score, avg_accuracy
         FROM _old WHERE league_id = l.id)
    ) d;
    IF n > 0 THEN RAISE EXCEPTION 'CHECK FAILED C1: league % all-players view differs from old standings (% rows)', l.id, n; END IF;
  END LOOP;
  PERFORM pg_temp.act(NULL);
  RAISE NOTICE 'C1 ok: all-players view matches old standings for % leagues', (SELECT count(DISTINCT league_id) FROM _old);
END $$;

-- 4. Fixtures (all rolled back). Owner O hosts; players A, B, C.
INSERT INTO auth.users (id, email, aud, role) VALUES
  ('e2e0ea9e-0000-4000-8000-0000000000a0', 'rehearsal+o@example.invalid', 'authenticated', 'authenticated'),
  ('e2e0ea9e-0000-4000-8000-0000000000a1', 'rehearsal+a@example.invalid', 'authenticated', 'authenticated'),
  ('e2e0ea9e-0000-4000-8000-0000000000a2', 'rehearsal+b@example.invalid', 'authenticated', 'authenticated'),
  ('e2e0ea9e-0000-4000-8000-0000000000a3', 'rehearsal+c@example.invalid', 'authenticated', 'authenticated');
INSERT INTO public.user_roles (user_id, role, granted_by)
VALUES ('e2e0ea9e-0000-4000-8000-0000000000a0', 'host', 'e2e0ea9e-0000-4000-8000-0000000000a0');
UPDATE public.profiles SET display_name = 'Rehearsal ' || right(id::text, 1)
 WHERE id::text LIKE 'e2e0ea9e-0000-4000-8000-0000000000a%';

INSERT INTO public.quizzes (id, owner_principal_id, title)
VALUES ('e2e0ea9e-0000-4000-8000-0000000000b0', 'e2e0ea9e-0000-4000-8000-0000000000a0', 'Rehearsal quiz');
INSERT INTO public.questions (quiz_id, text, options, correct_index, position, question_type, is_playable)
VALUES ('e2e0ea9e-0000-4000-8000-0000000000b0', 'Rehearsal question', '["A","B"]'::jsonb, 0, 0, 'mcq', true);

INSERT INTO public.leagues (id, owner_principal_id, name, visibility, status) VALUES
  ('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000a0', 'Rehearsal Public', 'public', 'registration_open'),
  ('e2e0ea9e-0000-4000-8000-0000000000c1', 'e2e0ea9e-0000-4000-8000-0000000000a0', 'Rehearsal Private', 'private', 'registration_open'),
  ('e2e0ea9e-0000-4000-8000-0000000000c2', 'e2e0ea9e-0000-4000-8000-0000000000a0', 'Rehearsal Draft', 'public', 'draft');

-- 5. C2: private leagues and league codes are no longer world-readable.
SELECT pg_temp.act(NULL);
SET LOCAL ROLE anon;
DO $$
DECLARE err text;
BEGIN
  IF (SELECT count(*) FROM public.leagues WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c1') <> 0 THEN
    RAISE EXCEPTION 'CHECK FAILED C2: anon can read a private league row';
  END IF;
  IF (SELECT count(*) FROM public.leagues WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0') <> 1 THEN
    RAISE EXCEPTION 'CHECK FAILED C2: anon cannot read a public league row';
  END IF;
  IF EXISTS (SELECT 1 FROM public.get_league_public('e2e0ea9e-0000-4000-8000-0000000000c1')) THEN
    RAISE EXCEPTION 'CHECK FAILED C2: anon sees a private league page';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.get_league_public('e2e0ea9e-0000-4000-8000-0000000000c0')) THEN
    RAISE EXCEPTION 'CHECK FAILED C2: anon cannot see a public league page';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.list_public_leagues() WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0')
     OR EXISTS (SELECT 1 FROM public.list_public_leagues() WHERE id IN ('e2e0ea9e-0000-4000-8000-0000000000c1', 'e2e0ea9e-0000-4000-8000-0000000000c2')) THEN
    RAISE EXCEPTION 'CHECK FAILED C2: public listing shows the wrong leagues';
  END IF;
  BEGIN PERFORM 1 FROM public.league_codes; err := 'none'; EXCEPTION WHEN OTHERS THEN err := SQLSTATE; END;
  IF err <> '42501' THEN RAISE EXCEPTION 'CHECK FAILED C2: anon league_codes access gave %', err; END IF;
  BEGIN PERFORM public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c0'); err := 'none'; EXCEPTION WHEN OTHERS THEN err := SQLSTATE; END;
  IF err <> '42501' THEN RAISE EXCEPTION 'CHECK FAILED C2: anon could call register_for_league (%)', err; END IF;
  RAISE NOTICE 'C2 ok: private leagues and codes hidden from anon';
END $$;
RESET ROLE;

-- Owner reads its own private league through RLS.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a0');
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.leagues WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c1') <> 1 THEN
    RAISE EXCEPTION 'CHECK FAILED C2: owner cannot read its private league';
  END IF;
  PERFORM set_config('rehearsal.code', public.get_league_code('e2e0ea9e-0000-4000-8000-0000000000c1'), true);
  IF public.get_league_code('e2e0ea9e-0000-4000-8000-0000000000c1') <> current_setting('rehearsal.code') THEN
    RAISE EXCEPTION 'CHECK FAILED C3: league code is not stable';
  END IF;
  PERFORM set_config('rehearsal.public_code', public.get_league_code('e2e0ea9e-0000-4000-8000-0000000000c0'), true);
END $$;
RESET ROLE;

-- 6. C3: registration rules, as players A, B and C. Each DO block runs under
-- the authenticated role, so grants and RLS are really exercised. pg_temp
-- helpers are not used under other roles (they cannot see this session's
-- temp schema), so expected errors are checked inline.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a1');
SET LOCAL ROLE authenticated;
DO $$
DECLARE err text; v text;
BEGIN
  BEGIN PERFORM public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c1'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.code_required' THEN RAISE EXCEPTION 'CHECK FAILED C3: private without code gave %', err; END IF;

  BEGIN PERFORM public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c1', 'LG-2222-2222'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.code_invalid' THEN RAISE EXCEPTION 'CHECK FAILED C3: wrong code gave %', err; END IF;

  BEGIN PERFORM public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c2'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.registration_closed' THEN RAISE EXCEPTION 'CHECK FAILED C3: draft league gave %', err; END IF;

  BEGIN PERFORM public.get_league_registrants('e2e0ea9e-0000-4000-8000-0000000000c0'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.not_owner' THEN RAISE EXCEPTION 'CHECK FAILED C3: player listed registrants (%)', err; END IF;

  BEGIN PERFORM public.get_league_code('e2e0ea9e-0000-4000-8000-0000000000c1'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.not_owner' THEN RAISE EXCEPTION 'CHECK FAILED C3: player read the league code (%)', err; END IF;

  IF (SELECT count(*) FROM public.leagues WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c1') <> 0 THEN
    RAISE EXCEPTION 'CHECK FAILED C3: non-registrant can read the private league';
  END IF;

  v := public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c0');
  v := public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c0');
  IF v <> 'active' THEN RAISE EXCEPTION 'CHECK FAILED C3: idempotent register gave %', v; END IF;

  -- The display form, in lower case, is accepted.
  v := public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c1',
         'lg-' || lower(left(current_setting('rehearsal.code'), 4)) || '-' || lower(right(current_setting('rehearsal.code'), 4)));
  IF v <> 'active' THEN RAISE EXCEPTION 'CHECK FAILED C3: register with code gave %', v; END IF;
  IF (SELECT count(*) FROM public.leagues WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c1') <> 1 THEN
    RAISE EXCEPTION 'CHECK FAILED C3: registrant cannot read the private league';
  END IF;
  IF (SELECT viewer_registration_status FROM public.get_league_public('e2e0ea9e-0000-4000-8000-0000000000c1')) <> 'active' THEN
    RAISE EXCEPTION 'CHECK FAILED C3: league page does not show the registration';
  END IF;
  IF (SELECT count(*) FROM public.league_registrations) <> 2 THEN
    RAISE EXCEPTION 'CHECK FAILED C3: player sees registrations other than their own';
  END IF;
  RAISE NOTICE 'C3a ok: player A registration rules';
END $$;
RESET ROLE;

SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a2');
SET LOCAL ROLE authenticated;
DO $$
DECLARE v text;
BEGIN
  v := public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c0');
  v := public.withdraw_from_league('e2e0ea9e-0000-4000-8000-0000000000c0');
  IF v <> 'withdrawn' THEN RAISE EXCEPTION 'CHECK FAILED C3: withdraw gave %', v; END IF;
  v := public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c0');
  IF v <> 'active' THEN RAISE EXCEPTION 'CHECK FAILED C3: re-register after withdraw gave %', v; END IF;
  RAISE NOTICE 'C3b ok: withdraw and re-register';
END $$;
RESET ROLE;

-- Owner removes A, then A cannot self-register; owner reinstates.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a0');
SET LOCAL ROLE authenticated;
DO $$
DECLARE n int;
BEGIN
  IF public.set_league_registrant_status('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000a1', 'removed') <> 'removed' THEN
    RAISE EXCEPTION 'CHECK FAILED C3: remove did not stick';
  END IF;
  SELECT count(*) INTO n FROM public.get_league_registrants('e2e0ea9e-0000-4000-8000-0000000000c0');
  IF n <> 2 THEN RAISE EXCEPTION 'CHECK FAILED C3: owner sees % registrants, expected 2', n; END IF;
  -- Rotation invalidates the old private code.
  PERFORM set_config('rehearsal.new_code', public.rotate_league_code('e2e0ea9e-0000-4000-8000-0000000000c1'), true);
  IF current_setting('rehearsal.new_code') = current_setting('rehearsal.code') THEN
    RAISE EXCEPTION 'CHECK FAILED C3: rotation returned the same code';
  END IF;
END $$;
RESET ROLE;

SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a1');
SET LOCAL ROLE authenticated;
DO $$
DECLARE err text;
BEGIN
  BEGIN PERFORM public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c0'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.removed' THEN RAISE EXCEPTION 'CHECK FAILED C3: removed player re-registered (%)', err; END IF;
END $$;
RESET ROLE;

SELECT pg_temp.act(NULL);
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.resolve_league_code(current_setting('rehearsal.code'))) THEN
    RAISE EXCEPTION 'CHECK FAILED C3: the old code still resolves after rotation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.resolve_league_code('LG-' || current_setting('rehearsal.new_code'))) THEN
    RAISE EXCEPTION 'CHECK FAILED C3: the new code does not resolve for anon';
  END IF;
  IF EXISTS (SELECT 1 FROM public.resolve_league_code('not a code')) THEN
    RAISE EXCEPTION 'CHECK FAILED C3: garbage resolved to a league';
  END IF;
  RAISE NOTICE 'C3c ok: removal, rotation and code lookup';
END $$;
RESET ROLE;

SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a0');
SET LOCAL ROLE authenticated;
DO $$
BEGIN
  IF public.set_league_registrant_status('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000a1', 'active') <> 'active' THEN
    RAISE EXCEPTION 'CHECK FAILED C3: reinstate did not stick';
  END IF;
END $$;
RESET ROLE;

-- 7. C4: standings. Two finished games in the public league. C plays but
-- never registers; a guest also played game 1 (no result row, but ranks
-- still have the gap the guest left).
INSERT INTO public.sessions (id, quiz_id, host_id, code, status, question_order, team_mode) VALUES
  ('e2e0ea9e-0000-4000-8000-0000000000d1', 'e2e0ea9e-0000-4000-8000-0000000000b0', 'e2e0ea9e-0000-4000-8000-0000000000a0',
   lpad((100000 + floor(random() * 900000))::int::text, 6, '0'), 'ended', '[]'::jsonb, false),
  ('e2e0ea9e-0000-4000-8000-0000000000d2', 'e2e0ea9e-0000-4000-8000-0000000000b0', 'e2e0ea9e-0000-4000-8000-0000000000a0',
   lpad((100000 + floor(random() * 900000))::int::text, 6, '0'), 'ended', '[]'::jsonb, false);
INSERT INTO public.competitions (owner_principal_id, quiz_id, title, mode, status, visibility, session_id, league_id, created_at) VALUES
  ('e2e0ea9e-0000-4000-8000-0000000000a0', 'e2e0ea9e-0000-4000-8000-0000000000b0', 'Rehearsal game 1', 'hosted', 'completed', 'private',
   'e2e0ea9e-0000-4000-8000-0000000000d1', 'e2e0ea9e-0000-4000-8000-0000000000c0', now() - interval '2 days'),
  ('e2e0ea9e-0000-4000-8000-0000000000a0', 'e2e0ea9e-0000-4000-8000-0000000000b0', 'Rehearsal game 2', 'hosted', 'completed', 'private',
   'e2e0ea9e-0000-4000-8000-0000000000d2', 'e2e0ea9e-0000-4000-8000-0000000000c0', now() - interval '1 day');
INSERT INTO public.competition_results (profile_id, session_id, quiz_id, final_score, final_rank, total_participants, accuracy_percentage) VALUES
  ('e2e0ea9e-0000-4000-8000-0000000000a3', 'e2e0ea9e-0000-4000-8000-0000000000d1', 'e2e0ea9e-0000-4000-8000-0000000000b0', 1500, 1, 4, 90),
  ('e2e0ea9e-0000-4000-8000-0000000000a1', 'e2e0ea9e-0000-4000-8000-0000000000d1', 'e2e0ea9e-0000-4000-8000-0000000000b0',  900, 3, 4, 80),
  ('e2e0ea9e-0000-4000-8000-0000000000a2', 'e2e0ea9e-0000-4000-8000-0000000000d1', 'e2e0ea9e-0000-4000-8000-0000000000b0',  700, 4, 4, 70),
  ('e2e0ea9e-0000-4000-8000-0000000000a2', 'e2e0ea9e-0000-4000-8000-0000000000d2', 'e2e0ea9e-0000-4000-8000-0000000000b0', 1100, 1, 2, 85),
  ('e2e0ea9e-0000-4000-8000-0000000000a1', 'e2e0ea9e-0000-4000-8000-0000000000d2', 'e2e0ea9e-0000-4000-8000-0000000000b0',  800, 2, 2, 75);

-- Expected, points 10/7/5/1 (session ranks: game 1 C1 guest2 A3 B4, game 2 B1 A2):
--   All players: A 5+7=12, B 1+10=11, C 10.
--   Registered:  game 1 re-ranked A1 B2 -> A 10, B 7; game 2 B 10, A 7.
--                A 17 (score 1700), B 17 (score 1800) -> B first on total score.
SELECT pg_temp.act(NULL);
SET LOCAL ROLE anon;
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(right(profile_id::text, 1) || ':' || league_points || ':' || is_registered, ' ' ORDER BY standing_position)
    INTO got FROM public.get_league_table('e2e0ea9e-0000-4000-8000-0000000000c0', false);
  IF got IS DISTINCT FROM '1:12:true 2:11:true 3:10:false' THEN
    RAISE EXCEPTION 'CHECK FAILED C4: all-players view is %', got;
  END IF;
  SELECT string_agg(right(profile_id::text, 1) || ':' || league_points || ':' || wins, ' ' ORDER BY standing_position)
    INTO got FROM public.get_league_table('e2e0ea9e-0000-4000-8000-0000000000c0', true);
  IF got IS DISTINCT FROM '2:17:1 1:17:1' THEN
    RAISE EXCEPTION 'CHECK FAILED C4: registered-only view is %', got;
  END IF;
  SELECT string_agg(right(profile_id::text, 1) || ':' || league_points, ' ' ORDER BY standing_position)
    INTO got FROM public.get_league_standings('e2e0ea9e-0000-4000-8000-0000000000c0');
  IF got IS DISTINCT FROM '2:17 1:17' THEN
    RAISE EXCEPTION 'CHECK FAILED C4: get_league_standings is not the official view (%)', got;
  END IF;
  RAISE NOTICE 'C4a ok: both views and the official standings';
END $$;
RESET ROLE;

-- My leagues for A: the public league with a position, the private one with none yet.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a1');
SET LOCAL ROLE authenticated;
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(name || ':' || coalesce(standing_position::text, '-') || ':' || league_points || ':' || competitions_played, ' ' ORDER BY name)
    INTO got FROM public.get_my_leagues();
  IF got IS DISTINCT FROM 'Rehearsal Private:-:0:0 Rehearsal Public:2:17:2' THEN
    RAISE EXCEPTION 'CHECK FAILED C4: get_my_leagues is %', got;
  END IF;
  RAISE NOTICE 'C4b ok: my leagues';
END $$;
RESET ROLE;

-- Point edits recalculate; removal drops a player from the official table only.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a0');
SET LOCAL ROLE authenticated;
UPDATE public.leagues SET points_first = 20 WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0';
DO $$
DECLARE got text;
BEGIN
  SELECT string_agg(right(profile_id::text, 1) || ':' || league_points, ' ' ORDER BY standing_position)
    INTO got FROM public.get_league_table('e2e0ea9e-0000-4000-8000-0000000000c0', true);
  IF got IS DISTINCT FROM '2:27 1:27' THEN RAISE EXCEPTION 'CHECK FAILED C4: after point edit %', got; END IF;
  PERFORM public.set_league_registrant_status('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000a2', 'removed');
  SELECT string_agg(right(profile_id::text, 1) || ':' || league_points, ' ' ORDER BY standing_position)
    INTO got FROM public.get_league_table('e2e0ea9e-0000-4000-8000-0000000000c0', true);
  IF got IS DISTINCT FROM '1:40' THEN RAISE EXCEPTION 'CHECK FAILED C4: after removal %', got; END IF;
  SELECT string_agg(right(profile_id::text, 1) || ':' || is_registered, ' ' ORDER BY standing_position)
    INTO got FROM public.get_league_table('e2e0ea9e-0000-4000-8000-0000000000c0', false);
  IF got NOT LIKE '%2:false%' THEN RAISE EXCEPTION 'CHECK FAILED C4: removed player not labelled (%)', got; END IF;
  PERFORM public.set_league_registrant_status('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000a2', 'active');
  RAISE NOTICE 'C4c ok: point edits and removal';
END $$;
RESET ROLE;

-- 8. C5: a season past its end date reads as completed and stops taking players.
UPDATE public.leagues SET end_date = (now() AT TIME ZONE 'utc')::date - 1 WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0';
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a3');
SET LOCAL ROLE authenticated;
DO $$
DECLARE err text; r record;
BEGIN
  SELECT * INTO r FROM public.get_league_public('e2e0ea9e-0000-4000-8000-0000000000c0');
  IF r.effective_status <> 'completed' OR r.registration_open OR r.status <> 'registration_open' THEN
    RAISE EXCEPTION 'CHECK FAILED C5: expired league reads %/%/%', r.status, r.effective_status, r.registration_open;
  END IF;
  BEGIN PERFORM public.register_for_league('e2e0ea9e-0000-4000-8000-0000000000c0'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.registration_closed' THEN RAISE EXCEPTION 'CHECK FAILED C5: expired league registration gave %', err; END IF;
  IF (SELECT effective_status FROM public.list_public_leagues() WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0') <> 'completed' THEN
    RAISE EXCEPTION 'CHECK FAILED C5: listing does not show the season as over';
  END IF;
  RAISE NOTICE 'C5 ok: end date closes the season';
END $$;
RESET ROLE;
UPDATE public.leagues SET end_date = NULL WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0';

-- 9. C6: matchdays.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a0');
SET LOCAL ROLE authenticated;
DO $$
DECLARE err text;
BEGIN
  BEGIN PERFORM public.start_league_matchday('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000b0'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.not_active' THEN RAISE EXCEPTION 'CHECK FAILED C6: matchday before the season started gave %', err; END IF;
END $$;
UPDATE public.leagues SET status = 'active' WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0';
DO $$
DECLARE m1 record; m2 record; s record; c record;
BEGIN
  SELECT * INTO m1 FROM public.start_league_matchday('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000b0', 'confidence_level');
  IF NOT m1.created THEN RAISE EXCEPTION 'CHECK FAILED C6: first start did not create a matchday'; END IF;
  SELECT * INTO m2 FROM public.start_league_matchday('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000b0');
  IF m2.created OR m2.session_id <> m1.session_id THEN RAISE EXCEPTION 'CHECK FAILED C6: second start opened another lobby'; END IF;
  PERFORM set_config('rehearsal.m1_comp', m1.competition_id::text, true);
  PERFORM set_config('rehearsal.m1_session', m1.session_id::text, true);
  PERFORM set_config('rehearsal.m1_code', m1.code, true);
  IF (SELECT live_pin FROM public.get_league_public('e2e0ea9e-0000-4000-8000-0000000000c0')) IS DISTINCT FROM m1.code THEN
    RAISE EXCEPTION 'CHECK FAILED C6: league page has no live PIN';
  END IF;
  RAISE NOTICE 'C6a ok: start and resume';
END $$;
RESET ROLE;

DO $$
DECLARE s record; c record;
BEGIN
  SELECT * INTO s FROM public.sessions WHERE id = current_setting('rehearsal.m1_session')::uuid;
  SELECT * INTO c FROM public.competitions WHERE id = current_setting('rehearsal.m1_comp')::uuid;
  IF s.game_mode <> 'confidence_level' OR s.status <> 'lobby' OR s.host_id <> 'e2e0ea9e-0000-4000-8000-0000000000a0'
     OR s.league_id <> 'e2e0ea9e-0000-4000-8000-0000000000c0' OR s.autonomous THEN
    RAISE EXCEPTION 'CHECK FAILED C6: matchday session is %/%/%/%', s.game_mode, s.status, s.host_id, s.autonomous;
  END IF;
  IF c.mode <> 'hosted' OR c.status <> 'lobby_open' OR c.visibility <> 'private'
     OR c.metadata ->> 'source' <> 'matchday' OR (c.metadata ->> 'matchday')::int <> 3 THEN
    RAISE EXCEPTION 'CHECK FAILED C6: matchday competition is %/%/%/%', c.mode, c.status, c.visibility, c.metadata;
  END IF;
  RAISE NOTICE 'C6b ok: hidden competition and lobby';
END $$;

SELECT pg_temp.act(NULL);
SET LOCAL ROLE anon;
DO $$
DECLARE r record;
BEGIN
  SELECT * INTO r FROM public.get_session_league_context(current_setting('rehearsal.m1_session')::uuid);
  IF r.league_name <> 'Rehearsal Public' OR NOT r.registration_open THEN
    RAISE EXCEPTION 'CHECK FAILED C6: session league context is %', r;
  END IF;
  IF (SELECT kind FROM public.lookup_game_code(current_setting('rehearsal.m1_code'))) <> 'hosted' THEN
    RAISE EXCEPTION 'CHECK FAILED C6: a matchday PIN is not described as a live hosted game';
  END IF;
  IF (SELECT live_pin FROM public.resolve_league_code(current_setting('rehearsal.public_code'))) IS DISTINCT FROM current_setting('rehearsal.m1_code') THEN
    RAISE EXCEPTION 'CHECK FAILED C6: league code does not lead to the live game';
  END IF;
  RAISE NOTICE 'C6c ok: join context, PIN lookup and league code routing';
END $$;
RESET ROLE;

-- Players cannot start matchdays or call the internal lobby preparer.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a1');
SET LOCAL ROLE authenticated;
DO $$
DECLARE err text;
BEGIN
  BEGIN PERFORM public.start_league_matchday('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000b0'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.not_owner' THEN RAISE EXCEPTION 'CHECK FAILED C7: player started a matchday (%)', err; END IF;
  BEGIN PERFORM public.cancel_league_matchday(current_setting('rehearsal.m1_comp')::uuid); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.not_owner' THEN RAISE EXCEPTION 'CHECK FAILED C7: player cancelled a matchday (%)', err; END IF;
  BEGIN PERFORM public.prepare_competition_session_internal(current_setting('rehearsal.m1_comp')::uuid, true); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLSTATE; END;
  IF err <> '42501' THEN RAISE EXCEPTION 'CHECK FAILED C7: authenticated can still call the internal preparer (%)', err; END IF;
  RAISE NOTICE 'C7 ok: matchday and preparer authorization';
END $$;
RESET ROLE;

-- Cancel the open lobby; it disappears from the league; the next one is matchday 3 again.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a0');
SET LOCAL ROLE authenticated;
DO $$
DECLARE m record;
BEGIN
  PERFORM public.cancel_league_matchday(current_setting('rehearsal.m1_comp')::uuid);
  IF (SELECT live_pin FROM public.get_league_public('e2e0ea9e-0000-4000-8000-0000000000c0')) IS NOT NULL THEN
    RAISE EXCEPTION 'CHECK FAILED C6: cancelled lobby still shows as live';
  END IF;
  IF EXISTS (SELECT 1 FROM public.get_session_league_context(current_setting('rehearsal.m1_session')::uuid)) THEN
    RAISE EXCEPTION 'CHECK FAILED C6: cancelled game still says it counts';
  END IF;
  SELECT * INTO m FROM public.start_league_matchday('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000b0');
  IF NOT m.created OR m.session_id::text = current_setting('rehearsal.m1_session') THEN
    RAISE EXCEPTION 'CHECK FAILED C6: no fresh lobby after cancelling';
  END IF;
  IF (SELECT count(*) FROM public.get_league_matchdays('e2e0ea9e-0000-4000-8000-0000000000c0')) <> 3 THEN
    RAISE EXCEPTION 'CHECK FAILED C6: matchday list should hide the cancelled one';
  END IF;
  PERFORM set_config('rehearsal.m2_session', m.session_id::text, true);
  RAISE NOTICE 'C6d ok: cancel and restart';
END $$;
RESET ROLE;

-- Play matchday 3 to the end through the real triggers: A (registered)
-- and C (not registered) take seats with their accounts.
INSERT INTO public.participants (session_id, nickname, profile_id, score, joined_at) VALUES
  (current_setting('rehearsal.m2_session')::uuid, 'Rehearsal C', 'e2e0ea9e-0000-4000-8000-0000000000a3', 900, now() - interval '2 minutes'),
  (current_setting('rehearsal.m2_session')::uuid, 'Rehearsal A', 'e2e0ea9e-0000-4000-8000-0000000000a1', 500, now() - interval '1 minute');
UPDATE public.sessions SET status = 'active' WHERE id = current_setting('rehearsal.m2_session')::uuid;
UPDATE public.sessions SET status = 'ended' WHERE id = current_setting('rehearsal.m2_session')::uuid;

SELECT pg_temp.act(NULL);
SET LOCAL ROLE anon;
DO $$
DECLARE got text;
BEGIN
  -- Points 20/7/5/1 now. A: game 1 20, game 2 7, matchday 3 re-ranked 1st 20 = 47.
  -- B: 7 + 20 = 27.
  SELECT string_agg(right(profile_id::text, 1) || ':' || league_points || ':' || competitions_played, ' ' ORDER BY standing_position)
    INTO got FROM public.get_league_table('e2e0ea9e-0000-4000-8000-0000000000c0', true);
  IF got IS DISTINCT FROM '1:47:3 2:27:2' THEN
    RAISE EXCEPTION 'CHECK FAILED C6: standings after a played matchday are %', got;
  END IF;
  IF (SELECT matchdays_played FROM public.get_league_public('e2e0ea9e-0000-4000-8000-0000000000c0')) <> 3 THEN
    RAISE EXCEPTION 'CHECK FAILED C6: league page does not count the finished matchday';
  END IF;
  RAISE NOTICE 'C6e ok: a finished matchday counts through the existing triggers';
END $$;
RESET ROLE;

-- 10. C8: the MCP wrapper still works unchanged and returns the official table.
DO $$
DECLARE a text; b text;
BEGIN
  SELECT string_agg(profile_id::text || ':' || league_points, ' ' ORDER BY standing_position) INTO a
    FROM public.mcp_league_standings('e2e0ea9e-0000-4000-8000-0000000000a0', 'e2e0ea9e-0000-4000-8000-0000000000c0');
  PERFORM pg_temp.act(NULL);
  SELECT string_agg(profile_id::text || ':' || league_points, ' ' ORDER BY standing_position) INTO b
    FROM public.get_league_table('e2e0ea9e-0000-4000-8000-0000000000c0', true);
  IF a IS DISTINCT FROM b THEN RAISE EXCEPTION 'CHECK FAILED C8: MCP standings % differ from official %', a, b; END IF;
  RAISE NOTICE 'C8 ok: MCP wrapper returns the official table';
END $$;

-- 11. C9: season end through the existing transition trigger.
SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a0');
SET LOCAL ROLE authenticated;
UPDATE public.leagues SET status = 'completed' WHERE id = 'e2e0ea9e-0000-4000-8000-0000000000c0';
DO $$
DECLARE err text;
BEGIN
  BEGIN PERFORM public.start_league_matchday('e2e0ea9e-0000-4000-8000-0000000000c0', 'e2e0ea9e-0000-4000-8000-0000000000b0'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.not_active' THEN RAISE EXCEPTION 'CHECK FAILED C9: matchday after season end gave %', err; END IF;
  RAISE NOTICE 'C9 ok: an ended season takes no more matchdays';
END $$;
RESET ROLE;

SELECT pg_temp.act('e2e0ea9e-0000-4000-8000-0000000000a1');
SET LOCAL ROLE authenticated;
DO $$
DECLARE err text;
BEGIN
  BEGIN PERFORM public.withdraw_from_league('e2e0ea9e-0000-4000-8000-0000000000c0'); err := 'none';
  EXCEPTION WHEN OTHERS THEN err := SQLERRM; END;
  IF err <> 'league.season_ended' THEN RAISE EXCEPTION 'CHECK FAILED C9: withdraw after season end gave %', err; END IF;
  IF (SELECT standing_position FROM public.get_my_leagues() WHERE name = 'Rehearsal Public') <> 1
     OR (SELECT status FROM public.get_my_leagues() WHERE name = 'Rehearsal Public') <> 'completed' THEN
    RAISE EXCEPTION 'CHECK FAILED C9: champion not reflected in my leagues';
  END IF;
  RAISE NOTICE 'C9b ok: final standings are final';
END $$;
RESET ROLE;

SELECT pg_temp.act(NULL);
DO $$ BEGIN RAISE NOTICE 'league rehearsal: all checks passed'; END $$;
ROLLBACK;
