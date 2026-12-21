// ¿EL RELIEVE DIBUJA DONDE HAY LADERA Y CALLA DONDE NO? Medido, no mirado.
//
// Esta capa es la más fácil de creer rota, y por una razón escrita en su propio
// archivo: **el arenal es plano de verdad**. Quien la pruebe en el Paseo o en el
// Centro no va a ver nada y va a concluir que no funciona. Así que la prueba
// afirma las DOS mitades — que no dibuja en la península y que sí dibuja tierra
// adentro — y además que el sombreado SIGUE AL SOL, que es lo que separa un
// relieve de una mancha fija.
//
// Corre contra un servidor FRESCO porque importa módulos fuente por su ruta: con
// HMR encima, `import("/src/…")` acuña una SEGUNDA instancia y el mundo que tiene
// los tiles no es el que responde. Se resuelve la URL VIVA de `relief.js` desde
// el fuente de `world.js`, que es el patrón que ya usan `shot-parcels` y
// `smoke-scene-shadows`.
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";

const url = process.argv[2] || "http://localhost:8736/";
// La península, plana de verdad: el faro está a 2,49 m y el tile del Centro
// varía 2,15 m de punta a punta.
const LLANO = [29500, 18800];
// El punto más empinado del este, el mismo que busca `smoke:grade`: ese tile
// va de 81,5 a 229 m.
const CERRO = [73200, 8600];

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await onboard(page);
await page.addInitScript(() => localStorage.setItem("churchill_tuning_v1", JSON.stringify({ resolution: "baja" })));
await page.goto(new URL(`?editorPlay=1&x=${LLANO[0]}&y=${LLANO[1]}`, url).href);
await page.waitForFunction(() => window.Game?.state.mode === "explore" && document.body.dataset.gameScreen === "playing");

