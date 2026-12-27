import { useEffect, useState } from "react";
import { IslandLaunch, IslandPodium } from "@/components/lobby/IslandFinale";
import { getQuestionIntroTiming } from "@/lib/question-intro-timing";
import { rankPlayers } from "@/lib/ranking";
import type { LobbyPlayer } from "@/components/lobby/PlayerWall";
export function FinaleDemo({ players, close }: { players: LobbyPlayer[]; close: () => void }) {
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  const [tie, setTie] = useState(false);
  const [phone, setPhone] = useState(false);
  const timing = getQuestionIntroTiming({
    startedAtIso: new Date(start).toISOString(),
    nowMs: now,
    timeLimitMs: 20000,
    hasQuestion: true,
    revealed: false,
  });
  useEffect(() => {
    if (!timing.inIntro) return;
    const interval = setInterval(() => setNow(Date.now()), 60);
    return () => clearInterval(interval);
  }, [start, timing.inIntro]);
  const demo = players.find((p) => p.id === "demo") ?? players[0];
  const slots = [demo, ...players.filter((p) => p.id !== demo.id)].slice(0, 3);
  const results = rankPlayers(
    slots.map((p, i) => ({
      ...p,
      avatarId: p.avatarId ?? null,
      score: tie && i === 1 ? 8950 : [8950, 8120, 7760][i],
      joined_at: new Date(0).toISOString(),
    })),
  );
  return (
    <main style={{ margin: "auto", padding: "4vh 12px", maxWidth: 960 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 22,
        }}
      >
        <h1 className="font-display italic uppercase text-3xl">
          Bolt Island <span className="text-volt">/ Finale</span>
        </h1>
        <button onClick={close}>Back to lobby</button>
      </div>
      <div style={{ maxWidth: phone ? 380 : 920, margin: "auto" }}>
        {timing.inIntro ? (
          <IslandLaunch
            seconds={timing.introCountdown}
            go={timing.showIntroGo}
            progress={timing.introProgress}
            rounds={10}
            label="Multiple choice"
            description="Pick the correct answer"
            question={phone ? undefined : "Which planet is closest to the Sun?"}
            avatarId={demo.avatarId}
            total={phone ? undefined : players.length}
            ready={players.length}
          />
        ) : (
          <IslandPodium
            players={results}
            key={String(tie) + String(phone)}
            host={!phone}
            myId={phone ? demo.id : undefined}
          />
        )}
      </div>
      <div
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          justifyContent: "center",
          margin: "22px auto",
        }}
      >
        <button
          style={{
            background: "#c6ff00",
            color: "#081025",
            padding: "12px 20px",
            borderRadius: 12,
            fontWeight: 800,
          }}
          onClick={() => {
            const t = Date.now();
            setStart(t);
            setNow(t);
          }}
        >
          Replay countdown
        </button>
        <button style={{ padding: 10 }} onClick={() => setPhone(!phone)}>
          {phone ? "Host view" : "Player view"}
        </button>
        <button
          style={{ padding: 10 }}
          onClick={() => {
            setNow(start + 4001);
            setTie(!tie);
          }}
        >
          {tie ? "Clear tie" : "Tie for first"}
        </button>
      </div>
      <p style={{ textAlign: "center", color: "#abc1d4", fontSize: 13 }}>
        Preview only · Skips gameplay and uses sample scores
      </p>
    </main>
  );
}
