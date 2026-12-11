// LOS FERRIS ZARPAN DIRECTO — sólo las rutas de los dos ferris del golfo, sobre el manifest VIVO.
//
//   node tools/fix-ferry-start.mjs           # corrige `ferries[*].route` y no toca nada más
//   node tools/fix-ferry-start.mjs --check   # falla si alguna ruta todavía hace el gancho
//
// Existe aparte de `pnpm world:punta` a propósito: ese emisor rehace La Punta entera desde una copia
// prístina del mundo, y la copia de `logs/world-pristine/` o la de `meta.puntaBase` pueden ser más
// viejas que el mundo publicado. Para enderezar dos rutas no hace falta arriesgar lo demás. El emisor usa
// la misma función (`tools/lib/ferryStart.mjs`), así que la próxima corrida completa sale igual.
//
// Después de escribir: `python3 tools/world_snapshot.py save` en el mismo commit.
import { readFileSync, writeFileSync } from "node:fs";
import { fixFerryStart, hasHook } from "./lib/ferryStart.mjs";

const PATH = "src/world2d/manifest.json";
const raw = readFileSync(PATH, "utf8");
const manifest = JSON.parse(raw);
if (JSON.stringify(manifest) !== raw) throw new Error("[ferris] el manifest no da la vuelta byte por byte: no se reescribe");

const gulf = (manifest.ferries || []).filter((f) => f.berthPose);
if (!gulf.length) throw new Error("[ferris] el manifest no trae los ferris del golfo con su rampa (`berthPose`)");
let fixed = 0;
for (const f of gulf) {
  const next = fixFerryStart(f);
  const again = fixFerryStart({ ...f, route: next });
  if (JSON.stringify(again) !== JSON.stringify(next)) throw new Error(`[ferris] ${f.id}: el zarpe no es idempotente`);
  if (hasHook({ ...f, route: next })) throw new Error(`[ferris] ${f.id}: la ruta corregida todavía vuelve atrás`);
  if (JSON.stringify(next) !== JSON.stringify(f.route)) {
    console.log(`[ferris] ${f.id}: ${f.route.length / 2} → ${next.length / 2} puntos`);
    f.route = next; fixed++;
  }
}
if (process.argv.includes("--check")) {
  if (fixed) { console.error(`[ferris] ${fixed} ruta(s) todavía hacen el gancho al zarpar`); process.exit(1); }
  console.log("[ferris] las rutas del golfo zarpan directo");
  process.exit(0);
}
if (fixed) writeFileSync(PATH, JSON.stringify(manifest));
console.log(fixed ? `[ferris] ${fixed} ruta(s) corregidas en ${PATH}` : "[ferris] nada que corregir");
