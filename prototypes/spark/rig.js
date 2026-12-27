import * as T from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
export function buildRig(scene, compact = false) {
  const { sin, cos, PI } = Math;
  const lime = 0xb8ed19,
    cream = 0xffedac,
    orange = 0xff8109,
    black = 0x140c1c;
  const mats = new Map(),
    sphere = new T.SphereGeometry(1, compact ? 12 : 32, compact ? 9 : 22);
  function add(p, m, x = 0, y = 0, z = 0) {
    p.add(m);
    m.position.set(x, y, z);
    return m;
  }
  function group(p, name, ...pos) {
    let g = add(p, new T.Group(), ...pos);
    g.name = name;
    return g;
  }
  function mat(color) {
    if (!mats.has(color))
      mats.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: color === black ? 0.17 : 0.59 }),
      );
    return mats.get(color);
  }
  function mesh(p, geo, c, ...pos) {
    return add(p, new T.Mesh(geo, c.isMaterial ? c : mat(c)), ...pos);
  }
  function oval(p, c, x, y, z, a, b = a, d = a) {
    let m = mesh(p, sphere, c, x, y, z);
    m.scale.set(a, b, d);
    return m;
  }
  const rig = group(scene, "Spark"),
    body = group(rig, "Body", 0, 1.1, 0),
    head = group(body, "Head", 0, 1.14, 0.14);
  oval(body, lime, 0, 0, 0, 0.835, 0.96, 0.77);
  oval(body, cream, 0, -0.035, 0.397, 0.637, 0.761, 0.456);
  const bolt = new T.Shape(
    [
      [-0.025, 0.39],
      [0.237, 0.39],
      [0.047, 0.083],
      [0.23, 0.083],
      [-0.162, -0.382],
      [-0.046, -0.075],
      [-0.22, -0.075],
    ].map(([x, y]) => new T.Vector2(x, y)),
  );
  const emblem = mesh(
    body,
    new T.ExtrudeGeometry(bolt, {
      depth: 0.035,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
    }),
    0xffc000,
    0,
    -0.05,
    0.397,
  );
  emblem.geometry = new TessellateModifier(0.08, 9).modify(emblem.geometry);
  const pos = emblem.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++)
    pos.setZ(
      i,
      pos.getZ(i) +
        0.456 * Math.sqrt(1 - (pos.getX(i) / 0.637) ** 2 - ((pos.getY(i) - 0.015) / 0.761) ** 2),
    );
  emblem.geometry.computeVertexNormals();
  oval(head, lime, 0, 0.11, 0, 1.07, 0.95, 0.935);
  oval(head, lime, 0, -0.103, 0.332, 1.075, 0.726, 0.81);
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.49;
    let plate = oval(
      head,
      orange,
      1.018 * sin(a),
      0.08 + 1.035 * cos(a),
      -0.327,
      0.312,
      0.398,
      0.243,
    );
    plate.rotation.z = -a;
  }
  for (let i = 0; i < 3; i++) oval(body, orange, 0, 0.77 - i * 0.38, -0.68, 0.19, 0.27, 0.29);
  const tail = group(body, "Tail", 0, -0.46, -0.4);
  let tailGeo = new T.LatheGeometry(
    Array.from({ length: 45 }, (_, i) => {
      const t = i / 44;
      return new T.Vector2(0.505 * Math.pow(1 - t, 0.67), 1.73 * t);
    }),
    28,
  );
  tailGeo.rotateX(-PI / 2);
  let tp = tailGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    let t = -tp.getZ(i) / 1.73;
    tp.setY(i, tp.getY(i) - 0.91 * t + 1.055 * t * t);
  }
  tailGeo.computeVertexNormals();
  mesh(tail, tailGeo, lime);
  for (let i = 0; i < 5; i++) {
    let t = 0.11 + i * 0.176,
      r = 0.23 - 0.16 * t;
    oval(tail, orange, 0, 0.48 - 0.91 * t + 1.055 * t * t - 0.35 * t, -1.73 * t, r * 0.78, r, r);
  }
  const arms = [],
    legs = [],
    eyes = [],
    shine = new T.MeshBasicMaterial({ color: 0xffffff });
  for (let s of [-1, 1]) {
    const eye = group(head, "Eye" + s, s * 0.557, 0.219, 0.923);
    eye.rotation.y = s * 0.433;
    oval(eye, black, 0, 0, 0, 0.182, 0.218, 0.112);
    oval(eye, shine, -0.044, 0.074, 0.097, 0.049);
    oval(eye, shine, 0.061, -0.042, 0.104, 0.019);
    eyes.push(eye);
    oval(head, 0x698608, s * 0.116, 0.043, 1.122, 0.027, 0.043, 0.016).rotation.z = s * 0.38;
    const arm = group(body, "Arm" + s, s * 0.684, 0.334, 0.181);
    oval(arm, lime, 0, -0.299, 0, 0.222, 0.432, 0.234);
    oval(arm, lime, 0, -0.576, 0, 0.214, 0.221, 0.236);
    oval(arm, lime, -s * 0.112, -0.512, 0.152, 0.108, 0.128, 0.097);
    arms.push(arm);
    const leg = group(body, "Hip" + s, s * 0.435, -0.442, 0);
    oval(leg, lime, 0, -0.208, 0, 0.351, 0.425, 0.367);
    const foot = group(leg, "Foot" + s, 0, -0.438, 0.11);
    oval(foot, lime, 0, 0, 0, 0.372, 0.224, 0.453);
    for (let j = -1; j <= 1; j++)
      oval(foot, cream, j * 0.173, -0.117, 0.389 - j * j * 0.054, 0.082, 0.096, 0.128);
    legs.push(leg);
  }
  oval(head, 0x3d111e, 0, -0.222, 1.105, 0.241, 0.171, 0.058);
  oval(head, 0xff5474, 0, -0.31, 1.15, 0.148, 0.06, 0.022);

  return {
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
  };
}
export function illuminate(scene) {
  const hemi = new T.HemisphereLight(0xfffaff, 0xf8ae95, 1.31);
  scene.add(hemi);
  for (let [x, y, z, c, v] of [
    [-4, 7, 4, 0xffefd6, 2.05],
    [5, 3, 2, 0xc3eeff, 1.25],
    [-1, 4, -6, 0xcafaff, 4],
  ]) {
    const light = new T.DirectionalLight(c, v);
    light.position.set(x, y, z);
    scene.add(light);
  }
}
