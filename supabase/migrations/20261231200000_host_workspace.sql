-- Shared presentation controls only. Personal preferences and historical
-- prompts must never be embedded in the public session stream.
alter table public.sessions add column live_controls jsonb check
 (jsonb_typeof(live_controls)='object' and octet_length(live_controls::text)<1024);
create table public.host_preferences(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 settings jsonb not null check(jsonb_typeof(settings)='object' and octet_length(settings::text)<4096)
);
alter table public.host_preferences enable row level security;
revoke all on public.host_preferences from public,anon,authenticated;
grant select,insert,update on public.host_preferences to authenticated;
create policy "Own host settings" on public.host_preferences for all to authenticated
 using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));

create schema if not exists private;
create table private.host_question_labels(
 session_id uuid primary key references public.sessions(id) on delete cascade,
 title text, labels jsonb not null
);
revoke all on private.host_question_labels from public,anon,authenticated;
alter table private.host_question_labels enable row level security;
create function private.save_host_labels() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.host_question_labels
 select new.id,z.title,coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'text',q.text,'kind',q.question_type,'options',q.options) order by q.position)
 from public.questions q where q.quiz_id=z.id and (new.question_order is null or new.question_order::jsonb ? q.id::text)),'[]'::jsonb)
 from public.quizzes z where z.id=new.quiz_id;
 return new;
end; $$;
revoke all on function private.save_host_labels() from public,anon,authenticated;
create trigger host_labels after insert on public.sessions for each row execute function private.save_host_labels();

create function public.host_session_report(p_session uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'title',coalesce(h.title,z.title),'snapshot',h.session_id is not null,
 'questions',coalesce(h.labels,(select jsonb_agg(jsonb_build_object('id',q.id,'text',q.text,'kind',q.question_type,'options',q.options) order by q.position)
 from public.questions q where q.quiz_id=s.quiz_id and (s.question_order is null or s.question_order::jsonb ? q.id::text)),'[]'::jsonb),
 'players',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'nickname',p.nickname,'avatar_id',p.avatar_id,'joined_at',p.joined_at,'score',p.score,'team',p.team_id)) from public.participants p where p.session_id=s.id),'[]'::jsonb),
 'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name)) from public.teams t where t.session_id=s.id),'[]'::jsonb),
 'answers',coalesce((select jsonb_agg(jsonb_build_object('p',a.participant_id,'q',a.question_id,'ok',a.is_correct,'ms',a.response_ms,'points',a.points,'choice',a.selected_index,'text',a.text_submission,'value',a.answer_value)) from public.answers a where a.session_id=s.id),'[]'::jsonb)
 ) from public.sessions s left join private.host_question_labels h on h.session_id=s.id left join public.quizzes z on z.id=s.quiz_id
 where s.id=p_session and s.host_id=auth.uid() and s.status='ended'
$$;
revoke all on function public.host_session_report(uuid) from public,anon;
grant execute on function public.host_session_report(uuid) to authenticated;
