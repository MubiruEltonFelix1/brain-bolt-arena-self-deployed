import { resolveAvatar } from "./avatar";
import { crewImage } from "./crew";

export async function passportImage(
  name: string,
  avatar: string,
  accent: string,
  title: string,
  stats: string[][],
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const bg = ctx.createLinearGradient(0, 720, 1080, 0);
  bg.addColorStop(0, "#050d1a");
  bg.addColorStop(0.65, "#132742");
  bg.addColorStop(1, accent);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 720);
  function label(text: string, x: number, y: number, size: number, color: string, width = 960) {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px sans-serif";
    ctx.fillText(text, x, y, width);
  }
  label("BRAINBOLT    /    PLAYER PASSPORT", 60, 88, 30, accent);
  label(name, 60, 248, 74, "white", 640);
  label(title, 60, 316, 36, accent, 640);
  const src = crewImage(avatar) ?? resolveAvatar(avatar).url;
  if (src) {
    const img = new Image();
    img.src = src;
    await img.decode();
    ctx.drawImage(img, 714, 68, 320, 320);
  }
  stats.forEach(([key, value], i) => {
    const x = 60 + i * 324;
    ctx.fillStyle = "#071527";
    ctx.beginPath();
    ctx.roundRect(x, 416, 308, 184, 24);
    ctx.fill();
    label(value, x + 22, 505, 52, "white", 265);
    label(key, x + 22, 557, 26, accent, 265);
  });
  label("ARENA     /     " + new Date().toISOString().slice(0, 10), 60, 672, 24, "#cae0f9");
  return new Promise<File>((resolve, reject) =>
    canvas.toBlob((blob) =>
      blob
        ? resolve(new File([blob], "brainbolt-passport.png", { type: "image/png" }))
        : reject(new Error("PNG unavailable")),
    ),
  );
}
