// pnpm smoke:avatar — EL PORT DE TSURU DIBUJA EXACTAMENTE LO QUE DIBUJA TSURU.
//
// `src/avatar/tsuru/` es el núcleo de avatares de Tsuru Account transpilado a JS, más
// dos cosas que el juego necesita (el canal de partes y `outline: false`). Esta prueba
// arma las FUENTES TypeScript de Tsuru al vuelo —con el esbuild que ya trae Vite— y
// compara celda por celda cada combinación que importa:
//
//   perfiles  : el de omisión, los ejemplos del catálogo, uno por cada pieza del
//               catálogo, los extremos de altura y peso, y 120 al azar con semilla
//   vistas    : frente, derecha, espalda, izquierda
//   poses     : de pie y sentado
//   cuadros   : quieto 0-1, caminando 0-5
//
// Y después prueba lo que el juego le agregó: que el canal de partes no cambie un
// píxel, que toda celda pintada tenga dueño, que cada capa propia coincida con lo que
// su parte dejó encima, que el espejo cambie de lado los miembros y que sin contorno
// el marco quede igual. Sin las fuentes de Tsuru al lado (otro aparato, la CI) la
// paridad se SALTA y lo dice; lo demás se prueba igual.
//
// Uso:  node tools/smoke-avatar.mjs        (TSURU_DS=<ruta a fe/design-system> para otra ubicación)

