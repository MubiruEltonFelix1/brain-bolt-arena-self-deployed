import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import * as T from "three";
export async function bake(rig, pose) {
  let nodes = [];
  rig.traverse((o) => {
    if (o.isGroup) nodes.push(o);
  });
  let clips = ["Idle", "Wave", "Land", "Run", "Cheer"].map((name, i) => {
    const duration = [4, 3, 2, Math.PI / 4, 1 / 0.83][i],
      frames = Math.ceil(duration * 25);
    const times = [],
      tracks = [];
    const samples = nodes.flatMap((node) =>
      ["position", "quaternion", "scale"].map((key) => ({ node, key, data: [] })),
    );
    for (let f = 0; f <= frames; f++) {
      times.push((f / frames) * duration);
      pose(i, (f / frames) * duration);
      for (let { node, key, data } of samples) data.push(...node[key].toArray());
    }
    for (let { node, key, data } of samples) {
      const n = data.length / times.length;
      if (data.every((v, j) => v === data[j % n])) continue;
      // Blend cyclic clips to their starting pose. Land plays once.
      if (i !== 2)
        for (let j = frames - 3; j <= frames; j++)
          for (let k = 0; k < n; k++) {
            const index = j * n + k;
            data[index] += (data[k] - data[index]) * (1 - (frames - j) / 4);
          }
      const Track = key === "quaternion" ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack;
      tracks.push(new Track(node.name + "." + key, times, data));
    }
    return new T.AnimationClip(name, duration, tracks);
  });
  pose(0, 0);
  const file = await new GLTFExporter().parseAsync(rig, { binary: true, animations: clips });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([file]));
  link.download = "Spark.glb";
  link.click();
}
