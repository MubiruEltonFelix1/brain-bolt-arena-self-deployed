import { readRemoteLink } from "@/lib/remote-link";
import { useEffect, useRef, useState } from "react";
import { ScanLine } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";

export function GameScanner({
  onPin,
  disabled,
}: {
  onPin: (pin: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        disabled={disabled}
        className="mx-auto flex items-center gap-3 min-h-12 font-bold text-lg hover:text-volt"
      >
        <ScanLine aria-hidden size={26} /> Scan QR code
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Scan a game QR code</DialogTitle>
        <DialogDescription>Point your camera at the code on the host’s screen.</DialogDescription>
        {open && (
          <Camera
            onPin={(pin) => {
              setOpen(false);
              onPin(pin);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function Camera({
  onPin,
  remote = false,
}: {
  onPin: (pin: string) => void;
  remote?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("Starting camera…");
  const onResult = useRef(onPin);
  useEffect(() => {
    onResult.current = onPin;
  }, [onPin]);
  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: number;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    async function start() {
      const { default: decode } = await import("jsqr");
      if (closed) return;
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      const el = video.current;
      if (closed || !el) return stop();
      el.srcObject = stream;
      await el.play();
      if (closed) return;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw Error("Camera frame unavailable");
      setMessage("");
      function scan() {
        if (closed || !el || !ctx) return;
        if (el.readyState >= 2 && el.videoWidth) {
          const scale = Math.min(1, 720 / Math.max(el.videoWidth, el.videoHeight));
          const w = (canvas.width = Math.round(el.videoWidth * scale));
          const h = (canvas.height = Math.round(el.videoHeight * scale));
          ctx.drawImage(el, 0, 0, w, h);
          const qr = decode(ctx.getImageData(0, 0, w, h).data, w, h);
          if (qr) {
            // Only pass digits through the regular game lookup. Never open a scanned URL.
            const pin = remote
              ? readRemoteLink(qr.data, location.origin)
              : qr.data
                  .trim()
                  .match(/^(?:https?:\/\/[^/?#]+\/join\/)?(\d{4,8})\/?(?:[?#].*)?$/i)?.[1];
            if (pin) {
              stop();
              onResult.current(pin);
              return;
            }
            setMessage(
              remote
                ? "Use Pair remote on the host screen. The player QR cannot connect a remote."
                : "That isn’t a game code. Try the host’s QR code or enter the PIN.",
            );
          }
        }
        timer = window.setTimeout(scan, 200);
      }
      scan();
    }
    start().catch(() => {
      stop();
      if (!closed)
        setMessage(
          remote
            ? "Allow camera access or paste the remote link below."
            : "Camera unavailable. Allow camera access or close this window and enter the game PIN.",
        );
    });
    return () => {
      closed = true;
      clearTimeout(timer);
      stop();
    };
  }, [remote]);
  return (
    <>
      <video ref={video} muted playsInline className="w-full max-h-[50dvh] rounded-xl bg-black" />
      <p role="status">{message}</p>
    </>
  );
}
