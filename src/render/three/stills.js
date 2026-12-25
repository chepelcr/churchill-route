// LOS PEDIDOS AL HILO QUE ARMA LO QUIETO DE LA ISLA (`still.worker.js`). El juego nunca espera: `askStill` devuelve null
// mientras se arma, el resultado una sola vez cuando está, y `false` si no hay hilo —ahí quien pide lo arma como antes—.
// Al terminar los pedidos el hilo se cierra y suelta su memoria. No importa nada de three: también lo pregunta la llegada
// (`game/index.js → settleArrival`), que espera detrás de su pantalla a que no falte nada.
const jobs = new Map();
let worker = null, broken = typeof Worker === "undefined", putting = 0;

function start() {
  if (worker || broken) return worker;
  try {
    worker = new Worker(new URL("./still.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const J = jobs.get(data.key); if (J) { if (data.error) { console.warn(`[isla] ${data.error}`); J.failed = true; } else J.out = data.out; }
      if (![...jobs.values()].some((q) => !q.out && !q.failed)) { worker?.terminate(); worker = null; }
    };
    worker.onerror = (e) => { console.warn(`[isla] sin hilo aparte: ${e.message || "error"}`); broken = true; worker = null; };
  } catch { broken = true; }
  return worker;
}
export function askStill(key, spec) {
  const id = [key, spec.x, spec.y, spec.angle, spec.z].join("|"); let J = jobs.get(id);
  if (!J) { if (!start()) return false; jobs.set(id, J = { out: null, failed: false }); worker.postMessage({ key: id, ...spec }); return null; }
  if (J.out) { jobs.delete(id); return J.out; }
  return J.failed || broken ? false : null;
}
// LA PRECARGA (`game/preload.js`): en los menús las piezas se arman y se guardan aunque el jugador esté lejos.
let kept = false, left = 1;
export const keepStills = (on) => { kept = on; if (on) left = 1; };
export const stillsKept = () => kept;
/** Qué parte de las piezas grandes falta, de 0 a 1 (lo dice `attractions.js → warmStills`). No apura a nadie, a diferencia de `stillsBusy`. */
export const stillsLeft = () => left;
export const setStillsLeft = (k) => { left = k; };
/** Olvidar lo pedido y no entregado: la partida empezó lejos y nadie lo va a recoger. */
export function dropStills() { worker?.terminate(); worker = null; jobs.clear(); }
/** Cuántos trozos ya armados faltan por poner en la escena (lo dice el recolector en cada pasada). */
export const setPutting = (n) => { putting = n; };
let asked = -Infinity;
/** ¿Hay una pantalla de carga esperando? Entonces los trozos entran de una vez. */
export const hurried = () => performance.now() - asked < 1000;
/** ¿Falta algo de la isla por armar o por poner? Lo pregunta la llegada en cada cuadro. */
export const stillsBusy = () => { asked = performance.now(); return putting > 0 || (!broken && [...jobs.values()].some((J) => !J.failed)); };
