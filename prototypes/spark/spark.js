import { makeCrew } from "./crew.js";
import { island } from "./island.js";
import { buildRig, illuminate } from "./rig.js";
import * as T from "three";
const $ = (s) => document.querySelector(s),
  canvas = $("canvas"),
  scene = new T.Scene(),
  camera = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 80);
const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
if (!context) {
  $("#msg").textContent = "Enable WebGL 2 to view Spark.";
  throw Error("WebGL unavailable");
}
const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
const { sin, cos, PI } = Math,
  tau = PI * 2;
const {
  rig,
  head,
  body,
  tail,
  mesh,
  oval,
  group,
  mat,
  lime,
  orange,
  black,
  cream,
  eyes,
  legs,
  arms,
  add,
} = buildRig(scene);
illuminate(scene);
const isIsland = !!$("#night");
const studio = !!$("#studio");
if (studio)
  makeCrew({
    rig,
    head,
    body,
    tail,
    scene,
    renderer,
    mesh,
    oval,
    group,
    mat,
    lime,
    orange,
    black,
    cream,
  });
const updateIsland = isIsland ? island(scene) : null;
let dark = false;
if (isIsland)
  $("#night").onclick = () => {
    $("#night").setAttribute("aria-pressed", (dark = !dark));
  };
if (!isIsland) {
  const base = group(scene, "Plinth");
  function disc(rt, rb, h, y, c) {
    mesh(base, new T.CylinderGeometry(rt, rb, h, 96), c, 0, y, 0);
  }
  disc(2.19, 2.04, 0.18, -0.21, 0x0b263c);
  disc(2.205, 2.205, 0.032, -0.106, new T.MeshBasicMaterial({ color: 0xb8fb24 }));
  disc(2.155, 2.21, 0.09, -0.045, 0x214661);
  for (const r of [1.79, 2.1])
    mesh(base, new T.RingGeometry(r, r + 0.014, 96), 0x5a91a3, 0, 0.002, 0).rotation.x = -PI / 2;
}
const tex = document.createElement("canvas");
tex.width = tex.height = 128;
const ctx = tex.getContext("2d"),
  g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
g.addColorStop(0, "#01091aff");
g.addColorStop(1, "#01091a00");
ctx.fillStyle = g;
ctx.fillRect(0, 0, 128, 128);
const shadow = mesh(
  scene,
  new T.PlaneGeometry(3.24, 2.52),
  new T.MeshBasicMaterial({ map: new T.CanvasTexture(tex), transparent: true, depthWrite: false }),
  0,
  0.012,
  0,
);
shadow.rotation.x = -PI / 2;
if (!isIsland) {
  const stars = new T.BufferGeometry(),
    points = [];
  for (let i = 0; i < 460; i++) points.push(Math.random() * 24 - 12, Math.random() * 12 - 6, -5);
  stars.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  scene.add(
    new T.Points(
      stars,
      new T.PointsMaterial({ color: 0xb8f8ff, size: 2, transparent: true, opacity: 0.36 }),
    ),
  );
}
let mode = 0,
  time = 0,
  paused = false,
  spinning = false,
  yaw = -0.4,
  pitch = isIsland ? 0.23 : 0.13,
  zoom = 1;
