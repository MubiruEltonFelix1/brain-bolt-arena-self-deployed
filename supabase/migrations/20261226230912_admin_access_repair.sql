-- Callers may only check their own permissions. Keep arbitrary-principal
-- checks and health detail reports behind the authenticated server handlers.
CREATE OR REPLACE FUNCTION public.can(p_action text, p_resource uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.can(auth.uid(), p_action, p_resource);
$$;
REVOKE ALL ON FUNCTION public.can(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can(text, uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.can(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can(uuid, text, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION
  public.admin_health_answer_gaps(integer,integer),
  public.admin_health_slow_questions(integer,integer),
  public.admin_health_stuck_lobby_sessions(integer),
  public.admin_health_frozen_active_sessions(integer)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.admin_health_answer_gaps(integer,integer),
  public.admin_health_slow_questions(integer,integer),
  public.admin_health_stuck_lobby_sessions(integer),
  public.admin_health_frozen_active_sessions(integer)
TO service_role;

-- The overview checks is_admin() using the requesting user's JWT.
REVOKE EXECUTE ON FUNCTION public.admin_health_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_health_overview() TO authenticated;
NOTIFY pgrst, 'reload schema';
