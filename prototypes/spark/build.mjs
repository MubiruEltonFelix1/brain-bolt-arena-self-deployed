import { build } from "esbuild";
import { readFileSync as read, writeFileSync } from "node:fs";
const {
  outputFiles: [js],
} = await build({
  entryPoints: ["spark.js"],
  bundle: true,
  minify: true,
  write: false,
  legalComments: "inline",
});
for (const island of [false, true, "crew"])
  writeFileSync(
    island === "crew" ? "Bolt-Crew.html" : island ? "Bolt-Island.html" : "Spark.html",
    read("index.html", "utf8")
      .replace(
        "</style>",
        island
          ? "aside{display:none}footer>span{text-shadow:0 1px 5px #000;color:white}header{background:linear-gradient(#020b2299,transparent)}footer{background:linear-gradient(transparent,#02091b99);bottom:0;padding-bottom:2.7vh}body{background:#051326}</style>"
          : "</style>",
      )
      .replace(
        '<div class="tools">',
        '<div class="tools">' +
          (island
            ? '<button id="night" aria-pressed="false" aria-label="Night sky"><svg viewBox="0 0 24 24"><path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/></svg><span>Night</span></button>'
            : ""),
      )
      .replace(
        "</title>",
        () =>
          "</title><!--" +
          read("node_modules/three/LICENSE", "utf8") +
          "\n" +
          read("Anton-LICENSE.txt", "utf8") +
          "-->",
      )
      .replace("</style>", island === "crew" ? read("crew.css", "utf8") + "</style>" : "</style>")
      .replace("<canvas ", island === "crew" ? read("crew.html", "utf8") + "<canvas " : "<canvas ")
      .replace("Spark ·", island === "crew" ? "Choose your character ·" : "Spark ·")
      .replace("Anton.ttf", "data:font/ttf;base64," + read("Anton.ttf").toString("base64"))
      .replace("<!--bundle-->", () => "<script>" + js.text + "</script>"),
  );
