-- Group by owner internally. Public links refer only to published quiz IDs.
create function public.arena_discovery()
returns table(quiz_id uuid, creator_key text, recent_runs bigint)
language sql stable security definer set search_path = '' as $$
 with visible as (
   select q.id, q.owner_principal_id as owner
   from public.quizzes q join public.get_arena_quizzes() a on a.id=q.id
   where a.question_count>0
 ), runs as (
   select r.quiz_id, count(*) as n from public.competition_results r
   where r.session_id is null and r.completed_at >= now()-interval '14 days' and r.completed_at<=now()
   group by r.quiz_id
 )
 select v.id, case when v.owner is null then 'originals'
   else min(v.id::text) over(partition by v.owner) end, coalesce(r.n,0)
 from visible v left join runs r on r.quiz_id=v.id;
$$;
revoke all on function public.arena_discovery() from public;
grant execute on function public.arena_discovery() to anon, authenticated;
