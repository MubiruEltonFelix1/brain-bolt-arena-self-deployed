const fs = require("fs"),
  esbuild = require("esbuild");
const path = ".vercel/output/static/assets/";
const css = fs
  .readdirSync(path)
  .filter((x) => x.endsWith(".css"))
  .map((f) => fs.readFileSync(path + f, "utf8"))
  .join("");
let out = esbuild.buildSync({
  entryPoints: ["prototypes/spark/lobby-demo.tsx"],
  jsx: "automatic",
  bundle: true,
  write: false,
  outdir: "/tmp/demo",
  loader: { ".webp": "dataurl", ".css": "empty" },
  minify: true,
  tsconfig: "tsconfig.json",
  define: { "process.env.NODE_ENV": '"production"' },
}).outputFiles[0].text;
if (!out.match(/"\/crew\/"\+([a-zA-Z]+)\.join\(""\)\+"\.webp"/))
  throw Error("Portrait embed failed");
let images = {};
for (const f of fs.readdirSync("public/crew"))
  images["/crew/" + f] =
    "data:image/webp;base64," + fs.readFileSync("public/crew/" + f).toString("base64");
fs.writeFileSync(
  "prototypes/spark/Bolt-Lobby.html",
  '<!DOCTYPE html><html lang="en" class="dark"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset=utf-8><title>Bolt Island · Local lobby</title><!--' +
    fs.readFileSync("node_modules/three/LICENSE", "utf8") +
    "\n" +
    fs.readFileSync("prototypes/spark/Anton-LICENSE.txt", "utf8") +
    "--><style>" +
    css.replace(/@import[^;]+;/g, "") +
    "@font-face{font-family:Anton;src:url(data:font/ttf;base64," +
    fs.readFileSync("prototypes/spark/Anton.ttf").toString("base64") +
    ")} .font-display{font-family:Anton,sans-serif}</style><div id=root></div><script>const portraits=" +
    JSON.stringify(images) +
    ";" +
    out.replace(/"\/crew\/"\+([a-zA-Z]+)\.join\(""\)\+"\.webp"/g, "portraits[$&]") +
    "</script></html>",
);