import { createHash } from "node:crypto";
import { existsSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DS = resolve(process.env.TSURU_DS || join(ROOT, "..", "Tsuru-CR", "fe", "design-system"));
const PORT = await import(pathToFileURL(join(ROOT, "src/avatar/tsuru/compose.js")).href);
const SCHEMA = await import(pathToFileURL(join(ROOT, "src/avatar/tsuru/schema.js")).href);
const RANDOM = await import(pathToFileURL(join(ROOT, "src/avatar/random.js")).href);
const AVATARS = JSON.parse(readFileSync(join(ROOT, "src/assets/avatars.json"), "utf8"));

const failures = [];
const fail = (msg) => { failures.push(msg); if (failures.length <= 12) console.error("  ✗ " + msg); };
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

// ——— los perfiles ———
const { catalog, DEFAULT_AVATAR, normalizeAvatar } = SCHEMA;
const profiles = [["omisión", DEFAULT_AVATAR]];
for (const ex of catalog.examples) profiles.push([`ejemplo «${ex.label}»`, normalizeAvatar(ex.profile)]);
const wear = (label, patch) => profiles.push([label, normalizeAvatar({ ...structuredClone(DEFAULT_AVATAR), ...patch })]);
for (const { id } of catalog.slots.hair) wear(`pelo ${id}`, { hair: { style: id, color: "#6a4430" } });
for (const { id } of catalog.slots.facial_hair) wear(`barba ${id}`, { facial_hair: id });
for (const { id } of catalog.slots.top) wear(`arriba ${id}`, { top: { id, color: "#b2384f" } });
for (const { id } of catalog.slots.bottom) wear(`abajo ${id}`, { bottom: { id, color: "#2f5f8f" } });
for (const { id } of catalog.slots.dress) wear(`vestido ${id}`, { top: null, bottom: null, dress: { id, color: "#1f6f6b" } });
for (const { id } of catalog.slots.shoes) wear(`zapatos ${id}`, { shoes: { id, color: "#8a5a33" } });
for (const { id } of catalog.slots.bag) wear(`bolso ${id}`, { bag: { id, color: "#c0622e" } });
for (const { id } of catalog.slots.accessory) wear(`accesorio ${id}`, { accessories: [{ id }] });
for (const { id } of catalog.slots.wheelchair) wear(`silla ${id}`, { wheelchair: { enabled: true, model: id, color: "#2f6f45" } });
for (const h of [-2, 2]) for (const w of [-2, 2]) wear(`alto ${h} ancho ${w}`, { height: h, weight: w });
for (let k = 0; k < 120; k++) profiles.push([`azar ${k}`, RANDOM.randomAvatar(`smoke:${k}`)]);

const CASES = [];
for (const direction of ["front", "right", "back", "left"])
  for (const pose of ["stand", "sit"]) {
    for (let frame = 0; frame < 2; frame++) CASES.push({ direction, pose, motion: "idle", frame });
    for (let frame = 0; frame < 6; frame++) CASES.push({ direction, pose, motion: "walk", frame });
  }

// ——— 1. paridad con las fuentes de Tsuru ———
const tsuruCatalog = join(DS, "src/avatar/catalog.json");
if (!existsSync(join(DS, "src/avatar/compose.ts"))) {
  console.log(`· paridad SALTADA: no están las fuentes de Tsuru en ${DS} (TSURU_DS=… para otra ruta)`);
} else {
  const ours = readFileSync(join(ROOT, "src/avatar/tsuru/catalog.json"));
  if (sha(ours) !== sha(readFileSync(tsuruCatalog))) fail("el catálogo copiado ya no es byte a byte el de Tsuru");
  if (sha(ours) !== AVATARS.source.catalogSha256) fail("avatars.json → source.catalogSha256 no es el del catálogo copiado");
  // esbuild viene con Vite: se resuelve DESDE vite, porque pnpm no lo pone a la vista.
  const esbuild = createRequire(createRequire(import.meta.url).resolve("vite"))("esbuild");
  const dir = mkdtempSync(join(tmpdir(), "churchill-smoke-avatar-"));
  const out = join(dir, "tsuru.mjs");
  try {
    await esbuild.build({
      stdin: {
        contents: `export * from ${JSON.stringify(join(DS, "src/avatar/compose.ts"))};`,
        resolveDir: DS, loader: "ts",
      },
      bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent",
    });
    const TSURU = await import(pathToFileURL(out).href);
    let compared = 0;
    for (const [label, profile] of profiles)
      for (const opts of CASES) {
        const a = TSURU.composeAvatar(profile, opts);
        const b = PORT.composeAvatar(profile, opts);
        compared++;
        if (a.width !== b.width || a.height !== b.height || a.anchorX !== b.anchorX || a.anchorY !== b.anchorY
            || JSON.stringify(a.cells) !== JSON.stringify(b.cells))
          fail(`${label} · ${opts.direction}/${opts.pose}/${opts.motion}#${opts.frame}: el port no dibuja lo mismo que Tsuru`);
      }
    console.log(`· paridad: ${compared} cuadros de ${profiles.length} perfiles, idénticos a Tsuru`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ——— 2. lo que el juego le agregó ———
const PART = /^(head|face|neck|torso|hips|skirt|hair|bag|chair|ink|acc\.[a-z]+|(arm[LR])\.(upper|lower|hand)|(leg[LR])\.(thigh|shin|shoe))$/;
let checked = 0;
for (const [label, profile] of profiles)
  for (const opts of CASES) {
    const at = `${label} · ${opts.direction}/${opts.pose}/${opts.motion}#${opts.frame}`;
    const plain = PORT.composeAvatar(profile, opts);
    const tagged = PORT.composeAvatar(profile, { ...opts, parts: true });
    checked++;
    if (JSON.stringify(plain.cells) !== JSON.stringify(tagged.cells)) { fail(`${at}: el canal de partes cambió el dibujo`); continue; }
    const { tags, layers } = tagged.parts;
    for (let r = 0; r < tagged.height; r++)
      for (let c = 0; c < tagged.width; c++) {
        const hex = tagged.cells[r][c], tag = tags[r][c];
        if (!hex !== !tag) { fail(`${at}: la celda ${r},${c} ${hex ? "no tiene dueño" : "tiene dueño sin estar pintada"}`); r = 1e9; break; }
        if (tag && !PART.test(tag)) { fail(`${at}: parte desconocida «${tag}»`); r = 1e9; break; }
        if (tag && tag !== "ink" && layers[tag]?.[r]?.[c] !== hex) {
          fail(`${at}: la capa propia de ${tag} no tiene en ${r},${c} lo que esa parte dejó encima`); r = 1e9; break;
        }
      }
    // El espejo: mirando a la derecha el brazo cercano es el derecho; a la izquierda, el izquierdo.
    if (opts.direction === "right" || opts.direction === "left") {
      const near = opts.direction === "right" ? "R" : "L";
      const far = near === "R" ? "L" : "R";
      if (profile.wheelchair.enabled || opts.pose === "sit") {
        if (Object.keys(layers).some((k) => k.startsWith(`arm${far}.`))) fail(`${at}: sentado de lado sólo se ve el brazo ${near}`);
      } else if (!layers[`arm${near}.upper`] || !layers[`arm${far}.upper`]) fail(`${at}: de lado faltan los dos brazos`);
    }
    // De frente el derecho de la persona cae a la izquierda de la pantalla; de espaldas, a la derecha.
    if ((opts.direction === "front" || opts.direction === "back") && layers["armR.upper"]) {
      let sum = 0, n = 0;
      layers["armR.upper"].forEach((row) => row.forEach((hex, c) => { if (hex) { sum += c; n++; } }));
      const left = sum / n < tagged.width / 2;
      if (left !== (opts.direction === "front")) fail(`${at}: el brazo derecho quedó del lado equivocado`);
    }
    // Sin contorno: el mismo marco, las mismas celdas, y la tinta sólo donde antes no había
    // nada — o donde el contorno de la silla le pasa por encima a la persona, que es lo
    // que hace Tsuru con las piezas de la silla que van adelante.
    const bare = PORT.composeAvatar(profile, { ...opts, outline: false });
    if (bare.width !== plain.width || bare.height !== plain.height) { fail(`${at}: sin contorno cambió el marco`); continue; }
    for (let r = 0; r < bare.height; r++)
      for (let c = 0; c < bare.width; c++) {
        const b = bare.cells[r][c], p = plain.cells[r][c];
        if (b && b !== p && !(p === PORT.INK && profile.wheelchair.enabled)) { fail(`${at}: sin contorno cambió la celda ${r},${c}`); r = 1e9; break; }
        if (!b && p && p !== PORT.INK) { fail(`${at}: sin contorno se perdió la celda ${r},${c}`); r = 1e9; break; }
      }
  }
console.log(`· canal de partes y sin contorno: ${checked} cuadros revisados`);

// ——— 3. el azar ———
const one = JSON.stringify(RANDOM.randomAvatar("doña Rosa"));
if (one !== JSON.stringify(RANDOM.randomAvatar("doña Rosa"))) fail("la misma semilla dio dos personas distintas");
const looks = new Set();
let chairs = 0, dresses = 0;
for (let k = 0; k < 2000; k++) {
  const p = RANDOM.randomAvatar(k);
  if (SCHEMA.validateAvatar(p).length) { fail(`azar ${k}: ${SCHEMA.validateAvatar(p).join("; ")}`); break; }
  looks.add(JSON.stringify(p));
  if (p.wheelchair.enabled) chairs++;
  if (p.dress) dresses++;
}
if (looks.size < 1990) fail(`2000 semillas dieron sólo ${looks.size} personas distintas`);
const near = (got, want, tol) => Math.abs(got - want) <= tol;
if (!near(chairs / 2000, AVATARS.random.wheelchair.chance, 0.015)) fail(`sillas de ruedas: ${chairs}/2000 contra ${AVATARS.random.wheelchair.chance}`);
if (!near(dresses / 2000, AVATARS.random.dressChance, 0.03)) fail(`vestidos: ${dresses}/2000 contra ${AVATARS.random.dressChance}`);
console.log(`· azar: 2000 semillas, ${looks.size} distintas, ${chairs} en silla, ${dresses} con vestido`);

// ——— 3b. la gente del puerto: guardarropas ———
{
  const PEOPLE = await import(pathToFileURL(join(ROOT, "src/avatar/people.js")).href);
  if (PEOPLE.lookFor("playa", 7) !== PEOPLE.lookFor("playa", 7)) fail("gente: la misma identidad dio dos aspectos");
  let checkedLooks = 0;
  for (const [name, W] of Object.entries(AVATARS.wardrobes)) {
    if (name.startsWith("_")) continue;
    const seen = new Set();
    for (let i = 0; i < 300; i++) {
      const look = PEOPLE.lookFor(name, i);
      const problems = SCHEMA.validateAvatar(look);
      if (problems.length) { fail(`gente ${name} ${i}: ${problems.join("; ")}`); break; }
      seen.add(JSON.stringify(look));
      const k = PEOPLE.avatarInks(look);
      if (![k.body, k.pants, k.skin, k.hair, k.shoe].every((hex) => /^#[0-9a-f]{6}$/.test(hex))) { fail(`gente ${name} ${i}: una tinta no es #rrggbb`); break; }
      checkedLooks++;
    }
    if (seen.size > W.pool) fail(`gente ${name}: ${seen.size} aspectos para un grupo de ${W.pool}`);
    if (seen.size < Math.min(W.pool, 300) * 0.6) fail(`gente ${name}: sólo ${seen.size} aspectos de un grupo de ${W.pool}`);
  }
  console.log(`· gente del puerto: ${checkedLooks} personas de ${Object.keys(AVATARS.wardrobes).filter((k) => !k.startsWith("_")).length} guardarropas, todas válidas`);
}

// ——— 4. el jugador: el nombre y la bienvenida ———
const store = new Map();
const memoryStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.localStorage = memoryStorage;
const P = await import(pathToFileURL(join(ROOT, "src/game/profile.js")).href);
const expect = (what, got, want) => { if (got !== want) fail(`${what}: ${JSON.stringify(got)} en vez de ${JSON.stringify(want)}`); };
expect("se escribe con espacios de más", P.typedName("  Ana   María "), "Ana María ");
expect("se guarda sin bordes", P.cleanName("  Ana   María "), "Ana María");
expect("emoji y signos afuera", P.typedName("Pá😀blo!?"), "Páblo");
expect("tope de largo al escribir", [...P.typedName("ñ".repeat(40))].length, P.NAME_MAX);
expect("vacío", P.nameProblem("   "), "empty");
expect("ñ, tilde, número y guion", P.nameProblem("Ñandú-7 Peña"), null);
expect("un emoji no es un nombre", P.nameProblem("José 😀"), "chars");
expect("demasiado largo", P.nameProblem("x".repeat(P.NAME_MAX + 1)), "long");
P.resetPlayerSession();
expect("sin perfil hay bienvenida", P.needsOnboarding(), true);
const avatar = RANDOM.randomAvatar("smoke:jugador");
expect("guardar", P.savePlayer({ name: "Ana", avatar, onboarding: P.ONBOARDING_VERSION }), true);
P.resetPlayerSession();
expect("con el perfil al día no hay bienvenida", P.needsOnboarding(), false);
expect("el avatar vuelve intacto", JSON.stringify(P.loadPlayer().avatar), JSON.stringify(avatar));
store.set(P.PLAYER_KEY, JSON.stringify({ v: 1, name: "Ana", avatar, onboarding: P.ONBOARDING_VERSION - 1 }));
P.resetPlayerSession();
expect("una bienvenida vieja se vuelve a ver", P.needsOnboarding(), true);
store.set(P.PLAYER_KEY, "{roto");
P.resetPlayerSession();
expect("un perfil corrupto es como ninguno", P.needsOnboarding(), true);
store.set(P.PLAYER_KEY, JSON.stringify({ v: 1, name: "Ana", avatar: { v: 2, top: { id: "poncho" } }, onboarding: P.ONBOARDING_VERSION }));
P.resetPlayerSession();
expect("un avatar raro se normaliza", SCHEMA.validateAvatar(P.loadPlayer().avatar).length, 0);
globalThis.localStorage = { getItem() { throw new Error("privado"); }, setItem() { throw new Error("privado"); } };
P.resetPlayerSession();
expect("sin almacenamiento no se puede guardar", P.savePlayer({ name: "Ana", avatar, onboarding: P.ONBOARDING_VERSION }), false);
expect("…pero la sesión recuerda que ya pasó", P.needsOnboarding(), false);
globalThis.localStorage = memoryStorage;
P.resetPlayerSession();
console.log("· jugador: nombre, bienvenida, perfil viejo, corrupto y sin almacenamiento");

// ——— 5. el tallado en vóxeles ———
const VOX = await import(pathToFileURL(join(ROOT, "src/avatar/voxel.js")).href);
const GAIT = await import(pathToFileURL(join(ROOT, "src/game/gait.js")).href);
const B = Object.fromEntries(VOX.BONES.map((b, i) => [b, i]));
let carved = 0, maxTris = 0, carveMs = 0;
for (const [label, profile] of profiles.slice(0, 60)) {
  const t0 = performance.now();
  const m = VOX.carveAvatar(profile);
  carveMs += performance.now() - t0;
  carved++;
  const tris = m.indices.length / 3;
  maxTris = Math.max(maxTris, tris);
  if (tris < 300 || tris > 4000) fail(`vóxeles ${label}: ${tris} triángulos (el presupuesto es de 300 a 4 000)`);
  if (!m.positions.every(Number.isFinite) || !m.joints.flat().every(Number.isFinite)) { fail(`vóxeles ${label}: hay un NaN`); continue; }
  for (const b of m.skin) if (b >= VOX.BONES.length) { fail(`vóxeles ${label}: un vértice en el hueso ${b}`); break; }
  const Y = (b) => m.joints[B[b]][1];
  for (const s of ["R", "L"]) {
    if (!(Y(`thigh${s}`) > Y(`shin${s}`) && Y(`shin${s}`) > Y(`foot${s}`) && Y(`foot${s}`) >= 0)) fail(`vóxeles ${label}: la pierna ${s} no va de la cadera al tobillo`);
    if (!(Y(`upperArm${s}`) > Y(`lowerArm${s}`) && Y(`lowerArm${s}`) > Y(`hand${s}`))) fail(`vóxeles ${label}: el brazo ${s} no va del hombro a la muñeca`);
  }
  if (!(Y("head") > Y("upperArmR"))) fail(`vóxeles ${label}: la cabeza quedó por debajo de los hombros`);
  // el lado derecho de la persona es +Z en su marco: el brazo derecho no puede estar a su izquierda
  if (!(m.joints[B.upperArmR][2] > 0 && m.joints[B.upperArmL][2] < 0)) fail(`vóxeles ${label}: los brazos quedaron cambiados de lado`);
}
console.log(`· vóxeles: ${carved} perfiles tallados, hasta ${maxTris} triángulos, ${(carveMs / carved).toFixed(1)} ms cada uno`);

// Los retratos usan el tallado de los NPC sin generar el resto de la persona.
// Comparar vértices y normales con la cabeza del avatar completo, antes del acabado de bronce.
{
  const { portraitHead } = await import("../src/avatar/index.js");
  const { kits } = JSON.parse(readFileSync(join(ROOT, "content/world/centro.json"), "utf8"));
  const { centro: { inks } } = JSON.parse(readFileSync(join(ROOT, "src/assets/materials.json"), "utf8"));
  const heads = new Set();
  for (const id of ["busto_mora", "busto_canas"]) {
    const { sculpt } = kits[id].tiers.find(t => t.sculpt?.kind === "bust");
    const paint = { ink: inks[sculpt.ink], inkLite: inks[sculpt.inkLite] };
    const mesh = portraitHead(sculpt.portrait, paint);
    const { positions, indices, normals, triangleInks, lo, hi } = mesh;
    if (mesh !== portraitHead(sculpt.portrait, paint)) fail(id + ": se volvió a tallar el mismo busto");
    if (!positions.length || !positions.every(Number.isFinite) || !normals.every(Number.isFinite) ||
        indices.length !== triangleInks.length * 3 || !triangleInks.every(c => /^#[0-9a-f]{6}$/i.test(c))) fail(id + ": malla inválida");
    if (hi[0] - lo[0] < (hi[1] - lo[1]) * 0.75) fail(id + ": cráneo aplanado");
    const cast = AVATARS.heads.recipes[sculpt.portrait];
    const profile = { ...DEFAULT_AVATAR, skin: mesh.paints.skin, facial_hair: cast.facial,
      hair: { style: cast.hair, color: mesh.paints.hair } };
    if (SCHEMA.validateAvatar(profile).length) fail(id + ": piezas de Tsuru inválidas");
    const npc = VOX.carveAvatar(profile);
    // en el cuerpo la cabeza va corrida hacia atrás sobre el cuello (`voxel.headBackCells`); el busto la asienta en su
    // propio bronce, así que es la MISMA malla corrida esas celdas
    const back = AVATARS.voxel.headBackCells || 0;
    for (const attr of ["positions", "normals"]) {
      const head = npc[attr].filter((_, i) => npc.skin[Math.floor(i / 3)] === B.head)
        .map((v, i) => (attr === "positions" && i % 3 === 0 ? v + back : v));
      if (sha(head) !== sha(mesh[attr])) fail(id + ": " + attr + " no coincide con la cabeza del NPC");
    }
    heads.add(sha(positions));
  }
  if (heads.size !== 2) fail("Mora y Cañas tienen idéntica geometría");
  console.log("· bustos: dos retratos distintos con la misma malla redonda de sus NPC");
}

// LA ESTATURA Y LA COMPLEXIÓN SE VEN: la coronilla de referencia es la misma para todos (no se reescala a nadie
// a su propio tope) y, de muy bajo a muy alto, el cuello sube dos filas por paso; de muy delgado a muy robusto,
// la cadera se ensancha y el cuello no se mueve
{
  const base = normalizeAvatar({ ...DEFAULT_AVATAR, wheelchair: { ...DEFAULT_AVATAR.wheelchair, enabled: false } });
  const at = (over) => VOX.carveAvatar(normalizeAvatar({ ...base, ...over }));
  const tall = [-2, -1, 0, 1, 2].map((h) => at({ height: h }));
  const crowns = new Set([...tall.map((m) => m.crown), VOX.crownRows()]);
  if (crowns.size !== 1) fail(`estatura: la coronilla de referencia cambió con la estatura (${[...crowns]})`);
  for (let i = 1; i < tall.length; i++) {
    const rise = tall[i].joints[B.neck][1] - tall[i - 1].joints[B.neck][1];
    if (Math.abs(rise - 2) > 1e-6) fail(`estatura: de ${i - 3} a ${i - 2} el cuello subió ${rise} filas (Tsuru pone dos por paso)`);
  }
  const wide = [-2, 2].map((w) => at({ weight: w }));
  const span = (m) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < m.skin.length; i++) if (m.skin[i] === B.spine) { const z = m.positions[i * 3 + 2]; lo = Math.min(lo, z); hi = Math.max(hi, z); } return hi - lo; };
  if (!(span(wide[1]) > span(wide[0]))) fail(`complexión: el torso muy robusto (${span(wide[1])}) no es más ancho que el muy delgado (${span(wide[0])})`);
  if (wide[0].joints[B.neck][1] !== wide[1].joints[B.neck][1]) fail("complexión: el peso movió el cuello");
  console.log(`· estatura y complexión: coronilla ${VOX.crownRows()} filas, el cuello sube 2 por paso, el torso de ${span(wide[0])} a ${span(wide[1])} celdas`);
}

// ——— 5b. la persona en 2D: su modelo horneado desde arriba en ángulo ———
{
  const BAKE = await import(pathToFileURL(join(ROOT, "src/avatar/bake2d.js")).href);
  const GAIT2 = await import(pathToFileURL(join(ROOT, "src/game/gait.js")).href);
  const elev = (AVATARS.sprite2d.elevDeg * Math.PI) / 180;
  let worst = 0, n = 0;
  for (const [label, profile] of profiles.slice(0, 12)) {
    const carved = VOX.carveAvatar(profile), rig = { ...VOX.rigOf(carved), cellM: 2.5 / VOX.crownRows() };
    const pose = GAIT2.gaitPose(GAIT2.newGait(), rig);
    for (const alpha of [0, Math.PI / 2, Math.PI]) {
      const t0 = performance.now(), b = BAKE.bakeSprite(carved, pose, alpha, elev, 1);
      worst = Math.max(worst, performance.now() - t0); n++;
      const opaque = (y) => { for (let x = 0; x < b.width; x++) if (b.data[(y * b.width + x) * 4 + 3]) return true; return false; };
      if (b.width < 12 || b.height < 20) { fail(`2D ${label}: el horneado salió de ${b.width}x${b.height}`); break; }
      if (!(b.ax > 0 && b.ax < b.width && b.ay > b.height * 0.6 && b.ay <= b.height)) fail(`2D ${label}: los pies (${b.ax}, ${b.ay}) no caen abajo del sprite`);
      // la coronilla vista desde arriba: lo de arriba del sprite es la cabeza, no aire
      let top = 0; while (top < b.height && !opaque(top)) top++;
      if (top > 3) fail(`2D ${label}: el sprite empieza ${top} filas abajo de su borde`);
    }
  }
  if (worst > 25) fail(`2D: hornear un cuadro tardó ${worst.toFixed(1)} ms (se hacen en el cuadro de juego)`);
  console.log(`· la persona en 2D: ${n} cuadros horneados desde arriba a ${AVATARS.sprite2d.elevDeg}°, el peor en ${worst.toFixed(2)} ms`);
}

// ——— 5c. las manos al manubrio: el IK lleva la muñeca al punto, doblando el codo o estirando el brazo ———
{
  const SKEL = await import(pathToFileURL(join(ROOT, "src/avatar/skeleton.js")).href);
  const GAIT3 = await import(pathToFileURL(join(ROOT, "src/game/gait.js")).href);
  let worst = 0, cases = 0;
  for (const [label, profile] of profiles.slice(0, 8)) {
    const carved = VOX.carveAvatar(profile), rig = { ...VOX.rigOf(carved), cellM: 0.06 };
    const sh = carved.joints[B.upperArmR];
    // a la mano: adelante del hombro y abajo (dobla el codo); lejos, como el manubrio de la moto (se estira)
    for (const far of [0.6, 3.2]) {
      const arm = Math.hypot(...[0, 1, 2].map((i) => carved.joints[B.lowerArmR][i] - sh[i])) + Math.hypot(...[0, 1, 2].map((i) => carved.joints[B.handR][i] - carved.joints[B.lowerArmR][i]));
      const R = [sh[0] + arm * far * 0.8, sh[1] - arm * 0.3, sh[2] + arm * far * 0.4];
      const L = [R[0], R[1], -R[2]];
      const pose = SKEL.reachArms(GAIT3.gaitPose(GAIT3.newGait(), rig, { rot: new Float32Array(48), root: [0, 0, 0] }, { seated: true }), carved.joints, { R, L });
      const { T } = SKEL.boneMatrices(carved.joints, pose);
      for (const [want, bone] of [[R, B.handR], [L, B.handL]]) {
        const miss = Math.hypot(...[0, 1, 2].map((i) => T[bone][i] - want[i]));
        worst = Math.max(worst, miss); cases++;
        if (miss > 0.6) fail(`manos ${label}: la muñeca quedó a ${miss.toFixed(2)} celdas del manubrio (${far < 1 ? "al alcance" : "estirando el brazo"})`);
      }
    }
  }
  console.log(`· las manos al manubrio: ${cases} muñecas, la peor a ${worst.toFixed(3)} celdas del punto, al alcance y estirando el brazo`);
}

// ——— 5d. el pesebre: cada figura con su traje, mallas sanas y las manos en su lugar ———
{
  const COST = await import(pathToFileURL(join(ROOT, "src/avatar/costumes.js")).href);
  const SKEL = await import(pathToFileURL(join(ROOT, "src/avatar/skeleton.js")).href);
  const GAIT4 = await import(pathToFileURL(join(ROOT, "src/game/gait.js")).href);
  const MATS = JSON.parse(readFileSync(join(ROOT, "src/assets/materials.json"), "utf8")).seasons.nativity;
  let pieces = 0, tris = 0;
  for (const role of Object.keys(AVATARS.nativity.cast).filter((k) => !k.startsWith("_"))) {
    const profile = SCHEMA.normalizeAvatar(COST.nativityProfile(role, MATS.people));
    const carved = VOX.carveAvatar(profile), look = MATS.people[role];
    const dressed = COST.robedBody(carved, look);
    const accessories = COST.costumePieces(carved, look, MATS);
    if (dressed.indices !== carved.indices || dressed.skin !== carved.skin || dressed.positions.length !== carved.positions.length) fail(`pesebre ${role}: la túnica perdió la malla del cuerpo`);
    if (accessories.filter((piece) => piece.bone === "hips").length !== (look.staff ? 1 : 0)) fail(`pesebre ${role}: apareció una túnica separada del cuerpo`);
    if (look.crown) {
      const headVertices = Array.from(carved.skin.keys()).filter((i) => carved.skin[i] === B.head);
      const hairTop = Math.max(...headVertices.map((i) => carved.positions[i * 3 + 1])) - carved.joints[B.head][1];
      const crowns = accessories.filter((piece) => piece.bone === "head");
      const crownBase = Math.min(...crowns.flatMap(({ mesh }) => mesh.positions.filter((_, i) => i % 3 === 1)));
      if (crowns.length !== 2 || crownBase < hairTop || crownBase - hairTop > 0.1) fail(`pesebre ${role}: la corona no se apoya sobre el pelo`);
    }
    for (const piece of accessories) {
      const M = piece.mesh, n = M.positions.length / 3;
      if (!n || M.indices.length % 3 || M.indices.some((q) => q >= n) || !M.positions.every(Number.isFinite)) fail(`pesebre ${role}: una pieza de ${piece.bone} salió rota`);
      if (VOX.BONES.indexOf(piece.bone) < 0) fail(`pesebre ${role}: cuelga de un hueso que no existe (${piece.bone})`);
      pieces++; tris += M.indices.length / 3;
    }
    const reach = COST.costumeReach(carved, look);
    if (reach) {
      const pose = SKEL.reachArms(GAIT4.gaitPose(GAIT4.newGait(), { ...VOX.rigOf(carved), cellM: 0.06 }), carved.joints, reach);
      const { T } = SKEL.boneMatrices(carved.joints, pose);
      for (const [side, bone] of [["R", B.handR], ["L", B.handL]]) {
        const miss = Math.hypot(...[0, 1, 2].map((i) => T[bone][i] - reach[side][i]));
        if (miss > 0.6) fail(`pesebre ${role}: la mano ${side} quedó a ${miss.toFixed(2)} celdas de su lugar`);
      }
    }
  }
  console.log(`· el pesebre: ${pieces} piezas de traje (${tris} triángulos) en ${Object.keys(AVATARS.nativity.cast).filter((k) => !k.startsWith("_")).length} figuras, con las manos en la ofrenda, el bastón o rezando`);
}

// ——— 6. el paso ———
{
  const rig = { hip: 10, knee: 7, ankle: 2, cellM: 2 / 42 }, hipM = rig.hip * rig.cellM;
  const still = GAIT.gaitPose(GAIT.newGait(), rig);
  if (Math.abs(still.rot[B.thighR * 3 + 2]) > 0.035 || Math.abs(still.rot[B.shinR * 3 + 2]) > 0.035) fail("paso: de pie las piernas no quedan rectas");
  for (const speed of [1.0, 1.4, 3.0, 5.0]) {
    const st = GAIT.newGait(), dt = 1 / 120;
    for (let i = 0; i < 720; i++) GAIT.advanceGait(st, speed * dt, dt, hipM);
    let world = 0, prev = null, slide = 0;
    for (let i = 0; i < 720; i++) {
      GAIT.advanceGait(st, speed * dt, dt, hipM);
      world += speed * dt;
      const P = GAIT.gaitParams(st.speed), f = st.phase;
      if (f > 0.02 && f < P.duty - 0.02) {
        const sweep = st.stepM / rig.cellM * P.duty, x = sweep * (1 - 2 * (f / P.duty));
        const foot = world + x * rig.cellM;
        if (prev !== null) slide = Math.max(slide, Math.abs(foot - prev));
        prev = foot;
      } else prev = null;
    }
    if (slide > 1e-6) fail(`paso a ${speed} m/s: el pie que apoya se corre ${slide.toExponential(2)} m por paso de simulación`);
    // contra una pared (sin avanzar) la fase no se mueve: no se camina en el lugar
    const before = st.phase;
    GAIT.advanceGait(st, 0, 0.5, hipM);
    if (st.phase !== before) fail("paso: sin moverse, la fase avanzó");
  }
  const seated = GAIT.gaitPose(GAIT.newGait(), rig, undefined, { seated: true });
  if (!(seated.root[1] < 0) || !(seated.rot[B.thighR * 3 + 2] > 1.2)) fail("paso: sentada, la cadera no baja o el muslo no va al frente");
  console.log("· paso: de pie recto, sin resbalar a 1, 1,4, 3 y 5 m/s, quieto contra una pared, y sentado");
}

// ——— 7. cuánto cuesta ———
const t0 = performance.now();
let n = 0;
for (let k = 0; k < 300; k++) {
  const p = RANDOM.randomAvatar(`costo:${k}`);
  PORT.composeAvatar(p, { direction: "front" });
  n++;
}
console.log(`· costo: ${((performance.now() - t0) / n).toFixed(2)} ms por cuadro compuesto (sin caché)`);

if (failures.length) {
  console.error(`\nsmoke:avatar FALLÓ — ${failures.length} problema(s)`);
  process.exit(1);
}
console.log("\nsmoke:avatar OK");
