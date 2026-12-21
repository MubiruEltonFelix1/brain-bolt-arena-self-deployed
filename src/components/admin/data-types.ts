// Row shapes returned by the admin_* RPCs (see supabase/migrations). These
// RPCs are not all in the generated Supabase types, so sections cast to these.
// bigint/numeric columns arrive as JSON numbers.

export type PlatformStats = {
  total_players: number;
  total_quizzes: number;
  arena_quizzes: number;
  total_competitions: number;
  live_sessions: number;
  sessions_last_7d: number;
  arena_plays: number;
  results_last_7d: number;
  pending_host_requests: number;
  active_host_authorizations: number;
  expiring_authorizations: number;
};

/** admin_stats_timeseries(p_days): one row per day, no gaps. */
export type DailyStat = {
  day: string;
  new_players: number;
  sessions: number;
  participants: number;
  answers: number;
  results: number;
  avg_accuracy: number | null;
  avg_response_ms: number | null;
};

/** admin_stats_hours(p_days): 24 rows, hour 0-23 in the database timezone (UTC). */
export type HourStat = {
  hour: number;
  sessions: number;
  answers: number;
};

/** admin_live_sessions(): non-ended sessions, newest first, max 50. */
export type LiveSession = {
  id: string;
  code: string;
  status: string;
  title: string;
  created_at: string;
  participants: number;
};

export type FunnelStats = {
  total_sessions: number;
  completed_sessions: number;
  abandoned_sessions: number;
  completion_rate: number | null;
  avg_session_size: number | null;
  avg_duration_seconds: number | null;
};

export type QuestionTypeStat = {
  question_type: string;
  answers: number;
  accuracy: number | null;
};

export type TopQuiz = {
  id: string;
  title: string;
  plays: number;
  arena_publication_status: string;
  arena_admin_status: string;
  avg_score: number | null;
  avg_accuracy: number | null;
};

export type TopHost = {
  display_name: string;
  sessions: number;
};

/** admin_host_stats(): platform-wide hosting access breakdown. */
export type HostAccessStats = {
  active_hosts: number;
  expiring_soon: number;
  single_hosts: number;
  bundle_hosts: number;
  time_hosts: number;
};
