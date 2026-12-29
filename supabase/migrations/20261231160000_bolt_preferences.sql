-- Optional account defaults. No messages, answer keys or results are copied here.
create table public.bolt_preferences (
  owner uuid primary key references auth.users(id) on delete cascade,
  style text not null check (style in ('Balanced','Simpler','More detail','Harder')),
  focus text not null check (focus in ('Understanding','Recall','Speed','Exam prep')),
  use_results boolean not null default false
);
alter table public.bolt_preferences enable row level security;
revoke all on public.bolt_preferences from public, anon, authenticated;
grant select,insert,update,delete on public.bolt_preferences to authenticated;
create policy "Manage own Bolt preferences" on public.bolt_preferences
  for all to authenticated
  using (owner = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false')
  with check (owner = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false');
