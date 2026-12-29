import { trackFanPass } from "@/lib/api/baraka.functions";
import { useState, useEffect } from "react";
import { type Run, poster, title } from "@/lib/baraka";
function cardTitle(r: Run) {
  if (!r.maximum) return title(r.score, r.total);
  const fraction = r.score / r.maximum;
  if (r.premier)
    return fraction === 1
      ? "Invincible"
      : fraction >= 0.8
        ? "Title contender"
        : fraction >= 0.5
          ? "Top half"
          : "Relegation battle";
  return fraction === 1
    ? "Human archive"
    : fraction >= 0.8
      ? "Headline hunter"
      : fraction >= 0.5
        ? "In the loop"
        : "Offline in 2026";
}
const route = (r: Run) => (r.premier ? "/premier-league" : r.maximum ? "/rewind" : "/baraka");
export function Board({ run: r }: { run: Run }) {
  return (
    <section className="rounded-3xl bg-[#081b2e] mt-5 p-5 md:p-8 border border-cyan-100/10">
      <h2 className="text-2xl font-bold text-cyan-200">
        {r.premier ? "Premier League" : r.maximum ? "Rewind" : "Fan"} leaderboard{" "}
        <span className="text-sm text-white/60">· Edition {r.version}</span>
      </h2>
      <p className="mt-2 mb-4 text-sm text-white/75">
        Top 10 · Best score per browser · Equal scores share a rank
      </p>
      {r.best != null && (
        <p className="bg-[#ffcd78] rounded-lg text-black font-bold p-3 mb-2">
          Your best · {r.maximum ? "Player" : "Fan"} #{r.badge} · Rank {r.rank} · {r.best}/
          {r.maximum ?? r.total}
        </p>
      )}
      {!r.board.length && <p>Be the first to finish this edition.</p>}
      {r.board.map((row) => (
        <div key={row.badge} className="flex items-center gap-5 py-3 border-b border-white/10">
          <strong className={row.rank <= 3 ? "text-[#ffcd78]" : "text-white/60"}>
            #{row.rank}
          </strong>{" "}
          {r.maximum ? "Player" : "Fan"} #{row.badge} {r.badge === row.badge && "· You"}
          <strong className="ml-auto">
            {row.best}/{r.maximum ?? r.total}
          </strong>
        </div>
      ))}
    </section>
  );
}
async function draw(r: Run) {
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 1350;
  const g = c.getContext("2d")!;
  const im = new Image();
  im.src = r.premier ? "/premier.jpg" : r.maximum ? "/rewind.webp" : poster;
  await Promise.all([im.decode(), document.fonts.ready]);
  if (r.premier) g.drawImage(im, 0, 0, 1200, 675);
  else if (r.maximum) g.drawImage(im, 0, -240, 1200, 1200);
  else g.drawImage(im, 0, -80, 1200, 1500);
  const grad = g.createLinearGradient(0, 0, 0, 1350);
  for (const [pos, color] of [
    [0, "#02142599"],
    [0.29, "#02142500"],
    [0.58, "#031222ef"],
    [1, "#020911"],
  ] as const)
    grad.addColorStop(pos, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1200, 1350);
  const gold = r.maximum ? "#fff21c" : "#ffcd78",
    ice = r.maximum ? "#fff21c" : "#83eaff";
  function label(t: string, x: number, y: number, size: number, color = "white", limit = 1060) {
    g.fillStyle = color;
    g.font = "900 " + size + "px Arial, sans-serif";
    g.fillText(t, x, y, limit);
  }
  label("BRAINBOLT   /   SPOTLIGHT", 68, 90, 32);
  label(
    (r.maximum ? "REPLAY   •   " : "FAN PASS   •   ") + String(r.badge).padStart(5, "0"),
    820,
    90,
    30,
    gold,
    320,
  );
  label(
    r.premier ? "PREMIER LEAGUE 2026" : r.maximum ? "2026 REWIND" : "JOSHUA BARAKA",
    68,
    650,
    46,
    gold,
  );
  label(cardTitle(r).toUpperCase(), 64, 760, 97, ice);
  g.strokeStyle = "#ffffff77";
  g.lineWidth = 3;
  g.setLineDash([10, 12]);
  g.beginPath();
  g.moveTo(70, 823);
  g.lineTo(1130, 823);
  g.stroke();
  label(String(r.score), 60, 1040, 196);
  label("/ " + (r.maximum ?? r.total), 330, 1035, 66, ice);
  label(r.percent === null ? "FIRST" : r.percent + "%", 615, 1038, 148, gold, 510);
  label(r.maximum ? "POINTS" : "CORRECT", 70, 1105, 32);
  label(
    r.percent === null ? "TO FINISH" : r.maximum ? "OF PLAYERS BEATEN" : "OF OTHER FANS BEATEN",
    620,
    1105,
    31,
  );
  label("EDITION " + r.version + "    /    CAN YOU BEAT ME?", 70, 1260, 34, ice);
  label(
    location.hostname === "127.0.0.1"
      ? r.premier
        ? "BRAINBOLT / FOOTBALL"
        : r.maximum
          ? "BRAINBOLT   /   REWIND"
          : "BRAINBOLT   /   FAN QUIZ"
      : location.host + route(r),
    725,
    1260,
    29,
    "white",
    400,
  );
  return c.toDataURL("image/png");
}
export function FanPass({ run: r }: { run: Run }) {
  const [url, set] = useState(""),
    [error, warn] = useState("");
  const comparison =
    r.percent === null
      ? "First to finish this edition!"
      : "I beat " + r.percent + "% of other players!";
  useEffect(() => {
    draw(r)
      .then(set)
      .catch(() => warn("Couldn’t create your image. You can still share the score below."));
  }, [r]);
  const share = encodeURIComponent(
    "I scored " +
      r.score +
      "/" +
      (r.maximum ?? r.total) +
      (r.premier
        ? " on Premier League 2026. "
        : r.maximum
          ? " on 2026 Rewind. "
          : " on the Joshua Baraka fan challenge. ") +
      cardTitle(r) +
      "! " +
      comparison +
      " Can you beat me? " +
      location.origin +
      route(r),
  );
  function track(kind: "x" | "whatsapp" | "native" | "download") {
    void trackFanPass({
      data: { kind, premier: r.premier, rewind: !!r.maximum, run: r.run },
    }).catch(() => {});
  }
  async function send() {
    try {
      const file = new File(
        [await (await fetch(url)).blob()],
        r.premier ? "premier-league-2026.png" : r.maximum ? "2026-rewind.png" : "baraka.png",
        { type: "image/png" },
      );
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: decodeURIComponent(share) });
        return track("native");
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      track("download");
    } catch (e) {
      if ((e as Error).name !== "AbortError") warn("Save the image and attach it manually.");
    }
  }
  return (
    <div className="space-y-3">
      {url && (
        <img
          className="mx-auto rounded-2xl border border-white/20 w-full max-w-sm"
          src={url}
          alt={cardTitle(r) + " · " + r.score + "/" + (r.maximum ?? r.total) + " · " + comparison}
        />
      )}
      <p>
        {comparison}{" "}
        {r.others > 0 &&
          "Compared with " + r.others + " other players’ best scores. Ties don’t count."}
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-2 text-center text-sm font-bold">
        <button
          type="button"
          disabled={!url}
          className="col-span-2 py-3 bg-cyan-200 rounded-xl text-black"
          onClick={send}
        >
          Share or save {r.maximum ? "scorecard" : "fan pass"}
        </button>
        {[
          ["Post on X", "https://twitter.com/intent/tweet?text="],
          ["WhatsApp", "https://wa.me/?text="],
        ].map(([label, href]) => (
          <a
            className="rounded-xl py-3 bg-white/10"
            key={label}
            href={href + share}
            onClick={() => track(label === "WhatsApp" ? "whatsapp" : "x")}
            target="_blank"
            rel="noreferrer"
          >
            {label}
          </a>
        ))}
      </div>
      <p className="text-xs text-white/70">
        Choose X from your phone’s share menu, or attach the saved image to your post on X.
      </p>
    </div>
  );
}
