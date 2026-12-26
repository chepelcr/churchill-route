// tools/lib/avatarSheet.js — LA HOJA DE LOS AVATARES, armada DENTRO de la página (Vite la sirve y le reescribe
// las importaciones, así que usa los mismos módulos que el juego, con la misma instancia de cada uno).
//
// Una fila por perfil: el sprite de Tsuru de frente, y el mismo avatar en vóxeles de frente, a tres cuartos,
// de lado, de espaldas, caminando, corriendo y sentado. La pose sale de `avatar/index.js`, con la misma fase
// para todas las filas, así que dos hojas del mismo código salen idénticas.
import {
  AmbientLight, Color, DirectionalLight, Group, OrthographicCamera, Scene, WebGLRenderer,
} from "three";
import {
  composeAvatar, normalizeAvatar, randomAvatar, catalog, DEFAULT_AVATAR, Raster, lookFor, modelNow, advanceGait,
  newGait, nativityProfile,
} from "../../src/avatar/index.js";
import AVATARS from "../../src/assets/avatars.json" with { type: "json" };
import MATERIALS from "../../src/assets/materials.json" with { type: "json" };
import { createAvatarLayer } from "../../src/render/three/avatars.js";

const COLUMNS = [
  { label: "Tsuru", sprite: true },
  { label: "frente", yaw: 0 },
  { label: "3/4", yaw: -Math.PI / 4 },
  { label: "lado", yaw: -Math.PI / 2 },
  { label: "espalda", yaw: Math.PI },
  { label: "camina", yaw: -Math.PI / 2, speed: 1.4 },
  { label: "corre", yaw: -Math.PI / 3, speed: 4.6 },
  { label: "saluda", yaw: -0.4, arms: "wave" },
  { label: "sentado", yaw: -Math.PI / 2, seated: true },
];

export function sampleProfiles() {
  const rows = [["omisión", DEFAULT_AVATAR]];
  for (const ex of catalog.examples) rows.push([ex.label, normalizeAvatar(ex.profile)]);
  for (let k = 0; k < 4; k++) rows.push([`azar ${k}`, randomAvatar(`hoja:${k}`)]);
  return rows;
}

/** Arma la hoja y la devuelve como dataURL PNG. */
export function buildSheet(rows = sampleProfiles(), CELL = 150) {
  const W = CELL * COLUMNS.length, H = CELL * rows.length + 24;
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const g = out.getContext("2d");
  g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#3a3128"; g.font = "12px monospace"; g.textBaseline = "middle";
  COLUMNS.forEach((c, i) => g.fillText(c.label, i * CELL + 6, 12));

  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(CELL, CELL);
  const scene = new Scene();
  scene.add(new AmbientLight(new Color("#ffffff"), 1.2));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const stage = new Group();
  scene.add(stage);
  const layer = createAvatarLayer(stage);
  const camera = new OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 50);

  rows.forEach(([label, profile], r) => {
    const y0 = 24 + r * CELL;
    modelNow(profile);
    COLUMNS.forEach((col, c) => {
      const x0 = c * CELL;
      if (col.sprite) {
        const sp = composeAvatar(profile, { direction: "front" });
        const raster = new Raster(sp.width, sp.height);
        raster.grid(sp.cells, 0, 0);
        const tmp = document.createElement("canvas");
        tmp.width = sp.width; tmp.height = sp.height;
        tmp.getContext("2d").putImageData(new ImageData(raster.data, sp.width, sp.height), 0, 0);
        const k = Math.floor((CELL - 16) / sp.height);
        g.imageSmoothingEnabled = false;
        g.drawImage(tmp, x0 + (CELL - sp.width * k) / 2, y0 + CELL - 8 - sp.height * k, sp.width * k, sp.height * k);
        g.fillStyle = "#3a3128";
        g.fillText(label, x0 + 6, y0 + 10);
        return;
      }
      // una fase fija por columna: la misma hoja para el mismo código
      const gait = newGait();
      if (col.speed) for (let i = 0; i < 240; i++) advanceGait(gait, col.speed / 60, 1 / 60, 0.48);
      if (col.speed) gait.phase = col.phase ?? 0.2;
      layer.begin();
      // sentada, quien usa silla de ruedas va en la suya (`avatar/index.js`)
      const chair = col.seated && profile.wheelchair.enabled ? profile.wheelchair : null;
      layer.draw(label + col.label, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait, seated: !!col.seated, chair, arms: col.arms, ph: 1 });
      layer.end();
      // la cámara mira al avatar desde `yaw` (0 = de frente), un poco desde arriba
      const d = 6, pitch = 0.18;
      camera.position.set(Math.cos(col.yaw) * d * Math.cos(pitch), 1.25 + d * Math.sin(pitch), Math.sin(col.yaw) * d * Math.cos(pitch));
      camera.lookAt(0, 1.25, 0);
      renderer.render(scene, camera);
      g.drawImage(renderer.domElement, x0, y0);
    });
  });
  renderer.dispose();
  return out.toDataURL("image/png");
}

