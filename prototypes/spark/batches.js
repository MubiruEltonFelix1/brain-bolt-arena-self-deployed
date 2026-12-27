import * as T from "three";

// Rig construction is deterministic. Corresponding custom parts have the same
// geometry across models, and all rounded parts share a single unit sphere.
export function crowdBatches(scene, capacity) {
  const groups = new Map();
  function register(rig) {
    let index = 0;
    rig.traverse((obj) => {
      if (!obj.isMesh) return;
      const geo = obj.geometry;
      const tag = geo.type === "SphereGeometry" ? "sphere" : index;
      const key = [tag, obj.material.type, obj.material.roughness].join(":");
      index++;
      let group = groups.get(key);
      if (!group) {
        const material = obj.material.clone();
        material.color.set(0xffffff);
        const size = capacity * (tag === "sphere" ? 80 : 1);
        const batch = new T.InstancedMesh(geo, material, size);
        batch.count = 0;
        batch.frustumCulled = false;
        batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
        scene.add(batch);
        group = { batch, parts: [] };
        groups.set(key, group);
      }
      obj.userData.batch = group;
    });
  }
  function collect(root) {
    for (const { parts } of groups.values()) parts.length = 0;
    root.traverseVisible((obj) => {
      if (!obj.isMesh) return;
      const { batch, parts } = obj.userData.batch;
      if (parts.length >= batch.instanceMatrix.count) throw Error("Crew capacity exceeded");
      batch.setColorAt(parts.length, obj.material.color);
      parts.push(obj);
    });
    for (const { batch, parts } of groups.values()) {
      batch.count = parts.length;
      batch.visible = batch.count > 0;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  }
  function draw(root) {
    root.updateMatrixWorld(true);
    for (const { batch, parts } of groups.values()) {
      if (!parts.length) continue;
      for (let i = 0; i < parts.length; i++) batch.setMatrixAt(i, parts[i].matrixWorld);
      batch.instanceMatrix.clearUpdateRanges();
      batch.instanceMatrix.addUpdateRange(0, parts.length * 16);
      batch.instanceMatrix.needsUpdate = true;
    }
  }
  function dispose() {
    for (const { batch } of groups.values()) {
      scene.remove(batch);
      batch.dispose();
      batch.material.dispose();
    }
    groups.clear();
  }
  return { register, collect, draw, dispose };
}
