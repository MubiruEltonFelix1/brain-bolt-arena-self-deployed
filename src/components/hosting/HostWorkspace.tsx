import { cover } from "@/lib/arena-discovery";
import { STARTER_TEMPLATES } from "@/lib/quiz/templates";
import { Readiness } from "@/components/live/EventOps";
import { ScanLine, LibraryBig, Sparkles, Plus } from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { asset } from "../live/Environment";
import { themes, preset, read } from "../live/environment-config";
import { settings, base, type Run, type Settings } from "./model";
import { SessionReport } from "./Report";
import "./hosting.css";
type Quiz = { id: string; title: string; question_count?: number; time_per_question: number };
type Props = {
  initialSearch?: { quiz?: string; panel?: string; starter?: string };
  prepare: (index: number) => Promise<string | undefined>;
  owner: string;
  quizzes: Quiz[];
  profiles: { id: string; organization_name: string }[];
  locked: boolean;
  busy: boolean;
  launch: (id: string, s: Settings) => void;
  children: ReactNode;
  sample: () => void;
};
const Rehearsal = lazy(() => import("./Rehearsal"));
const tabs = ["Host a game", "Session history", "Host settings", "Shortcuts", "Rehearse"];
export function HostWorkspace(props: Props) {
  const { owner } = props;
  const prefs = useQuery({
    queryKey: ["host-settings", owner],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("host_preferences")
        .select("settings")
        .eq("owner_id", owner)
        .maybeSingle();
      if (error) throw error;
      return settings(data?.settings);
    },
  });
  const history = useQuery({
    queryKey: ["host-history", owner],
    queryFn: async () => {
      const runs: Run[] = [];
      for (let i = 0; ; i += 200) {
        const { data, error } = await supabase
          .from("sessions")
          .select(
            "id,quiz_id,code,status,created_at,game_mode,team_mode,branding_profile_id,live_controls,live_environment,show_crowd,question_order,skipped_question_ids,league_id,quizzes(title),participants(count)",
          )
          .eq("host_id", owner)
          .order("created_at", { ascending: false })
          .order("id")
          .range(i, i + 199);
        if (error) throw error;
        runs.push(...(data as unknown as Run[]));
        if (data.length < 200) return runs;
      }
    },
  });
  const [tab, change] = useState(
    props.initialSearch?.panel === "history"
      ? 1
      : props.initialSearch?.panel === "settings"
        ? 2
        : 0,
  );
  const [starter, choose] = useState(
    STARTER_TEMPLATES.findIndex((t) => t.id === props.initialSearch?.starter),
  );
  const [run, report] = useState<Run>();
  const [quiz, pick] = useState(props.initialSearch?.quiz ?? "");
  const [draft, setDraft] = useState<Settings>();
  const [edit, setEdit] = useState<Settings>();
  const [filter, search] = useState("");
  const [status, setStatus] = useState("");
  const [open, toggle] = useState(false);
  const [term, find] = useState("");
  const [saving, saveBusy] = useState(false);
  const [limit, more] = useState(25);
  const current = quiz
    ? props.quizzes.find((q) => q.id === quiz)
    : (props.quizzes.find((q) => q.question_count) ?? props.quizzes[0]);
  const sample = starter >= 0 ? STARTER_TEMPLATES[starter] : undefined;
  const saved = { ...(prefs.data ?? base), auto: false };
  const editing = tab === 2;
  const config = (editing ? edit : draft) ?? saved;
  const launchLocked =
    saving ||
    prefs.isLoading ||
    props.busy ||
    (!editing && (!current || props.locked)) ||
    (!!config.brandingProfileId && !props.profiles.some((p) => p.id === config.brandingProfileId));
  const update = (patch: Partial<Settings>) =>
    (editing ? setEdit : setDraft)({ ...config, ...patch });
  function go(i: number) {
    report(undefined);
    change(i);
    window.scrollTo(0, 0);
  }
  function again(s: Run) {
    pick(s.quiz_id);
    setDraft({
      ...settings(s.live_controls ?? saved),
      auto: false,
      teamMode: s.team_mode,
      gameMode: s.game_mode,
      brandingProfileId: s.branding_profile_id ?? "",
      theme: read(s.live_environment).theme,
      custom: roomArt(s),
      crowd: s.show_crowd,
    });
    go(0);
  }
  async function save() {
    saveBusy(true);
    try {
      const { error } = await supabase
        .from("host_preferences")
        .upsert({ owner_id: owner, settings: config });
      if (error) throw error;
      await prefs.refetch();
      setEdit(undefined);
      setDraft(undefined);
      toast.success("Host settings saved for future games");
    } catch {
      toast.error("Couldn’t save your settings. Try again.");
    } finally {
      saveBusy(false);
    }
  }
  function roomArt(s: Run) {
    const env = read(s.live_environment);
    return env.theme === "custom" ? { ...env, source: env.source || s.id } : base.custom;
  }
  const art = (history.data ?? []).filter(
    (s) => read(s.live_environment).theme === "custom" && !read(s.live_environment).source,
  );
  const banner =
    (config.theme === "custom" &&
      config.custom.source &&
      asset(config.custom.source, config.custom.photo)) ||
    preset(config.theme);
  const artwork = !editing && current ? cover(current.id, current.title) : banner;
  const canRepeat = (s: Run) => !s.league_id && props.quizzes.some((q) => q.id === s.quiz_id);
  const title = (s: Run) => s.quizzes?.title || "Session " + s.code;
  const runs = (history.data ?? []).filter(
    (s) =>
      tab === 0 ||
      ((!status || s.status === status) &&
        [title(s), s.code, new Date(s.created_at).toLocaleString(), s.created_at.slice(0, 10)]
          .join(" ")
          .toLowerCase()
          .includes(filter.toLowerCase())),
  );
  if (tab === 4 && current)
    return (
      <Suspense fallback={<p>Preparing rehearsal…</p>}>
        <Rehearsal
          key={current.id}
          owner={owner}
          quiz={current}
          config={config}
          brand={props.profiles.find((p) => p.id === config.brandingProfileId)?.organization_name}
          exit={() => go(0)}
        />
      </Suspense>
    );
  const list = (
    <section>
      <div className="hr">
        <h2>{tab ? "All sessions" : "Recently hosted"}</h2>
        {tab === 0 ? (
          <button onClick={() => go(1)}>View all →</button>
        ) : (
          <button disabled={history.isFetching} onClick={() => history.refetch()}>
            Refresh
          </button>
        )}
      </div>
      {tab === 1 && (
        <div className="hr">
          <input
            placeholder="Search quiz, PIN or date"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Game status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="ended">Finished</option>
            <option value="active">In progress</option>
            <option value="lobby">Lobby</option>
          </select>
        </div>
      )}
      {history.isError ? (
        <button onClick={() => history.refetch()}>Couldn’t load sessions · Retry</button>
      ) : history.isLoading ? (
        <p>Loading sessions…</p>
      ) : !runs.length ? (
        <p>No sessions found.</p>
      ) : (
        runs.slice(0, tab ? limit : 3).map((s) => (
          <div className="hr" key={s.id}>
            <div>
              <b>{title(s)}</b>
              <small>
                {new Date(s.created_at).toLocaleString()} · {s.participants[0]?.count ?? 0} players
                ·{" "}
                {s.status === "ended" ? "Finished" : s.status === "lobby" ? "Lobby" : "In progress"}{" "}
                · PIN {s.code}
              </small>
            </div>
            {s.status === "ended" ? (
              <button
                onClick={() => {
                  go(1);
                  report(s);
                }}
              >
                Results →
              </button>
            ) : (
              <Link to="/host/$sessionId" params={{ sessionId: s.id }}>
                Resume →
              </Link>
            )}
          </div>
        ))
      )}
      {tab === 1 && runs.length > limit && (
        <button onClick={() => more(limit + 25)}>Show more</button>
      )}
    </section>
  );
  return (
    <div className="hub">
      <nav>
        {tabs.map((t, i) => (
          <button
            key={t}
            disabled={i === 4 && (!current || prefs.isLoading || props.busy)}
            aria-pressed={tab === i}
            onClick={() => go(i)}
          >
            {t}
          </button>
        ))}
        <Link to="/remote" className="inline-flex items-center gap-2 font-bold text-volt px-2 py-3">
          <ScanLine size={19} />
          Scan remote QR
        </Link>
      </nav>
      {!run && (
        <div className="flex items-center justify-between gap-3">
          <h1>{tabs[tab]}</h1>
          {tab === 0 && (
            <Link to="/hosting" search={{ panel: "guide" }}>
              Quick setup →
            </Link>
          )}
        </div>
      )}
      {tab === 1 ? (
        run ? (
          <SessionReport
            key={run.id}
            run={run}
            owner={owner}
            back={() => report(undefined)}
            again={canRepeat(run) ? () => again(run) : undefined}
          />
        ) : (
          list
        )
      ) : tab === 3 ? (
        <section>
          {[
            ["Space", "Start, confirm early reveal or advance"],
            ["P", "Pause or resume"],
            ["+", "Add 15 seconds"],
            ["Q", "Expand lobby QR code"],
            ["F", "Toggle full screen"],
            ["?", "Open shortcuts"],
            ["Esc", "Close overlay"],
          ].map(([k, v]) => (
            <div className="hr" key={k}>
              {v}
              <kbd>{k}</kbd>
            </div>
          ))}
        </section>
      ) : (
        <>
          {prefs.isError && (
            <button onClick={() => prefs.refetch()}>Saved settings unavailable · Retry</button>
          )}
          {!editing && quiz && !current && !props.busy && (
            <button onClick={() => pick("")}>Selected quiz unavailable · Use another quiz</button>
          )}
          <div
            className="hub-cover"
            style={{
              backgroundImage: "linear-gradient(90deg,#040518ee,#04051a33),url(" + artwork + ")",
            }}
          >
            <small>
              {editing
                ? "FUTURE GAMES"
                : current
                  ? current.question_count +
                    " questions · " +
                    current.time_per_question +
                    "s per round"
                  : "FROM YOUR LIBRARY"}
            </small>
            <h2>{editing ? "Your hosting setup" : current?.title || "Choose a quiz to begin"}</h2>
            {!editing &&
              (current ? (
                <Dialog open={open} onOpenChange={toggle}>
                  <div className="launch-row">
                    <DialogTrigger>Change quiz</DialogTrigger>
                    <button
                      className="primary"
                      disabled={launchLocked}
                      onClick={() => props.launch(current.id, config)}
                    >
                      {props.busy ? "Preparing…" : "Launch quiz →"}
                    </button>
                  </div>
                  <DialogContent className="hub hub-picker" aria-describedby={undefined}>
                    <DialogTitle>Choose a quiz</DialogTitle>
                    <input
                      placeholder="Search your library"
                      value={term}
                      onChange={(e) => find(e.target.value)}
                    />
                    <div>
                      {props.quizzes
                        .filter((q) => q.title.toLowerCase().includes(term.toLowerCase()))
                        .map((q) => (
                          <button
                            className="hr"
                            key={q.id}
                            onClick={() => {
                              pick(q.id);
                              toggle(false);
                              find("");
                            }}
                          >
                            {q.title}
                            <small>{q.question_count} questions</small>
                          </button>
                        ))}
                      <Link to="/dashboard">Open Library →</Link>
                    </div>
                  </DialogContent>
                </Dialog>
              ) : (
                <>
                  <Link to="/create">Create quiz →</Link>
                  <button disabled={props.busy} onClick={props.sample}>
                    Try sample quiz
                  </button>
                </>
              ))}
          </div>

          {!editing && (
            <>
              <div className="quick-host">
                <Link to="/dashboard">
                  <LibraryBig />
                  My library
                </Link>
                <Link to="/create">
                  <Sparkles />
                  Create with Bolt AI
                </Link>
                <Link to="/create" search={{ blank: true }}>
                  <Plus />
                  Start from scratch
                </Link>
              </div>
              <div className="hr">
                <h2>Ready to play</h2>
                <Link to="/hosting" search={{ panel: "guide" }}>
                  First game? Take a walkthrough →
                </Link>
              </div>
              <div className="starter-strip">
                {STARTER_TEMPLATES.map((t, i) => (
                  <button
                    key={t.id}
                    style={{
                      backgroundImage:
                        "linear-gradient(transparent,#070715ed),url(" + cover(t.id, t.name) + ")",
                    }}
                    aria-pressed={starter === i}
                    onClick={() => choose(starter === i ? -1 : i)}
                  >
                    {t.name}
                    <small>{t.tag}</small>
                  </button>
                ))}
              </div>
              {sample && (
                <section>
                  <h2>{sample.name}</h2>
                  <p>{sample.description}</p>
                  <button
                    className="primary mt-3"
                    disabled={props.busy || props.locked}
                    onClick={async () => {
                      const id = await props.prepare(starter);
                      if (id) {
                        pick(id);
                        choose(-1);
                        window.scrollTo(0, 0);
                      }
                    }}
                  >
                    Save to library &amp; select
                  </button>
                  {props.locked && <Link to="/request-hosting">Check hosting access</Link>}
                </section>
              )}
            </>
          )}
          <div className="hub-grid">
            <div>
              {!editing && current && (
                <Readiness key={current.id + banner} id={current.id} art={banner} />
              )}
              <section>
                <h2>Environment</h2>
                <div className="hub-tiles">
                  {themes.map(([key, title]) => (
                    <button
                      key={key}
                      aria-pressed={config.theme === key}
                      style={{
                        backgroundImage:
                          "linear-gradient(transparent,#050418ef),url(" + preset(key) + ")",
                      }}
                      onClick={() => update({ theme: key })}
                    >
                      {title}
                    </button>
                  ))}
                </div>
                {config.theme === "custom" && (
                  <>
                    <label>
                      Event name
                      <input
                        maxLength={40}
                        value={config.custom.event}
                        placeholder="Quiz night"
                        onChange={(e) =>
                          update({ custom: { ...config.custom, event: e.target.value } })
                        }
                      />
                    </label>
                    {art.length > 0 && (
                      <label>
                        Reuse artwork
                        <select
                          value={config.custom.source ?? ""}
                          onChange={(e) => {
                            const s = art.find((a) => a.id === e.target.value);
                            update({ custom: s ? roomArt(s) : base.custom });
                          }}
                        >
                          <option value="">City</option>
                          {art.map((s) => (
                            <option key={s.id} value={s.id}>
                              {title(s)} · {s.code}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label>
                      Accent
                      <input
                        type="color"
                        value={config.custom.accent}
                        onChange={(e) =>
                          update({ custom: { ...config.custom, accent: e.target.value } })
                        }
                      />
                    </label>
                    <label>
                      Dim · {config.custom.dim}%
                      <input
                        type="range"
                        min={15}
                        max={85}
                        value={config.custom.dim}
                        onChange={(e) =>
                          update({ custom: { ...config.custom, dim: +e.target.value } })
                        }
                      />
                    </label>
                    <small>Upload new photos and logos in the lobby under Themes.</small>
                  </>
                )}
                <label>
                  Branding
                  <select
                    value={config.brandingProfileId}
                    onChange={(e) => update({ brandingProfileId: e.target.value })}
                  >
                    <option value="">BrainBolt</option>
                    {props.profiles.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.organization_name}
                      </option>
                    ))}
                  </select>
                </label>
                <Link to="/branding">Manage branding →</Link>
              </section>
            </div>
            <section>
              <h2>How are you hosting?</h2>
              <nav>
                {["host", "projector", "presenter"].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={config.view === v}
                    onClick={() => update({ view: v })}
                  >
                    {["Host", "Projector", "Remote"][i]}
                  </button>
                ))}
              </nav>
              <small>
                {config.view === "host"
                  ? "Show controls on this screen."
                  : config.view === "projector"
                    ? "Controls hide when idle. Select Pair remote in the lobby to connect your phone."
                    : "Use this screen as the controller. To pair a phone, launch in Host or Projector and scan Pair remote."}
              </small>
              <label>
                Game mode
                <select
                  value={config.gameMode}
                  onChange={(e) => update({ gameMode: e.target.value })}
                >
                  <option value="standard">Standard</option>
                  <option value="confidence_level">Confidence Level</option>
                </select>
              </label>
              <label>
                Reading time
                <select
                  value={config.reading}
                  onChange={(e) => update({ reading: +e.target.value })}
                >
                  {[4, 6, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n} seconds
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Top 5
                <select value={config.board} onChange={(e) => update({ board: e.target.value })}>
                  <option value="1">Every question</option>
                  <option value="3">Every third & final</option>
                  <option value="0">Manual only</option>
                </select>
              </label>
              {(
                [
                  ["teamMode", "Team play"],
                  ["music", "Lobby music"],
                  ["effects", "Sound effects"],
                  ["ticks", "Countdown ticks"],
                  ["crowd", "Crowd reactions"],
                  ["auto", "Auto advance this game · 8s per reveal / board"],
                ] as const
              ).map(([key, label]) =>
                editing && key === "auto" ? null : (
                  <label key={key}>
                    {label}
                    <input
                      type="checkbox"
                      checked={config[key]}
                      onChange={(e) => update({ [key]: e.target.checked })}
                    />
                  </label>
                ),
              )}
              <footer>
                <button
                  className="primary"
                  disabled={launchLocked}
                  onClick={() => (editing ? save() : current && props.launch(current.id, config))}
                >
                  {editing
                    ? saving
                      ? "Saving…"
                      : "Save host settings"
                    : props.busy
                      ? "Preparing…"
                      : "Launch quiz →"}
                </button>
                {!editing && current && (
                  <button disabled={props.busy || prefs.isLoading} onClick={() => go(4)}>
                    Rehearse
                  </button>
                )}
                <button onClick={() => (editing ? setEdit(base) : setDraft(undefined))}>
                  {editing ? "Reset" : "Use saved settings"}
                </button>
              </footer>
              {config.brandingProfileId &&
                !props.profiles.some((p) => p.id === config.brandingProfileId) && (
                  <small>Choose an available branding profile.</small>
                )}
              <small>
                {editing
                  ? "Saved settings apply to future games."
                  : "Changes here apply to this game only."}
              </small>
            </section>
          </div>
          {!editing && list}
        </>
      )}
      <footer className="hub-links">
        <Link to="/leagues">Leagues ↗</Link>
        <Link to="/dashboard">Library ↗</Link>
        {props.children}
      </footer>
    </div>
  );
}
