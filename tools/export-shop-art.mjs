// LO QUE LA TIENDA DE TSURU ACCOUNT NECESITA PARA MOSTRAR LAS COSAS DEL JUEGO COMO SE VEN EN EL JUEGO:
//   src/churchill/art.json          los dibujos de la ropa (`football.json → kits`, `avatars.json → wear`) y dónde está cada pintura
//   public/churchill/<vehículo>.webp  el vehículo con cada una de sus pinturas, en una sola lámina (la primera es la de fábrica)
// node tools/export-shop-art.mjs <url de un dev FRESCO> <carpeta de tsuru-account>
// Se corre después de `pnpm export:shop` si cambió un vehículo, una pintura o una prenda.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const [url, out] = process.argv.slice(2);
if (!url || !out) { console.error("uso: node tools/export-shop-art.mjs <url> <carpeta de tsuru-account>"); process.exit(2); }
const read = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
const CATALOG = read("src/content/shop-catalog.generated.json");
const W = 192, H = 144, COLS = 6, CLOSE = 1.16;   // CLOSE: el visor deja aire para girar; quieto, se recorta
const plain = (o) => Array.isArray(o) ? o.map(plain) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith("_")).map(([k, v]) => [k, plain(v)])) : o;

const shown = CATALOG.items.filter((i) => i.sku.startsWith("vehicle:") && !i.hidden).map((i) => i.vehicle);
const vehicles = Object.fromEntries(shown.map((v) => [v, CATALOG.items.filter((i) => i.sku.startsWith(`paint:${v}:`)).map((i) => ({ id: i.sku.split(":")[2], inks: i.inks, pattern: i.pattern }))]));

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1, reducedMotion: "reduce" });
await onboard(page);
await page.goto(url, { waitUntil: "load" });
const dirs = [join(out, "src/churchill"), join(out, "public/churchill")];
for (const d of dirs) mkdirSync(d, { recursive: true });
let bytes = 0;
for (const [key, paints] of Object.entries(vehicles)) {
  const data = await page.evaluate(async ({ key, paints, W, H, COLS, CLOSE }) => {
    const [{ mountVehicle }, { VEHICLES, paintedVehicle }, { state }] = await Promise.all(["/src/render/three/vehicleTurntable.js", "/src/game/vehicles.js", "/src/game/state.js"].map((m) => import(/* @vite-ignore */ m)));
    const player = state.player; state.player = null;              // el vehículo solo, sin quien maneja
    const view = Object.assign(document.createElement("canvas"), { style: `position:fixed;left:0;top:0;width:${Math.round(W * CLOSE)}px;height:${Math.round(H * CLOSE)}px` });
    document.body.append(view);
    const turn = mountVehicle(view), sheet = Object.assign(document.createElement("canvas"), { width: COLS * W, height: Math.ceil((paints.length + 1) / COLS) * H }), g = sheet.getContext("2d");
    [null, ...paints].forEach((p, n) => {
      const paint = p && (p.pattern ? { id: p.id, hex: p.inks[0], trim: p.inks[1], accent: p.inks[2], pattern: p.pattern } : { hex: p.inks[0] });
      turn.update(key, paint ? paintedVehicle(key, paint) : VEHICLES[key]);
      g.drawImage(view, (view.width - W) / 2, (view.height - H) / 2, W, H, (n % COLS) * W, Math.floor(n / COLS) * H, W, H);
    });
    turn.dispose(); view.remove(); state.player = player;
    return sheet.toDataURL("image/webp", 0.86).split(",")[1];
  }, { key, paints, W, H, COLS, CLOSE });
  const file = Buffer.from(data, "base64"); bytes += file.length;
  writeFileSync(join(dirs[1], key + ".webp"), file);
}
await browser.close();
writeFileSync(join(dirs[0], "art.json"), JSON.stringify({
  catalog: { version: CATALOG.version, digest: CATALOG.digest },
  sheet: { w: W, h: H, cols: COLS }, vehicles: Object.fromEntries(Object.entries(vehicles).map(([v, p]) => [v, p.map((x) => x.id)])),
  kits: plain(read("src/content/football.json").kits), wear: plain(read("src/assets/avatars.json").wear),
}) + "\n");
console.log(`${shown.length} vehículos, ${Object.values(vehicles).flat().length} pinturas, ${Math.round(bytes / 1024)} KB`);
