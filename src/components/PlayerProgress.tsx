import { Award, Lock, Trophy, Zap } from "lucide-react";
import { LEVEL_XP, playerProgress } from "@/lib/progression";
import type { CompetitionRow } from "@/lib/player-stats";

export function PlayerProgress({ rows,hideLevel=false }: { rows: CompetitionRow[]; hideLevel?: boolean }) {
  const p = playerProgress(rows);
  return (
    <section aria-label="Player progress" className="space-y-6">
      {!hideLevel && <LevelCard rows={rows}/>}
      <div>
        <h2 className="text-xl font-bold">Trophy cabinet</h2>
        <p className="mt-1 text-sm text-foreground/60">Ranked games with at least two players</p>
        <div className="grid grid-cols-3 gap-2 mt-3">
          {["Gold", "Silver", "Bronze"].map((label, i) => (
            <div key={label} className="rounded-2xl py-4 text-center bg-card border border-white/10"
              style={{color: ["#ffcf52", "#cae3f5", "#ffa674"][i]}}>
              <Trophy aria-hidden className="mx-auto" size={28} />
              <p className="mt-2 text-3xl font-display">{p.medals[i]}</p>
              <p className="text-sm">{label}</p>
            </div>
          ))}
        </div>
      </div>
      <div>
        <h2 className="text-xl font-bold">Achievements <span className="text-volt text-sm">{p.badges.filter(b => b.value >= b.target).length} / {p.badges.length}</span></h2>
        <div className="grid gap-3 sm:grid-cols-2 mt-3">
          {p.badges.map(b => {
            const earned = b.value >= b.target;
            return (
              <div key={b.name} className={"flex items-center gap-3 rounded-2xl border p-4 " + (earned ? "bg-volt/5 border-volt/30" : "bg-card border-border")}>
                {earned ? <Award className="shrink-0 text-volt" /> : <Lock size={18} className="shrink-0 text-foreground/50" />}
                <div className="flex-1"><h3 className="font-bold">{b.name}</h3><p className="text-xs text-foreground/70">{b.goal}</p></div>
                <span className="text-xs font-bold">{earned ? "Earned" : b.value + "/" + b.target}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function LevelCard({rows}:{rows:CompetitionRow[]}){
 const p=playerProgress(rows);
 return (
      <div className="rounded-3xl bg-gradient-to-br from-indigo-950 via-[#102343] to-[#062e3b] border border-white/10 p-5 sm:p-7 text-white">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="uppercase text-xs font-bold tracking-widest text-volt">Level {p.level}</p>
            <h2 className="font-display text-4xl uppercase italic mt-1">{p.title}</h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full px-4 py-2 bg-black/25 font-bold text-volt">
            <Zap size={18} fill="currentColor" />{p.xp.toLocaleString()} XP
          </div>
        </div>
        <div role="progressbar" aria-label="Level progress" aria-valuenow={p.progress} aria-valuemin={0} aria-valuemax={LEVEL_XP}
          className="my-3 h-3 bg-black/35 rounded-full overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-volt" style={{ width: p.progress / LEVEL_XP * 100 + "%" }} />
        </div>
        <p className="text-sm">{LEVEL_XP - p.progress} XP to level {p.level + 1}
          {p.nextTitle && <span className="text-white/70"> · {p.nextTitle[1]} at level {p.nextTitle[0]}</span>}
        </p>
        <details className="mt-3 text-sm text-white/80">
          <summary className="cursor-pointer py-2 font-bold">How to earn XP</summary>
          Each saved game earns 50 XP plus 5 XP for every 10% accuracy. Multiplayer wins add 25 XP. Second or third place adds 10 XP. Every {LEVEL_XP} XP unlocks a level.
        </details>
      </div>
 );
}
