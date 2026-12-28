import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/league/confirm-action";
import { getLeagueCode, rotateLeagueCode } from "@/lib/leagues/api";
import { formatLeagueCode, leagueCodePath } from "@/lib/leagues/code";
import { toastLeagueError } from "@/lib/leagues/errors";
import { logActionError } from "@/lib/errors";

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Couldn't copy. Select the code and copy it yourself.");
  }
}

/** The league's permanent code: the invite for private leagues and the way into its live game. */
export function LeagueCodeCard({
  leagueId,
  visibility,
}: {
  leagueId: string;
  visibility: "public" | "private";
}) {
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    getLeagueCode(leagueId)
      .then((c) => {
        if (!cancelled) setCode(c);
      })
      .catch((e) => {
        logActionError(e, "load league code");
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [leagueId]);

  async function rotate() {
    setBusy(true);
    try {
      setCode(await rotateLeagueCode(leagueId));
      toast.success("New league code ready");
    } catch (e) {
      toastLeagueError(e, { context: "rotate league code" });
    } finally {
      setBusy(false);
    }
  }

  const display = code ? formatLeagueCode(code) : null;
  const link =
    code && typeof window !== "undefined"
      ? `${window.location.origin}${leagueCodePath(code)}`
      : null;
  const button =
    "min-h-11 border border-border px-4 font-mono text-xs uppercase hover:border-volt hover:text-volt disabled:opacity-50";

  return (
    <section aria-labelledby="code-heading" className="bg-card border border-border p-5 space-y-4">
      <div>
        <h2 id="code-heading" className="font-display text-2xl italic uppercase">
          League code
        </h2>
        <p className="text-sm text-foreground/70">
          {visibility === "private"
            ? "Players need this code to register. It also takes them straight into a live matchday."
            : "Share it so players can find the league and jump into a live matchday."}
        </p>
      </div>

      {link && (
        <div className="flex flex-wrap items-center gap-5">
          <QRCodeSVG
            title="Scan to join this league"
            value={link}
            size={156}
            marginSize={4}
            className="rounded-xl"
          />
          <a
            className="font-semibold text-volt underline underline-offset-4"
            href={"https://wa.me/?text=" + encodeURIComponent("Join my BrainBolt league " + link)}
            target="_blank"
            rel="noreferrer"
          >
            Share via WhatsApp
          </a>
        </div>
      )}
      {failed ? (
        <p className="text-sm text-foreground/60">
          We couldn't load the code. Refresh the page to try again.
        </p>
      ) : (
        <p
          aria-live="polite"
          className="font-display text-[6vw] sm:text-4xl italic tracking-wider text-volt select-all break-all"
        >
          {display ?? "LG-····-····"}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!display}
          onClick={() => display && void copy(display, "Code copied")}
          className={button}
        >
          Copy code
        </button>
        <button
          type="button"
          disabled={!link}
          onClick={() => link && void copy(link, "Invite link copied")}
          className={button}
        >
          Copy invite link
        </button>
        <ConfirmAction
          title="Make a new code?"
          body="The old code and invite link stop working. Players already registered stay registered."
          confirmLabel="New code"
          disabled={!code || busy}
          onConfirm={() => void rotate()}
          className="min-h-11 px-2 font-mono text-[11px] uppercase text-foreground/50 hover:text-pink-shock disabled:opacity-50"
        >
          New code
        </ConfirmAction>
      </div>
    </section>
  );
}
