// Typed wrappers around the league RPCs.
//
// src/integrations/supabase/types.ts predates these functions and has no
// regeneration script, so calls go through one untyped seam here (the same
// precedent as play.$sessionId.tsx) and everything outside this file is typed.
// Every wrapper throws the original error so callers can use toastLeagueError.

import { supabase } from "@/integrations/supabase/client";
import type { RegistrationStatus } from "@/lib/leagues/registration";
import type { LeagueStatus } from "@/lib/leagues/season";

export type { LeagueStatus } from "@/lib/leagues/season";
export type { RegistrationStatus } from "@/lib/leagues/registration";
export type LeagueVisibility = "public" | "private";
export type GameMode = "standard" | "confidence_level";

export type LeaguePublic = {
  id: string;
  name: string;
  description: string | null;
  season: string | null;
  visibility: LeagueVisibility;
  status: LeagueStatus;
  effective_status: LeagueStatus;
  start_date: string | null;
  end_date: string | null;
  cover_image_url: string | null;
  points_first: number;
  points_second: number;
  points_third: number;
  points_participation: number;
  archived_at: string | null;
  is_owner: boolean;
  registered_count: number;
  matchdays_played: number;
  viewer_registration_status: RegistrationStatus | null;
  registration_open: boolean;
  requires_code: boolean;
  live_pin: string | null;
};

export type LeagueMatchday = {
  competition_id: string;
  matchday: number;
  quiz_id: string;
  quiz_title: string | null;
  status: "draft" | "scheduled" | "lobby_open" | "running" | "completed" | "cancelled";
  is_matchday: boolean;
  player_count: number;
  scheduled_start_at: string | null;
  started_at: string | null;
  completed_at: string | null;
};

export type LeagueTableRow = {
  standing_position: number;
  profile_id: string;
  display_name: string;
  avatar_id: string | null;
  league_points: number;
  competitions_played: number;
  wins: number;
  podiums: number;
  total_score: number;
  avg_accuracy: number | null;
  is_registered: boolean;
};

export type LeagueRegistrant = {
  profile_id: string;
  display_name: string;
  avatar_id: string | null;
  status: RegistrationStatus;
  registered_at: string;
  status_changed_at: string;
  games_played: number;
};

export type LeagueCodePreview = {
  league_id: string;
  code: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  visibility: LeagueVisibility;
  effective_status: LeagueStatus;
  start_date: string | null;
  end_date: string | null;
  registered_count: number;
  viewer_registration_status: RegistrationStatus | null;
  registration_open: boolean;
  live_pin: string | null;
};

export type PublicLeagueSummary = {
  id: string;
  name: string;
  description: string | null;
  cover_image_url: string | null;
  effective_status: LeagueStatus;
  start_date: string | null;
  end_date: string | null;
  registered_count: number;
  matchdays_played: number;
  viewer_registration_status: RegistrationStatus | null;
  is_live: boolean;
};

export type MyLeague = {
  league_id: string;
  name: string;
  status: LeagueStatus;
  archived_at: string | null;
  standing_position: number | null;
  league_points: number;
  competitions_played: number;
  last_played_at: string | null;
};

export type SessionLeagueContext = {
  league_id: string;
  league_name: string;
  visibility: LeagueVisibility;
  effective_status: LeagueStatus;
  viewer_registration_status: RegistrationStatus | null;
  registration_open: boolean;
};

export type MatchdayStart = {
  competition_id: string;
  session_id: string;
  code: string;
  created: boolean;
};

type RpcResult = { data: unknown; error: unknown };

async function call(fn: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = (await (
    supabase as unknown as {
      rpc: (f: string, a?: Record<string, unknown>) => PromiseLike<RpcResult>;
    }
  ).rpc(fn, args)) as RpcResult;
  if (error) throw error;
  return data;
}

async function rows<T>(fn: string, args?: Record<string, unknown>): Promise<T[]> {
  const data = await call(fn, args);
  return (Array.isArray(data) ? data : data == null ? [] : [data]) as T[];
}

async function first<T>(fn: string, args?: Record<string, unknown>): Promise<T | null> {
  return (await rows<T>(fn, args))[0] ?? null;
}

export const getLeaguePublic = (leagueId: string) =>
  first<LeaguePublic>("get_league_public", { p_league_id: leagueId });

export const getLeagueMatchdays = (leagueId: string) =>
  rows<LeagueMatchday>("get_league_matchdays", { p_league_id: leagueId });

export const getLeagueTable = (leagueId: string, registeredOnly: boolean) =>
  rows<LeagueTableRow>("get_league_table", {
    p_league_id: leagueId,
    p_registered_only: registeredOnly,
  });

export const registerForLeague = async (leagueId: string, code?: string | null) =>
  (await call("register_for_league", {
    p_league_id: leagueId,
    p_code: code ?? null,
  })) as RegistrationStatus;

export const withdrawFromLeague = async (leagueId: string) =>
  (await call("withdraw_from_league", { p_league_id: leagueId })) as RegistrationStatus;

export const getLeagueRegistrants = (leagueId: string) =>
  rows<LeagueRegistrant>("get_league_registrants", { p_league_id: leagueId });

export const setRegistrantStatus = async (
  leagueId: string,
  profileId: string,
  status: "active" | "removed",
) =>
  (await call("set_league_registrant_status", {
    p_league_id: leagueId,
    p_profile_id: profileId,
    p_status: status,
  })) as RegistrationStatus;

export const getLeagueCode = async (leagueId: string) =>
  (await call("get_league_code", { p_league_id: leagueId })) as string;

export const rotateLeagueCode = async (leagueId: string) =>
  (await call("rotate_league_code", { p_league_id: leagueId })) as string;

export const resolveLeagueCode = (code: string) =>
  first<LeagueCodePreview>("resolve_league_code", { p_code: code });

export const listPublicLeagues = () => rows<PublicLeagueSummary>("list_public_leagues");

export const getMyLeagues = () => rows<MyLeague>("get_my_leagues");

export const getSessionLeagueContext = (sessionId: string) =>
  first<SessionLeagueContext>("get_session_league_context", { p_session_id: sessionId });

export const startLeagueMatchday = async (leagueId: string, quizId: string, gameMode: GameMode) => {
  const row = await first<MatchdayStart>("start_league_matchday", {
    p_league_id: leagueId,
    p_quiz_id: quizId,
    p_game_mode: gameMode,
  });
  if (!row) throw new Error("league.matchday_unavailable");
  return row;
};

export const cancelLeagueMatchday = async (competitionId: string) =>
  (await call("cancel_league_matchday", { p_competition_id: competitionId })) as boolean;
