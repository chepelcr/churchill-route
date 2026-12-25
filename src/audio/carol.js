// LOS VILLANCICOS DE LA VILLA — una partitura de `audio.json → villa.songs`, tocada por una banda.
//
// LA PARTITURA ES DATA, LA BANDA ES CÓDIGO, como las emisoras (`radio.js`): la hoja dice qué notas, en qué
// compás y qué instrumentos las tocan; aquí está qué ES una flauta o un trombón en osciladores. La melodía va
// UNA vez y en sonido real; cada parte la toca en su octava, con su timbre y su lugar en el estéreo.
//
// Se toca UNA vez, entera y fuera de línea (`OfflineAudioContext`), y el juego reproduce el resultado como una
// grabación más: así la villa la pausa y la retoma donde iba, igual que al tamborilero, y no se programan
// cientos de notas por cuadro mientras se camina por el parque.
//
// Mismo contrato que `recipe.js` y `radio.js`: sin DOM, sin `window`, sin imports y sin `Math.random`. Quien
// llama da la clase del contexto y el ruido, así que el juego y una herramienta en Node tocan lo MISMO.

/** Los instrumentos que una parte puede nombrar. `tests/test_audio.py` lo lee. */
export const CAROL_VOICES = [
  "flute", "violin", "oboe", "clarinet", "trumpet", "sax", "horn", "trombone", "viola", "bass", "drum",
  "bells", "handbell", "tubular", "tambourine", "sleigh",
];

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** "G#4" → 68 (MIDI); "r" → null. */
export function noteMidi(name) {
  if (name === "r") return null;
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`nota ilegible: ${name}`);
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}

/** "B4:4." → { midi, beats } con la negra como tiempo. */
export function parseToken(token) {
  const [name, value] = token.split(":");
  const dotted = value.endsWith(".");
  const den = Number(dotted ? value.slice(0, -1) : value);
  if (!den) throw new Error(`valor ilegible: ${token}`);
  return { midi: noteMidi(name), beats: (4 / den) * (dotted ? 1.5 : 1) };
}

/** Cuántas negras mide un compás del `meter` [n, d]. */
export const barBeats = ([n, d]) => n * 4 / d;

/** La melodía entera, con su repetición: [{ t (s), dur (s), midi, bar }]. */
export function melodyEvents(song, bars = song.bars) {
  const beat = 60 / song.bpm, perBar = barBeats(song.meter), out = [];
  let t = song.offsetS || 0;
  for (let pass = 0; pass < (song.repeat || 1); pass++) {
    bars.forEach((bar, b) => {
      let at = 0;
      for (const token of bar.trim().split(/\s+/)) {
        const { midi, beats } = parseToken(token);
        if (midi !== null) out.push({ t: t + at * beat, dur: beats * beat, midi, bar: b });
        at += beats;
      }
      t += perBar * beat;
    });
  }
  return out;
}

/** Cuánto dura la canción, en segundos (la cola de la última nota incluida). */
export const songSeconds = (song) =>
  (song.offsetS || 0) + song.bars.length * (song.repeat || 1) * barBeats(song.meter) * 60 / song.bpm + 1.2;

