import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { request, type Board } from "@/lib/bolt-play";
import { passport, type PassportRun } from "@/lib/passport";
import { passportImage } from "@/lib/passport-image";
import { dayNumber } from "@/lib/daily";

const themes = { Volt: "#c5ff15", Glacier: "#64eaff", Orchid: "#e0aaff", Solar: "#ffbd60" };
type Theme = keyof typeof themes;
export function PlayerPassport({
  owner,
  name,
  avatar,
  rows,
  editing,
  children,
}: {
  owner: string;
  name: string;
  avatar: string;
  rows: PassportRun[] | null;
  editing: boolean;
  children: ReactNode;
}) {
  const key = "passport.theme." + owner;
  const [theme, choose] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved && Object.hasOwn(themes, saved)) return saved as Theme;
    } catch {
      /* optional */
    }
    return "Volt";
  });
  const [busy, setBusy] = useState(false);
  const accent = themes[theme];
  const today = dayNumber();
  const data = useMemo(() => (rows ? passport(rows, today) : null), [rows, today]);
  const board = useQuery({
    queryKey: ["bolt", "recent", owner],
    queryFn: () => request<Board>("quick_board"),
    retry: 1,
  });
  const me = board.data?.board.find((r) => r.me);
  const stats = [
    ["Match rating", data?.rating == null ? "—" : data.rating + "/100"],
    [
      "Duel rank",
      me ? "#" + me.rank : board.isPending ? "…" : board.isError ? "Offline" : "Unranked",
    ],
    ["Arena streak", data ? data.streak + "d" : "—"],
  ];
  const title = data ? data.title + " · Level " + data.level + " · " + data.xp + " XP" : "";
  async function exportCard(share: boolean) {
    setBusy(true);
    try {
      const file = await passportImage(name, avatar, accent, title, stats);
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "BrainBolt Passport" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        if (share) toast.success("Passport downloaded. Share the PNG from your files.");
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError"))
        toast.error("Couldn’t create the passport. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section
        aria-label="Player passport"
        className="rounded-3xl border p-4 sm:p-7 space-y-5"
        style={{
          borderColor: accent + "55",
          background: `radial-gradient(ellipse at top left,${accent}25,transparent 60%),linear-gradient(130deg,#081628,#101631)`,
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-bold uppercase text-xs tracking-widest" style={{ color: accent }}>
            BrainBolt / Player passport
          </h2>
          <div role="group" aria-label="Passport colour on this device" className="flex">
            {(Object.keys(themes) as Theme[]).map((t) => (
              <button
                key={t}
                aria-label={t + " colour"}
                aria-pressed={theme === t}
                onClick={() => {
                  choose(t);
                  try {
                    localStorage.setItem(key, t);
                  } catch {
                    toast.info("Colour applied for this visit");
                  }
                }}
                className="size-10 grid place-items-center"
              >
                <span
                  className={
                    "block size-5 rounded-full " +
                    (theme === t ? "ring-2 ring-white ring-offset-4 ring-offset-slate-950" : "")
                  }
                  style={{ background: themes[t] }}
                />
              </button>
            ))}
          </div>
        </div>
        {children}
        {data && (
          <>
            <p className="font-bold text-center sm:text-left" style={{ color: accent }}>
              {title}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {stats.map(([k, v]) => (
                <div className="rounded-xl bg-black/30 text-center py-4" key={k}>
                  <strong className="block text-base sm:text-2xl">{v}</strong>
                  <span className="text-[11px] sm:text-sm text-white/70">{k}</span>
                </div>
              ))}
            </div>
            <details className="text-sm text-white/75">
              <summary className="cursor-pointer font-bold py-1">How your scores work</summary>
              <p>
                Match rating uses your most recent ranked multiplayer finishes ({data.matched} of 20
                games). First earns 100, last earns 0 and places between scale evenly.
              </p>
              <p className="mt-2">
                Duel rank follows ranked Bolt Duel wins{me ? " (" + me.value + " wins)" : ""}. Your
                Arena streak counts consecutive UTC days with saved solo runs.
              </p>
              {board.isError && (
                <button className="text-volt py-2" onClick={() => void board.refetch()}>
                  Retry duel rank
                </button>
              )}
            </details>
            {!editing && (
              <div className="flex gap-3 flex-wrap">
                <button
                  disabled={busy || board.isPending}
                  onClick={() => exportCard(true)}
                  className="rounded-xl px-4 min-h-11 text-black font-bold inline-flex gap-2 items-center disabled:opacity-50"
                  style={{ background: accent }}
                >
                  <Share2 size={18} />
                  Share passport
                </button>
                <button
                  disabled={busy || board.isPending}
                  className="inline-flex items-center gap-2 min-h-11 font-bold"
                  onClick={() => exportCard(false)}
                >
                  <Download size={18} />
                  Save PNG
                </button>
              </div>
            )}
          </>
        )}
      </section>
      {data && !editing && (
        <section className="space-y-4">
          <h2 className="font-bold text-xl">Knowledge profile</h2>
          {data.topics.length ? (
            <>
              <p className="text-sm text-white/65">
                Average accuracy using your latest result for each quiz with a visible category.
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {data.topics.map((t) => (
                  <div key={t.name} className="rounded-2xl p-4 bg-card border border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="truncate">{t.name}</strong>
                      <b>{t.accuracy}%</b>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 my-2">
                      <div
                        className="h-full rounded-full"
                        style={{ width: t.accuracy + "%", background: accent }}
                      />
                    </div>
                    <small className="text-white/70">
                      {t.count} {t.count === 1 ? "quiz" : "quizzes"}
                    </small>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Link to="/arena" className="block text-volt">
              Play a quiz in Arena to start tracking your subjects →
            </Link>
          )}
        </section>
      )}
    </>
  );
}
