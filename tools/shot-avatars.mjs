// node tools/shot-avatars.mjs <out.png> [url] — LA HOJA DE LOS AVATARES (contra un servidor de desarrollo
// FRESCO, como las otras hojas que importan módulos fuente: `pnpm dev --port 8736 --strictPort`).
//
// Una fila por perfil (el de omisión, los ejemplos del catálogo de Tsuru y cuatro al azar): el sprite de Tsuru
// de frente y el mismo avatar en vóxeles de frente, a tres cuartos, de lado, de espaldas, caminando, corriendo
// y sentado. Se compara con `tools/png-diff.mjs`: con el mismo código sale idéntica.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const out = args[0] || "avatars.png";
const url = args[1] || "http://localhost:8736/";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader", "--use-gl=swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, serviceWorkers: "block" });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await onboard(page);
try {
  // cualquier página del juego sirve: lo que importa es que Vite sirva la hoja con sus importaciones resueltas
  await page.goto(new URL("?render=2d", url).href, { waitUntil: "load" });
  // `--people`: la galería de la gente del puerto, un guardarropa por fila
  const people = process.argv.includes("--people"), gait = process.argv.includes("--gait");
  // `--bones`: la radiografía, con los huesos y las articulaciones a la vista
  const bones = process.argv.includes("--bones"), body = process.argv.includes("--body"), close = process.argv.includes("--close"), heads = process.argv.includes("--heads");
  // `--seat`: las piernas de quien va sentado y pedaleando, de cerca
  // `--gear=N`: lo que se lleva puesto, de a ocho desde la fila N
  const gear = process.argv.find((a) => a.startsWith("--gear")), first = gear ? +(gear.split("=")[1] || 0) : -1;
  // `--drive[=bici,cart,…]`: las manos en el manubrio o el volante, de cerca
  const drive = process.argv.find((a) => a.startsWith("--drive"))?.split("=").concat("1")[1];
  // `--drum`: el tambor de la villa, el golpe tiempo por tiempo y sus correas
  const drum = process.argv.includes("--drum") ? (await page.evaluate(async () => (await import("/tools/lib/drumSheet.js")).buildDrumSheet())) : null;
  // `--band[=trompeta,…|todos]`: la orquesta de la tarima tocando una canción (`--song=<id>`, `--at=32,33.5`; `--papers=<carpeta>` si los papeles no están en `public`)
  const flag = (name) => process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`))?.split("=").concat("")[1], song = flag("song") || "churchill_con_todo";
  const band = flag("band") === undefined ? null : await page.evaluate(async (o) => (await import("/tools/lib/bandSheet.js")).buildBandSheet(o), { who: flag("band"), song, near: flag("near") === undefined ? 0 : Number(flag("near")) || 1.15, ats: flag("at")?.split(",").map(Number), papers: JSON.parse(readFileSync(`${flag("papers") || "public/audio/orquesta"}/${song}.json`, "utf8")) });
  const data = drum || band || await page.evaluate(async ([people, gait, bones, body, close, heads, first, dress, seat, drive, lower, greet, dance]) => {
    if (dance) return (await import("/tools/lib/danceSheet.js")).buildDanceSheet(dance === "1" ? null : dance.split(","));   // `--dance`: la cumbia, tiempo por tiempo; `--dance=swing,calipso`, los que se nombren
    if (greet) return (await import("/tools/lib/greetSheet.js")).buildGreetSheet();   // `--greet`: las caras contentas y el saludo
    if (bones) return (await import("/tools/lib/xraySheet.js")).buildXray();
    if (drive) return (await import("/tools/lib/drivingSheet.js")).buildDriveSheet(drive === "1" ? null : drive);
    const sheet = await import("/tools/lib/avatarSheet.js");
    return lower ? sheet.buildLowerSheet() : seat ? sheet.buildSeatSheet() : dress ? sheet.buildDressSheet() : first >= 0 ? sheet.buildGearSheet(first) : heads ? sheet.buildHeadSheet() : close ? sheet.buildCloseSheet() : body ? sheet.buildBodySheet() : gait ? sheet.buildGaitSheet() : people ? sheet.buildPeopleSheet() : sheet.buildSheet();
  }, [people, gait, bones, body, close, heads, first, process.argv.includes("--dress"), process.argv.includes("--seat"), drive, process.argv.includes("--lower"), process.argv.includes("--greet"), process.argv.find((a) => a.startsWith("--dance"))?.split("=").concat("1")[1]]);   // `--lower`: la ropa de abajo, sentada y andando
  if (!data?.startsWith("data:image/png;base64,")) throw new Error("la hoja no salió");
  const png = Buffer.from(data.split(",")[1], "base64");
  if (png.length < 8_000) throw new Error(`la hoja salió casi vacía (${png.length} bytes)`);
  writeFileSync(out, png);
  if (errors.length) throw new Error("errores en la página:\n  " + errors.join("\n  "));
  console.log(`[avatars] ${out} — ${png.length} bytes`);
} finally {
  await browser.close();
}