// ---- la banda ------------------------------------------------------------------------------------------------
//
// Cada instrumento es uno o dos osciladores con su envolvente, un filtro que le da el color y, los que se
// sostienen con el aire o el arco, un vibrato que entra tarde. Las ganancias son RELATIVAS: el render se
// normaliza al final, así que nueve instrumentos al unísono no saturan.
const TIMBRE = {
  flute:    { osc: [["sine", 1, 0], ["triangle", 0.25, 1200]], attack: 0.05, release: 0.08, filterHz: 4200, vib: [5.2, 9], breath: 0.06 },
  violin:   { osc: [["sawtooth", 1, 0], ["sawtooth", 0.6, 6]], attack: 0.06, release: 0.1, filterHz: 3200, vib: [5.8, 14] },
  oboe:     { osc: [["square", 1, 0]], attack: 0.03, release: 0.05, filterHz: 2600, band: [1400, 1.6], vib: [5.0, 6] },
  clarinet: { osc: [["square", 1, 0], ["sine", 0.5, 0]], attack: 0.035, release: 0.06, filterHz: 1700 },
  trumpet:  { osc: [["sawtooth", 1, 0]], attack: 0.03, release: 0.06, filterHz: 2600, brass: 0.45 },
  sax:      { osc: [["sawtooth", 1, 0], ["square", 0.3, -5]], attack: 0.04, release: 0.07, filterHz: 2000, vib: [5.4, 12] },
  horn:     { osc: [["sawtooth", 0.7, 0], ["triangle", 1, 0]], attack: 0.07, release: 0.12, filterHz: 900 },
  trombone: { osc: [["sawtooth", 1, 0]], attack: 0.05, release: 0.08, filterHz: 1150, brass: 0.3 },
  viola:    { osc: [["sawtooth", 1, 0], ["sawtooth", 0.5, -7]], attack: 0.07, release: 0.12, filterHz: 2100, vib: [5.5, 12] },
  bass:     { osc: [["triangle", 1, 0], ["sine", 0.8, 0]], attack: 0.01, release: 0.1, filterHz: 700 },
};

// `vib`: la salida del vibrato de la parte (un LFO por instrumento, no uno por nota: así es barato tocarla)
function voiceNote(ctx, dest, t0, dur, hz, gain, T, vib = null) {
  const g = ctx.createGain();
  const hold = Math.max(T.attack, dur - T.release);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + T.attack);
  g.gain.setValueAtTime(gain * 0.92, t0 + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + T.release);
  let head = g;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass"; f.Q.value = 0.8;
  // el metal abre el filtro al soplar y lo cierra al sostener: eso es lo que hace a un bronce sonar a bronce
  if (T.brass) {
    f.frequency.setValueAtTime(T.filterHz * (1 + T.brass * 2), t0);
    f.frequency.exponentialRampToValueAtTime(T.filterHz, t0 + Math.min(0.18, dur));
  } else f.frequency.value = T.filterHz;
  f.connect(g);
  head = f;
  if (T.band) {
    const b = ctx.createBiquadFilter();
    b.type = "peaking"; b.frequency.value = T.band[0]; b.Q.value = T.band[1]; b.gain.value = 8;
    b.connect(f);
    head = b;
  }
  for (const [type, level, detune] of T.osc) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.detune.value = detune;
    if (vib && dur > 0.3) vib.connect(o.detune);
    const lg = ctx.createGain();
    lg.gain.value = level;
    o.connect(lg); lg.connect(head);
    o.start(t0); o.stop(t0 + dur + T.release + 0.05);
  }
  g.connect(dest);
}

function breath(ctx, dest, noise, t0, dur, gain, hz) {
  const s = ctx.createBufferSource();
  s.buffer = noise; s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass"; f.frequency.value = hz * 2; f.Q.value = 1.2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.06, dur * 0.5));
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t0, (t0 * 3.7) % 0.8); s.stop(t0 + dur);
}