/** LOS PIES Y LAS MANOS DE CERCA, Y EL PASO COMPLETO (`--close`): cuatro personas de cerca, y ocho momentos de un paso. */
export function buildCloseSheet() {
  const own = (over) => normalizeAvatar({ ...DEFAULT_AVATAR, wheelchair: { enabled: false }, ...over });
  const rows = [["tenis", own({ weight: 0 })], ["robusto", own({ weight: 2, shoes: { id: "boots", color: "#5a3a24" } })], ["playa", own({ ...lookFor("playa", 65), shoes: { id: "flats", color: "#2b2f36" }, wheelchair: { enabled: false } })], ["sandalias", own({ ...lookFor("playa", 96), shoes: { id: "sandals", color: "#8a5a33" }, weight: 0, wheelchair: { enabled: false } })]];
  rows.push(["de dedo", own({ ...lookFor("playa", 65), shoes: { id: "flipflops", color: "#2f5f8f" }, wheelchair: { enabled: false } })]);
  const C = 330, views = [["pies", 0.62, 0.12, 0, 0.6], ["pies", 0.62, 0.12, -0.8, 0.6], ["pies", 0.62, 0.12, -1.57, 0.1], ["pies por detrás", 0.62, 0.12, 2.6, 0.4], ["mano", 0.42, 0.72, -1.57, 0.1], ["cintura", 0.8, 0.8, 0, 0.1], ["entero", 2.3, 1.05, -0.7, 0.15], ["señala", 2.3, 1.05, -0.7, 0.15, "point"]];
  const out = document.createElement("canvas"); out.width = C * views.length; out.height = C * (rows.length + 2);
  const g = out.getContext("2d"); g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, out.width, out.height); g.font = "12px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage);
  const shot = (key, profile, x, y, [label, span, h, yaw, pitch, arms], gait) => {
    modelNow(profile); layer.begin(); layer.draw(key, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait, arms, ph: 1 }); layer.end();
    const s = span / 2, cam = new OrthographicCamera(-s, s, s, -s, 0.1, 50), d = 6; cam.position.set(Math.cos(yaw) * d * Math.cos(pitch), h + d * Math.sin(pitch), Math.sin(yaw) * d * Math.cos(pitch));
    cam.lookAt(0, h, 0); renderer.render(scene, cam); g.drawImage(renderer.domElement, x, y); g.fillStyle = "#3a3128"; g.fillText(label, x + 6, y + 14);
  };
  rows.forEach(([name, p], r) => views.forEach((v, c) => shot(name, p, c * C, r * C, v, newGait())));
  [[1.3, 0], [4.6, 1]].forEach(([speed, k]) => { for (let c = 0; c < views.length; c++) { const gait = newGait(); for (let i = 0; i < 240; i++) advanceGait(gait, speed / 60, 1 / 60, 0.48); gait.phase = c / views.length; const long = own({ ...rows[2][1], accessories: [], top: { id: "tee", color: "#b2384f" }, bag: null, hair: { style: c % 4 === 3 ? "braids" : c % 4 === 2 ? "wavy" : "long", color: "#7a4a2a" } }); shot("paso", long, c * C, (rows.length + k) * C, [`${k ? "corre" : "camina"} ${c}/8`, 2.3, 1.05, c < 4 ? -1.35 : 2.4, 0.1], gait); } });
  renderer.dispose(); return out.toDataURL("image/png");
}