function pose() {
  let t = time,
    a = t * tau,
    b = sin(a * 0.47),
    run = mode === 3,
    wave = mode === 1,
    land = mode === 2,
    cheer = mode === 4;
  let phase = t * 8,
    leap = cheer ? Math.max(0, sin(a * 0.83)) : 0,
    fall = land ? t % 2 : 0;
  const drop = land ? Math.max(0, 1 - (fall / 0.44) ** 2) : 0;
  const squat = land
    ? Math.exp(-((fall - 0.53) ** 2) / 0.013)
    : cheer
      ? Math.max(0, -sin(a * 0.83)) ** 6
      : 0;
  let lift = run ? 0.105 * Math.abs(sin(phase)) : 0.715 * leap + drop * 0.85;
  body.position.y = 1.1 + lift - 0.174 * squat;
  body.rotation.y = run ? 0.15 * cos(phase) : 0.049 * b;
  body.rotation.x = run ? 0.24 : 0.12 * squat;
  body.scale.y = 1 + 0.014 * b - 0.083 * squat;
  head.rotation.z = wave ? -0.13 + 0.05 * sin(a) : 0.038 * b;
  head.rotation.x = run ? -0.155 + 0.04 * sin(phase * 2) : -0.055 * b - 0.16 * leap + 0.18 * squat;
  tail.rotation.y = 0.31 * sin(t * 2 + 0.36);
  tail.rotation.x = 0.06 * b + 0.13 * leap;
  shadow.material.opacity = 0.94 - lift * 0.78;
  for (let i = 0; i < 2; i++) {
    let s = i * 2 - 1;
    eyes[i].scale.y = 1 - 0.93 * Math.pow(Math.max(0, cos(2 * t + 1)), 260);
    arms[i].rotation.z =
      s *
      (wave && i
        ? 2.21 + 0.38 * sin(t * 8)
        : cheer
          ? 1.2 + 1.12 * leap
          : land
            ? 0.4 + drop * 1.31
            : run
              ? 0.35
              : 0.28 + 0.057 * b);
    arms[i].rotation.x = run ? s * 1.14 * sin(phase) : -0.31 + 0.071 * b;
    legs[i].rotation.x = run ? -s * 0.94 * sin(phase) : -0.38 * leap - 0.32 * drop;
    legs[i].position.y = 0.658 - (1.1 - 0.174 * squat) / body.scale.y;
  }
}
const paths = [
  "M2 12h5l3-9 4 18 3-9h5",
  "M6 10l-2-4a1.5 1.5 0 013-1l3 5-2-7a1.6 1.6 0 013-1l2 7-1-6a1.5 1.5 0 013 0l2 8 2-3q4-2 2 3l-3 8q-6 7-12-1l-4-7q0-4 4-1l3 4",
  "M12 2v14m-6-6 6 6 6-6M4 21h16",
  "M16 4a1.5 1.5 0 1 0 0 .01M4 12l4-5 6 1 3 5h5M13 9l-3 6 5 2-1 5M10 14l-3 5H2",
  "M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z",
];
const buttons = ["Idle", "Wave", "Land", "Run", "Cheer"].map((name, i) => {
  const btn = document.createElement("button");
  btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + paths[i] + '"/></svg>' + name;
  btn.setAttribute("aria-pressed", i === 0);
  btn.onclick = () => {
    mode = i;
    time = 0;
    setPaused(false);
    buttons.forEach((e, j) => e.setAttribute("aria-pressed", j === i));
  };
  $("nav").append(btn);
  return btn;
});
function spin(v) {
  spinning = v;
  $("#spin").setAttribute("aria-pressed", v);
}
function setPaused(v) {
  paused = v;
  $("#pause").setAttribute("aria-label", v ? "Play animation" : "Pause animation");
  $("#pause path").setAttribute("d", v ? "M7 5L18 12 7 19Z" : "M8 5v14m8-14v14");
}
setPaused(matchMedia("(prefers-reduced-motion: reduce)").matches);
$("#pause").onclick = () => setPaused(!paused);
$("#spin").onclick = () => spin(!spinning);
$("#reset").onclick = () => {
  spin(false);
  yaw = -0.4;
  pitch = isIsland ? 0.23 : 0.13;
  zoom = 1;
};
const pointers = new Map();
const dist = () => {
  let [p, q] = pointers.values();
  return Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
};
function rotate(dx, dy) {
  spin(false);
  yaw += dx * 0.011;
  pitch = T.MathUtils.clamp(pitch + dy * 0.006, 0.018, isIsland ? 0.42 : 0.84);
}
const scale = (k) => (zoom = T.MathUtils.clamp(zoom * k, 0.72, 1.7));
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, e);
};
canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId);
canvas.onpointermove = (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const prev = pointers.size === 2 ? dist() : 0;
  pointers.set(e.pointerId, e);
  if (prev) scale(dist() / prev);
  else rotate(e.clientX - p.clientX, e.clientY - p.clientY);
};
canvas.onwheel = (e) => {
  e.preventDefault();
  scale(Math.exp(-e.deltaY * 0.001));
};
canvas.onkeydown = (e) => {
  if (e.key.startsWith("Arrow")) {
    e.preventDefault();
    rotate(
      e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0,
      e.key === "ArrowDown" ? 14 : e.key === "ArrowUp" ? -14 : 0,
    );
  }
};
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, isIsland ? 1.5 : 2));
  renderer.setSize(w, h, false);
  const compact = matchMedia("(max-width:850px),(max-aspect-ratio:6/5)").matches;
  const height = studio
    ? Math.max(8.1, (4.6 * h) / w)
    : isIsland
      ? Math.max(8.25, Math.min(13, (5.85 * h) / w))
      : Math.max((4.95 * h) / w, compact ? 8.8 : 7.55, h < 650 ? 9.4 : 0);
  camera.right = (height * w) / h / 2;
  camera.left = -camera.right;
  camera.top = height * 0.5;
  camera.bottom = -camera.top;
}
window.addEventListener("resize", resize);
resize();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.07, (now - last) / 1000);
  last = now;
  if (!paused) time += dt;
  if (spinning) yaw += dt * 0.7;
  rig.rotation.y = yaw;
  pose();
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  camera.position.set(0, 1.69 + 14 * sin(pitch), 14 * cos(pitch));
  camera.lookAt(0, 1.69, 0);
  updateIsland?.(paused ? 0 : dt, camera, dark, renderer);
  renderer.render(scene, camera);
  $("#msg").hidden = true;
});

if (!studio && location.hash === "#export") {
  const copy = rig.clone();
  import("./export.js").then(({ bake }) =>
    bake(copy, (i, t) => {
      const prev = [mode, time];
      mode = i;
      time = t;
      pose();
      copy.traverse((o) => {
        if (o.isGroup) {
          const source = rig.getObjectByName(o.name);
          o.position.copy(source.position);
          o.quaternion.copy(source.quaternion);
          o.scale.copy(source.scale);
        }
      });
      [mode, time] = prev;
      pose();
    }),
  );
}
