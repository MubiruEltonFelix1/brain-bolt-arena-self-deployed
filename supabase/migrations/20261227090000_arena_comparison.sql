-- Compare a server-scored run against one best per other account.
create index if not exists arena_best_scores on public.arena_plays(quiz_id,profile_id,score desc) where profile_id is not null;
create or replace function public.arena_comparison(p_quiz_id uuid,p_result_id uuid,p_ticket text)
returns table(points integer, opponents bigint, beaten bigint)
language sql stable security definer set search_path = '' as $$
  with own as (
    select p.score from public.arena_plays p
    where p.quiz_id=p_quiz_id and (
      (p.result_id=p_result_id and p.profile_id=auth.uid())
      or exists (select from public.result_claims c where c.id=p.claim_id and c.token=p_ticket
        and c.kind='arena' and c.expires_at>now() and c.claimed_at is null and p.profile_id is null)
    ) limit 1
  ), best as (
    select max(score) as high from public.arena_plays
    where quiz_id=p_quiz_id and profile_id is not null and profile_id is distinct from auth.uid()
    group by profile_id
  )
  select own.score,count(best.high),count(*) filter(where best.high<own.score)
  from own left join best on true group by own.score
$$;
revoke all on function public.arena_comparison(uuid,uuid,text) from public;
grant execute on function public.arena_comparison(uuid,uuid,text) to anon,authenticated;