/** LAS CABEZAS DE CERCA, CON ANTEOJOS (`--heads`): cada peinado, con los claros y los oscuros de colores. */
export function buildHeadSheet() {
  const eye = [["sunglasses", "#b2384f"], ["sunglasses", "#e2b33c"], ["sunglasses", "#2f5f8f"], ["glasses", "#f2ece0"], ["glasses", "#2b2f36"], ["sunglasses", null], ["glasses", "#2f6f45"], ["sunglasses", "#7a4ca0"]], C = 260, views = [0, -0.8, -1.57, 2.6];
  const styles = catalog.slots.hair.map((h) => h.id), out = document.createElement("canvas"); out.width = C * views.length * 2; out.height = C * Math.ceil(styles.length / 2);
  const g = out.getContext("2d"); g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, out.width, out.height); g.font = "12px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage);
  styles.forEach((style, i) => {
    const [id, color] = eye[i % eye.length], p = normalizeAvatar({ ...DEFAULT_AVATAR, weight: (style === "braids") * +(globalThis.HEADW ?? 0), hair: { style, color: i % 2 ? "#8a5a33" : "#47302a" }, bag: null, wheelchair: { enabled: false }, accessories: [{ id, ...(color ? { color } : {}) }] });
    modelNow(p); layer.begin(); layer.draw(style, p, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait: newGait() }); layer.end();
    views.forEach((yaw, k) => {
      const cam = new OrthographicCamera(-0.72, 0.72, 0.72, -0.72, 0.1, 50); cam.position.set(Math.cos(yaw) * 6, 2.6, Math.sin(yaw) * 6); cam.lookAt(0, 1.55, 0); renderer.render(scene, cam);
      const x = (i % 2 * views.length + k) * C, y = (i >> 1) * C; g.drawImage(renderer.domElement, x, y); g.fillStyle = "#3a3128"; if (!k) g.fillText(`${style} ${id}`, x + 6, y + 14);
    });
  });
  renderer.dispose(); return out.toDataURL("image/png");
}

/** LO QUE SE LLEVA PUESTO (`--gear`): cada accesorio y cada bolso en un cuerpo delgado, uno medio y uno robusto, de frente, a tres cuartos, de lado y de espalda. */
export function buildGearSheet(from = 0, count = 8) {
  const C = 200, views = [0, Math.PI / 4, Math.PI / 2, Math.PI], acc = catalog.slots.accessory.map((a) => [a.id, { accessories: [{ id: a.id }] }]);
  const all = [...acc, ...catalog.slots.bag.map((b) => [b.id, { bag: { id: b.id } }]), ...["headphones", "chain", "bracelet"].map((id) => [id, { wear: [id], top: { id: "tee", color: "#16171d" } }]), ...["bandHat", "drum", "santa"].map((id) => [id, { accessories: [{ id }] }])], items = all.slice(from, from + count);
  const out = document.createElement("canvas"); out.width = C * views.length * 3; out.height = C * items.length;
  const g = out.getContext("2d"); g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, out.width, out.height); g.font = "12px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage), low = new Set(["drum", "tote", "handbag", "bracelet", "crossbody"]);
  items.forEach(([id, over], i) => [-2, 0, 2].forEach((weight, w) => {
    const style = ["short", "long", "afro"][w], p = { ...normalizeAvatar({ ...DEFAULT_AVATAR, weight, hair: { style, color: ["#47302a", "#8a5a33", "#d9a441"][w] }, bag: null, accessories: [], wheelchair: { enabled: false } }), ...over };
    modelNow(p); layer.begin(); layer.draw(`${id}${w}`, p, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait: newGait() }); layer.end();
    views.forEach((yaw, k) => {
      const mid = low.has(id) ? 0.9 : 1.35, cam = new OrthographicCamera(-0.8, 0.8, 0.8, -0.8, 0.1, 50); cam.position.set(Math.cos(yaw) * 6, mid + 1, Math.sin(yaw) * 6); cam.lookAt(0, mid, 0); renderer.render(scene, cam);
      g.drawImage(renderer.domElement, (w * views.length + k) * C, i * C); g.fillStyle = "#3a3128"; if (!k) g.fillText(`${id} ${weight}`, w * views.length * C + 6, i * C + 14);
    });
  }));
  renderer.dispose(); return out.toDataURL("image/png");
}

