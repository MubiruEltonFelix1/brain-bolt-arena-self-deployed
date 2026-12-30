import { useEffect, useRef, useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowRight,
  Expand,
  Maximize,
  Minimize,
  Settings,
  Volume2,
  VolumeX,
  Users,
  Zap,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { crowdGrid, formatGameCode } from "@/lib/lobby-layout";
import { crewImage, parseCrew } from "@/lib/crew";
import { resolveAvatar } from "@/lib/avatar";
import { Mixer } from "../live/Show";
import { isSoundMuted, playSound, toggleSoundMuted, unlockAudio } from "@/lib/sound";
import { LOBBY_REACTIONS, type LobbyReactionEvent } from "@/lib/lobby-reactions";
import type { LobbyPlayer } from "./PlayerWall";
import { CrewStage } from "./CrewStage";
import "./Live.css";

export function LiveLogo() {
  return (
    <a href="/dashboard" aria-label="BrainBolt dashboard" className="d-logo">
      <i>
        <Zap fill="currentColor" />
      </i>
      BrainBolt
    </a>
  );
}

export function LiveCharacter({
  player,
  animate,
  emoji,
}: {
  player: LobbyPlayer;
  animate: boolean;
  emoji?: string;
}) {
  const look = parseCrew(player.avatarId);
  const move = LOBBY_REACTIONS.find((r) => r.emoji === emoji)?.id;
  return (
    <div
      className="d-character"
      data-crew={!!look}
      data-look={animate ? look?.join("") : undefined}
      data-seat={player.id}
      data-cheer={!!emoji}
      data-move={move}
    >
      <img
        alt=""
        src={crewImage(player.avatarId) ?? resolveAvatar(player.avatarId, player.id).url}
      />
      {emoji && <span className="d-emote">{emoji}</span>}
    </div>
  );
}

type Props = {
  players: LobbyPlayer[];
  title: string;
  code: string;
  joinUrl: string;
  expanded: boolean;
  expand: (v: boolean) => void;
  copied: boolean;
  copy: () => void;
  start: () => void;
  busy: boolean;
  fullscreen: boolean;
  toggleFullscreen: () => void;
  shortcuts: () => void;
  reactions: Record<string, string>;
  feed: LobbyReactionEvent[];
  teams?: ReactNode;
  music?:boolean;
  pairedDisplay?:boolean;
  themes?: ReactNode; eventMark?:ReactNode;
  branding?: ReactNode;
};
export function LiveLobby({
  players,
  title,
  code,
  joinUrl,
  expanded,
  expand,
  copied,
  copy,
  start,
  busy,
  fullscreen,
  toggleFullscreen,
  shortcuts,
  reactions,
  feed,
  teams,
  music,themes,eventMark,branding,pairedDisplay,
}: Props) {
  const [panel, setPanel] = useState("");
  const [search, setSearch] = useState("");
  const [sound, setSound] = useState(() => !isSoundMuted());
  const [page, setPage] = useState(0);
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [arrival, setArrival] = useState<string>();
  const wall = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState([1200, 400]);
  const n = players.length;
  const latest = players[n - 1]?.id;
  const prior = useRef(latest);
  const previousCount = useRef(n);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setBounds([entry.contentRect.width, entry.contentRect.height]),
    );
    observer.observe(wall.current!);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const joined = n > previousCount.current && latest !== prior.current;
    previousCount.current = n;
    prior.current = latest;
    if (!joined) {
      setArrival(undefined);
      return;
    }
    setArrival(latest);
    if (latest) playSound("select");
    const timer = setTimeout(() => setArrival(undefined), 3000);
    return () => clearTimeout(timer);
  }, [latest, n]);
  const { columns, rows, capacity, named } = crowdGrid(n, bounds[0], bounds[1]);
  const pages = Math.max(1, Math.ceil(n / capacity));
  useEffect(() => {
    if (paused || expanded || panel || named) return;
    const id = setInterval(() => setTick((t) => t + 1), 3500);
    return () => clearInterval(id);
  }, [paused, expanded, panel, named]);
  useEffect(() => {
    if (paused || expanded || panel || pages < 2) return;
    const timer = setInterval(() => setPage((p) => (p + 1) % pages), 10500);
    return () => clearInterval(timer);
  }, [paused, expanded, panel, pages]);
  const current = page % pages;
  const visible = players.slice(current * capacity, (current + 1) * capacity);
  const animate = named && n <= 16 && players.some((p) => parseCrew(p.avatarId));
  const focus = arrival
    ? players[n - 1]
    : visible.length
      ? visible[tick % visible.length]
      : undefined;
  const reaction = feed.at(-1);
  const pin = formatGameCode(code);
  const address = joinUrl ? new URL(joinUrl).host.replace(/^www\./i, "") : "";
  const copyButton = (
    <button onClick={copy} className="d-outline">
      {copied ? "Copied!" : "Copy join link"}
    </button>
  );
  return (
    <div className="live-world d-host" data-paired-idle={pairedDisplay}>
      <header>
        <LiveLogo />{eventMark}
        {branding && <div className="d-brand">{branding}</div>}
        <nav>
          {themes}
          <Mixer lobby autoMusic={music} enabled={sound}/>
          <button
            aria-label={sound ? "Mute sounds" : "Enable sounds"}
            onClick={() => {
              unlockAudio();
              setSound(toggleSoundMuted());
              playSound("select");
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          {teams && (
            <button onClick={() => setPanel("Teams")} aria-label="Teams">
              <Users /> <span className="hidden sm:inline">Teams</span>
            </button>
          )}
          <button onClick={() => setPanel("Lobby controls")} aria-label="Lobby controls">
            <Settings />
          </button>
          <button
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {fullscreen ? <Minimize /> : <Maximize />}
          </button>
        </nav>
      </header>
      <section className="d-ticket" aria-label="Join game">
        <p className="sr-only">Scan the QR code or visit the link and enter the Game PIN.</p>
        <div className="d-address">
          <span>Join at</span>
          <button title="Copy join link" onClick={copy}>
            {copied ? "Link copied" : address}
          </button>
        </div>
        <div className="d-pin">
          <span>Game PIN</span>
          <strong aria-label={code}>{pin}</strong>
        </div>
        <button
          className="d-qr"
          onClick={() => expand(true)}
          aria-label="Enlarge QR code, link and PIN"
          title="Enlarge QR code (Q)"
        >
          <QRCodeSVG
            title={"Join game " + code + " — open " + joinUrl}
            value={joinUrl}
            size={200}
            marginSize={4}
            level="M"
          />
          <Expand />
        </button>
      </section>
      <div className="d-title">
        <h1 title={title}>{title}</h1>
        {n > 0 && (
          <b aria-live="polite">
            {n} {n === 1 ? "player" : "players"}
          </b>
        )}
      </div>
      <div ref={wall} className="d-wall crew-wall" data-solo={n === 1} data-named={named}>
        {animate && <CrewStage />}
        {!n ? (
          <p>Waiting for players…</p>
        ) : (
          visible.map((p) => (
            <div
              key={p.id}
              title={p.nickname}
              aria-label={p.nickname}
              className="d-seat"
              data-new={p.id === arrival}
              data-focus={!named && focus?.id === p.id}
              style={{ width: 100 / columns + "%", height: 100 / rows + "%" }}
            >
              <LiveCharacter player={p} animate={animate} emoji={reactions[p.id]} />
              {named && (
                <b>
                  {p.teamColor && <i style={{ background: p.teamColor }} />}
                  {p.nickname}
                </b>
              )}
            </div>
          ))
        )}
      </div>
      <footer>
        <button className="d-outline" onClick={() => setPanel("Players")}>
          View players
          {pages > 1 && (
            <small className="block">
              Group {current + 1}/{pages}
            </small>
          )}
        </button>
        <div className="d-highlight" aria-live="polite" key={arrival ?? "rotation"}>
          {reaction ? (
            <span>
              {reaction.emoji} {reaction.nickname}
            </span>
          ) : focus && (arrival || !named) ? (
            <>
              <img
                src={crewImage(focus.avatarId) ?? resolveAvatar(focus.avatarId, focus.id).url}
                alt=""
              />
              <span>
                {focus.nickname}
                {arrival ? " just joined!" : ""}
              </span>
            </>
          ) : null}
        </div>
        <button className="d-start" onClick={start} disabled={busy || !n}>
          {busy ? "Starting…" : "Start game"} <ArrowRight />
        </button>
      </footer>
      <Dialog open={expanded} onOpenChange={expand}>
        <DialogContent aria-describedby={undefined} className="d-expanded">
          <DialogTitle className="sr-only">Scan to join</DialogTitle>
          <div className="d-ticket">
            <b>{address}</b>
            <span>Game PIN</span>
            <strong>{pin}</strong>
            <QRCodeSVG
              title={"Join game " + code + " — open " + joinUrl}
              value={joinUrl}
              size={560}
              level="M"
              marginSize={4}
            />
          </div>
          <b aria-live="polite">
            {n} {n === 1 ? "player" : "players"} joined
          </b>
          {copyButton}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!panel}
        onOpenChange={(open) => {
          if (!open) {
            setPanel("");
            setSearch("");
          }
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[85dvh] overflow-auto bg-[#140b36] rounded-2xl"
        >
          <DialogTitle>{panel}</DialogTitle>
          {panel === "Players" ? (
            <>
              <input
                placeholder="Search players"
                aria-label="Search players"
                className="rounded-lg p-3 bg-white/10"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="overflow-auto max-h-[50dvh]">
                {players
                  .filter((p) => p.nickname.toLowerCase().includes(search.trim().toLowerCase()))
                  .map((p) => (
                    <div className="flex gap-3 items-center py-1" key={p.id}>
                      <img
                        loading="lazy"
                        className="size-10"
                        src={crewImage(p.avatarId) ?? resolveAvatar(p.avatarId, p.id).url}
                        alt=""
                      />
                      <span className="truncate">{p.nickname}</span>
                      {p.teamColor && (
                        <i className="rounded-full size-3" style={{ background: p.teamColor }} />
                      )}
                    </div>
                  ))}
              </div>
            </>
          ) : panel === "Teams" ? (
            teams
          ) : (
            <>
              {branding}
              {copyButton}
              <a
                className="break-all text-center underline"
                href={joinUrl}
                target="_blank"
                rel="noreferrer"
              >
                {joinUrl}
              </a>
              <button
                className="d-outline"
                onClick={() => {
                  setPanel("");
                  shortcuts();
                }}
              >
                Keyboard shortcuts
              </button>
              <a className="d-outline text-center" href="/dashboard">
                Back to dashboard
              </a>
            </>
          )}
          {!named && (
            <div className="flex justify-center items-center gap-3">
              {pages > 1 && (
                <>
                  <button
                    onClick={() => {
                      setPaused(true);
                      setPage(current + pages - 1);
                    }}
                  >
                    Previous
                  </button>
                  {current + 1}/{pages}
                  <button
                    onClick={() => {
                      setPaused(true);
                      setPage(current + 1);
                    }}
                  >
                    Next
                  </button>
                </>
              )}
              <button onClick={() => setPaused(!paused)}>
                {paused ? "Resume" : "Pause"} rotation
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
