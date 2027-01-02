// LA MESA EN VIVO — de cerca la orquesta no suena por los parlantes: suena ella, cada instrumento desde su músico. Éste es el lado del juego: le pasa a
// `liveDesk.worklet.js` qué compás de qué canción va por cada plato y cuánto llega de cada quien a cada oído. Se reparte la grabación que trae su ficha
// (`tape.mesa`, `openMesa`); las demás, o en un aparato que no sepa hacerlo, siguen saliendo sólo por los parlantes.
//
// Sin `window` ni nada de Vite: la dirección del hilo la trae quien la crea (`game/audio.js`).
import { LAG, openSheet } from "./unmix.js";

/** La ficha, como viaja (`zlib`), ya abierta. */
export async function openMesa(packed, seats) {
  const flat = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"));
  return openSheet(new Uint8Array(await new Response(flat).arrayBuffer()), seats);
}

/** `dest`: a dónde sale; `seats`: cuántos músicos; `worklet()`: la dirección del hilo, que se trae con la primera canción que se pueda repartir. */
export function createLiveDesk(ctx, dest, seats, worklet) {
  const decks = [0, 1].map(() => ({ input: ctx.createGain(), song: null, mesa: null, bars: [] }));
  let node = null, asked = false, last = 1, gains = null, live = [];
  const tell = (m) => node?.port.postMessage(m);
  const open = () => {
    asked = true;
    Promise.resolve().then(worklet).then((url) => ctx.audioWorklet.addModule(url)).then(() => {
      node = new AudioWorkletNode(ctx, "mesa", { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { seats } });
      decks.forEach((d, i) => { d.input.connect(node, 0, i); tell({ deck: i, sheet: d.mesa }); for (const bar of d.bars) tell({ deck: i, bar }); });
      if (gains) tell({ gains });
      node.connect(dest);
    }).catch((e) => { console.warn("La orquesta suena sólo por los parlantes:", e?.message || e); });
  };
  const clean = (now) => { live = live.filter((b) => b.end > now || (b.g.disconnect(), false)); };
  return {
    /** Lo que se atrasa lo que pasa por la mesa, en segundos: los parlantes se atrasan lo mismo. */
    lagS: LAG / ctx.sampleRate,
    /** Por dónde entra el compás `bar` de una canción de `bars`, que arranca en `t0`, además de salir por los parlantes; null si no trae ficha. */
    take(song, tape, bar, bars, barS, t0) {
      const end = t0 + (bar >= bars - 1 ? 8 : barS + 0.05), mesa = tape.mesa || null;
      let i = decks.findIndex((d) => d.song === song.id);
      if (i < 0) { i = 1 - last; Object.assign(decks[i], { song: song.id, bars: [] }); }
      last = i; clean(ctx.currentTime);
      const d = decks[i], at = { t0, end, from: bar * barS };
      if (d.mesa !== mesa) { d.mesa = mesa; tell({ deck: i, sheet: mesa }); }
      d.bars = [...d.bars.slice(-3), at]; tell({ deck: i, bar: at });
      if (!mesa) return null;
      if (!asked) open();
      const g = ctx.createGain(); g.connect(d.input); live.push({ g, end });
      return g;
    },
    /** ¿Se puede oír así lo que está sonando? Todo lo que suena ahora trae su ficha. */
    get ready() { const now = ctx.currentTime, on = decks.filter((d) => d.bars.some((b) => b.t0 <= now + 0.3 && b.end > now)); return !!node && on.length > 0 && on.every((d) => d.mesa); },
    /** [izquierda, derecha] de cada músico, en su orden; null: nadie la oye de cerca, y la mesa descansa. */
    hear(g) { if (!g && !gains) return; gains = g && Float32Array.from(g); tell({ gains }); },
    /** Callar lo que está en cola. */
    stop() {
      const now = ctx.currentTime;
      for (const { g } of live) { g.gain.setTargetAtTime(0, now, 0.03); setTimeout(() => g.disconnect(), 400); }
      live = []; for (const d of decks) { d.bars = []; d.song = null; }
    },
  };
}
