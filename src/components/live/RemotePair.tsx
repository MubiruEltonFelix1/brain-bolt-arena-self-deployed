import { recordIssue } from "@/lib/runtime-health";
import { remotePath } from "@/lib/remote-link";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "../ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuthState } from "@/lib/auth-state";
import "./RemotePair.css";

// Presence only. Game actions always go through the existing authenticated host calls.
export function usePair(room: string, owner: string | undefined, phone: boolean) {
  const { user } = useAuthState();
  const [code, setCode] = useState("");
  const [retry, restart] = useState(0);
  const [paired, connect] = useState(false);
  const [failed, fail] = useState(false);
  const [open, toggle] = useState(false);
  const allowed = !!owner && user?.id === owner;
  useEffect(() => {
    setCode("");
    toggle(false);
    if (!allowed) return;
    const token = location.hash.match(/^#remote=([a-f0-9-]{36})$/)?.[1];
    if (phone) {
      setCode(token ?? "");
      return;
    }
    const key = "bb.display." + owner + "." + room;
    let id: string = crypto.randomUUID();
    try {
      const prior = sessionStorage.getItem(key);
      if (prior && remotePath(room, prior)) id = prior;
      sessionStorage.setItem(key, id);
    } catch {}
    setCode(id);
  }, [allowed, room, phone, owner]);
  useEffect(() => {
    connect(false);
    fail(false);
    if (!allowed || !code) return;
    let active = true;
    let timer: number | undefined;
    const resume = () => {
      if (active && navigator.onLine) restart((n) => n + 1);
    };
    const lost = () => {
      if (!active) return;
      connect(false);
      fail(true);
      if (timer === undefined) {
        recordIssue("remote");
        timer = window.setTimeout(resume, 6000);
      }
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) resume();
    };
    window.addEventListener("pageshow", restore);
    window.addEventListener("offline", lost);
    window.addEventListener("online", resume);
    const role = phone ? "phone" : "display";
    const channel = supabase.channel("remote:" + room + ":" + code);
    channel
      .on("presence", { event: "sync" }, () => {
        if (!active) return;
        const peers = Object.values(channel.presenceState<{ role: string }>()).flat();
        const connected =
          peers.some((p) => p.role === role) &&
          peers.some((p) => p.role === (phone ? "display" : "phone"));
        connect(connected);
        if (connected) {
          toggle(false);
          fail(false);
        }
      })
      .subscribe(async (status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          try {
            const result = await channel.track({ role });
            if (!active) return;
            if (result !== "ok") lost();
            else {
              window.clearTimeout(timer);
              timer = undefined;
              fail(false);
            }
          } catch {
            lost();
          }
        } else {
          lost();
        }
      });
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", resume);
      void supabase.removeChannel(channel);
    };
  }, [allowed, room, code, phone, retry]);
  const path = remotePath(room, code);
  const url = path && typeof window !== "undefined" ? location.origin + path : "";
  const label = !allowed
    ? "Host login required"
    : failed
      ? "Reconnecting…"
      : phone
        ? paired
          ? "Display connected"
          : code
            ? "Waiting for display"
            : "Remote · standalone"
        : paired
          ? "Remote connected"
          : "Pair remote";
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Open on your phone with the same host account.");
    } catch {
      toast.error("Select and copy the address below.");
    }
  }
  return { paired, open, phone, label, copy, url, allowed, toggle };
}
export function PairButton({ pair }: { pair: ReturnType<typeof usePair> }) {
  const { phone, label, paired, url, allowed, open, toggle, copy } = pair;
  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger className="bb-pair" data-connected={paired} aria-label={label} title={label}>
        <Smartphone size={18} />
        <span>{label}</span>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="bb-pair-panel">
        <DialogTitle>BrainBolt Remote</DialogTitle>
        <strong>{label}</strong>
        {!allowed ? (
          <p>Sign in with the account that opened this lobby.</p>
        ) : phone ? (
          <p>
            Control the game here. To link a display, scan its Pair remote code with your phone
            while signed in as the host.
          </p>
        ) : (
          url && (
            <>
              <p>
                On your phone, open Host → Scan remote QR, or use your camera and sign in as the
                host. The display switches to Projector when connected.
              </p>
              <QRCodeSVG value={url} size={260} marginSize={4} level="M" />
              <small>Host only · Keep this code off the audience screen.</small>
              <button className="bb-copy" onClick={copy}>
                Copy remote link
              </button>
              <input
                readOnly
                aria-label="Remote link"
                value={url}
                onFocus={(e) => e.target.select()}
              />
            </>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
