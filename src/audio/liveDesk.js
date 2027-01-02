// LA MESA EN VIVO — de cerca la orquesta no suena por los parlantes: suena ella, cada instrumento desde su músico. Éste es el lado del juego: le pasa a
// `liveDesk.worklet.js` qué compás de qué canción va por cada plato y cuánto llega de cada quien a cada oído. La grabación que trae su ficha
// (`tape.mesa`, `openMesa`) se puede repartir; las demás, o en un aparato que no sepa, siguen saliendo sólo por los parlantes.
//
// Sin `window` ni nada de Vite: la dirección del hilo la trae quien la crea (`game/audio.js`).
import { LAG, openSheet } from "./unmix.js";

/** La ficha, como viaja (`zlib`), ya abierta. */
export async function openMesa(packed, seats) {
  const flat = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"));
  return openSheet(new Uint8Array(await new Response(flat).arrayBuffer()), seats);
}
/** Lo que se atrasa lo que pasa por la mesa: lo que suene a la par por los parlantes se atrasa igual. */
export const deskLag = (ctx) => LAG / ctx.sampleRate;

/** `dest`: a dónde sale; `seats`: cuántos músicos; `worklet()`: la dirección del hilo. */
export function createLiveDesk(ctx, dest, seats, worklet) {
  const decks = [0, 1].map(() => ({ input: ctx.createGain(), song: null, mesa: null, bars: [] }));
  let node = null, last = 1, gains = null, live = [];
  const tell = (m) => node?.port.postMessage(m);
  Promise.resolve().then(worklet).then((url) => ctx.audioWorklet.addModule(url)).then(() => {
    node = new AudioWorkletNode(ctx, "mesa", { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { seats } });
    decks.forEach((d, i) => { d.input.connect(node, 0, i); tell({ deck: i, sheet: d.mesa }); for (const bar of d.bars) tell({ deck: i, bar }); });
    if (gains) tell({ gains });
    node.connect(dest);
  }).catch((e) => { console.warn("La orquesta suena sólo por los parlantes:", e?.message || e); });
  const clean = (now) => { live = live.filter((b) => b.end > now || (b.g.disconnect(), false)); };
  return {
    /** Por dónde entra el compás `bar` de una canción que arranca en `t0`, además de salir por los parlantes; null si la grabación no trae ficha. */
    take(song, tape, bar, barS, t0) {
      const end = t0 + (bar >= tape.bars - 1 ? 8 : barS + 0.05);
      let i = decks.findIndex((d) => d.song === song.id);
      if (i < 0) { i = 1 - last; Object.assign(decks[i], { song: song.id, mesa: tape.mesa || null, bars: [] }); tell({ deck: i, sheet: decks[i].mesa }); }
      last = i; clean(ctx.currentTime);
      const d = decks[i], at = { t0, end, from: bar * barS }, g = ctx.createGain();
      d.bars = [...d.bars.slice(-3), at]; tell({ deck: i, bar: at });
      g.connect(d.input); live.push({ g, end });
      return g;
    },
    /** ¿Se puede oír así lo que está sonando? Todo lo que suena ahora trae su ficha. */
    get ready() { const now = ctx.currentTime, on = decks.filter((d) => d.bars.some((b) => b.t0 <= now + 0.3 && b.end > now)); return !!node && on.length > 0 && on.every((d) => d.mesa); },
    /** [izquierda, derecha] de cada músico, en su orden. */
    hear(g) { gains = Float32Array.from(g); tell({ gains }); },
    /** Callar lo que está en cola. */
    stop() {
      const now = ctx.currentTime;
      for (const { g } of live) { g.gain.setTargetAtTime(0, now, 0.03); setTimeout(() => g.disconnect(), 400); }
      live = []; for (const d of decks) d.bars = [];
    },
  };
}
