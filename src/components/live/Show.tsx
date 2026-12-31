import {DeviceMode,useDeviceMode} from "./DeviceMode"
import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { effectVolume, setEffectVolume, unlockAudio } from "@/lib/sound";
import { toast } from "sonner";
import "./Show.css";

export function Mixer({ lobby = false, enabled = true,autoMusic=false }: { lobby?: boolean; enabled?: boolean;autoMusic?:boolean }) {
  const {data}=useDeviceMode();
  const music = useRef<HTMLAudioElement>(null);
  useEffect(()=>{
    const el=music.current
    if(!el||!autoMusic||!enabled||data)return
    el.volume=.35
    void el.play().catch(()=>toast.info("Select Music → Play music to enable lobby audio."))
    return ()=>el.pause()
  },[autoMusic,enabled,data])
  const [playing, setPlaying] = useState(false);
  const [level, setLevel] = useState(0.35);
  const [fx, setFx] = useState(effectVolume);
  useEffect(() => {
    if (!enabled) music.current?.pause();
  }, [enabled]);
  return (
    <details className="show-mix">
      <summary aria-label="Sound levels">{lobby ? "Music" : "FX"}</summary>
      <div>
        <DeviceMode/>
        {lobby && (
          <>
            <audio
              ref={music}
              loop
              preload="none"
              src="/bolt-live.mp3"
              onPlaying={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
            <button
              disabled={!enabled}
              onClick={() => {
                const a = music.current!;
                a.volume = level;
                if (a.paused) void a.play().catch(() => toast.error("Music unavailable"));
                else a.pause();
              }}
            >
              {!enabled ? "Unmute first" : playing ? "Pause music" : "Play music"}
            </button>
            <label>
              Lobby music
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                value={level}
                onChange={(e) => setLevel((music.current!.volume = +e.target.value))}
              />
            </label>
          </>
        )}
        <label>
          Effects
          <input
            type="range"
            min="0"
            max="1"
            step=".05"
            value={fx}
            onChange={(e) => {
              unlockAudio();
              setFx(+e.target.value);
              setEffectVolume(+e.target.value);
            }}
          />
        </label>
      </div>
    </details>
  );
}
const icons = { clap: "👏", fire: "🔥", wow: "😲", respect: "🫡", laugh: "😂", celebrate: "🎉" };
export function Reactions({
  session,
  round,
  seat,
  token,
}: {
  session: string;
  round: number;
  seat: string;
  token: string;
}) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (busy) {
      const t = setTimeout(() => setBusy(false), 3000);
      return () => clearTimeout(t);
    }
  }, [busy]);
  return (
    <div className="show-react" aria-label="Crowd reactions">
      {Object.entries(icons).map(([kind, icon]) => (
        <button
          key={kind}
          disabled={busy}
          aria-label={kind}
          onClick={async () => {
            setBusy(true);
            const { data, error } = await supabase.rpc("show_reaction", {
              p_session: session,
              p_seat: seat,
              p_token: token,
              p_round: round,
              p_kind: kind,
            });
            if (error || !data)
              toast.error("Reaction unavailable. Wait a moment before trying again.");
          }}
        >
          {icon}
        </button>
      ))}
    </div>
  );
}
type Cheer = { seat: string; kind: keyof typeof icons; round: number; key: number };
export function useCheers() {
  const [events, setEvents] = useState<Cheer[]>([]);
  const serial = useRef(0);
  useEffect(() => {
    if (events.length) {
      const t = setTimeout(() => setEvents([]), 3500);
      return () => clearTimeout(t);
    }
  }, [events]);
  function receive({ payload: p }: { payload: Cheer }) {
    if (
      !p ||
      typeof p.kind !== "string" ||
      !Object.hasOwn(icons, p.kind) ||
      typeof p.seat !== "string"
    )
      return;
    const event = { ...p, key: ++serial.current };
    setEvents((old) => [...old.slice(-7), event]);
  }
  return { events, receive };
}
export function Crowd({
  events,
  people,
  board,
}: {
  events: Cheer[];
  people: { id: string; avatar_id?: string | null }[];
  board: boolean;
}) {
  const [target, setTarget] = useState<Element | null>(null);
  useEffect(() => {
    setTarget(board ? document.querySelector(".d-board-full") : document.body);
  }, [board]);
  if (!target) return null;
  return createPortal(
    <div aria-hidden className="show-cloud">
      {events.map((e) => {
        const person = people.find((p) => p.id === e.seat);
        return (
          person && (
            <span key={e.key} style={{ left: 4 + ((e.key * 31) % 78) + "%" }}>
              <PlayerAvatar avatarId={person.avatar_id} seed={person.id} size={35} />
              {icons[e.kind]}
            </span>
          )
        );
      })}
    </div>,
    target,
  );
}
export function Results({
  binary,
  labels,
  counts,
  answer,
  total,
}: {
  binary?: boolean;
  labels: string[];
  counts: number[];
  answer: number;
  total: number;
}) {
  const pct = (n: number) => (total ? Math.round((n * 100) / total) : 0);
  return (
    <div className="show-split">
      <div className="show-key">
        <small>✓ &nbsp; Correct answer</small>
        <strong>{labels[answer]}</strong>
        <p>
          {total ? (
            <>
              <b>{pct(counts[answer])}%</b> got it right
            </>
          ) : (
            "No answers submitted"
          )}
        </p>
      </div>
      <div className="show-votes">
        <small>
          {total} {total === 1 ? "answer" : "answers"}
        </small>
        {labels.map((label, i) => (
          <div
            key={i}
            style={
              {
                "--tint": binary
                  ? i
                    ? "#ff7286"
                    : "#24e9bc"
                  : ["#ff7286", "#719aff", "#ffbf22", "#24e9bc", "#b89aff", "#ff9764"][i % 6],
              } as React.CSSProperties
            }
          >
            <b>{binary ? (i ? "×" : "✓") : String.fromCharCode(65 + i)}</b>
            <span>
              {label}
              {i === answer ? " ✓" : ""}
            </span>
            <em>
              {counts[i]} <small> {pct(counts[i])}%</small>
            </em>
            <i>
              <u style={{ width: pct(counts[i]) + "%" }} />
            </i>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Remote({
  phase,status,
  next,
  progress,
  auto,
  onAuto,
}: {
  next?: string;
  phase:string;status:string;
  progress: string;
  auto: boolean;
  onAuto: () => void;
}) {
  return (
    <aside className="show-remote">
      <div className="bb-monitor"><div><small>{status}</small><b>{progress}</b></div><strong>{phase}</strong></div>
      <button onClick={onAuto}>
        {auto ? "Stop auto advance" : "Auto advance · 8s per reveal / board"}
      </button>
      <details>
        <summary>Remote notes &amp; next question</summary>
        <p>{next ? "Next · " + next : "Final question"}</p>
        <textarea placeholder="Private notes on this device" aria-label="Remote notes" />
      </details>
    </aside>
  );
}
