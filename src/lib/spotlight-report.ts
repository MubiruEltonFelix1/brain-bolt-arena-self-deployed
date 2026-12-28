type Totals = {
  plays: number;
  fans: number;
  completed: number;
  abandoned: number;
  average: number | null;
  x: number;
  whatsapp: number;
  native: number;
  downloads: number;
};
export type Report = {
  version: number;
  size: number;
  maximum?: number;
  history: { started: number; finished: number; highest: number | null } | null;
  totals: Totals | null;
  daily: { day: string; plays: number; completed: number }[];
  scores: { score: number; plays: number }[];
  items: {
    slide: number;
    prompt: string;
    responses: number;
    wins: number;
    timeouts: number;
    seconds: number | null;
  }[];
};
export type Reports = { today: string; editions: Report[] };
export function totals(e: Report) {
  return (
    e.totals ?? {
      plays: 0,
      fans: 0,
      completed: 0,
      abandoned: 0,
      average: null,
      x: 0,
      whatsapp: 0,
      native: 0,
      downloads: 0,
    }
  );
}
export function rate(n: number, d: number) {
  return d ? Math.round((1000 * n) / d) / 10 + "%" : "—";
}
export function timeline(e: Report, today: string, days: number) {
  const byDay = new Map(e.daily.map((d) => [d.day, d]));
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.parse(today) - (days - 1 - i) * 86400000).toISOString().slice(0, 10);
    return byDay.get(day) ?? { day, plays: 0, completed: 0 };
  });
}
export function reportCsv(data: Reports, days: number, name = "Joshua Baraka") {
  const lines: string[] = [];
  function row(...values: (string | number | null)[]) {
    lines.push(
      values
        .map((v) => {
          let s = String(v ?? "");
          if (typeof v === "string" && /^\s*[=+@-]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        })
        .join(","),
    );
  }
  row(name, "Days", days, "Through (EAT)", data.today);
  row(
    "Edition",
    "Questions",
    "Plays",
    "Browsers",
    "Repeat plays",
    "Finished",
    "Completion",
    "Abandoned",
    "Abandonment",
    "Average score",
    "X clicks",
    "WhatsApp clicks",
    "Download requests",
    "Native shares",
    "All-time browsers",
    "All-time finishers",
    "Highest ever",
  );
  for (const e of data.editions) {
    const t = totals(e);
    row(
      e.version,
      e.size,
      t.plays,
      t.fans,
      t.plays - t.fans,
      t.completed,
      rate(t.completed, t.plays),
      t.abandoned,
      rate(t.abandoned, t.plays),
      t.average,
      t.x,
      t.whatsapp,
      t.downloads,
      t.native,
      e.history?.started ?? 0,
      e.history?.finished ?? 0,
      e.history?.highest ?? null,
    );
  }
  row("Edition", "Start day (EAT)", "Plays", "Completed");
  for (const e of data.editions)
    for (const d of timeline(e, data.today, days)) row(e.version, d.day, d.plays, d.completed);
  row("Edition", "Score", "Frequency");
  for (const e of data.editions) for (const s of e.scores) row(e.version, s.score, s.plays);
  row(
    "Edition",
    "Question",
    "Prompt",
    "Responses",
    "Correct",
    "Accuracy",
    "Timeouts",
    "Mean seconds excluding timeouts",
  );
  for (const e of data.editions)
    for (const i of e.items)
      row(
        e.version,
        i.slide + 1,
        i.prompt,
        i.responses,
        i.wins,
        rate(i.wins, i.responses),
        i.timeouts,
        i.seconds,
      );
  return lines.join("\r\n");
}
