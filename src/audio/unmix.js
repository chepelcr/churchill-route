// CADA INSTRUMENTO DESDE SU LUGAR — la grabación de la orquesta, repartida entre sus músicos.
//
// No se bajan quince pistas sueltas: al lado de la grabación viaja su FICHA (`<id>.mesa.bin`, la escribe `tools/orquesta/orquesta.py`), que dice,
// por banda y por instante, qué parte de lo que suena es de cada quien. Con eso la mezcla se parte en rayas de frecuencia, a cada raya se le da
// el lado y la fuerza de quien la está tocando, y se vuelve a juntar: el trombón se oye donde está el trombón. Es como el oído ordena una orquesta
// de verdad, y cabe en doscientos kilobytes por canción.
//
// Puro: sin DOM ni `AudioContext`. Lo corre el hilo del sonido (`liveDesk.worklet.js`) y lo prueba `tools/test-live-desk.mjs`.

export const SIZE = 1024, HOP = SIZE / 2, BLOCK = 128;
/** Lo que se atrasa en salir, en muestras: lo que suene junto a esto, derecho de la grabación, se atrasa lo mismo. */
export const LAG = SIZE - BLOCK;

/** La ficha ya desinflada: el largo de su cabecera (4 bytes), la cabecera en JSON y los niveles, [músico][banda][cuadro], un byte cada uno.
 *  `seats`: los músicos de la tarima, en el orden en que van a venir sus volúmenes (sin ella, el de la ficha). */
export function openSheet(bytes, seats) {
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  const seat = head.who.map((id, i) => (seats ? seats.indexOf(id) : i));
  if (seat.includes(-1)) throw Error(`en la tarima no hay quien toque lo de ${head.who[seat.indexOf(-1)]}`);
  return { rate: head.rate, frames: head.frames, hz: head.hz, who: head.who, seat, data: bytes.slice(4 + n), part: Float32Array.from(head.levels, (db) => (db == null ? 0 : 10 ** (db / 10))) };
}

// la transformada de Fourier, en su sitio; `back`: la de vuelta (sin dividir)
const WIN = Float32Array.from({ length: SIZE }, (_, i) => Math.sin(Math.PI * i / SIZE));
const COS = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.cos(2 * Math.PI * i / SIZE)), SIN = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.sin(2 * Math.PI * i / SIZE));
const FLIP = Uint16Array.from({ length: SIZE }, (_, i) => { let r = 0; for (let b = 1; b < SIZE; b <<= 1) { r = (r << 1) | (i & 1); i >>= 1; } return r; });
export function fft(re, im, back = false) {
  for (let i = 0; i < SIZE; i++) { const j = FLIP[i]; if (j > i) { const a = re[i], b = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = a; im[j] = b; } }
  for (let half = 1; half < SIZE; half *= 2) {
    const step = SIZE / 2 / half;
    for (let k = 0; k < half; k++) {
      const c = COS[k * step], s = back ? SIN[k * step] : -SIN[k * step];
      for (let i = k; i < SIZE; i += half * 2) {
        const j = i + half, a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c;
        re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b;
      }
    }
  }
}

const pair = (n) => [new Float32Array(n), new Float32Array(n)];

