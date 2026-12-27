import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export function island(scene) {
  const { sin, cos, PI } = Math,
    tau = PI * 2;
  let seed = 146;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const time = { value: 0 },
    night = { value: 0 },
    aspect = { value: 1 };
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { time, night, aspect },
      vertexShader: "varying vec2 v;void main(){v=uv; gl_Position=vec4(position.xy,1.,1.);}",
      fragmentShader: `
varying vec2 v;uniform float time,night,aspect;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
float noise(vec2 p){
vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
float h=v.y-.43,x=(v.x-.5)*aspect,t=time;
vec2 p=vec2(x,h),sun=vec2(min(.178*aspect,.225),.309);
vec3 warm=mix(vec3(1.,.63,.39),vec3(.13,.88,.95),night);
vec3 deep=mix(vec3(.05,.07,.22),vec3(.012,.024,.115),night);
vec3 c=mix(warm,mix(vec3(.41,.28,.6),vec3(.085,.2,.49),night),smoothstep(-.03,.24,h));
c=mix(c,deep,smoothstep(.12,.56,h));
float mist=noise(p*vec2(6,24)+t*.018)+.5*noise(p*vec2(15,50)+t*.027);
c+=smoothstep(.77,1.35,mist)*.17*vec3(1.,.72,.69);
vec2 star=p*88.;float r=hash(floor(star));
c+=step(.929,r)*(1.-smoothstep(.0,.10,length(fract(star)-.5)))*(.52+.35*sin(t*2.+r*193.))*smoothstep(.12,.32,h);
float d=length(p-sun);
c+=exp(-d*10.)*warm*.62;
c=mix(c,mix(vec3(1.,.97,.78),vec3(.87,.99,1.),night),1.-smoothstep(.046,.048,d));
for(int i=0;i<3;i++){
 float j=float(i);float m=(.025+.11*noise(vec2(x*6.+j*54.,j))+.03*noise(vec2(x*24.,j)))*(1.-.22*j);
 if(h<m)c=mix(vec3(.24,.23,.45),vec3(.025,.113,.24),.4*j+.18*night);}
if(h<0.){
 float a=-h;
 vec2 uv=vec2(x*19.,a*190.)/(.4+a*2.);
 float ripple=noise(uv+vec2(t*.45,t*1.1))*.66+noise(uv*2.6-t)*.34;
 c=mix(vec3(.06,.64,.76),vec3(.014,.108,.23),smoothstep(.0,.38,a));
 c*=.77+.4*ripple;
 c+=smoothstep(.65,.89,ripple)*.24;
 c+=warm*exp(-abs(x-sun.x)*9.)*(.28+smoothstep(.48,.72,ripple)*1.1);
 c*=1.-.38*night;}
c*=1.-.43*length(v-.5);
gl_FragColor=vec4(c,1.);}`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  const backdrop = new T.Scene();
  backdrop.add(sky);
  const target = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  target.texture.colorSpace = T.SRGBColorSpace;
  scene.background = target.texture;
  let renderedAt = -1,
    lastDark = null;
  const world = new T.Group();
  scene.add(world);
  const crowns = [],
    lights = [],
    stones = [],
    flat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92 });
  const rock = new T.DodecahedronGeometry(1, 0),
    ball = new T.IcosahedronGeometry(1, 1);
  function part(geo, color, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0, list = stones) {
    const a = geo.index ? geo.toNonIndexed() : geo.clone();
    a.deleteAttribute("uv");
    a.scale(w, h, d);
    a.rotateX(rx);
    a.rotateZ(rz);
    a.rotateY(ry);
    a.translate(x, y, z);
    const c = new T.Color(color),
      arr = [];
    for (let i = 0; i < a.attributes.position.count; i++) arr.push(c.r, c.g, c.b);
    a.setAttribute("color", new T.Float32BufferAttribute(arr, 3));
    list.push(a);
  }
  function batch(list, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(mergeGeometries(list), flat);
    world.add(m);
    m.position.set(x, y, z);
    return m;
  }
  function palm(x, y, z, s, lean) {
    const leaves = [];
    for (let i = 0; i < 11; i++) {
      const u = i / 10;
      part(
        new T.CylinderGeometry(0.105, 0.137, 0.31, 8),
        i % 2 ? 0x844121 : 0x985129,
        x + lean * u * u,
        y + s * u * 2.42,
        z,
        s,
        s,
        s,
        0,
        0,
        (-lean * u * 0.8) / s,
      );
    }
    for (let i = 0; i < 11; i++) {
      let geo = new T.PlaneGeometry(1, 1, 2, 12),
        p = geo.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const u = p.getY(j) + 0.5,
          k = p.getX(j);
        p.setXYZ(
          j,
          k * Math.pow(sin(PI * u), 0.61) * 0.75,
          (i % 2 ? 0.64 : 0.32) * u + 1.65 * u * (1 - u) - u * u * 0.87 - Math.abs(k) * 0.24,
          u * (i % 2 ? 1.25 : 1.53),
        );
      }
      geo.computeVertexNormals();
      part(
        geo,
        [0x18a455, 0x86c929, 0x069468, 0x45b445][i % 4],
        0,
        0,
        0,
        s,
        s,
        s,
        0,
        i * 2.4,
        0,
        leaves,
      );
    }
    for (let i = -1; i <= 1; i++)
      part(
        ball,
        0xab571d,
        i * 0.19 * s,
        -0.16 * s,
        0.1 * s,
        0.167 * s,
        0.2 * s,
        0.16 * s,
        0,
        0,
        0,
        leaves,
      );
    crowns.push(batch(leaves, x + lean, y + 2.42 * s, z));
  }
  flat.side = T.DoubleSide;
  function cliff(x, y, z, r) {
    part(new T.CylinderGeometry(1, 0.63, 1, 15), 0x243549, x, y - r * 0.57, z, r, r, r);
    part(new T.CylinderGeometry(0.98, 1, 0.12, 32), 0x479b25, x, y - r * 0.061, z, r, r, r);
    for (let i = 0; i < 28; i++) {
      let a = (i * tau) / 28,
        u = x + sin(a) * r * 0.87,
        v = z + cos(a) * r * 0.87;
      part(
        rock,
        [0x253550, 0x374861, 0x33415e][i % 3],
        u,
        y - 0.44 * r,
        v,
        r * 0.19,
        r * (0.31 + random() * 0.15),
        r * 0.16,
        0,
        a,
      );
      part(rock, i % 2 ? 0x399b31 : 0x48922a, u, y - 0.047 * r, v, r * 0.18, r * 0.09, r * 0.16);
    }
  }
  function fall(x, y, z, w, h) {
    const water = new T.Mesh(
      new T.PlaneGeometry(w, h, 20, 30),
      new T.ShaderMaterial({
        uniforms: { time, night },
        side: T.DoubleSide,
        transparent: true,
        vertexShader: `varying vec2 v;uniform float time;void main(){v=uv;vec3 p=position;p.z+=sqrt(1.-uv.y)*.49+sin(uv.x*22.)*.03;p.x+=.014*sin(uv.y*11.+time*2.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `varying vec2 v;uniform float time,night;void main(){float a=sin(v.x*51.+sin(v.x*17.));float b=sin(v.y*16.+time*5.+a*3.+v.x*7.);vec3 c=mix(vec3(.02,.53,.82),vec3(.61,1.,1.),.38+.26*a+.18*b+.28*pow(v.y,8.));gl_FragColor=vec4(c*(1.-.27*night),smoothstep(.0,.37,v.y)*.96);}`,
      }),
    );
    water.position.set(x, y - h / 2, z);
    world.add(water);
  }
  cliff(0, -0.045, 0, 3.32);
  part(new T.CylinderGeometry(1, 1.06, 0.11, 36), 0xd2a875, 0, -0.056, 0, 2.09, 1, 2.09);
  for (let i = 0; i < 19; i++) {
    let a = (i * tau) / 19;
    part(
      new T.CylinderGeometry(0.41, 0.45, 0.1, 7),
      i % 2 ? 0xb99168 : 0xc79b73,
      2.19 * sin(a),
      -0.059,
      2.19 * cos(a),
      1,
      1,
      1,
      0,
      a,
    );
  }
  palm(-2.53, 0.01, -1.32, 1.38, -0.66);
  palm(2.54, 0.01, -1.36, 1.17, 0.64);
  for (let i = 0; i < 58; i++) {
    let a = (i * tau) / 58,
      x = 2.91 * sin(a),
      z = 2.91 * cos(a);
    if (z > 0 && Math.abs(x) < 1.94) continue;
    const size = 0.23 + random() * 0.23;
    for (let j = -2; j <= 2; j++)
      part(
        rock,
        [0x038765, 0x89c92d, 0x14ae55][Math.abs(j)],
        x + j * 0.089,
        0.21,
        z,
        0.095,
        size,
        0.09,
        0.41,
        j,
        -j * 0.51,
      );
    if (i % 2 === 0) {
      let color = [0xff386b, 0xff9d00, 0xf24596][(i % 5) % 3];
      for (let k = 0; k < 5; k++)
        part(
          ball,
          color,
          x + 0.108 * cos(k * 1.257),
          size + 0.097 * sin(k * 1.257),
          z + 0.14,
          0.091,
          0.091,
          0.058,
        );
      part(ball, 0xffcc29, x, size, z + 0.21, 0.062);
    }
  }
  for (const sign of [-1, 1]) {
    fall(sign * 1.31, -0.05, 3.06, 0.65, 3);
    for (let j = 0; j < 3; j++) {
      let x = sign * [4.56, 6.7, 2.85][j],
        y = [0.72, 1.9, 2.85][j],
        z = -5 - j * 1.3,
        r = [0.99, 1.28, 0.45][j];
      cliff(x, y, z, r);
      palm(x, y, z, r * 0.44, sign * 0.16);
      fall(x - 0.12, y, z + r, 0.33 * r, r * 3);
    }
  }
  for (let i = 0; i < 2; i++) {
    let side = i ? 1 : -1;
    const curve = new T.QuadraticBezierCurve3(
      new T.Vector3(side * 3.06, 2.57, -1.32),
      new T.Vector3(side * 4.5, 1.4, -1.3),
      new T.Vector3(side * 7.4, 3.55, -1.4),
    );
    part(new T.TubeGeometry(curve, 25, 0.019, 6), 0x312335, 0, 0, 0, 1);
    for (let j = 0; j < 10; j++) {
      const p = curve.getPoint(j / 10);
      lights.push([p.x, p.y - 0.08, p.z, 0.075]);
    }
  }
  batch(stones);
  const glow = document.createElement("canvas");
  glow.width = glow.height = 64;
  const ctx = glow.getContext("2d"),
    grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "white");
  grad.addColorStop(0.18, "#fff49a");
  grad.addColorStop(0.25, "#ffc336aa");
  grad.addColorStop(1, "#ff780000");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const sparks = new T.BufferGeometry(),
    coords = new Float32Array(3 * (lights.length + 30));
  sparks.setAttribute("position", new T.BufferAttribute(coords, 3));
  const dots = new T.Points(
    sparks,
    new T.PointsMaterial({
      map: new T.CanvasTexture(glow),
      size: 0.48,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  world.add(dots);
  dots.frustumCulled = false;
  const sun = scene.children.find((o) => o.isDirectionalLight);
  const update = (dt, camera, dark, renderer) => {
    time.value += dt;
    night.value = dark ? 1 : 0;
    aspect.value = camera.right / camera.top;
    const width = Math.min(880, renderer.domElement.width, Math.round(800 * aspect.value)),
      height = Math.round(width / aspect.value);
    if (
      width !== target.width ||
      height !== target.height ||
      lastDark !== dark ||
      time.value - renderedAt > 1 / 25
    ) {
      target.setSize(width, height);
      renderer.setRenderTarget(target);
      renderer.render(backdrop, camera);
      renderer.setRenderTarget(null);
      renderedAt = time.value;
      lastDark = dark;
    }
    sun.intensity = dark ? 1 : 2.05;
    const t = time.value;
    crowns.forEach((c, i) => {
      c.rotation.z = 0.064 * sin(t * 1.5 + i);
      c.rotation.y = 0.048 * cos(t + i);
    });
    for (let i = 0; i < coords.length / 3; i++) {
      const a = i * 37 + t * 0.19;
      coords.set(
        lights[i] || [5.55 * sin(a), 1.85 + 1.76 * sin(i * 9 + t * 0.53), -2.4 + 1.6 * cos(a)],
        i * 3,
      );
    }
    sparks.attributes.position.needsUpdate = true;
    dots.material.size = Math.min(45, (innerHeight * 0.19 * camera.zoom) / (2 * camera.top));
  };
  update.dispose = () => {
    target.dispose();
    sky.geometry.dispose();
    sky.material.dispose();
  };
  return update;
}
