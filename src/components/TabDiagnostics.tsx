import { useState } from "react";
import { runtimeHealth } from "@/lib/runtime-health";
import { joinTelemetryCounters } from "@/lib/join-telemetry";
import { resultEventBuffer } from "@/lib/result-analytics";

function snapshot() {
  const health = runtimeHealth();
  const joins = joinTelemetryCounters();
  const results = resultEventBuffer();
  const total = (event: string) => results.filter(e => e.event === event).length;
  return {
    "Channel connections": joins.joinSuccesses,
    "Failed connections": joins.joinFailures,
    "Successful reconnects": joins.reconnectSuccesses,
    "Slowest connection (ms)": joins.slowestConnectMs,
    "Roster refreshes after incomplete reads": health.roster,
    "3D fallbacks": health.graphics,
    "Settings failures": health.settings,
    "Scoring failures": health.grade,
    "Page errors": health.render + health.script + health.rejection,
    "Results viewed": total("result_viewed"),
    "Shares completed": total("result_share_completed"),
    "Replays": total("replay_clicked"),
  };
}

export function TabDiagnostics() {
  const [stats, setStats] = useState(snapshot);
  return (
    <details className="rounded-2xl border border-border bg-card p-5"
      onToggle={e => { if (e.currentTarget.open) setStats(snapshot()); }}>
      <summary className="font-bold cursor-pointer">Session diagnostics</summary>
      <p className="text-sm text-foreground/70 mt-3">
        This tab only. Refreshing the page clears these counts. Results, shares and replays use the latest 100 result events.
      </p>
      <dl className="mt-4 divide-y divide-white/10">
        {Object.entries(stats).map(([label, value]) => (
          <div className="flex justify-between py-2 gap-3 text-sm" key={label}>
            <dt>{label}</dt><dd className="tabular-nums font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <button className="text-volt min-h-11" onClick={() => setStats(snapshot())}>Refresh counts</button>
    </details>
  );
}
