// LA HOJA DEL ALUMBRADO DE LA CALLE: los modelos de `lights.json → street.models` parados en fila, de costado, con el
// aparejo 3D del juego. Uso, contra un servidor de desarrollo FRESCO: node tools/shot-streetlamps.mjs <salida.png> [url]
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const [out, url = "http://localhost:8736/"] = process.argv.slice(2);
if (!out) { console.error("uso: node tools/shot-streetlamps.mjs <salida.png> [url]"); process.exit(1); }
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await b.newPage({ viewport: { width: 1000, height: 600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await onboard(page);
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.WORLD2D, null, { timeout: 60000 });
const { png, names, ink } = await page.evaluate(async () => {
  const [{ meshRig }, { Faces }, lamps] = await Promise.all([import("/src/render/three/rigMesh.js"), import("/src/render/three/geometry.js"),
    import("/src/render/streetLamp.js")]);
  // three, por la misma ruta que lo sirve el servidor
  const src = await (await fetch("/src/render/three/geometry.js")).text();
  const T = await import(/from "([^"]*three[^"]*)"/.exec(src)[1]);
  const names = lamps.LAMP_MODELS, cols = 10, W = 2000, H = 1500, rows = Math.ceil(names.length / cols);
  const scene = new T.Scene(), solid = new Faces(), lit = new Faces();
  scene.background = new T.Color("#f2f4f3");
  names.forEach((name, i) => {
    const x = (i % cols) * 9, z = -Math.floor(i / cols) * 19;
    // de costado: el brazo (+v) hacia la derecha de la hoja
    const R = meshRig(solid, x, 0, -Math.PI / 2, 1, z, null, { emissive: lit });
    lamps.streetLampForm(R, lamps.lampModel(name)); R.flush();
  });
  scene.add(solid.mesh(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), lit.mesh(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  scene.add(new T.HemisphereLight(0xffffff, 0xb0b8b8, 2.4));
  const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(-20, 30, 40); scene.add(sun);
  const cam = new T.OrthographicCamera(-5, cols * 9 - 4, 17, 17 - rows * 19, 0.1, 400);
  cam.position.set(0, 0, 100);
  const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(W, H); r.render(scene, cam);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"); g.drawImage(r.domElement, 0, 0);
  g.fillStyle = "#24454f"; g.font = "20px sans-serif"; g.textAlign = "center";
  names.forEach((n, i) => g.fillText(n, ((i % cols) * 9 + 5) / (cols * 9 + 1) * W, (17 + Math.floor(i / cols) * 19 + 1.1) / (rows * 19) * H));
  const px = g.getImageData(0, 0, W, H).data; let ink = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i] < 0xd0) ink++;
  return { png: cv.toDataURL("image/png").split(",")[1], names, ink };
});
writeFileSync(out, Buffer.from(png, "base64"));
await b.close();
if (ink < 5000) { console.error(`[FAIL] hoja en blanco (${ink} px)`); process.exit(1); }
if (errors.length) { console.error(`[alumbrado] errores: ${errors.join(" | ")}`); process.exit(1); }
console.log(`[alumbrado] ${names.length} modelos -> ${out}`);
