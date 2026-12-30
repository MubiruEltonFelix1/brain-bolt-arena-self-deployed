import { chromium } from "playwright";
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
const dir = "../../public/crew";
await mkdir(dir, { recursive: true });
const result = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
import * as T from 'three'
import {buildRig,illuminate} from './rig.js'
import {makeCrew} from './crew.js'
const scene=new T.Scene(),r=new T.WebGLRenderer({antialias:true,alpha:true})
r.setSize(168,168)
const model=buildRig(scene)
illuminate(scene)
const dress=makeCrew({...model,modelOnly:true})
const cam=new T.OrthographicCamera(-2.04,2.04,2.04,-2.04,.1,30)
cam.position.set(0,2.38,10);cam.lookAt(0,1.92,0)
model.rig.rotation.y=-.2
for(let i=0;i<2;i++)model.arms[i].rotation.z=(i*2-1)*.38
window.portrait=code=>{dress(code);r.render(scene,cam);return r.domElement.toDataURL('image/webp',.88).split(',')[1]}
`,
  },
  bundle: true,
  write: false,
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", console.error);
  await page.addScriptTag({ content: result.outputFiles[0].text });
  for (let n = 0; n < 8; n++)
    for (let c = 0; c < 6; c++)
      for (let g = Number(process.env.FIRST_GEAR || 0); g < 7; g++) {
        const code = [n, c, g];
        const img = await page.evaluate((x) => window.portrait(x), code);
        await writeFile(dir + "/" + code.join("") + ".webp", Buffer.from(img, "base64"));
      }
} finally {
  await browser.close();
}