/** LA ROPA DE ABAJO, DE CERCA (`--lower`): pantalón, pantaloneta y las faldas, sentada en un banco y en cuatro momentos del paso; ninguna deja ver la pierna a través. */
export function buildLowerSheet() {
  const own = (over) => normalizeAvatar({ ...DEFAULT_AVATAR, wheelchair: { enabled: false }, bag: null, hair: { style: "short", color: "#47302a" }, ...over }), top = { id: "tee", color: "#2f6f45" }, C = 420;
  const rows = [["pantalon", own({ dress: null, top, bottom: { id: "jeans", color: "#3f6fb0" } })], ["pantaloneta", own({ dress: null, top, bottom: { id: "shorts", color: "#d03050" } })], ["falda", own({ dress: null, top, bottom: { id: "skirt", color: "#d03050" } })], ...["midi", "long"].map((id, i) => [id, own({ top: null, bottom: null, dress: { id, color: ["#1f7f80", "#b2304a"][i] } })])];
  const S = (yaw, more) => ({ yaw, seated: 1, ...more }), W = (phase, speed = 1.3, yaw = -Math.PI / 2) => ({ yaw, phase, speed });
  const cols = [S(-Math.PI / 2), S(-0.7), S(0), S(-2.4), W(0), W(0.25), W(0.5), W(0.75), W(0.25, 1.3, -2.4), W(0.3, 4.4), W(0, 1.3, -0.7), W(0.5, 1.3, -0.7), W(0, 1.3, -2.4), W(0.5, 1.3, 0.7)];
  const out = document.createElement("canvas"); out.width = C * cols.length; out.height = C * rows.length;
  const g = out.getContext("2d"); g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, out.width, out.height);
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage);
  rows.forEach(([name, p], r) => cols.forEach((c, k) => {
    const gait = newGait(); if (c.speed) { for (let i = 0; i < 240; i++) advanceGait(gait, c.speed / 60, 1 / 60, 0.48); gait.phase = c.phase; }
    modelNow(p); layer.begin(); layer.draw(name, p, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait, ...(c.seated ? { rider: { seated: 1, swing: 0, bench: true } } : {}) }); layer.end();
    const s = 0.72, h = 0.62, cam = new OrthographicCamera(-s, s, s, -s, 0.1, 50); cam.position.set(Math.cos(c.yaw) * 6, h + 0.9, Math.sin(c.yaw) * 6); cam.lookAt(0, h, 0); renderer.render(scene, cam); g.drawImage(renderer.domElement, k * C, r * C);
  }));
  renderer.dispose(); return out.toDataURL("image/png");
}

/** LOS TRAJES DEL PESEBRE (`--dress`): cada figura por sus cuatro lados y caminando. */
export function buildDressSheet() {
  const N = MATERIALS.seasons.nativity, roles = Object.keys(N.people).filter((r) => AVATARS.nativity.cast[r]), C = 320, views = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI];
  const out = document.createElement("canvas"); out.width = C * views.length; out.height = C * roles.length;
  const g = out.getContext("2d"); g.fillStyle = "#8a93a0"; g.fillRect(0, 0, out.width, out.height); g.font = "12px monospace";
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage);
  roles.forEach((role, i) => {
    const p = normalizeAvatar(nativityProfile(role, N.people)); modelNow(p); layer.begin(); layer.draw(role, p, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait: newGait(), dress: { key: role, look: N.people[role], inks: N } }); layer.end();
    views.forEach((yaw, k) => { const cam = new OrthographicCamera(-1.35, 1.35, 1.35, -1.35, 0.1, 50); cam.position.set(Math.cos(yaw) * 6, 2.6, Math.sin(yaw) * 6); cam.lookAt(0, 1.15, 0); renderer.render(scene, cam); g.drawImage(renderer.domElement, k * C, i * C); g.fillStyle = "#1d2024"; if (!k) g.fillText(role, 6, i * C + 14); });
  });
  renderer.dispose(); return out.toDataURL("image/png");
}