function drumHit(ctx, dest, noise, t0, gain) {
  // el tambor del desfile: el parche (un seno que cae) y la bordona (ruido en banda)
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(180, t0);
  o.frequency.exponentialRampToValueAtTime(90, t0 + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
  o.connect(g); g.connect(dest);
  o.start(t0); o.stop(t0 + 0.2);
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass"; f.frequency.value = 2100; f.Q.value = 0.7;
  const n = ctx.createGain();
  n.gain.setValueAtTime(gain * 0.55, t0);
  n.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
  s.connect(f); f.connect(n); n.connect(dest);
  s.start(t0, (t0 * 5.3) % 0.8); s.stop(t0 + 0.14);
}

// LAS CAMPANAS, de la chica a la grande: láminas de metal, campanas de mano y tubos de orquesta. No se sostienen
// —cada parcial [razón, nivel, cuánto dura] se apaga solo, los agudos primero—, así que no pasan por la envolvente de
// los que soplan. Los tubos llevan el zumbido una octava abajo y la tercera menor: eso es lo que las hace campanotas.
const BELLS = {
  bells: [[1, 1, 1.15], [2.76, 0.32, 0.5], [5.4, 0.12, 0.2]],
  handbell: [[1, 1, 1.7], [2, 0.3, 1.1], [3, 0.34, 0.7], [4.2, 0.1, 0.3]],
  tubular: [[0.5, 0.5, 3.2], [1, 1, 2.6], [1.2, 0.34, 1.7], [1.5, 0.26, 1.4], [2, 0.6, 1.5], [2.67, 0.2, 0.7], [4, 0.1, 0.35]],
};
function bellNote(ctx, dest, t0, hz, gain, partials) {
  for (const [ratio, level, dur] of partials) {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = hz * ratio;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain * level, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
}

// LOS CASCABELES: un puñado de bolitas de metal en su mango. Cada sacudida son veinte cascabelitos, ninguno a la vez ni
// de la misma nota, cada uno con sus tres parciales agudos que se apagan enseguida. Tres sacudidas distintas, sin azar.
const shakes = new WeakMap();
function shake(ctx, k) {
  let made = shakes.get(ctx);
  if (!made) shakes.set(ctx, made = []);
  if (made[k]) return made[k];
  const rate = ctx.sampleRate, n = Math.ceil(rate * 0.42), buf = made[k] = ctx.createBuffer(2, n, rate);
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  let seed = 0x2f6e2b1 + k * 7919;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < 22; j++) {
    const at = Math.floor(rate * 0.075 * rnd() ** 1.6), hz = 3100 + 2700 * rnd(), side = rnd(), loud = 0.5 + 0.5 * rnd();
    for (const [ratio, level, dur] of [[1, 1, 0.3], [1.53, 0.7, 0.2], [2.31, 0.4, 0.11]]) {
      const f = hz * ratio;
      if (f > rate * 0.45) continue;
      const w = 2 * Math.PI * f / rate, decay = Math.exp(-6.9 / (dur * rate)), end = Math.min(n, at + Math.ceil(dur * rate));
      for (let i = at, e = level * loud * 0.13; i < end; i++, e *= decay) { const v = Math.sin(w * (i - at)) * e; L[i] += v * (1 - side * 0.7); R[i] += v * (0.3 + side * 0.7); }
    }
  }
  return buf;
}
function sleighShake(ctx, dest, t0, gain, loud, k) {
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = shake(ctx, k % 3); g.gain.value = gain * (loud ? 2.6 : 1.9);
  s.connect(g); g.connect(dest); s.start(t0);
}

// La pandereta: sólo las sonajas, ruido por arriba de los 6 kHz.
function jingle(ctx, dest, noise, t0, gain, loud) {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = "highpass"; f.frequency.value = 6200;
  const g = ctx.createGain(), dur = loud ? 0.17 : 0.07;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t0, (t0 * 7.1) % 0.8); s.stop(t0 + dur + 0.02);
}

/** ¿Toca este músico en el compás `bar`? `from`/`to`: en cuál entra y en cuál ya calló. */
const plays = (who, bar) => bar >= (who.from ?? 0) && bar < (who.to ?? Infinity);

/** "A3m" → [raíz MIDI, menor]. El bajo sólo toca raíz y quinta, que el modo no cambia. */
function chordRoot(name) {
  const minor = name.endsWith("m");
  return [noteMidi(minor ? name.slice(0, -1) : name), minor];
}

