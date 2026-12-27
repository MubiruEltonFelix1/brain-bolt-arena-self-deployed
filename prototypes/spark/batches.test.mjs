import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { buildRig } from "./rig.js";
import { makeCrew } from "./crew.js";
import { crowdBatches } from "./batches.js";
test("all 192 looks reuse the same instance buffers without stale players", () => {
  const scene = new T.Scene(),
    root = new T.Group(),
    batches = crowdBatches(scene, 16);
  const models = Array.from({ length: 16 }, () => {
    const model = buildRig(root, true),
      dress = makeCrew({ ...model, modelOnly: true });
    batches.register(model.rig);
    return { ...model, dress };
  });
  const initial = scene.children.map((b) => b.uuid);
  for (let start = 0; start < 192; start += 16) {
    models.forEach((model, j) => {
      const k = start + j;
      model.dress([k % 8, Math.floor(k / 8) % 6, Math.floor(k / 48)]);
    });
    batches.collect(root);
    batches.draw(root);
    let total = 0;
    root.traverseVisible((m) => {
      if (m.isMesh) total++;
    });
    assert.equal(
      scene.children.reduce((n, b) => n + b.count, 0),
      total,
    );
    assert.deepEqual(
      scene.children.map((b) => b.uuid),
      initial,
    );
  }
  models.forEach((m) => (m.rig.visible = false));
  batches.collect(root);
  assert.ok(scene.children.every((b) => !b.visible));
  batches.dispose();
  assert.equal(scene.children.length, 0);
});
