import { rankPlayers } from "@/lib/ranking";
import { themes, initial, read } from "../live/environment-config";
export const base = {
  custom: { ...initial, theme: "custom" },
  theme: "island",
  view: "host",
  teamMode: false,
  gameMode: "standard",
  brandingProfileId: "",
  music: false,
  ticks: false,
  crowd: true,
  board: "1",
  auto: false,
  reading: 4,
  effects: true,
};
export type Settings = typeof base;
export function settings(raw: unknown): Settings {
  const out = { ...base };
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<Settings>;
  if (read(r.custom).theme === "custom") out.custom = read(r.custom);
  for (const k of ["music", "ticks", "crowd", "teamMode", "auto", "effects"] as const)
    if (typeof r[k] === "boolean") out[k] = r[k];
  if (themes.some((t) => t[0] === r.theme)) out.theme = r.theme!;
  if (["host", "presenter", "projector"].includes(r.view!)) out.view = r.view!;
  if (["1", "3", "0"].includes(r.board!)) out.board = r.board!;
  if ([4, 6, 8, 10].includes(r.reading!)) out.reading = r.reading!;
  if (r.gameMode === "confidence_level") out.gameMode = r.gameMode;
  if (typeof r.brandingProfileId === "string") out.brandingProfileId = r.brandingProfileId;
  return out;
}
export function boardDue(frequency: string, index: number, last: boolean) {
  return frequency !== "0" && (frequency !== "3" || last || (index + 1) % 3 === 0);
}
export type Run = {
  id: string;
  quiz_id: string;
  code: string;
  status: string;
  created_at: string;
  team_mode: boolean;
  game_mode: string;
  branding_profile_id: string | null;
  live_controls: unknown;
  live_environment: unknown;
  show_crowd: boolean;
  question_order: unknown;
  skipped_question_ids: string[];
  quizzes: { title: string } | null;
  participants: { count: number }[];
  league_id: string | null;
};
type Answer = {
  p: string;
  q: string;
  ok: boolean;
  ms: number | null;
  points: number;
  choice: number | null;
  text: string | null;
  value: unknown;
};
type Question = { id: string; text: string; kind: string; options: string[] | null };
export type Report = {
  title: string;
  snapshot: boolean;
  players: {
    nickname: string;
    id: string;
    score: number;
    joined_at: string;
    avatar_id: string | null;
    team: string | null;
  }[];
  answers: Answer[];
  questions: Question[];
  teams: { id: string; name: string }[];
};
export function summarize(run: Pick<Run, "question_order" | "skipped_question_ids">, data: Report) {
  const skipped = new Set(run.skipped_question_ids);
  const labels = new Map(data.questions.map((q) => [q.id, q]));
  const order = Array.isArray(run.question_order)
    ? (run.question_order as string[])
    : Array.from(labels.keys());
  const byPlayer = new Map<string, Answer[]>(),
    byQuestion = new Map<string, Answer[]>();
  for (const a of data.answers) {
    if (!byPlayer.has(a.p)) byPlayer.set(a.p, []);
    if (!byQuestion.has(a.q)) byQuestion.set(a.q, []);
    byPlayer.get(a.p)!.push(a);
    byQuestion.get(a.q)!.push(a);
  }
  function metrics(rows: Answer[]) {
    const graded = rows.filter(
      (a) => !skipped.has(a.q) && labels.get(a.q)?.kind !== "feedback" && typeof a.ok === "boolean",
    );
    const correct = graded.filter((a) => a.ok).length;
    const timed = rows.flatMap((a) => (a.ms != null && a.ms >= 0 ? [a.ms] : []));
    return {
      rows,
      correct,
      graded: graded.length,
      accuracy: graded.length ? Math.round((correct * 100) / graded.length) + "%" : "—",
      time: timed.length
        ? (timed.reduce((a, b) => a + b, 0) / timed.length / 1000).toFixed(1) + "s"
        : "—",
    };
  }
  const players = rankPlayers(data.players).map((p) => ({
    ...p,
    ...metrics(byPlayer.get(p.id) ?? []),
  }));
  const questions = Array.from(new Set([...order, ...byQuestion.keys()])).map((id, i) => ({
    id,
    label: labels.get(id)?.text || "Question " + (i + 1),
    skipped: skipped.has(id),
    ...metrics(byQuestion.get(id) ?? []),
  }));
  const teams = data.teams
    .map((t) => ({
      ...t,
      score: players.filter((p) => p.team === t.id).reduce((n, p) => n + p.score, 0),
    }))
    .sort((a, b) => b.score - a.score);
  function response(a: Answer) {
    const q = labels.get(a.q);
    const options = q?.kind === "true_false" ? ["True", "False"] : q?.options;
    return (
      a.text ??
      (a.choice != null && a.choice >= 0 ? options?.[a.choice] : null) ??
      (a.value != null ? JSON.stringify(a.value) : "—")
    );
  }
  return { players, teams, questions, response };
}
export function csvCell(value: unknown) {
  const s = String(value ?? "");
  return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
}