/** Programa la canción entera en `ctx`, hacia `dest`. */
export function scheduleSong(ctx, dest, noise, song) {
  const events = melodyEvents(song), beat = 60 / song.bpm, perBar = barBeats(song.meter);
  const channel = (pan) => {
    if (!ctx.createStereoPanner || !pan) return dest;
    const p = ctx.createStereoPanner();
    p.pan.value = pan; p.connect(dest);
    return p;
  };
  for (const part of song.parts) {
    const T = TIMBRE[part.voice], bells = BELLS[part.voice];
    if (!T && !bells) throw new Error(`instrumento sin banda: ${part.voice}`);
    const out = channel(part.pan || 0), gain = 0.1 * (part.gain ?? 1);
    let vib = null;
    if (T?.vib) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = T.vib[0];
      vib = ctx.createGain();
      vib.gain.value = T.vib[1];
      lfo.connect(vib);
      lfo.start(0);
    }
    for (const e of part.bars ? melodyEvents(song, part.bars) : events) {
      if (!plays(part, e.bar)) continue;
      const midi = e.midi + 12 * (part.octave || 0), hz = midiHz(midi);
      if (bells) { bellNote(ctx, out, e.t, hz, gain, bells); continue; }
      // la articulación: una nota repetida se separa de la siguiente, como la lengua o el arco
      const dur = e.dur * (e.dur < beat * 0.6 ? 0.78 : 0.9);
      voiceNote(ctx, out, e.t, dur, hz, gain, T, vib);
      if (T.breath) breath(ctx, out, noise, e.t, dur, gain * T.breath * 4, hz);
    }
  }
  const total = song.bars.length * (song.repeat || 1), t0 = song.offsetS || 0;
  if (song.bass && song.chords) {
    const T = TIMBRE[song.bass.voice || "bass"], gain = 0.1 * (song.bass.gain ?? 1);
    for (let k = 0; k < total; k++) {
      if (!plays(song.bass, k % song.bars.length)) continue;
      const [root] = chordRoot(song.chords[k % song.chords.length]);
      const at = t0 + k * perBar * beat;
      // fundamental en el primer tiempo y la quinta en el segundo: el paso de una banda que marcha
      for (let i = 0; i < perBar; i++) {
        const midi = root - 12 + (i % 2 ? 7 : 0);
        voiceNote(ctx, dest, at + i * beat, beat * 0.7, midiHz(midi), gain, T);
      }
    }
  }
  for (const who of [song.drum, song.tambourine, song.sleigh]) {
    if (!who?.pattern) continue;
    const steps = who.pattern, step = perBar * beat / steps.length, gain = 0.1 * (who.gain ?? 1);
    for (let k = 0; k < total; k++) {
      if (!plays(who, k % song.bars.length)) continue;
      for (let i = 0; i < steps.length; i++) {
        const ch = steps[i];
        if (ch === ".") continue;
        const at = t0 + k * perBar * beat + i * step, g = gain * (ch === "X" ? 1.3 : 0.8);
        if (who === song.drum) drumHit(ctx, dest, noise, at, g);
        else if (who === song.sleigh) sleighShake(ctx, dest, at, g, ch === "X", k * steps.length + i);
        else jingle(ctx, dest, noise, at, g, ch === "X");
      }
    }
  }
}

/**
 * Toca la canción entera fuera de línea y devuelve el `AudioBuffer`, normalizado a `peak`. `OfflineCtx` es la
 * clase (la del navegador, o la de una herramienta); `noiseFn(ctx)` da el búfer de ruido blanco.
 */
export async function renderSong(OfflineCtx, song, noiseFn, { rate = 24000, peak = 0.8 } = {}) {
  // LA REPETICIÓN SE COPIA, NO SE VUELVE A TOCAR: una pasada cuesta la mitad, y el D.C. suena idéntico. La cola
  // de la primera pasada se suma sobre el principio de la segunda
  const once = { ...song, repeat: 1 }, passes = song.repeat || 1;
  const passS = song.bars.length * barBeats(song.meter) * 60 / song.bpm, passN = Math.round(passS * rate);
  const ctx = new OfflineCtx(2, Math.ceil(rate * songSeconds(once)), rate);
  const bus = ctx.createGain();
  bus.connect(ctx.destination);
  scheduleSong(ctx, bus, noiseFn(ctx), once);
  const pass = await ctx.startRendering();
  const buffer = passes === 1 ? pass : ctx.createBuffer(2, pass.length + passN * (passes - 1), rate);
  if (passes > 1) for (let c = 0; c < 2; c++) {
    const src = pass.getChannelData(c), dst = buffer.getChannelData(c);
    for (let k = 0; k < passes; k++) for (let i = 0; i < src.length; i++) dst[k * passN + i] += src[i];
  }
  let max = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > max) max = v; }
  }
  if (max > 0) {
    const k = peak / max;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] *= k;
    }
  }
  return buffer;
}
