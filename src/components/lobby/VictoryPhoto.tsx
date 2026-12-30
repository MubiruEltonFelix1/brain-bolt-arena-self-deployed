import { useState } from "react";
import { Download } from "lucide-react";
import { crewImage } from "@/lib/crew";
import { resolveAvatar } from "@/lib/avatar";
import type { PodiumEntry } from "@/lib/result-presentation";

export function VictoryPhoto({ players }: { players: readonly PodiumEntry[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function save() {
    setBusy(true);
    setError(false);
    try {
      const canvas = document.createElement("canvas");
      const cols = Math.min(6, players.length);
      const rows = Math.ceil(players.length / cols);
      canvas.width = 1500;
      canvas.height = 200 + rows * (cols <= 3 ? 720 : 400);
      const ctx = canvas.getContext("2d")!;
      const bg = ctx.createRadialGradient(750, 300, 0, 750, 400, 980);
      bg.addColorStop(0, "#522296");
      bg.addColorStop(1, "#090326");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.textAlign = "center";
      ctx.fillStyle = "#caff00";
      ctx.font = "italic 900 42px sans-serif";
      ctx.fillText("BRAINBOLT", 750, 75);
      ctx.fillStyle = "#fff";
      ctx.font = "900 62px sans-serif";
      ctx.fillText("Final standings", 750, 157);
      await Promise.all(
        players.map(async (p, i) => {
          const img = new Image();
          img.src = crewImage(p.avatarId) ?? resolveAvatar(p.avatarId, p.id).url;
          await img.decode();
          const w = 1400 / cols,
            x = 750 + ((i % cols) - (cols - 1) / 2) * w;
          const big = cols <= 3;
          const y = 200 + Math.floor(i / cols) * (big ? 720 : 400);
          const bottom = y + (big ? 680 : 370);
          const top = bottom - (big ? 290 - 40 * (p.rank - 1) : 150);
          const size = Math.min(w * 0.93, top - y);
          ctx.drawImage(img, x - size / 2, top - size, size, size);
          ctx.fillStyle = ["#ffd359", "#d6defa", "#ffac7e"][p.rank - 1];
          ctx.beginPath();
          ctx.roundRect(x - w * 0.47, top, w * 0.94, bottom - top, 24);
          ctx.fill();
          ctx.fillStyle = "#1b0c33";
          ctx.font = "900 " + (big ? 68 : 36) + "px sans-serif";
          ctx.fillText("#" + p.rank, x, top + (big ? 78 : 44));
          ctx.font = "bold " + (big ? 46 : 28) + "px sans-serif";
          ctx.fillText(p.nickname, x, top + (big ? 139 : 87), w * 0.87);
          ctx.fillText(p.score.toLocaleString() + " pts", x, top + (big ? 191 : 127), w * 0.87);
        }),
      );
      const link = document.createElement("a");
      link.download = "BrainBolt-winners.png";
      link.href = canvas.toDataURL("image/png");
      if (link.href === "data:,") throw Error();
      link.click();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="relative z-10 py-4">
      <button className="d-outline inline-flex gap-2 items-center" disabled={busy} onClick={save}>
        <Download size={18} />
        {busy ? "Creating photo…" : "Download winners’ photo"}
      </button>
      {error && <p role="alert">Couldn't save the photo. Please try again.</p>}
    </div>
  );
}
