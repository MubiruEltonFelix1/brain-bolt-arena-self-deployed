-- Individual leagues, part 1 of 4: foundation.
--
-- Adds player registration and permanent league codes, the "effective status"
-- rule that ends a season once its end date has passed (no cron job), and
-- closes the world-readable leagues SELECT policy.
--
-- Security fix (approved): "leagues read all" was USING (true) and was never
-- dropped, so every private league row was readable with the public anon key.
-- It is replaced by role-scoped read policies:
--   anon           -> public leagues only
--   authenticated  -> public leagues, leagues they own, leagues they are
--                     actively registered in, and everything for admins
--
-- anon cannot EXECUTE current_principal_id() or is_admin()
-- (20260814143826, 20260808062957). Postgres checks EXECUTE when a policy
-- expression is initialised, even when another OR branch would short-circuit,
-- so no policy that applies to anon may call them. That is why
-- "leagues manage own" is re-created TO authenticated and anon gets its own
-- predicate-only policy. The old USING (true) policy hid this, because the
-- planner folds `true OR ...` to `true`.

-- ---------------------------------------------------------------------------
-- 1. Effective status: a season whose end date has passed reads as completed.
-- ---------------------------------------------------------------------------
-- Only open seasons expire. Drafts keep their status so a host can still fix
-- wrong dates, and a stored 'completed' is already terminal. end_date is a
-- calendar date and the season runs through it, so it expires the next UTC day.
CREATE OR REPLACE FUNCTION public.league_effective_status(p_status public.league_status, p_end_date date)
RETURNS public.league_status
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN p_status IN ('registration_open', 'active')
     AND p_end_date IS NOT NULL
     AND p_end_date < (now() AT TIME ZONE 'utc')::date
      THEN 'completed'::public.league_status
    ELSE p_status
  END;
$$;

GRANT EXECUTE ON FUNCTION public.league_effective_status(public.league_status, date) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Registrations: one row per (league, player). Writes go through RPCs only.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.league_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id uuid NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'withdrawn', 'removed')),
  registered_at timestamptz NOT NULL DEFAULT now(),
  status_changed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT league_registrations_league_profile_key UNIQUE (league_id, profile_id)
);

CREATE INDEX IF NOT EXISTS league_registrations_league_status_idx
  ON public.league_registrations (league_id, status);
CREATE INDEX IF NOT EXISTS league_registrations_profile_idx
  ON public.league_registrations (profile_id);

ALTER TABLE public.league_registrations ENABLE ROW LEVEL SECURITY;

-- Players can read their own rows. There are no write policies: every write
-- goes through a SECURITY DEFINER RPC that validates the league state.
DROP POLICY IF EXISTS "league_registrations read own" ON public.league_registrations;
CREATE POLICY "league_registrations read own"
ON public.league_registrations FOR SELECT TO authenticated
USING (profile_id = auth.uid());

REVOKE ALL ON public.league_registrations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.league_registrations TO authenticated;
GRANT ALL ON public.league_registrations TO service_role;

