// EL HILO DEL SONIDO DE LA MESA EN VIVO (`liveDesk.js` le habla): dos platos, porque una canción entra mientras la otra sale. Cada uno recibe su grabación por
// su entrada y la reparte entre los músicos (`unmix.js`); los dos salen juntos.
import { BLOCK, Deck } from "./unmix.js";

const EASE_S = 0.06, SLACK_S = 0.012;      // en cuánto le llega un cambio de lugar o de rumbo, y cuánto antes de su compás puede empezar

registerProcessor("mesa", class extends AudioWorkletProcessor {
  constructor({ processorOptions: { seats } }) {
    super();
    this.now = new Float32Array(seats * 2); this.goal = new Float32Array(seats * 2); this.ease = 1 - Math.exp(-BLOCK / sampleRate / EASE_S);
    this.decks = [0, 1].map(() => {
      const D = { deck: new Deck(sampleRate), mono: new Float32Array(BLOCK), bars: [] };
      // en qué segundo de la canción va lo que entra dentro de `t` segundos: manda el último compás que se puso en cola
      D.when = (t) => { const T = currentTime + t; for (let i = D.bars.length - 1; i >= 0; i--) { const b = D.bars[i]; if (T >= b.t0 - SLACK_S && T < b.end) return b.from + T - b.t0; } return null; };
      return D;
    });
    this.port.onmessage = ({ data: { deck, sheet, bar, gains } }) => {
      if (gains !== undefined) this.goal = gains || new Float32Array(seats * 2);
      const D = this.decks[deck]; if (!D) return;
      if (sheet !== undefined) D.deck.use(sheet);
      if (bar) D.bars = [...D.bars.slice(-3), bar];
    };
  }
  process(inputs, [[L, R]]) {
    const { now, goal, ease, decks } = this;
    let on = false;      // ¿hay alguien cerca? Si no, no se reparte nada
    for (let i = 0; i < now.length; i++) { now[i] += (goal[i] - now[i]) * ease; if (now[i] > 1e-4) on = true; }
    for (let i = 0; i < 2; i++) {
      const { deck, mono, when } = decks[i], [l, r = l] = inputs[i];
      if (l) for (let k = 0; k < BLOCK; k++) mono[k] = (l[k] + r[k]) / 2;
      deck.run(l ? mono : null, L, R, when, on ? now : null);
    }
    return true;
  }
});
