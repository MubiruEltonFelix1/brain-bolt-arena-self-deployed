alter table public.sessions add column if not exists live_environment jsonb;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('live-scenes','live-scenes',true,3145728,array['image/webp','image/png','image/jpeg'])
on conflict(id) do nothing;

create policy "Room host adds live artwork" on storage.objects for insert to authenticated
with check(bucket_id='live-scenes' and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.]webp$'
  and exists(select 1 from public.sessions s where s.id::text=split_part(name,'/',1)
    and s.host_id=auth.uid() and s.status in ('lobby','active')));

create or replace function public.set_live_environment(p_session uuid,p_config jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_config is null or jsonb_typeof(p_config)<>'object' or octet_length(p_config::text)>1024
 or coalesce(p_config->>'theme','') not in ('island','music','earth','football','nature','custom')
 or coalesce(p_config->>'accent','') !~ '^#[0-9a-fA-F]{6}$'
 or coalesce(p_config->>'dim','') !~ '^(1[5-9]|[2-7][0-9]|8[0-5])$'
 or length(coalesce(p_config->>'event',''))>40
 or coalesce(p_config->>'photo','') !~ '^([0-9a-f-]{36}[.]webp)?$'
 or coalesce(p_config->>'logo','') !~ '^([0-9a-f-]{36}[.]webp)?$'
 then return false; end if;
 update public.sessions set live_environment=jsonb_build_object(
 'theme',p_config->>'theme','accent',p_config->>'accent','dim',(p_config->>'dim')::int,
 'event',p_config->>'event','photo',p_config->>'photo','logo',p_config->>'logo')
 where id=p_session and host_id=auth.uid() and status in ('lobby','active');
 return found;
end; $$;
revoke all on function public.set_live_environment(uuid,jsonb) from public,anon;
grant execute on function public.set_live_environment(uuid,jsonb) to authenticated;
