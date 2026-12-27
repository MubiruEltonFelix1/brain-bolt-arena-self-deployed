import { useEffect, useState } from "react";
import { CrewStage } from "@/components/lobby/CrewStage";
import { CrewPicker } from "@/components/lobby/CrewPicker";
import { crewImage, parseCrew, loadCrew, rememberCrew, crewNames } from "@/lib/crew";
import "@/components/lobby/LobbyBot.css";

export function ArenaCrew({
  id,
  cheer = false,
  size = 76,
}: {
  id: string | null;
  cheer?: boolean;
  size?: number;
}) {
  const look = parseCrew(id) ?? [0, 0, 0];
  return (
    <div
      className="crew-wall relative rounded-full overflow-hidden shrink-0 bg-cyan-950"
      style={{ width: size, height: size }}
    >
      <CrewStage />
      <div data-seat="solo" data-look={look.join("")} data-cheer={cheer} className="size-full">
        <img alt={crewNames[look[0]]} src={crewImage(id) ?? crewImage("crew1-000")!} />
      </div>
    </div>
  );
}
export function ArenaLocker() {
  const [id, setId] = useState("crew1-000");
  useEffect(() => setId(loadCrew()), []);
  return (
    <details className="rounded-xl border border-white/15 bg-white/5 p-3">
      <summary className="cursor-pointer flex gap-3 items-center">
        <ArenaCrew id={id} size={52} />
        <span className="font-bold">{crewNames[parseCrew(id)![0]]}</span>
        <span className="ml-auto text-volt text-sm">Change crew</span>
      </summary>
      <CrewPicker
        value={id}
        onChange={(next) => {
          if (parseCrew(next)) {
            rememberCrew(next);
            setId(next);
          }
        }}
        crewOnly
      />
    </details>
  );
}