const out = await page.evaluate(async ([llano, cerro]) => {
  const worldJsUrl = new URL("/src/render/c2d/world.js", location.href);
  const worldJsSrc = await fetch(worldJsUrl).then((r) => r.text());
  const reliefSpec = worldJsSrc.match(/from\s+["']([^"']*\/c2d\/relief\.js[^"']*)["']/)?.[1];
  if (!reliefSpec) throw new Error("no se pudo resolver el módulo vivo del relieve");
  const reliefUrl = new URL(reliefSpec, worldJsUrl);
  const reliefSrc = await fetch(reliefUrl).then((r) => r.text());
  const wSpec = reliefSrc.match(/from\s+["']([^"']*\/world2d\/index\.js[^"']*)["']/)?.[1];
  if (!wSpec) throw new Error("no se pudieron resolver las dependencias vivas");
  const [relief, { WORLD2D }] = await Promise.all([
    import(reliefUrl.href),
    import(new URL(wSpec, reliefUrl).href),
  ]);

  const G = window.Game;
  // Pausar una vez completado el arranque. Si la intro recupera la cámara,
  // el mundo descarga la malla del cerro antes de poder medirla.
  G.state.paused = true;

  const SIDE = 320;
  const cv = document.createElement("canvas");
  cv.width = cv.height = SIDE;
  const g = cv.getContext("2d");

  async function measure([x, y], hour) {
    G.state.cam.x = x; G.state.cam.y = y;
    WORLD2D.update(x, y);
    await WORLD2D.ready(x, y, 1800, 1800);
    G.setDayClock(hour);
    const half = 900;                       // px de mundo a cada lado
    const view = { x0: x - half, y0: y - half, x1: x + half, y1: y + half };
    if (!WORLD2D.residentElevationTiles(view).length) throw Error(`Sin datos de relieve en ${x}, ${y}`);
    const k = SIDE / (half * 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, SIDE, SIDE);
    g.setTransform(k, 0, 0, k, -view.x0 * k, -view.y0 * k);
    relief.paintRelief(g, view);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const px = g.getImageData(0, 0, SIDE, SIDE).data;
    let painted = 0, sum = 0, leftInk = 0, rightInk = 0;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      if (!a) continue;
      painted++; sum += a;
      // ¿de qué lado del cuadro está la tinta CLARA? Es lo que tiene que
      // cambiar cuando el sol cruza el cielo.
      const col = ((i / 4) % SIDE);
      const bright = px[i] > px[i + 2];      // la tinta al sol es cálida
      if (bright) (col < SIDE / 2 ? leftInk++ : rightInk++);
    }
    return { painted, meanAlpha: painted ? sum / painted : 0, leftInk, rightInk };
  }

  const llanoRes = await measure(llano, 0.25);
  const cerroAm = await measure(cerro, 0.15);
  const cerroPm = await measure(cerro, 0.38);
  return { llano: llanoRes, cerroAm, cerroPm, total: SIDE * SIDE };
}, [LLANO, CERRO]);

await browser.close();
if (errors.length) {
  console.error("[relief] page errors:", errors.join(" | "));
  process.exit(1);
}
const pct = (n) => `${((n / out.total) * 100).toFixed(1)} %`;
console.log(`[relief] península  ${out.llano.painted} px pintados (${pct(out.llano.painted)})`);
console.log(`[relief] cerro AM   ${out.cerroAm.painted} px (${pct(out.cerroAm.painted)})  `
  + `alfa medio ${out.cerroAm.meanAlpha.toFixed(1)}  claro izq/der ${out.cerroAm.leftInk}/${out.cerroAm.rightInk}`);
console.log(`[relief] cerro PM   ${out.cerroPm.painted} px (${pct(out.cerroPm.painted)})  `
  + `alfa medio ${out.cerroPm.meanAlpha.toFixed(1)}  claro izq/der ${out.cerroPm.leftInk}/${out.cerroPm.rightInk}`);

// LA PENÍNSULA NO SE SOMBREA. No es que "casi no se note": el tile entero se
// descarta por su rango, así que tiene que salir en CERO. Si un día sale con
// tinta, alguien bajó `minTileReliefM` sin medir lo que cuesta.
if (out.llano.painted !== 0) {
  console.error(`[relief] FAIL — la península salió sombreada (${out.llano.painted} px). `
    + `Es plana de verdad (2,15 m de rango en todo el tile): esto es la `
    + `interpolación entre curvas del IGN, y cuesta 2,3 ms de cuadro por dibujarla.`);
  process.exit(1);
}
// …Y EL CERRO SÍ. Sin esta mitad, "no pinta nada" pasaría la prueba.
if (out.cerroAm.painted < out.total * 0.2) {
  console.error(`[relief] FAIL — el cerro casi no se sombreó (${pct(out.cerroAm.painted)}) `
    + `y ese tile va de 81,5 a 229 m. O no llegó la cota, o el umbral se pasó de alto.`);
  process.exit(1);
}
// LA LADERA AL SOL CAMBIA DE LADO. Es lo que separa un relieve de una textura
// fija: por la mañana el sol viene del este y por la tarde del oeste, así que la
// mitad iluminada tiene que cruzar el cuadro.
const am = out.cerroAm.leftInk / Math.max(1, out.cerroAm.leftInk + out.cerroAm.rightInk);
const pm = out.cerroPm.leftInk / Math.max(1, out.cerroPm.leftInk + out.cerroPm.rightInk);
console.log(`[relief] fracción de luz a la izquierda: mañana ${am.toFixed(2)} · tarde ${pm.toFixed(2)}`);
if (Math.abs(am - pm) < 0.05) {
  console.error(`[relief] FAIL — la ladera iluminada no se movió entre la mañana y la tarde `
    + `(${am.toFixed(2)} vs ${pm.toFixed(2)}): el sombreado no está leyendo el sol.`);
  process.exit(1);
}
console.log("[relief] ok — la península queda lisa, el cerro se sombrea y la luz cruza con el día");
