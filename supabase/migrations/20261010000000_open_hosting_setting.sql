-- Open Hosting Mode — admin-controlled platform switch allowing all
-- authenticated users to host quizzes without individual approval or credits.
--
-- Design:
--   1. platform_settings.open_hosting_enabled (boolean, default false)
--      Singleton row (id = 1) already exists and is readable by authenticated
--      users via "platform_settings public read".
--   2. public.is_open_hosting_enabled() — STABLE helper reading the singleton.
--   3. public.admin_set_open_hosting(p_enabled boolean) — admin-only RPC
--      mirroring admin_set_arena_open(p_open boolean).
--   4. Update public.is_authorized_host(), public.enforce_host_authorization(),
--      and public.can(...) so that when open_hosting_enabled = true:
--        * every authenticated user passes host capability + RLS write checks
--        * session creation does not consume single/bundle host credits
--      Existing user_roles and host_authorizations remain untouched, so
--      toggling open hosting OFF immediately restores approval-gated hosting.

-- ---------------------------------------------------------------------------
-- 1. platform_settings column
-- ---------------------------------------------------------------------------
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS open_hosting_enabled boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- 2. Helper: is_open_hosting_enabled()
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_open_hosting_enabled()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT open_hosting_enabled FROM public.platform_settings WHERE id = 1),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Admin RPC: admin_set_open_hosting(p_enabled boolean)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_open_hosting(p_enabled boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  INSERT INTO public.platform_settings (id, open_hosting_enabled, updated_at, updated_by)
  VALUES (1, COALESCE(p_enabled, false), now(), auth.uid())
  ON CONFLICT (id) DO UPDATE
     SET open_hosting_enabled = EXCLUDED.open_hosting_enabled,
         updated_at = now(),
         updated_by = auth.uid();
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_open_hosting(boolean) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Host predicate: is_authorized_host()
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_authorized_host()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL
     AND (
       public.has_role(auth.uid(), 'admin')
       OR public.has_role(auth.uid(), 'host')
       OR public.has_active_host_authorization(auth.uid())
       OR public.is_open_hosting_enabled()
     );
$$;

-- ---------------------------------------------------------------------------
-- 5. Session creation trigger: enforce_host_authorization()
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_host_authorization()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_row public.host_authorizations%ROWTYPE;
BEGIN
  IF public.has_role(NEW.host_id, 'admin')
     OR public.has_role(NEW.host_id, 'host')
     OR public.is_open_hosting_enabled() THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_row FROM public.host_authorizations
   WHERE profile_id = NEW.host_id
     AND status = 'active'
     AND (starts_at IS NULL OR starts_at <= now())
     AND (
       (authorization_type = 'time' AND (expires_at IS NULL OR expires_at > now()))
       OR (authorization_type IN ('single','bundle') AND COALESCE(remaining_sessions,0) > 0)
     )
   ORDER BY CASE WHEN authorization_type = 'time' THEN 0 ELSE 1 END,
            COALESCE(remaining_sessions, 999999) ASC, created_at ASC
   LIMIT 1 FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hosting not authorized. Contact the administrator.' USING ERRCODE = '42501';
  END IF;

  IF v_row.authorization_type IN ('single','bundle') THEN
    UPDATE public.host_authorizations
       SET remaining_sessions = GREATEST(COALESCE(remaining_sessions,0) - 1, 0),
           status = CASE WHEN COALESCE(remaining_sessions,0) - 1 <= 0
                         THEN 'consumed'::public.host_auth_status ELSE status END
     WHERE id = v_row.id;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Capability resolver: public.can(p_principal, p_action, p_resource)
-- ---------------------------------------------------------------------------
-- Preserves all Phase 10 AI Quiz Preparation arms and extends v_host with
-- public.is_open_hosting_enabled().
CREATE OR REPLACE FUNCTION public.can(p_principal uuid, p_action text, p_resource uuid DEFAULT null::uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare
  v_user  uuid;
  v_admin boolean;
  v_host  boolean;
  v_owner boolean := false;
begin
  if p_principal is null then
    return false;
  end if;

  select p.user_id into v_user
  from public.principals p
  where p.type = 'user' and (p.id = p_principal or p.user_id = p_principal)
  limit 1;

  if v_user is null then
    v_user := p_principal;
  end if;

  v_admin := public.has_role(v_user, 'admin');

  if p_action like 'admin.%' then
    return v_admin;
  end if;

  v_host := v_admin
         or public.has_role(v_user, 'host')
         or public.has_active_host_authorization(v_user)
         or public.is_open_hosting_enabled();

  if p_action in ('quiz.create','competition.create','league.create','branding.create','session.host','ai.prep_upload') then
    return v_host;
  end if;

  if p_resource is null then
    return false;
  end if;

  if p_action in ('quiz.edit','quiz.delete') then
    select exists (
      select 1 from public.quizzes q
      where q.id = p_resource
        and q.owner_principal_id = public.principal_for_user(v_user)
    ) into v_owner;
  elsif p_action = 'competition.manage' then
    select exists (
      select 1 from public.competitions c
      where c.id = p_resource
        and c.owner_principal_id = public.principal_for_user(v_user)
    ) into v_owner;
  elsif p_action = 'league.manage' then
    select exists (
      select 1 from public.leagues l
      where l.id = p_resource
        and l.owner_principal_id = public.principal_for_user(v_user)
    ) into v_owner;
  elsif p_action = 'branding.manage' then
    select exists (
      select 1 from public.branding_profiles b
      where b.id = p_resource
        and b.owner_principal_id = public.principal_for_user(v_user)
    ) into v_owner;
  elsif p_action = 'session.manage' then
    select exists (select 1 from public.sessions s where s.id = p_resource and s.host_id = v_user) into v_owner;
  elsif p_action like 'ai.%' then
    if p_action = 'ai.generate_questions' then
      select exists (
        select 1 from public.quizzes q
        where q.id = p_resource
          and q.owner_principal_id = public.principal_for_user(v_user)
      ) into v_owner;
    else
      return false;
    end if;
  elsif p_action like 'ai.prep.%' then
    -- Phase 10 AI Quiz Preparation: prep capabilities are owner-scoped.
    -- Ownership is resolved via prep_jobs.owner_principal_id directly so that
    -- topic-based jobs (no document) are covered.
    if p_action = 'ai.prep_document' then
      select exists (
        select 1 from public.prep_documents d
        where d.id = p_resource
          and d.owner_principal_id = public.principal_for_user(v_user)
      ) into v_owner;
    elsif p_action = 'ai.prep_job' or p_action = 'ai.prep_generate' then
      select exists (
        select 1 from public.prep_jobs j
        where j.id = p_resource
          and j.owner_principal_id = public.principal_for_user(v_user)
      ) into v_owner;
    elsif p_action = 'ai.prep_publish' then
      select exists (
        select 1 from public.prep_drafts df
        join public.prep_jobs j on j.id = df.job_id
        where df.id = p_resource
          and j.owner_principal_id = public.principal_for_user(v_user)
      ) into v_owner;
    else
      return false;
    end if;
  else
    return false;
  end if;

  return v_owner and v_host;
end;
$$;

REVOKE ALL ON FUNCTION public.can(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can(uuid, text, uuid) TO service_role;
