import { useSyncExternalStore, useEffect, useState } from "react";
import { syncServerClock, getServerAdjustedNow } from "@/lib/server-clock";
const key = "bb.live.device";
const event = "bb-device-mode";
function network() {
  return (
    navigator as Navigator & {
      connection?: EventTarget & { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
}
function subscribe(fn: () => void) {
  window.addEventListener(event, fn);
  window.addEventListener("storage", fn);
  network()?.addEventListener("change", fn);
  return () => {
    window.removeEventListener(event, fn);
    window.removeEventListener("storage", fn);
    network()?.removeEventListener("change", fn);
  };
}
let fallback: string | undefined;
function mode() {
  let saved = fallback;
  try {
    saved ??= localStorage.getItem(key) ?? undefined;
  } catch {}
  if (saved === "full" || saved === "battery" || saved === "data") return saved;
  const net = network();
  return net?.saveData || net?.effectiveType?.includes("2g") ? "auto-data" : "auto";
}
function useMode() {
  return useSyncExternalStore(subscribe, mode, () => "auto");
}
export function useDeviceMode() {
  const choice = useMode();
  const data = choice === "data" || choice === "auto-data";
  return { data, lite: data || choice === "battery" };
}
export function DeviceMode() {
  const choice = useMode();
  return (
    <label className="flex flex-wrap items-center justify-center gap-2 text-sm">
      Performance
      <select
        className="max-w-full rounded-lg bg-[#151230] text-white px-2 py-2"
        value={choice.startsWith("auto") ? "auto" : choice}
        onChange={(e) => {
          fallback = e.target.value;
          try {
            localStorage.setItem(key, fallback);
            fallback = undefined;
          } catch {}
          window.dispatchEvent(new Event(event));
        }}
      >
        <option value="auto">{choice === "auto-data" ? "Auto · low data" : "Auto"}</option>
        <option value="full">Full quality</option>
        <option value="battery">Battery saver</option>
        <option value="data">Low data</option>
      </select>
    </label>
  );
}
// No animation ticks while waiting in the lobby, paused, or reading results.
export function useRoundClock(
  s: {
    status: string;
    current_question_started_at: string | null;
    current_question_revealed: boolean;
    paused_at: string | null;
  } | null,
) {
  const { lite } = useDeviceMode();
  const [now, setNow] = useState(getServerAdjustedNow);
  const running = s?.status === "active" && !s.current_question_revealed && !s.paused_at;
  const start = s?.current_question_started_at;
  useEffect(() => {
    if (!running || !start) return;
    let alive = true;
    const tick = () => {
      if (alive && !document.hidden) setNow(getServerAdjustedNow());
    };
    const sync = () => {
      if (!document.hidden) {
        tick();
        void syncServerClock(true).then(tick);
      }
    };
    sync();
    const frame = setInterval(tick, lite ? 400 : 200);
    const adjust = setInterval(() => {
      if (!document.hidden) void syncServerClock();
    }, 30000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      alive = false;
      clearInterval(frame);
      clearInterval(adjust);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [running, start, lite]);
  return now;
}
