import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { csvCell, summarize, type Report, type Run } from "./model";
import { PlayerAvatar } from "../PlayerAvatar";
import { useState, useMemo } from "react";
export function SessionReport({
  run,
  owner,
  back,
  again,
}: {
  run: Run;
  owner: string;
  back: () => void;
  again?: () => void;
}) {
  const result = useQuery({
    queryKey: ["host-report", owner, run.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("host_session_report", { p_session: run.id });
      if (error || !data) throw error || Error("Unavailable");
      return data as unknown as Report;
    },
  });
  return (
    <>
      <button onClick={back}>← Session history</button>
      {result.isError ? (
        <button onClick={() => result.refetch()}>Report unavailable · Retry</button>
      ) : result.data ? (
        <Results data={result.data} run={run} again={again} />
      ) : (
        <p>Loading results…</p>
      )}
    </>
  );
}
export function Results({ run, data, again }: { run: Run; data: Report; again?: () => void }) {
  const { players, teams, questions, response } = useMemo(() => summarize(run, data), [run, data]);
  const [search, setSearch] = useState("");
  const names = new Map(players.map((p) => [p.id, p.nickname]));
  const labels = new Map(questions.map((q) => [q.id, q.label]));
  function csv() {
    const lines = [
      ["Rank", "Player", "Team", "Points", "Answers", "Accuracy on graded responses", "Avg time"],
      ...players.map((p) => [
        p.rank,
        p.nickname,
        teams.find((t) => t.id === p.team)?.name,
        p.score,
        p.rows.length,
        p.accuracy,
        p.time,
      ]),
      [],
      ["Team", "Points"],
      ...teams.map((t) => [t.name, t.score]),
      [],
      ["Question", "Responses", "Correct", "Accuracy", "Avg time"],
      ...questions.map((q) => [
        q.label,
        q.rows.length,
        q.graded ? q.correct : "—",
        q.accuracy,
        q.time,
      ]),
      [],
      ["Question", "Player", "Answer", "Points", "Time (ms)"],
      ...data.answers.map((a) => [labels.get(a.q), names.get(a.p), response(a), a.points, a.ms]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + lines.map((line) => line.map(csvCell).join(",")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    a.download = "BrainBolt-" + run.code + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <div className="hub-report">
      <h1>{data.title || "Session " + run.code}</h1>
      <p>
        {new Date(run.created_at).toLocaleString()} · PIN {run.code} · {players.length} players
      </p>
      <nav>
        <button onClick={csv}>Export CSV</button>
        <button onClick={() => window.print()}>Print / Save PDF</button>
        {again && (
          <button className="primary" onClick={again}>
            Host again
          </button>
        )}
      </nav>
      {!data.snapshot && (
        <p>
          Older game · Question wording and options reflect the current quiz and may have changed.
        </p>
      )}
      {!data.answers.length && <p>No answer records are available for this session.</p>}
      {teams.length > 0 && (
        <section>
          <h2>Team standings</h2>
          {teams.map((t) => (
            <div className="hr" key={t.id}>
              {t.name}
              <b>{t.score.toLocaleString()} pts</b>
            </div>
          ))}
        </section>
      )}
      <div className="hub-grid">
        <section>
          <h2>Full leaderboard</h2>
          <small>Accuracy uses submitted graded answers. Expand a player for details.</small>
          <input
            placeholder="Find a player"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {!players.length && <p>No player records available.</p>}
          {players.map((p) => (
            <details
              key={p.id}
              className={p.nickname.toLowerCase().includes(search.toLowerCase()) ? "" : "filtered"}
            >
              <summary className="hr">
                <b>#{p.rank}</b>
                <PlayerAvatar size={40} avatarId={p.avatar_id} seed={p.id} />
                <div>
                  {p.nickname}
                  <small>
                    {p.rows.length} answers · {p.accuracy} · {p.time} avg
                  </small>
                </div>
                <b>{p.score.toLocaleString()} ›</b>
              </summary>
              {p.rows.map((a) => (
                <p key={a.q}>
                  {labels.get(a.q)}
                  <small>
                    {response(a)} · {a.points} pts {a.ms != null && " · " + a.ms + " ms"}
                  </small>
                </p>
              ))}
            </details>
          ))}
        </section>
        <section>
          <h2>By question</h2>
          {questions.map((q, i) => {
            const counts = new Map<string, number>();
            for (const a of q.rows) {
              const label = response(a);
              counts.set(label, (counts.get(label) ?? 0) + 1);
            }
            return (
              <details key={q.id}>
                <summary>
                  {i + 1}. {q.label}
                  <small>
                    {q.skipped
                      ? "Skipped"
                      : q.rows.length
                        ? q.rows.length +
                          " answers · " +
                          q.time +
                          " avg" +
                          (q.graded ? " · " + q.correct + "/" + q.graded + " right" : "")
                        : "No recorded answers"}
                  </small>
                  {q.graded > 0 && <progress value={q.correct} max={q.graded} />}
                </summary>
                {[...counts]
                  .sort((a, b) => b[1] - a[1])
                  .map(([title, n]) => (
                    <div className="hr" key={title}>
                      {title}
                      <b>{n}</b>
                    </div>
                  ))}
              </details>
            );
          })}
        </section>
      </div>
    </div>
  );
}