/** LOS CUERPOS DE CERCA (`--body`): la misma persona con las cinco contexturas, y ropa que deja ver brazos y piernas. */
export function buildBodySheet() {
  const own = (over) => normalizeAvatar({ ...DEFAULT_AVATAR, wheelchair: { enabled: false }, ...over }), rows = [-2, 0, 1, 2].map((weight) => [`complexión ${weight}`, own({ weight })]);
  for (let i = 0; i < 4; i++) rows.push([`playa ${i}`, own({ ...lookFor("playa", i * 31 + 3), wheelchair: { enabled: false } })]);
  rows.push(["vestido", normalizeAvatar({ ...catalog.examples[1].profile, wheelchair: { enabled: false } })]);
  return buildSheet(rows, 300);
}

/**
 * LA GENTE DEL PUERTO: una fila por guardarropa (`avatars.json → wardrobes`) con ocho personas de su grupo, a
 * tres cuartos y caminando, como se las ve en el paseo. Muestra la variedad que el azar con semilla da.
 */
export function buildPeopleSheet(perRow = 8) {
  const wardrobes = Object.keys(AVATARS.wardrobes).filter((k) => !k.startsWith("_"));
  // y dos filas más: la misma persona de muy baja a muy alta, y de muy delgada a muy robusta
  const sliders = [["estatura", "height"], ["complexión", "weight"]];
  const C = 130, W = C * perRow + 90, H = C * (wardrobes.length + sliders.length) + 10;
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const g = out.getContext("2d");
  g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#3a3128"; g.font = "12px monospace"; g.textBaseline = "middle";
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(C, C);
  const scene = new Scene();
  scene.add(new AmbientLight(new Color("#ffffff"), 1.2));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const stage = new Group();
  scene.add(stage);
  const layer = createAvatarLayer(stage);
  const camera = new OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.1, 50);
  wardrobes.forEach((w, r) => {
    g.fillText(w, 6, 5 + r * C + C / 2);
    for (let i = 0; i < perRow; i++) {
      const profile = lookFor(w, i * 7919);
      modelNow(profile);
      const gait = newGait();
      for (let k = 0; k < 120; k++) advanceGait(gait, 1.2 / 60, 1 / 60, 0.48);
      gait.phase = (i * 0.137) % 1;
      shoot(`${w}:${i}`, profile, gait, 90 + i * C, 5 + r * C);
    }
  });
  const base = [3, 5, 7, 11, 13].map((i) => lookFor("puerto", i)).find((p) => !p.wheelchair.enabled);
  sliders.forEach(([label, key], j) => {
    const r = wardrobes.length + j;
    g.fillText(label, 6, 5 + r * C + C / 2);
    for (let v = -2; v <= 2; v++) {
      const profile = normalizeAvatar({ ...base, height: 0, weight: 0, [key]: v });
      modelNow(profile);
      shoot(`${key}:${v}`, profile, newGait(), 90 + (v + 2) * C, 5 + r * C);
    }
  });
  renderer.dispose();
  return out.toDataURL("image/png");

  function shoot(owner, profile, gait, px, py) {
    layer.begin();
    layer.draw(owner, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait, chair: profile.wheelchair.enabled ? profile.wheelchair : null, seated: profile.wheelchair.enabled });
    layer.end();
    const yaw = -Math.PI / 4, d = 6, pitch = 0.2;
    camera.position.set(Math.cos(yaw) * d * Math.cos(pitch), 1.25 + d * Math.sin(pitch), Math.sin(yaw) * d * Math.cos(pitch));
    camera.lookAt(0, 1.25, 0);
    renderer.render(scene, camera);
    g.drawImage(renderer.domElement, px, py);
  }
}

/**
 * EL PASO, FASE POR FASE: una persona de costado puro en ocho momentos de su ciclo, una fila por velocidad
 * (caminar, trotar, correr). Es lo único que deja juzgar una POSE: en la hoja grande el que corre es un recuadro
 * a tres cuartos en una sola fase, y un cuclillas a media zancada no se ve.
 */
