-- Phase 10. Metadata only. Run in the SQL editor for the intended deployment.
-- No application data is read. A matching signature does not test RLS or UI behavior.
with expected(section,signature,caller) as (values
  ('Admin access','is_admin()','authenticated'),
  ('AI and Health','can(text,uuid)','authenticated'),
  ('Server permissions','can(uuid,text,uuid)','service_role'),
  ('Overview','admin_platform_stats()','authenticated'),
  ('Live','admin_live_sessions()','authenticated'),
  ('Users','admin_list_users(text)','authenticated'),
  ('Users','admin_host_stats()','authenticated'),
  ('Users','admin_list_host_requests(host_request_status)','authenticated'),
  ('Users','admin_set_open_hosting(boolean)','authenticated'),
  ('Analytics','admin_stats_timeseries(integer)','authenticated'),
  ('Analytics','admin_stats_hours(integer)','authenticated'),
  ('Analytics','admin_session_funnel()','authenticated'),
  ('Analytics','admin_question_type_stats()','authenticated'),
  ('Analytics','admin_top_quizzes(integer)','authenticated'),
  ('Analytics','admin_top_hosts(integer)','authenticated'),
  ('Arena stats','admin_arena_stats(integer)','authenticated'),
  ('Featured quizzes','admin_arena_quizzes(text,text,integer,integer)','authenticated'),
  ('Featured quizzes','admin_featured_quiz_metadata_get(uuid)','authenticated'),
  ('Health','admin_health_overview()','authenticated'),
  ('Health','admin_health_answer_gaps(integer,integer)','service_role'),
  ('Health','admin_health_slow_questions(integer,integer)','service_role'),
  ('Health','admin_health_stuck_lobby_sessions(integer)','service_role'),
  ('Health','admin_health_frozen_active_sessions(integer)','service_role')
), resolved as (
  select *, to_regprocedure('public.' || signature) as fn from expected
)
select section,signature,caller,
  case when fn is null then 'missing'
       when not has_function_privilege(caller,fn,'EXECUTE') then 'check grant'
       else 'present' end as status
from resolved order by status,section,signature;
