// node tools/shot-cave.mjs <out.png> <url de desarrollo> <sendero:k:yaw:pitch:back:up>… — los senderos de la isla y sus cuevas, de cerca
// (`tools/lib/caveSheet.js`), sin levantar el juego. Con `--light <metro>…`, el túnel de luz desde el tren (un metro negativo, desde afuera) y, con «u,v,z,u,v,z», el agua de la isla.
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
const [out = "cave.png", url = "http://localhost:8736/", ...list] = process.argv.slice(2);
const shots = (list.length ? list : ["mirador:0.6"]).map((s) => { const [trail, ...n] = s.split(":"), [k, yaw, pitch, back, up] = n.map(Number); return { trail, k, yaw, pitch, back, up }; });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
try {
  const page = await browser.newPage({ serviceWorkers: "block" }); page.on("pageerror", (e) => console.error(String(e))); await onboard(page);
  await page.goto(new URL("?render=2d", url).href, { waitUntil: "load" });
  const data = list[0] === "--light" ? await page.evaluate(async (at) => (await import("/tools/lib/lightSheet.js")).buildLightSheet(at), list.slice(1).map((q) => (q.includes(",") ? q.split(",").map(Number) : +q)))
    : await page.evaluate(async (shots) => (await import("/tools/lib/caveSheet.js")).buildCaveSheet(shots), shots);
  writeFileSync(out, Buffer.from(data.split(",")[1], "base64")); console.log(`[cave] ${out}`);
} finally { await browser.close(); }
