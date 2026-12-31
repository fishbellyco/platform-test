// Renders apps/web/public/keyring/charms/*.glb to matching .webp thumbnails.
// Needs Playwright with Chromium, and `pnpm dev` running on :3000.   node tools/charms/thumbnails.cjs
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require(require.resolve("esbuild", { paths: [path.dirname(require.resolve("tsx/package.json", { paths: [process.cwd()] }))] }));

const dir = path.resolve(__dirname, "../../apps/web/public/keyring/charms");
const source = `
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(192, 192); r.toneMapping = THREE.NeutralToneMapping;
const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture;
window.shoot = async (url) => {
  const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(-2, 3, 4); s.add(sun);
  const g = (await new GLTFLoader().loadAsync(url)).scene; g.rotation.x = -Math.PI / 2; s.add(g);
  g.traverse((o) => { if (o.isMesh) o.geometry = toCreasedNormals(o.geometry, 0.6); });
  g.traverse((o) => { if (o.material && /mirror|pick/i.test(o.material.name)) Object.assign(o.material, { metalness: 0.9, roughness: 0.16 }); });
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(20, 1, 1, 1000);
  const d = Math.max(size.x, size.y) / 2 / Math.tan(Math.PI / 18) * 1.12;
  cam.position.set(c.x + d * 0.3, c.y + d * 0.16, c.z + d * 0.95); cam.lookAt(c);
  r.render(s, cam);
  return r.domElement.toDataURL("image/webp", 0.86);
};`;

(async () => {
  const js = esbuild.buildSync({ stdin: { contents: source, resolveDir: path.resolve(__dirname, "../../apps/web") }, bundle: true, write: false, format: "iife" }).outputFiles[0].text;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto("http://localhost:3000/embed-demo.html");
  await page.addScriptTag({ content: js });
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".glb"))) {
    const url = await page.evaluate((u) => window.shoot(u), `/keyring/charms/${file}`);
    fs.writeFileSync(path.join(dir, file.replace(".glb", ".webp")), Buffer.from(url.split(",")[1], "base64"));
  }
  await browser.close();
})();
