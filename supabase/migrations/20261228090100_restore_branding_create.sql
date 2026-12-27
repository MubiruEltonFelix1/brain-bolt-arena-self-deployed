-- 4c. branding_profiles INSERT: principal-aware WITH CHECK (create rule kept)
DROP POLICY IF EXISTS "Owner can insert own branding" ON public.branding_profiles;
CREATE POLICY "Owner can insert own branding"
ON public.branding_profiles FOR INSERT TO authenticated
WITH CHECK (
  owner_principal_id = public.current_principal_id()
  AND public.can('branding.create')
);
