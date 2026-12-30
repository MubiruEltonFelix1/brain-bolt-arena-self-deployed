import { crowdBatches } from "./batches.js";
import * as T from "three";
import { buildRig, illuminate } from "./rig.js";
import { makeCrew } from "./crew.js";
import { island } from "./island.js";

// One context per wall. Coordinates follow the roster so labels, team dots
// and controls remain ordinary accessible HTML, including during paging.
export function mountStage(canvas, onFailure) {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) throw Error("WebGL unavailable");
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const wall = canvas.parentElement,
    back = new T.Scene(),
    front = new T.Scene();
  illuminate(front);
  illuminate(back);
  const live = !!wall.closest(".live-world,.bolt-podium");
  const animateIsland = live ? null : island(back);
  const camera = new T.OrthographicCamera(-5, 5, 4, -4, 0.1, 80);
  camera.position.set(0, 4.8, 14);
  camera.lookAt(0, 1.2, 0);
  const overlay = new T.OrthographicCamera(0, 1, 1, 0, 0.1, 2000);
  overlay.position.z = 900;
  const rigs = new T.Group();
  const batches = crowdBatches(front, 16);
  const models = [];
  let active = 0,
    quality = 1,
    slow = 0,
    onscreen = true;
  const visibility = new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    invalidate();
  });
  renderer.autoClear = false;
  function dispose(root) {
    const assets = new Set();
    root.traverse((obj) => {
      if (obj.geometry) assets.add(obj.geometry);
      if (obj.material) {
        assets.add(obj.material);
        if (obj.material.map) assets.add(obj.material.map);
      }
    });
    assets.forEach((item) => item.dispose());
  }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let dirty = true,
    last = 0,
    clock = 0,
    frame = 0,
    stopped = false;
  function invalidate() {
    dirty = true;
    if (!stopped && !frame && onscreen && !document.hidden) frame = requestAnimationFrame(tick);
  }
  document.addEventListener("visibilitychange", invalidate);
  reduce.addEventListener("change", invalidate);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const { width: w, height: h } = rect;
    // Supersample featured characters without multiplying the cost of a crowd.
    const featured = live && wall.querySelectorAll("[data-look]").length <= 3;
    const ratio = featured
      ? Math.min(Math.max(1.6, devicePixelRatio), 2.5, 2560 / w, Math.sqrt(2100000 / (w * h))) *
        Math.max(0.85, quality)
      : Math.min(devicePixelRatio, 1.4, 1250 / w, Math.sqrt(650000 / (w * h))) * quality;
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))
      renderer.setSize(w, h, false);
    camera.right = Math.max(4.65, (3.9 * w) / h);
    camera.left = -camera.right;
    camera.top = (camera.right * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    overlay.right = w;
    overlay.top = h;
    overlay.updateProjectionMatrix();
    active = 0;
    for (const slot of wall.querySelectorAll("[data-look]")) {
      const key = slot.dataset.seat;

      let m = models[active++];
      if (!m) {
        m = buildRig(rigs, !featured);
        m.dress = makeCrew({ ...m, modelOnly: true });
        m.phase = models.length * 1.79;
        m.arrived = clock;
        if (!live) {
          const platform = m.mesh(
            m.rig,
            new T.CylinderGeometry(1.51, 1.12, 0.36, 12),
            0x294758,
            0,
            -0.21,
            0,
          );
          m.mesh(m.rig, new T.CylinderGeometry(1.5, 1.52, 0.08, 16), 0x97d638, 0, -0.04, 0);
          platform.rotation.y = 0.15;
        }
        models.push(m);
        batches.register(m.rig);
      }
      m.rig.visible = true;
      if (m.key !== key) {
        m.arrived = clock;
        m.key = key;
      }
      m.slot = slot;
      m.dress(slot.dataset.look.split("").map(Number));
      const box = slot.getBoundingClientRect();
      m.baseScale = Math.min(box.width / (live ? 2.9 : 3.45), box.height / (live ? 5.45 : 4.75));
      m.rig.scale.setScalar(m.baseScale);
      m.rig.position.set(
        box.left - rect.left + box.width / 2,
        rect.bottom - box.bottom + box.height * (live ? 0.065 : 0.11),
        0,
      );
    }
    for (let i = active; i < models.length; i++) {
      models[i].rig.visible = false;
      models[i].slot = null;
      models[i].key = null;
    }
    batches.collect(rigs);
    invalidate();
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    delete canvas.dataset.ready;
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", invalidate);
    reduce.removeEventListener("change", invalidate);
    observer.disconnect();
    visibility.disconnect();
    batches.dispose();
    dispose(rigs);
    changes.disconnect();
    canvas.removeEventListener("webglcontextlost", fail);
    animateIsland?.dispose();
    dispose(back);
    dispose(front);
    renderer.dispose();
  }
  function fail() {
    stop();
    onFailure();
  }
  function tick(now) {
    if (stopped) return;
    frame = 0;
    if (!onscreen || document.hidden) return;
    if (!reduce.matches) frame = requestAnimationFrame(tick);
    if (!dirty && (reduce.matches || now - last < 1000 / (quality < 1 ? 20 : 28))) return;
    if (!dirty && last && quality > 0.65) {
      slow = now - last > 75 ? slow + 1 : 0;
      if (slow >= 12) {
        quality *= 0.8;
        slow = 0;
        resize();
      }
    }
    const dt = reduce.matches ? 0 : Math.min(0.08, (now - last) / 1000);
    clock += dt;
    last = now;
    dirty = false;
    try {
      for (let i = 0; i < active; i++) {
        const m = models[i];
        const t = m.phase + clock * 2.4;
        const joined = reduce.matches ? 2 : clock - m.arrived;
        if (live) {
          const pop = joined < 0.65 ? 0.13 * Math.sin((Math.PI * joined) / 0.65) : 0;
          m.rig.scale.setScalar(m.baseScale * (1 + pop));
        }
        const move = reduce.matches ? "" : m.slot.dataset.move;
        const cheer = m.slot.dataset.cheer === "true" && !reduce.matches;
        const jump =
          move === "wave"
            ? 0
            : cheer
              ? Math.abs(Math.sin(t * 3)) * 0.48
              : Math.max(0, 1 - joined * 3) ** 2 * 0.69;
        m.body.position.y = 1.1 + jump;
        m.body.rotation.z = move === "dance" ? 0.22 * Math.sin(t * 4) : 0;
        m.body.scale.y = 1 + 0.018 * Math.sin(t);
        m.head.rotation.z = 0.075 * Math.sin(t);
        m.rig.rotation.set(0.13, 0.29 * Math.sin(0.38 * t), 0);
        m.eyes.forEach((e) => (e.scale.y = 1 - 0.89 * Math.max(0, Math.cos(t)) ** 80));
        m.arms.forEach(
          (arm, i) =>
            (arm.rotation.z =
              (i * 2 - 1) *
              (move === "wave"
                ? i
                  ? 2 + 0.5 * Math.sin(t * 5)
                  : 0.35
                : cheer
                  ? 2.1
                  : i && joined < 1.3
                    ? 2 + 0.3 * Math.sin(t * 4)
                    : 0.32 + 0.06 * Math.sin(t))),
        );
        m.tail.rotation.y = 0.24 * Math.sin(t);
      }
      renderer.clear();
      animateIsland?.(dt, camera, true, renderer);
      if (!live) renderer.render(back, camera);
      renderer.clearDepth();
      batches.draw(rigs);
      renderer.render(front, overlay);
      canvas.dataset.ready = "true";
    } catch {
      fail();
    }
  }
  const observer = new ResizeObserver(resize);
  const changes = new MutationObserver((records) => {
    if (records.every((r) => r.attributeName === "data-cheer")) {
      invalidate();
      return;
    }
    try {
      resize();
    } catch {
      fail();
    }
  });
  visibility.observe(canvas);
  observer.observe(canvas);
  changes.observe(wall, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-look", "data-cheer", "data-seat"],
  });
  canvas.addEventListener("webglcontextlost", fail);
  try {
    resize();
    invalidate();
  } catch (err) {
    stop();
    throw err;
  }
  return stop;
}
