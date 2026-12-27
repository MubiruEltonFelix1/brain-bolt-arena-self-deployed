import { FinaleDemo } from "./finale-demo";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { CrewPicker } from "@/components/lobby/CrewPicker";
import { PlayerWall, type LobbyPlayer } from "@/components/lobby/PlayerWall";
import { lobbyLayout } from "@/lib/lobby-layout";
import { loadCrew, rememberCrew } from "@/lib/crew";
const defaults = ["Spark", "Zuri", "Turbo", "Blaze"].map((nickname, i) => ({
  id: String(i),
  nickname,
  avatarId: "crew1-" + i + "0" + i,
}));
const channel =
  typeof BroadcastChannel === "function" ? new BroadcastChannel("bolt-demo-11d") : null;
function App() {
  const [width, setWidth] = useState(window.innerWidth);
  React.useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const [look, setLook] = useState(loadCrew);
  const [name, setName] = useState("Kato");
  const [players, setPlayers] = useState<LobbyPlayer[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("bolt-demo-roster") || "null") || defaults;
    } catch {
      return defaults;
    }
  });
  const [cheer, setCheer] = useState({});
  function sync(next: LobbyPlayer[]) {
    setPlayers(next);
    try {
      localStorage.setItem("bolt-demo-roster", JSON.stringify(next));
    } catch {}
  }
  React.useEffect(() => {
    if (channel)
      channel.onmessage = (e) => {
        if (e.data === "cheer") react();
        else if (Array.isArray(e.data)) sync(e.data);
      };
  }, []);
  function react() {
    setCheer({ demo: "🔥" });
    setTimeout(() => setCheer({}), 2200);
  }
  function send(next: LobbyPlayer[]) {
    sync(next);
    channel?.postMessage(next);
  }
  const [finale, setFinale] = useState(false);
  if (finale) return <FinaleDemo players={players} close={() => setFinale(false)} />;
  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4">
      <h1 className="font-display italic uppercase text-3xl">
        Bolt Island <span className="text-volt">/ Crowd demo</span>
      </h1>
      {location.hash !== "#player" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Simulate crowd</span>
          {[4, 16, 50, 100, 250].map((size) => (
            <button
              key={size}
              style={{
                padding: "9px 12px",
                borderRadius: 10,
                background: players.length === size ? "#c6ff00" : "#1d3147",
                color: players.length === size ? "black" : "white",
              }}
              aria-pressed={players.length === size}
              onClick={() =>
                send(
                  Array.from({ length: size }, (_, i) => ({
                    id: "p" + i,
                    nickname:
                      [
                        "Kato",
                        "Zuri",
                        "Maya",
                        "Leo",
                        "Teddy",
                        "Asha",
                        "Luca",
                        "Nala",
                        "Tendo",
                        "Ivy",
                        "Owen",
                        "Bea",
                        "Jo",
                        "Amina",
                        "Alex",
                        "Emma",
                      ][i % 16] + (i < 16 ? "" : " " + (i + 1)),
                    avatarId:
                      "crew1-" + (i % 8) + (Math.floor(i / 8) % 6) + ((i + Math.floor(i / 8)) % 4),
                  })),
                )
              }
            >
              {size}
            </button>
          ))}
          <a
            className="text-volt"
            href={location.hash === "#host" ? "#demo" : "#host"}
            onClick={() => setTimeout(() => location.reload(), 0)}
          >
            {location.hash === "#host" ? "Show picker" : "Host view"}
          </a>
        </div>
      )}
      <button
        style={{
          background: "#c6ff00",
          color: "#081025",
          padding: "12px 20px",
          borderRadius: 12,
          fontWeight: 800,
        }}
        onClick={() => setFinale(true)}
      >
        Preview countdown & podium
      </button>
      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        {location.hash !== "#host" && (
          <div className="space-y-3">
            <input
              aria-label="Nickname"
              className="rounded-xl p-3 w-full bg-card"
              value={name}
              maxLength={16}
              onChange={(e) => setName(e.target.value)}
            />
            <CrewPicker value={look} onChange={setLook} />
            <button
              disabled={name.trim().length < 2}
              className="rounded-xl bg-volt text-black w-full p-3 font-bold"
              onClick={() => {
                rememberCrew(look);
                send([
                  ...players.filter((p) => p.id !== "demo"),
                  { id: "demo", nickname: name.trim(), avatarId: look },
                ]);
              }}
            >
              Join demo
            </button>
            <div className="flex gap-4">
              <button
                onClick={() => {
                  react();
                  channel?.postMessage("cheer");
                }}
              >
                Cheer
              </button>
              <button onClick={() => send(defaults)}>Reset lobby</button>
            </div>
          </div>
        )}
        {location.hash !== "#player" && (
          <div style={{ gridColumn: location.hash === "#host" ? "1/-1" : undefined }}>
            <PlayerWall host players={players} reactions={cheer} layout={lobbyLayout(width)} />
          </div>
        )}
      </div>
      <p className="text-sm text-foreground/70">
        Local simulation · No live game or account required
      </p>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