export function buildGaitSheet(profile = DEFAULT_AVATAR, speeds = [[1.4, "camina"], [3.2, "trota"], [4.6, "corre"]], phases = 8) {
  const C = 170, W = C * phases, H = (C + 18) * speeds.length;
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const g = out.getContext("2d");
  g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#3a3128"; g.font = "12px monospace"; g.textBaseline = "middle";
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(C, C);
  const scene = new Scene();
  scene.add(new AmbientLight(new Color("#ffffff"), 1.2));
  const sun = new DirectionalLight(new Color("#ffffff"), 2.2);
  sun.position.set(3, 6, 4);
  scene.add(sun);
  const stage = new Group();
  scene.add(stage);
  const layer = createAvatarLayer(stage);
  const camera = new OrthographicCamera(-1.35, 1.35, 1.35, -1.35, 0.1, 50);
  modelNow(profile);
  speeds.forEach(([speed, label], r) => {
    const y0 = r * (C + 18);
    g.fillStyle = "#3a3128";
    g.fillText(`${label} ${speed} m/s`, 6, y0 + 9);
    const gait = newGait();
    for (let i = 0; i < 240; i++) advanceGait(gait, speed / 60, 1 / 60, 0.48);
    for (let k = 0; k < phases; k++) {
      gait.phase = k / phases;
      layer.begin();
      layer.draw(`paso${r}`, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait });
      layer.end();
      camera.position.set(0, 1.15, -6);
      camera.lookAt(0, 1.15, 0);
      renderer.render(scene, camera);
      g.drawImage(renderer.domElement, k * C, y0 + 18);
      g.fillText(`${(k / phases).toFixed(3)}`, k * C + 6, y0 + 30);
    }
  });
  renderer.dispose();
  return out.toDataURL("image/png");
}

/** SENTADA Y PEDALEANDO, LAS PIERNAS DE CERCA: por fila, de costado, por detrás y desde abajo; por columna, una vuelta del pedal y en el asiento. */
export function buildSeatSheet(profiles = [-2, 0, 2].map((weight) => ({ ...DEFAULT_AVATAR, weight, hair: { ...DEFAULT_AVATAR.hair, style: "short" } }))) {
  const C = 220, turns = 6, eyes = [[0, 0.9, 6], [-4.5, 1.6, 4], [-3, -1.5, 5]], out = document.createElement("canvas"), g = out.getContext("2d");
  out.width = C * (turns + 1); out.height = C * eyes.length * profiles.length; g.fillStyle = "#e9e4d8"; g.fillRect(0, 0, out.width, out.height);
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true }); renderer.setPixelRatio(1); renderer.setSize(C, C);
  const scene = new Scene(), sun = new DirectionalLight(new Color("#ffffff"), 2.2), stage = new Group(); sun.position.set(-3, 6, 4); scene.add(new AmbientLight(new Color("#ffffff"), 1.2), sun, stage);
  const layer = createAvatarLayer(stage), camera = new OrthographicCamera(-0.75, 0.75, 0.75, -0.75, 0.1, 50);
  profiles.forEach((profile, r) => { modelNow(profile); for (let k = 0; k <= turns; k++) {
    const a = k / turns * Math.PI * 2, at = (q) => [0.42 + 0.17 * Math.cos(q), 0.2 + 0.17 * Math.sin(q)];
    layer.begin(); layer.draw("bici" + r, profile, { X: 0, Y: 0, Z: 0, facing: 0, heightM: 2, gait: newGait(), seated: true, seatY: 0.85, feet: k < turns ? { R: at(a), L: at(a + Math.PI), hub: [0.42, 0.2] } : { R: [null, 0.1], L: [null, 0.1] } }); layer.end();
    eyes.forEach((e, i) => { camera.position.set(0.25 + e[0], 0.75 + e[1] * 0.5, e[2]); camera.lookAt(0.25, 0.7, 0); renderer.render(scene, camera); g.drawImage(renderer.domElement, k * C, (r * eyes.length + i) * C); });
  } });
  renderer.dispose();
  return out.toDataURL("image/png");
}