/** UN PLATO: una canción en mono que entra de a `BLOCK` muestras y sale en estéreo, con cada músico en su puesto, `LAG` muestras después. */
export class Deck {
  constructor(rate) {
    this.rate = rate; this.n = this.p = 0;      // muestras que han entrado, y por dónde va lo que está listo
    this.ring = new Float32Array(SIZE); this.re = new Float32Array(SIZE); this.im = new Float32Array(SIZE);
    this.sum = pair(SIZE); this.ready = pair(HOP); this.sheet = null;
  }
  /** La ficha de lo que va a sonar (o null). Qué banda le toca a cada raya: entre dos centros, un poco de cada una. */
  use(sheet) {
    if (this.sheet === sheet) return;
    this.sheet = sheet; if (!sheet) return;
    const hz = sheet.hz, N = hz.length;
    this.low = new Uint8Array(SIZE / 2 + 1); this.mix = new Float32Array(SIZE / 2 + 1); this.bands = pair(N);
    for (let k = 0, b = 0; k <= SIZE / 2; k++) {
      const f = k * this.rate / SIZE;
      while (b < N - 2 && f > hz[b + 1]) b++;
      this.low[k] = b; this.mix[k] = Math.max(0, Math.min(1, (f - hz[b]) / (hz[b + 1] - hz[b])));
    }
  }
  /** Cuánto de cada banda llega a cada oído en el segundo `s` de la canción. `gains`: [izquierda, derecha] de cada músico. */
  aim(s, gains) {
    const { data, part, seat, hz, rate, frames } = this.sheet, B = hz.length, x = Math.max(0, Math.min(frames - 1.001, s * rate)), i = x | 0, k = x - i;
    for (let e = 0; e < 2; e++) {
      const G = this.bands[e]; G.fill(0);
      for (let w = 0; w < seat.length; w++) {
        const g = gains[seat[w] * 2 + e] ** 2; if (g < 1e-7) continue;
        for (let b = 0, at = w * B * frames + i; b < B; b++, at += frames) G[b] += g * (part[data[at]] * (1 - k) + part[data[at + 1]] * k);
      }
      for (let b = 0; b < B; b++) G[b] = Math.sqrt(G[b]);
    }
  }
  // una tajada: se abre en rayas, cada una va a su lado, y se vuelve a cerrar con las dos orejas de una vez (una en la parte real y otra en la imaginaria)
  slice(s, gains) {
    const { re, im, ring, sum, low, mix } = this, from = this.n % SIZE, half = SIZE / 2;
    for (let i = 0; i < SIZE; i++) { re[i] = ring[(from + i) % SIZE] * WIN[i]; im[i] = 0; }
    fft(re, im); this.aim(s, gains);
    const [L, R] = this.bands;
    for (let k = 0; k <= half; k++) {
      const b = low[k], q = mix[k], l = L[b] + (L[b + 1] - L[b]) * q, r = R[b] + (R[b + 1] - R[b]) * q, x = re[k], y = im[k], j = (SIZE - k) % SIZE;
      re[k] = l * x - r * y; im[k] = l * y + r * x;
      if (j !== k) { re[j] = l * x + r * y; im[j] = r * x - l * y; }
    }
    fft(re, im, true);
    for (let i = 0; i < SIZE; i++) { const w = WIN[i] / SIZE; sum[0][i] += re[i] * w; sum[1][i] += im[i] * w; }
  }
  /** Entra `input` (null: silencio) y lo que va saliendo se SUMA a `L` y `R`. `when(t)`: en qué segundo de la canción va lo que entra `t` segundos después
   *  del principio de este bloque (o antes, en negativo), o null si ahí no suena nada. Sin `gains` nadie lo oye: el plato sólo lleva la cuenta. */
  run(input, L, R, when, gains) {
    for (let at = 0; at < L.length; at += BLOCK) {
      const from = this.n % SIZE, { ring, sum, ready } = this;
      for (let i = 0; i < BLOCK; i++) ring[from + i] = input ? input[at + i] : 0;
      this.n += BLOCK;
      if (this.n % HOP === 0) {
        const s = this.sheet && gains ? when((at + BLOCK - SIZE / 2) / this.rate) : null;
        if (s != null) this.slice(s, gains);
        for (let e = 0; e < 2; e++) { ready[e].set(sum[e].subarray(0, HOP)); sum[e].copyWithin(0, HOP); sum[e].fill(0, SIZE - HOP); }
        this.p = 0;
      }
      for (let i = 0, p = this.p; i < BLOCK; i++, p++) { L[at + i] += ready[0][p]; R[at + i] += ready[1][p]; }
      this.p += BLOCK;
    }
  }
}
