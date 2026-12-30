import * as T from "three";
export function makeCrew({
  modelOnly = false,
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
}) {
  const $ = (s) => document.querySelector(s);
  const cast = [
    ["Spark", "Stegosaur", 0xb8ed19],
    ["Zuri", "Axolotl", 0xbc7bff],
    ["Turbo", "Turtle", 0x44d7ad],
    ["Blaze", "Cheetah", 0xffad26],
    ["Echo", "Hornbill", 0x439dff],
    ["Mochi", "Bush baby", 0xff978b],
    ["Frost", "Penguin", 0x305390],
    ["Dash", "Monkey", 0xae6940],
  ];
  const colors = [
    ["Original", 0],
    ["Mint", 0x47e6bd],
    ["Violet", 0xad83ff],
    ["Gold", 0xffba28],
    ["Coral", 0xff646c],
    ["Blue", 0x54adff],
  ];
  const gear = ["None", "Shades", "Crown", "Scarf", "Hoodie", "Headphones", "Glasses"];
  const plates = [],
    nose = [],
    mouth = [];
  rig.traverse((m) => {
    if (m.material === mat(orange)) plates.push(m);
    if (m.material === mat(0x698608)) nose.push(m);
    if ([mat(0x3d111e), mat(0xff5474)].includes(m.material)) mouth.push(m);
  });
  const parts = cast.map(([name]) => [group(head, name + "Face"), group(body, name + "Back")]);
  const skin = mat(lime),
    navy = 0x101932,
    white = 0xfff6dd;
  const dot = (p, c, x, y, z, r) => oval(p, c, x, y, z, r, r, 0.05);
  const tube = (p, c, coords, r) =>
    mesh(
      p,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(coords.map((a) => new T.Vector3(...a))),
        32,
        r,
        10,
        false,
      ),
      c,
    );
  for (const s of [-1, 1]) {
    const z = parts[1][0];
    for (let j = -1; j <= 1; j++) {
      const g = group(z, "Gill" + s + "_" + j, s * 0.84, 0.08, 0.04);
      g.rotation.z = j * s * 0.67;
      oval(g, 0xff488e, s * 0.36, 0, 0, 0.44, 0.102, 0.118);
      for (let k = 0; k < 3; k++)
        oval(g, 0xff86bd, s * (0.42 + k * 0.132), 0.097, 0, 0.056, 0.137, 0.053).rotation.z =
          -s * 0.54;
    }
    for (let j = 0; j < 3; j++)
      dot(z, 0xff71ab, s * (0.555 + j * 0.071), -0.127 + 0.05 * (j % 2), 0.966 - j * 0.043, 0.04);
    for (const n of [3, 5, 7]) {
      let p = parts[n][0],
        size = n === 5 ? 0.55 : n === 7 ? 0.405 : 0.305;
      let x = s * (n === 7 ? 1 : 0.8),
        y = n === 7 ? 0.17 : 0.685;
      oval(p, skin, x, y, 0, size, size, 0.23);
      oval(
        p,
        n === 3 ? navy : n === 7 ? 0xffba82 : 0xff727e,
        x,
        y,
        0.121,
        size * 0.76,
        size * 0.78,
        0.144,
      );
    }
    for (let j = 0; j < 3; j++) {
      dot(parts[3][0], 0x452a2d, s * (0.21 + j * 0.135), 0.74 - 0.045 * j, 0.686, 0.058);
      dot(
        parts[3][0],
        0x452a2d,
        s * (0.689 + j * 0.078),
        -0.065 - 0.088 * (j % 2),
        0.929 - j * 0.069,
        0.052,
      );
    }
    for (const n of [4, 6, 7])
      oval(parts[n][0], n === 7 ? 0xfdbd87 : white, s * 0.466, 0.195, 0.72, 0.437, 0.514, 0.261);
    for (const n of [3, 5, 7]) {
      oval(parts[n][0], n === 7 ? 0xffc086 : white, s * 0.136, -0.102, 1.079, 0.192, 0.117, 0.091);
    }
    for (const n of [4, 6]) {
      const p = parts[n][0];
      oval(p, skin, s * 0.14, 0.992, 0, 0.111, 0.281, 0.163).rotation.z = -s * 0.6;
    }
    for (let j = 0; j < 3; j++)
      dot(
        parts[2][0],
        0x0e9677,
        s * (0.63 + j * 0.087),
        -0.13 + 0.08 * (j % 2),
        0.934 - 0.057 * j,
        0.052,
      );
  }
  for (const n of [3, 5, 7]) oval(parts[n][0], black, 0, -0.056, 1.185, 0.126, 0.082, 0.085);
  for (const n of [4, 6]) {
    let p = parts[n][0],
      d = n === 4 ? 0.49 : 0.234;
    oval(p, 0xff9521, 0, -0.175, 1.12, 0.27, 0.119, d);
    oval(p, 0xffc125, 0, -0.043, 1.11, 0.31, 0.14, d * 1.16);
    if (n === 4) oval(p, navy, 0, -0.044, 1.615, 0.131, 0.088, 0.102);
  }
  for (const s of [-1, 1]) {
    oval(parts[5][0], skin, s * 1.051, 0.891, 0, 0.302, 0.61, 0.172).rotation.z = -s * 0.78;
    oval(parts[5][0], 0xff727e, s * 1.051, 0.891, 0.056, 0.235, 0.534, 0.152).rotation.z =
      -s * 0.78;
    oval(parts[6][0], white, s * 0.285, -0.217, 0.867, 0.397, 0.396, 0.215);
  }
  oval(parts[4][0], 0xffab09, 0, 0.105, 1.256, 0.16, 0.095, 0.32);
  const shell = parts[2][1];
  oval(shell, 0xffbe49, 0, 0.056, -0.44, 0.961, 1.016, 0.472);
  oval(shell, 0x94532f, 0, 0.054, -0.59, 0.91, 0.96, 0.574);
  for (let j = 0; j < 7; j++) {
    let a = (j * Math.PI) / 3,
      r = j === 6 ? 0 : 0.559;
    mesh(
      shell,
      new T.CylinderGeometry(0.282, 0.32, 0.12, 6),
      0xc8772f,
      r * Math.cos(a),
      0.07 + r * Math.sin(a),
      r ? -0.993 : -1.16,
    ).rotation.x = Math.PI / 2;
  }
  tube(
    parts[7][1],
    skin,
    [
      [0, -0.42, 0],
      [0.17, -0.65, -1],
      [0.69, -0.28, -1.4],
      [0.58, 0.39, -1.33],
      [0.18, 0.31, -1.33],
      [0.22, 0.055, -1.33],
    ],
    0.12,
  );
  tube(
    parts[3][1],
    skin,
    [
      [0, -0.45, 0],
      [0, -0.63, -0.95],
      [-0.43, -0.54, -1.53],
      [-0.77, -0.02, -1.8],
    ],
    0.122,
  );
  oval(parts[3][1], navy, -0.77, 0, -1.8, 0.13, 0.18, 0.13);
  const extras = gear.map((n, i) => group(i === 3 || i === 4 ? body : head, n));
  for (let s of [-1, 1]) {
    oval(extras[1], navy, s * 0.52, 0.217, 1.07, 0.396, 0.301, 0.12).rotation.y = s * 0.23;
    oval(extras[1], 0x689eda, s * 0.46, 0.312, 1.19, 0.165, 0.023, 0.018).rotation.z = 0.35;
  }
  oval(extras[1], navy, 0, 0.24, 1.11, 0.23, 0.051, 0.057);
  const crown = extras[2],
    gold = 0xffb600;
  mesh(crown, new T.CylinderGeometry(0.491, 0.44, 0.217, 36), gold, 0, 1.079, 0.15);
  for (let i = 0; i < 8; i++) {
    const x = 0.406 * Math.sin((i * Math.PI) / 4),
      z = 0.15 + 0.406 * Math.cos((i * Math.PI) / 4);
    mesh(crown, new T.ConeGeometry(0.2, 0.359, 6), gold, x, 1.28, z);
    oval(crown, 0xffdd42, x, 1.46, z, 0.054);
  }
  dot(crown, 0xec1760, 0, 1.095, 0.641, 0.087);
  mesh(extras[3], new T.TorusGeometry(0.689, 0.132, 12, 48), 0xf22653, 0, 0.59, 0.065).rotation.x =
    Math.PI / 2;
  oval(extras[3], 0xff2242, 0.39, 0.32, 0.805, 0.149, 0.357, 0.081).rotation.z = 0.39;
  const hoodie = extras[4],
    phones = extras[5],
    specs = extras[6];
  oval(hoodie, navy, 0, -0.01, 0.04, 0.9, 0.95, 0.93);
  mesh(hoodie, new T.TorusGeometry(0.78, 0.22, 12, 36), navy, 0, 0.55, 0).rotation.x = Math.PI / 2;
  const badge = new T.Shape(
    [
      [-0.05, 0.24],
      [0.17, 0.24],
      [0.04, 0.03],
      [0.16, 0.03],
      [-0.13, -0.26],
      [-0.04, -0.05],
      [-0.16, -0.05],
    ].map(([x, y]) => new T.Vector2(x, y)),
  );
  mesh(
    hoodie,
    new T.ExtrudeGeometry(badge, { depth: 0.02, bevelEnabled: false }),
    0xcfff00,
    0,
    -0.06,
    0.985,
  );
  mesh(phones, new T.TorusGeometry(1.21, 0.09, 10, 36, Math.PI), navy, 0, 0, 0.1);
  for (const side of [-1, 1]) {
    oval(hoodie, 0xffffff, side * 0.29, 0.25, 0.91, 0.024, 0.18, 0.024);
    oval(phones, navy, side * 1.18, 0, 0.05, 0.23, 0.49, 0.42);
    oval(phones, 0xbdff00, side * 1.33, 0, 0.09, 0.13, 0.38, 0.32);
    mesh(specs, new T.TorusGeometry(0.356, 0.046, 8, 32), navy, side * 0.5, 0.19, 1.15).rotation.y =
      side * 0.26;
  }
  oval(specs, navy, 0, 0.22, 1.19, 0.17, 0.042, 0.044);
  if (modelOnly) return dress;
  const key = "bolt.crew.v1";
  let state = [1, 0, 0];
  try {
    let saved = JSON.parse(localStorage.getItem(key));
    if (
      Array.isArray(saved) &&
      saved.length === 3 &&
      saved.every((v, i) => Number.isInteger(v) && v >= 0 && v < [8, 6, 4][i])
    )
      state = saved;
  } catch {}
  function dress([n, c, g]) {
    skin.color.set(colors[c][1] || cast[n][2]);
    plates.forEach((m) => (m.visible = n === 0));
    tail.visible = n < 2;
    tail.scale.set(n === 1 ? 0.34 : 1, n === 1 ? 0.8 : 1, n === 1 ? 0.76 : 1);
    nose.forEach((m) => (m.visible = n === 0 || n === 2));
    mouth.forEach((m) => (m.visible = n !== 4 && n !== 6));
    parts.forEach((pair, i) => pair.forEach((m) => (m.visible = n === i)));
    extras.forEach((m, i) => (m.visible = i === g));
  }
  const portrait = new T.OrthographicCamera(-1.75, 1.75, 1.53, -1.56, 0.1, 30);
  portrait.position.set(0, 2.68, 10);
  portrait.lookAt(0, 2.32, 0);
  renderer.setSize(160, 144, false);
  const lists = [cast, colors, gear],
    targets = ["#cast", "#colors", "#gear"];
  function refresh() {
    dress(state);
    const [name, species] = cast[state[0]];
    $("#identity strong").textContent = name;
    $("#identity span").textContent = species;
    $("canvas").setAttribute("aria-label", "3D " + name + ". Drag or use arrow keys to rotate.");
    targets.forEach((t, k) =>
      Array.from($(t).children).forEach((el, i) => el.setAttribute("aria-pressed", state[k] === i)),
    );
    $("#status").textContent = "Drag to rotate · Pinch or scroll to zoom";
  }
  lists.forEach((list, k) =>
    list.forEach((v, i) => {
      const btn = document.createElement("button"),
        name = k === 2 ? v : v[0];
      btn.setAttribute("aria-label", name);
      btn.title = name;
      if (k === 0) {
        dress([i, 0, 0]);
        renderer.render(scene, portrait);
        const img = new Image();
        img.alt = "";
        img.src = renderer.domElement.toDataURL();
        btn.append(img, name);
      } else if (k === 1)
        btn.style.setProperty(
          "--swatch",
          i ? "#" + v[1].toString(16).padStart(6, "0") : "conic-gradient(#fb5,#df7,#6df,#d8f,#fb5)",
        );
      else btn.textContent = name;
      btn.onclick = () => {
        state[k] = i;
        if (k === 0) state[1] = 0;
        refresh();
      };
      $(targets[k]).append(btn);
    }),
  );
  $("#shuffle").onclick = () => {
    state = lists.map((l) => Math.floor(Math.random() * l.length));
    refresh();
  };
  $("#undo").onclick = () => {
    state = [state[0], 0, 0];
    refresh();
  };
  $("#save").onclick = () => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
      $("#status").textContent = cast[state[0]][0] + " saved on this device";
    } catch {
      $("#status").textContent = "Storage unavailable. Preview only.";
    }
  };
  refresh();
}