-- ---------------------------------------------------------------------------
-- 3. League codes: one permanent code per league, reachable only through RPCs.
-- ---------------------------------------------------------------------------
-- 8 characters from an alphabet without 0/O/1/I, stored normalized (no LG
-- prefix, no dashes, upper case). Displayed as LG-XXXX-XXXX by the app.
CREATE TABLE IF NOT EXISTS public.league_codes (
  league_id uuid PRIMARY KEY REFERENCES public.leagues(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE CHECK (code ~ '^[2-9A-HJ-NP-Z]{8}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  rotated_at timestamptz
);

ALTER TABLE public.league_codes ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: the code is an invite secret.
REVOKE ALL ON public.league_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.league_codes TO service_role;

-- Same rules as normalizeLeagueCode() in src/lib/leagues/code.ts: drop every
-- non-alphanumeric character, upper-case, then drop a leading LG prefix only
-- when the remainder is exactly one code long (a code may itself start "LG").
CREATE OR REPLACE FUNCTION public.normalize_league_code(p_raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN length(v) = 10 AND left(v, 2) = 'LG' THEN substr(v, 3)
    ELSE v
  END
  FROM (SELECT upper(regexp_replace(coalesce(p_raw, ''), '[^A-Za-z0-9]', '', 'g')) AS v) s;
$$;

GRANT EXECUTE ON FUNCTION public.normalize_league_code(text) TO anon, authenticated, service_role;

-- Entropy comes from gen_random_uuid() rather than random(): the code is an
-- invite secret. Bytes 0-5 and 10-11 of a v4 uuid carry no version/variant
-- bits, and 256 is a multiple of 32, so `byte % 32` is uniform.
CREATE OR REPLACE FUNCTION public.generate_league_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path TO 'public'
AS $$
DECLARE
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_code text := '';
  i int;
BEGIN
  FOREACH i IN ARRAY ARRAY[0, 1, 2, 3, 4, 5, 10, 11] LOOP
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  END LOOP;
  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_league_code() FROM PUBLIC, anon, authenticated;

-- Returns the league's code, creating it on first use. Safe under concurrency:
-- a race on league_id is absorbed by ON CONFLICT, a collision on code retries.
CREATE OR REPLACE FUNCTION public.ensure_league_code(p_league_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_code text;
  v_attempt int := 0;
BEGIN
  SELECT lc.code INTO v_code FROM public.league_codes lc WHERE lc.league_id = p_league_id;
  IF FOUND THEN RETURN v_code; END IF;

  LOOP
    v_attempt := v_attempt + 1;
    BEGIN
      INSERT INTO public.league_codes (league_id, code)
      VALUES (p_league_id, public.generate_league_code())
      ON CONFLICT (league_id) DO NOTHING;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 10 THEN RAISE EXCEPTION 'league.code_unavailable'; END IF;
    END;
  END LOOP;

  SELECT lc.code INTO v_code FROM public.league_codes lc WHERE lc.league_id = p_league_id;
  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_league_code(uuid) FROM PUBLIC, anon, authenticated;
-- Server-side tooling (fixtures, MCP) may issue codes; clients go through get_league_code.
GRANT EXECUTE ON FUNCTION public.ensure_league_code(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Identity helpers used by policies and RPCs.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_league_registrant(p_league_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.league_registrations r
     WHERE r.league_id = p_league_id
       AND r.profile_id = auth.uid()
       AND r.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_league_registrant(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_league_registrant(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_league_owner(p_league_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.leagues l
     WHERE l.id = p_league_id
       AND l.owner_principal_id = public.principal_for_user(auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_league_owner(uuid) FROM PUBLIC, anon, authenticated;

-- The PIN of the league's open lobby, if any. Only a lobby is joinable.
CREATE OR REPLACE FUNCTION public.league_live_pin(p_league_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT s.code
    FROM public.competitions c
    JOIN public.sessions s ON s.id = c.session_id
   WHERE c.league_id = p_league_id
     AND c.status = 'lobby_open'
     AND s.status = 'lobby'
   ORDER BY c.created_at DESC
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.league_live_pin(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Visibility gate: active registrants can see their (private) league.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_view_league(p_league_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.leagues l
     WHERE l.id = p_league_id
       AND (
         l.visibility = 'public'
         OR l.owner_principal_id = public.principal_for_user(auth.uid())
         OR public.is_admin()
         OR public.is_active_league_registrant(l.id)
       )
  );
$$;

GRANT EXECUTE ON FUNCTION public.can_view_league(uuid) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Leagues read policies (security fix).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "leagues read all" ON public.leagues;
DROP POLICY IF EXISTS "leagues read public" ON public.leagues;

DROP POLICY IF EXISTS "leagues manage own" ON public.leagues;
CREATE POLICY "leagues manage own"
ON public.leagues FOR ALL TO authenticated
USING (owner_principal_id = public.current_principal_id())
WITH CHECK (owner_principal_id = public.current_principal_id());

DROP POLICY IF EXISTS "leagues read public anon" ON public.leagues;
CREATE POLICY "leagues read public anon"
ON public.leagues FOR SELECT TO anon
USING (visibility = 'public'::public.league_visibility);

DROP POLICY IF EXISTS "leagues read visible" ON public.leagues;
CREATE POLICY "leagues read visible"
ON public.leagues FOR SELECT TO authenticated
USING (
  visibility = 'public'::public.league_visibility
  OR public.is_admin()
  OR public.is_active_league_registrant(id)
);

-- Post-application verification (read-only, safe to re-run):
--   SELECT policyname, roles, cmd FROM pg_policies WHERE tablename = 'leagues';
--     -- no "leagues read all"; "leagues read public anon" TO {anon}
--   SELECT public.normalize_league_code('lg-7kq2-xmp4');   -- 7KQ2XMP4
