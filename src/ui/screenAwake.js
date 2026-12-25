// LA PANTALLA NO SE APAGA MIENTRAS PASA ALGO, como con un video: montado en un juego, en la fila, con las campanas o el
// espectáculo de luces, bailando, cargando… y jugando en general, mientras alguien siga ahí. Sin nada en marcha y sin que
// nadie toque nada por `idleS` (`progression.json → screenAwake`), el teléfono vuelve a sus propias reglas.
//
// En el navegador es la Screen Wake Lock API: el sistema la suelta al esconder la página, y acá se vuelve a pedir. El
// WebView del APK no la trae siempre, así que ahí lo hace la actividad (`ScreenAwakePlugin.java`).
import { isNative } from "../app/native.js";
import { registerPlugin } from "@capacitor/core";
import { state } from "../game/state.js";
import { lighting } from "../game/villa.js";
import PROGRESSION from "../content/progression.json";

const { idleS, checkS } = PROGRESSION.screenAwake;
const native = isNative() ? registerPlugin("ScreenAwake") : null;
let lock = null, asking = false, held = false, touched = 0;

/** ¿Se está cargando un lugar? Entonces la pantalla no se apaga aunque todavía no se esté jugando. */
export const loading = () => !!(state.parkWalkLoading || state.arriving);
/** ¿Está pasando algo que se mira sin tocar la pantalla? */
export function watching() {
  const w = state.parkWalk;
  return !!(loading() || (state.nativityShow && state.nativityShow.phase !== "stay") || state.shootout || w && (w.visit || w.intro || w.dance || w.bellPull || w.phase !== "walking" || lighting()));
}
/** ¿Tiene que quedarse encendida ahora? `playing`: la pantalla de juego está puesta (y no la pausa). */
export const awakeNow = (playing, now, last = touched) => !document.hidden && (loading() || playing && (watching() || now - last < idleS * 1000));

async function hold(on) {
  if (native) { if (on !== held) { held = on; native.keepOn({ on }).catch(() => {}); } return; }
  if (!on) { lock?.release().catch(() => {}); lock = null; return; }
  if (lock || asking || !navigator.wakeLock) return;
  asking = true;
  // con poca batería el sistema puede decir que no: se vuelve a pedir en la próxima vuelta
  try { const got = await navigator.wakeLock.request("screen"); lock = got; got.addEventListener("release", () => { if (lock === got) lock = null; }); } catch { lock = null; }
  asking = false;
}

/** Vigila mientras la app está montada. `playing()` dice si se está jugando. Devuelve cómo apagarlo. */
export function keepAwake(playing) {
  const touch = () => { touched = performance.now(); }, check = () => hold(awakeNow(playing(), performance.now()));
  const events = ["pointerdown", "pointermove", "keydown", "touchmove"];
  touch(); events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
  document.addEventListener("visibilitychange", check);
  const timer = setInterval(check, checkS * 1000); check();
  return () => { clearInterval(timer); events.forEach((e) => window.removeEventListener(e, touch)); document.removeEventListener("visibilitychange", check); hold(false); };
}
