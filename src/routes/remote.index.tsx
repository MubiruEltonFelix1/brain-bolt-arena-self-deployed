import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Camera } from "@/components/game-scanner";
import { readRemoteLink } from "@/lib/remote-link";
import { useAuthGate } from "@/hooks/use-auth-gate";
export const Route = createFileRoute("/remote/")({ component: ScanRemote });
function ScanRemote() {
  const gate = useAuthGate({ reason: "host", path: "/remote" });
  const [error, setError] = useState(false);
  return (
    <main className="mx-auto max-w-md p-6 space-y-5">
      <Link to="/hosting" className="text-volt">
        ← Host
      </Link>
      <h1 className="font-display text-4xl">BrainBolt Remote</h1>
      {gate.error ? (
        <button onClick={() => gate.retry()}>Retry sign-in check</button>
      ) : !gate.user ? (
        <p>Checking host account…</p>
      ) : (
        <>
          <p>
            Open <b>Pair remote</b> on your display and scan its QR code here.
          </p>
          <Camera remote onPin={(path) => location.assign(path)} />
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const path = readRemoteLink(
                String(new FormData(e.currentTarget).get("link")),
                location.origin,
              );
              if (path) location.assign(path);
              else setError(true);
            }}
          >
            <label htmlFor="link">Or paste the remote link</label>
            <input
              className="rounded-xl bg-white/10 p-3"
              id="link"
              name="link"
              required
              autoComplete="off"
              onChange={() => setError(false)}
            />
            {error && <p role="alert">Use the link from Pair remote on this site.</p>}
            <button className="rounded-xl bg-volt text-black font-bold p-3">Connect remote</button>
          </form>
        </>
      )}
    </main>
  );
}
