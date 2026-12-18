-- Lobby Reactions — authenticated-participant reaction burst over the existing
-- private session:<uuid> broadcast channel.
--
-- Preserves Phase 9D.2 P0-A security invariant: clients still have NO INSERT
-- policy on realtime.messages. Only this SECURITY DEFINER RPC validates the
-- participant's secret token, checks session status = 'lobby' and an explicit
-- reaction allowlist, and emits 'lobby:reaction' via realtime.send().

CREATE OR REPLACE FUNCTION public.send_lobby_reaction(
  p_session_id uuid,
  p_participant_id uuid,
  p_secret_token text,
  p_reaction text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_nickname text;
BEGIN
  IF p_reaction IS NULL OR p_reaction NOT IN ('fire', 'bolt', 'clap', 'brain', 'party', 'eyes') THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.participant_secrets ps
     WHERE ps.participant_id = p_participant_id
       AND ps.secret_token = p_secret_token
  ) THEN
    RETURN false;
  END IF;

  SELECT p.nickname INTO v_nickname
    FROM public.participants p
    JOIN public.sessions s ON s.id = p.session_id
   WHERE p.id = p_participant_id
     AND p.session_id = p_session_id
     AND s.status = 'lobby';

  IF v_nickname IS NULL THEN
    RETURN false;
  END IF;

  BEGIN
    PERFORM realtime.send(
      jsonb_build_object(
        'participant_id', p_participant_id,
        'nickname', v_nickname,
        'reaction', p_reaction,
        'ts', floor(extract(epoch from now()) * 1000)::bigint
      ),
      'lobby:reaction',
      'session:' || p_session_id::text,
      true
    );
  EXCEPTION WHEN OTHERS THEN
    RETURN false;
  END;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_lobby_reaction(uuid, uuid, text, text) TO anon, authenticated;
