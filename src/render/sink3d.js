// EL SUMIDERO 3D — por dónde el arte de Canvas se vuelve escena de three.js sin reescribirse.
//
// Todo lo que se levanta en este juego pasa por cinco cuellos de botella del lienzo: el aparejo
// (`c2d/rig3d.js → makeRig`: mobiliario, tráfico, el jugador, la feria, los barcos, el ferri, los
// portones), la cola de cuerpos (`c2d/bodies.js → queueBody`: edificios de OSM, el centro cívico, los
// cuerpos de receta de los lotes, las graderías), la gente (`c2d/people3d.js → paintPerson3d`), los
// árboles (`c2d/flora.js → paintFlora`) y los faroles (`c2d/lights.js → paintStanding`). Cuando hay un
// sumidero puesto, cada uno de esos le ENTREGA lo que iba a pintar —en METROS, con su receta— en vez de
// pintarlo, y el resto del pintor sigue igual: lo plano se pinta en el lienzo que le toque (uno de un
// píxel cuando se recolecta para la cámara de grabación, el de siempre cuando la capa 3D del juego es
// dueña sólo de lo que se levanta).
//
// Sin three adentro, a propósito: lo importan los pintores de Canvas, y el juego 2D no puede arrastrar
// three.js por eso. Sin sumidero puesto, cada enganche es una sola comparación con null.
let current = null;

/** El sumidero puesto, o null (lo de siempre: pintar). */
export const sink3d = () => current;

/** Corre `fn` con `sink` puesto y lo saca al terminar, aunque `fn` falle. */
export function withSink3d(sink, fn) {
  const previous = current;
  current = sink;
  try { return fn(); }
  finally { current = previous; }
}

// ── EL MUNDO MIXTO ────────────────────────────────────────────────────────────────────────────────────────
//
// En automático el mundo no cambia de motor al entrar al parque: es UN pase del lienzo en el que lo ya refinado
// en 3D se entrega a una capa de three.js transparente encima (`three/index.js → drawMixed`) y todo lo demás se
// pinta como siempre. Qué está reclamado lo dicen dos cosas:
//   * un TIPO, para lo que anda por todo el mapa (el tráfico, tu vehículo, la gente): `claimed3d(kind, fn)` corre
//     el pintor entero con el sumidero puesto, así que dentro decide igual que en la vista 3D;
//   * un LUGAR, para lo que se levanta en las zonas terminadas (`content/render-zones.json`): los cinco cuellos
//     de botella preguntan `sinkAt(x, y)` y, si el punto cae en una, entregan en vez de pintar.
// Lo plano (el piso, las sombras pintadas, los faros sobre la calle) sigue en el lienzo. Sin mundo mixto puesto,
// `sinkAt` es `sink3d()` y `claimed3d` corre el pintor tal cual.
let mixed = null;

const MIXED_KINDS = new Set(["traffic", "player", "people", "animals", "birds"]);

/** Un solo criterio para separar el suelo de los modelos, incluso al preparar la cámara a pie. */
export function withMixed3d(sink, at, paint) {
  const previous = mixed;
  mixed = { sink, at };
  try { return paint(); }
  finally { mixed = previous; }
}

// ¿EL CUADRO ES DEL MUNDO MIXTO? Lo pone `Renderer.js` para el cuadro entero —el pase del mundo y el de encima—,
// porque lo que pregunta por él (los rótulos) se pinta también fuera del pase en que `withMixed3d` está puesto
let mixedFrameOn = false;
export function setMixedFrame(on) { mixedFrameOn = !!on; }
export const isMixedFrame = () => mixedFrameOn || !!mixed;

/** El sumidero para algo que se levanta en (x, y): el puesto, o el del mundo mixto si ese lugar es 3D. */
export function sinkAt(x, y, kind = null) {
  if (current) return current;
  if (!mixed) return null;
  return (kind && MIXED_KINDS.has(kind)) || mixed.at(x, y) ? mixed.sink : null;
}

/** Corre `fn` con el sumidero del mundo mixto puesto si `kind` es de lo que ya va en 3D; si no, tal cual. */
export function claimed3d(kind, fn) {
  if (current || !mixed || !MIXED_KINDS.has(kind)) return fn();
  return withSink3d(mixed.sink, fn);
}

/** Un punto representativo de un cuerpo (`queueBody`), cacheado en él: el centro de la caja de su primer piso. */
export function bodyPoint(S) {
  if (S._at) return S._at;
  if (Number.isFinite(S.x) && Number.isFinite(S.y)) return (S._at = [S.x, S.y]);
  const pts = S.tiers?.[0]?.pts;
  if (!pts || pts.length < 2) return (S._at = [NaN, NaN]);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    if (pts[i] < x0) x0 = pts[i]; if (pts[i] > x1) x1 = pts[i];
    if (pts[i + 1] < y0) y0 = pts[i + 1]; if (pts[i + 1] > y1) y1 = pts[i + 1];
  }
  return (S._at = [(x0 + x1) / 2, (y0 + y1) / 2]);
}

/** Corre `fn` con el sumidero del mundo mixto puesto (para lo que `sinkAt` ya dijo que va en 3D). */
export function claimHere(fn) {
  return current || !mixed ? fn() : withSink3d(mixed.sink, fn);
}

// DESDE DÓNDE MIRA LA CÁMARA 3D este cuadro (px del mundo), o null: con eso un pintor se ahorra lo chiquito que queda lejos
let eye = null;
export const setEye3d = (p) => { eye = p; };
export const eye3d = () => eye;
