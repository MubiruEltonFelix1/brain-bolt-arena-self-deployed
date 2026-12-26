-- Preserve the open-hosting resolver. Match prep actions explicitly because
-- the earlier ai.% branch denied them before the ownership checks ran.
-- Publishing also requires ownership of the destination quiz.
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
  elsif p_action = 'ai.generate_questions' then
    select exists (
      select 1 from public.quizzes q
      where q.id = p_resource
        and q.owner_principal_id = public.principal_for_user(v_user)
    ) into v_owner;
  elsif p_action in ('ai.prep_document', 'ai.prep_job', 'ai.prep_generate', 'ai.prep_publish') then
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
        join public.quizzes q on q.id = df.quiz_id and q.owner_principal_id = j.owner_principal_id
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
