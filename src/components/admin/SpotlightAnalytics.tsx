import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthUser } from "@/hooks/use-auth-user";
import { poster } from "@/lib/baraka";
import { type Reports, rate, reportCsv, timeline, totals } from "@/lib/spotlight-report";
import {
  Panel,
  StatGrid,
  StatCard,
  DataTable,
  Toolbar,
  RefreshButton,
  Segmented,
  ErrorBanner,
  TableSkeleton,
} from "./ui";

export function SpotlightAnalytics() {
  const [selected, choose] = useState(0);
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-5">
        {["Joshua Baraka", "2026 Rewind", "Premier League 2026"].map((name, i) => (
          <button
            key={name}
            aria-pressed={selected === i}
            onClick={() => choose(i)}
            className="rounded-full border px-4 py-2 font-bold aria-pressed:bg-volt aria-pressed:text-black"
          >
            {name}
          </button>
        ))}
      </div>
      <Campaign key={selected} selected={selected} />
    </>
  );
}
function Campaign({ selected }: { selected: number }) {
  const rewind = selected === 1,
    premier = selected === 2;
  const name = premier ? "Premier League 2026" : rewind ? "2026 Rewind" : "Joshua Baraka";
  const { user } = useAuthUser();
  const [days, period] = useState(30),
    [version, select] = useState(0);
  const stats = useQuery({
    queryKey: ["admin-spotlight", user?.id, selected, days],
    enabled: !!user,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        (premier
          ? "admin_premier_stats"
          : rewind
            ? "admin_rewind_stats"
            : "admin_spotlight_stats") as never,
        { p_days: days } as never,
      );
      if (error || !data) throw new Error("Report unavailable");
      return data as unknown as Reports;
    },
  });
  const data = stats.data;
  if (stats.isError)
    return (
      <ErrorBanner
        message="Unable to load Spotlight analytics."
        onRetry={() => void stats.refetch()}
      />
    );
  if (!data) return <TableSkeleton rows={5} />;
  const e = data.editions.find((x) => x.version === version) ?? data.editions[0];
  if (!e) return <p>No published editions.</p>;
  const t = totals(e);
  const daily = timeline(e, data.today, days);
  const peak = Math.max(1, ...daily.map((d) => d.plays));
  const maxScoreCount = Math.max(1, ...e.scores.map((s) => s.plays));
  const answered = e.items.reduce((a, i) => a + i.responses - i.timeouts, 0);
  const elapsed = e.items.reduce((a, i) => a + (i.seconds ?? 0) * (i.responses - i.timeouts), 0);
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(["\uFEFF", reportCsv(data!, days, name)], { type: "text/csv;charset=utf-8" }),
    );
    link.download =
      (premier ? "premier-" : rewind ? "rewind-" : "baraka-") +
      days +
      "days-" +
      data!.today +
      ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  return (
    <div className="space-y-5 min-w-0">
      <Toolbar>
        <Segmented
          ariaLabel="Period"
          value={days}
          onChange={(v) => period(Number(v))}
          options={[7, 30, 90].map((value) => ({ value, label: value + " days" }))}
        />
        <RefreshButton
          onClick={() => void stats.refetch()}
          busy={stats.isFetching}
          updatedAt={stats.dataUpdatedAt}
        />
        <button
          onClick={download}
          className="bg-volt text-black font-bold rounded-xl px-4 py-3 text-sm"
        >
          Export all editions CSV
        </button>
      </Toolbar>
      <div className="flex flex-wrap gap-4 items-center rounded-2xl border border-white/10 bg-gradient-to-r from-cyan-950 to-card p-4">
        <img
          src={premier ? "/premier.jpg" : rewind ? "/rewind.webp" : poster}
          alt=""
          className="w-16 rounded-xl"
        />
        <div className="flex-1 min-w-44">
          <h2 className="text-xl font-bold">{name}</h2>
          <p className="text-sm text-white/75">
            All time · {e.history?.started ?? 0} browsers started · {e.history?.finished ?? 0}{" "}
            finished · Best{" "}
            {e.history?.highest == null ? "—" : e.history.highest + "/" + (e.maximum ?? e.size)}
          </p>
        </div>
        <select
          aria-label="Edition"
          className="bg-background border rounded-xl p-3"
          value={e.version}
          onChange={(ev) => select(Number(ev.target.value))}
        >
          {data.editions.map((x) => (
            <option key={x.version} value={x.version}>
              Edition {x.version} · {x.size} questions
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-foreground/70">
        Detailed tracking starts when analytics is enabled. Figures follow plays started in the
        selected period, in Kampala time. Each browser counts once per edition.
      </p>
      <StatGrid>
        <StatCard label="Plays" value={t.plays} hint={t.plays - t.fans + " repeat plays"} />
        <StatCard label="Unique browsers" value={t.fans} accent="cyan-jolt" />
        <StatCard
          label="Completion"
          value={rate(t.completed, t.plays)}
          hint={t.completed + " finished"}
        />
        <StatCard
          label="Abandonment"
          value={rate(t.abandoned, t.plays)}
          hint={t.abandoned + " unfinished · inactive 30 min+"}
          accent="pink-shock"
        />
        <StatCard
          label="Average score"
          value={t.average == null ? "—" : t.average + "/" + (e.maximum ?? e.size)}
          hint="Completed plays"
        />
        <StatCard
          label="Time per answer"
          value={answered ? (elapsed / answered).toFixed(1) + "s" : "—"}
          hint="Excludes timeouts"
        />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Daily engagement" eyebrow="Starts and finishes">
          {t.plays ? (
            <>
              <div className="h-36 flex gap-px items-end">
                {daily.map((d) => (
                  <div
                    key={d.day}
                    title={d.day + " · " + d.plays + " starts, " + d.completed + " finished"}
                    className="flex-1 flex flex-col justify-end h-full"
                  >
                    <div
                      className="bg-cyan-jolt"
                      style={{ height: (100 * (d.plays - d.completed)) / peak + "%" }}
                    />
                    <div className="bg-volt" style={{ height: (100 * d.completed) / peak + "%" }} />
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-xs py-2">
                <span>{daily[0].day}</span>
                <span>{data.today}</span>
              </div>
              <p className="text-xs">
                <span className="text-volt">■ Finished</span> ·{" "}
                <span className="text-cyan-jolt">■ Unfinished</span> · Peak {peak}
              </p>
            </>
          ) : (
            <p>No tracked starts in this period.</p>
          )}
        </Panel>
        <Panel title="Score distribution" eyebrow="Completed plays">
          <div className="space-y-2 max-h-52 overflow-auto">
            {!e.scores.length && <p>No tracked finishes yet.</p>}
            {e.scores.map((s) => (
              <div className="flex gap-3 items-center text-sm" key={s.score}>
                <span className="w-12">
                  {s.score}/{e.maximum ?? e.size}
                </span>
                <div className="flex-1">
                  <div
                    className="bg-volt rounded h-2"
                    style={{ width: (100 * s.plays) / maxScoreCount + "%" }}
                  />
                </div>
                {s.plays}
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel
        title={rewind || premier ? "Scorecard activity" : "Fan pass activity"}
        eyebrow="Button clicks do not confirm posts"
      >
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          {[
            ["X clicks", t.x],
            ["WhatsApp clicks", t.whatsapp],
            ["Download requests", t.downloads],
            ["Native shares", t.native],
          ].map(([label, value]) => (
            <div key={label} className="text-sm">
              <strong className="block text-xl text-cyan-jolt">{value}</strong>
              {label}
            </div>
          ))}
        </div>
      </Panel>
      <Panel
        title="Question performance"
        eyebrow="Hardest to easiest · timeouts count as misses"
        flush
      >
        {!e.items.length ? (
          <p className="p-4">No tracked answers yet.</p>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>Slide</th>
                <th>Question</th>
                <th>Responses</th>
                <th>Accuracy</th>
                <th>Timeouts</th>
                <th>Avg time</th>
              </tr>
            </thead>
            <tbody>
              {e.items.map((i) => (
                <tr key={i.slide}>
                  <td>{i.slide + 1}</td>
                  <td>
                    <p className="whitespace-normal min-w-48">{i.prompt}</p>
                  </td>
                  <td>{i.responses}</td>
                  <td>{rate(i.wins, i.responses)}</td>
                  <td>{i.timeouts}</td>
                  <td>{i.seconds == null ? "—" : i.seconds + "s"}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </Panel>
      <Panel title="Edition comparison" eyebrow="Selected period" flush>
        <DataTable>
          <thead>
            <tr>
              <th>Edition</th>
              <th>Plays</th>
              <th>Browsers</th>
              <th>Completed</th>
              <th>Avg score</th>
              <th>All-time best</th>
            </tr>
          </thead>
          <tbody>
            {data.editions.map((x) => {
              const a = totals(x);
              return (
                <tr key={x.version}>
                  <td>
                    <button className="text-volt underline" onClick={() => select(x.version)}>
                      Edition {x.version}
                    </button>
                  </td>
                  <td>{a.plays}</td>
                  <td>{a.fans}</td>
                  <td>{rate(a.completed, a.plays)}</td>
                  <td>{a.average == null ? "—" : a.average + "/" + (x.maximum ?? x.size)}</td>
                  <td>
                    {x.history?.highest == null
                      ? "—"
                      : x.history.highest + "/" + (x.maximum ?? x.size)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      </Panel>
    </div>
  );
}
