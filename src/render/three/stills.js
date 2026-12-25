// LOS PEDIDOS AL HILO QUE ARMA LO QUIETO DE LA ISLA (`still.worker.js`). El juego nunca espera: `askStill` devuelve null
// mientras se arma, el resultado una sola vez cuando está, y `false` si no hay hilo —ahí quien pide lo arma como antes—.
// Al terminar los pedidos el hilo se cierra y suelta su memoria. No importa nada de three: también lo pregunta la llegada
// (`game/index.js → settleArrival`), que espera detrás de su pantalla a que no falte nada.
import EFFECTS from "../../assets/effects.json" with { type: "json" };

const jobs = new Map();
let broken = typeof Worker === "undefined", putting = 0;
const crew = [];   // los hilos: { worker, busy }, a lo sumo `threads`

const stop = (H) => { H.worker.terminate(); const i = crew.indexOf(H); if (i >= 0) crew.splice(i, 1); };
/** El hilo con menos trabajo, o uno nuevo si todos tienen y caben más. */
function hand() {
  if (broken) return null;
  const idle = crew.reduce((a, b) => (!a || b.busy < a.busy ? b : a), null), most = Math.min(EFFECTS.view3d.stills.threads, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
  if (idle && (!idle.busy || crew.length >= most)) return idle;
  try {
    const H = { worker: new Worker(new URL("./still.worker.js", import.meta.url), { type: "module" }), busy: 0 };
    H.worker.onmessage = ({ data }) => {
      const J = jobs.get(data.key); if (J) { if (data.error) { console.warn(`[isla] ${data.error}`); J.failed = true; } else J.out = data.out; }
      if (!--H.busy) stop(H);
    };
    H.worker.onerror = (e) => { console.warn(`[isla] sin hilo aparte: ${e.message || "error"}`); broken = true; for (const q of [...crew]) stop(q); };
    crew.push(H); return H;
  } catch { broken = true; }
  return null;
}
export function askStill(key, spec) {
  // una pieza grande va en varios pedidos (`parts`), que salen a la vez en hilos distintos y se entregan juntos
  const asked = (spec.parts || [spec.part]).map((part) => {
    const id = [key, part, spec.x, spec.y, spec.angle, spec.z].join("|"); let J = jobs.get(id);
    if (!J) { const H = hand(); if (!H) return null; jobs.set(id, J = { id, out: null, failed: false, later: !!spec.later }); H.busy++; H.worker.postMessage({ key: id, ...spec, part }); }
    return J;
  });
  if (broken || asked.some((J) => !J || J.failed)) return false;
  if (asked.some((J) => !J.out)) return null;
  for (const J of asked) jobs.delete(J.id);
  return { sectors: asked.flatMap((J) => J.out.sectors), signs: asked.flatMap((J) => J.out.signs) };
}
// LA PRECARGA (`game/preload.js`): en los menús las piezas se arman y se guardan aunque el jugador esté lejos.
let kept = false, left = 1;
export const keepStills = (on) => { kept = on; if (on) left = 1; };
export const stillsKept = () => kept;
/** Qué parte de las piezas grandes falta, de 0 a 1 (lo dice `attractions.js → warmStills`). No apura a nadie, a diferencia de `stillsBusy`. */
export const stillsLeft = () => left;
export const setStillsLeft = (k) => { left = k; };
/** Olvidar lo pedido y no entregado: la partida empezó lejos y nadie lo va a recoger. */
export function dropStills() { for (const H of [...crew]) stop(H); jobs.clear(); }
/** Cuántos trozos ya armados faltan por poner en la escena (lo dice el recolector en cada pasada). */
export const setPutting = (n) => { putting = n; };
let asked = -Infinity;
/** ¿Hay una pantalla de carga esperando? Entonces los trozos entran de una vez. */
export const hurried = () => performance.now() - asked < 1000;
/** ¿Falta algo de la isla por armar o por poner? Lo pregunta la llegada en cada cuadro. Lo de `later` —adentro de los cerros— no se espera. */
export const stillsBusy = () => { asked = performance.now(); return putting > 0 || (!broken && [...jobs.values()].some((J) => !J.failed && !J.later)); };
