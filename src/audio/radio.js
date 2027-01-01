// LA RADIO — the stations you hear while driving.
//
// THE STATION IS DATA, THE BAND IS CODE. `src/assets/audio.json → stations`
// says the tempo, the key, the chord walk and, per instrument, which VERB plays
// it and on which steps. This file is the band: what a `kick` or a `pad` IS in
// oscillators, and the little bit of musicianship no JSON should hold — which
// note a lead walks to next, when a bar becomes a fill. A registry with a rule
// in it would stop being a registry, so the data only picks and tunes.
//
// Same contract as `recipe.js`: no DOM, no `window`, no imports. It takes the
// AudioContext, the destination and the noise buffer, so the live game and an
// OfflineAudioContext render (`tools/render-audio.mjs station:<id>`) run the
// SAME code — which is the only way to listen to a station outside the game.
//
// SCHEDULED ONE BAR AHEAD, like DJ Urtech's set, and for the same reason: a
// queued note must be droppable. Every bar plays into its OWN gain node, so a
// pause or a station change fades exactly what is already queued instead of
// letting it ring out over the next screen.
//
// THE VARIETY IS A HASH OF THE BAR NUMBER, never `Math.random`. Two reasons:
// an offline render is reproducible (so it can be compared), and music needs
// REPETITION to read as music — the lead is seeded per phrase, so bars 1–4
// come back as bars 5–8 and only the next phrase walks somewhere new.

/** Every instrument verb a station may name. `tests/test_audio.py` reads this. */
export const RADIO_VERBS = [
  "kick", "snare", "clap", "hat", "shaker", "bass", "arp", "lead", "pad", "pluck",
  "sub", "stab", "riser", "crash", "guiro", "conga", "bell", "acordeon",
];

const DRUMS = new Set(["kick", "snare", "clap", "hat", "shaker", "riser", "crash", "guiro", "conga", "bell"]);

/** Deterministic 0..1 from integers. */
function hash01(a, b = 0, c = 0) {
  let h = (a * 374761393 + b * 668265263 + c * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** Scale degree (may run past the scale, either way) -> semitones from root. */
function degreeSemis(scale, d) {
  const n = scale.length;
  const oct = Math.floor(d / n);
  return scale[((d % n) + n) % n] + 12 * oct;
}

// ---- voices -----------------------------------------------------------------
//
// One oscillator with an attack, a decay to a sustain level and a release, into
// an optional filter. The recipe interpreter's `tone` has no attack (every
// one-shot is percussive), and a pad without an attack is a beep.
function osc(ctx, dest, t0, hz, o) {
  const {
    type = "sine", dur = 0.2, gain = 0.1, attack = 0.005, release = 0.05,
    sustain = 1, filterHz = null, q = 0.7, detune = 0, toHz = null, sweep = false,
  } = o;
  const v = ctx.createOscillator();
  v.type = type;
  v.frequency.setValueAtTime(hz, t0);
  if (toHz) v.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), t0 + dur);
  if (detune) v.detune.setValueAtTime(detune, t0);
  const g = ctx.createGain();
  const peak = Math.max(0.0002, gain);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  const hold = Math.max(attack, dur - release);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * sustain), t0 + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let head = v;
  if (filterHz) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.Q.value = q;
    f.frequency.setValueAtTime(filterHz, t0);
    // the filter closing over the note is what makes a saw a bass and not a buzz
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(80, filterHz * 0.18), t0 + dur);
    v.connect(f); head = f;
  }
  head.connect(g); g.connect(dest);
  v.start(t0); v.stop(t0 + dur + 0.03);
}

function burst(ctx, dest, buf, t0, o) {
  const { dur = 0.05, gain = 0.1, band = null, high = null, q = 1 } = o;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let head = s;
  if (band || high) {
    const f = ctx.createBiquadFilter();
    f.type = high ? "highpass" : "bandpass";
    f.frequency.value = high || band; f.Q.value = q;
    s.connect(f); head = f;
  }
  head.connect(g); g.connect(dest);
  // a random start into the buffer, so two hats in a row are not the same hat
  s.start(t0, (t0 * 7.31) % 0.8); s.stop(t0 + dur + 0.02);
}

// What each verb IS. `tr` is the track record (its tuning wins over these
// defaults); `ch` is the pattern character, so an accent or an open hat is a
// letter in the data rather than another track.
const PLAY = {
  kick(c, d, b, t, tr, ch) {
    const g = (tr.gain ?? 0.5) * (ch === "X" ? 1.15 : 1);
    osc(c, d, t, tr.hz ?? 140, { type: "sine", toHz: tr.toHz ?? 44, dur: tr.dur ?? 0.22, gain: g, attack: 0.002, release: 0.12 });
    if (tr.click !== false) osc(c, d, t, 1200, { type: "square", toHz: 250, dur: 0.018, gain: g * 0.18, attack: 0.001, release: 0.01 });
  },
  snare(c, d, b, t, tr, ch) {
    const g = (tr.gain ?? 0.22) * (ch === "X" ? 1.2 : ch === "g" ? 0.35 : 1);
    burst(c, d, b, t, { dur: tr.dur ?? 0.16, gain: g, band: tr.band ?? 1900, q: 0.6 });
    osc(c, d, t, tr.hz ?? 190, { type: "triangle", toHz: (tr.hz ?? 190) * 0.6, dur: 0.09, gain: g * 0.8, attack: 0.001, release: 0.06 });
  },
  clap(c, d, b, t, tr) {
    const g = tr.gain ?? 0.2;
    for (const off of [0, 0.011, 0.022]) burst(c, d, b, t + off, { dur: 0.02, gain: g * 0.7, band: 1400, q: 0.8 });
    burst(c, d, b, t + 0.03, { dur: tr.dur ?? 0.14, gain: g, band: 1300, q: 0.7 });
  },
  hat(c, d, b, t, tr, ch) {
    const open = ch === "o";
    burst(c, d, b, t, { dur: open ? (tr.openDur ?? 0.22) : (tr.dur ?? 0.035),
      gain: (tr.gain ?? 0.07) * (ch === "X" ? 1.4 : 1), high: tr.high ?? 7000, q: 0.7 });
  },
  shaker(c, d, b, t, tr, ch) {
    burst(c, d, b, t, { dur: tr.dur ?? 0.06, gain: (tr.gain ?? 0.05) * (ch === "X" ? 1.5 : 1),
      band: tr.band ?? 5200, q: 1.4 });
  },
  bass(c, d, b, t, tr, ch, m) {
    // `detune`: dos sierras que se baten una contra otra, el bajo ancho del deep
    for (const det of tr.detune ? [-tr.detune, tr.detune] : [0]) osc(c, d, t, midiHz(m.note), { detune: det, type: tr.osc ?? "sawtooth", dur: m.len, gain: (tr.gain ?? 0.16) / (tr.detune ? 1.5 : 1),
      attack: 0.004, release: Math.min(0.08, m.len * 0.4), sustain: tr.sustain ?? 0.6,
      filterHz: tr.filterHz ?? 700, q: tr.q ?? 4, sweep: tr.sweep ?? true });
  },
  // EL SUBGRAVE: un seno redondo, y encima un poco de sierra muy filtrada (`grit`) para que el bajo se siga oyendo en el
  // parlante de un teléfono, que un seno de 50 Hz no lo mueve
  sub(c, d, b, t, tr, ch, m) {
    const g = (tr.gain ?? 0.35) * (ch === "X" ? 1.15 : 1), rel = Math.min(0.09, m.len * 0.4);
    osc(c, d, t, midiHz(m.note), { type: "sine", dur: m.len, gain: g, attack: 0.008, release: rel, sustain: 0.9 });
    osc(c, d, t, midiHz(m.note) * 2, { type: "sawtooth", dur: m.len, gain: g * (tr.grit ?? 0.22), attack: 0.006, release: rel,
      sustain: 0.5, filterHz: tr.filterHz ?? 420, q: tr.q ?? 3, sweep: true });
  },
  // el acorde corto y ancho del deep house: todas las voces de golpe, y el filtro se cierra detrás
  stab(c, d, b, t, tr, ch, m) {
    m.chord.forEach((n, i) => osc(c, d, t, midiHz(n), { type: tr.osc ?? "sawtooth", dur: m.len, detune: (i % 2 ? 1 : -1) * (tr.detune ?? 7),
      gain: (tr.gain ?? 0.09) / Math.sqrt(m.chord.length), attack: 0.004, release: m.len * 0.6, sustain: 0.45, filterHz: tr.filterHz ?? 1500, q: tr.q ?? 1.4, sweep: true }));
  },
  // el barrido que anuncia el cambio, y el platillo que lo recibe
  riser(c, d, b, t, tr, ch, m) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; s.loop = true; f.type = "bandpass"; f.Q.value = 1.6;
    f.frequency.setValueAtTime(tr.band ?? 400, t); f.frequency.exponentialRampToValueAtTime(tr.high ?? 7000, t + m.len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(tr.gain ?? 0.12, t + m.len * 0.97); g.gain.linearRampToValueAtTime(0.0001, t + m.len);
    s.connect(f); f.connect(g); g.connect(d); s.start(t); s.stop(t + m.len + 0.02);
  },
  // LA CUMBIA. La guacharaca: el raspón largo (`X`) son muchos dientes seguidos, el corto (`x`) unos pocos
  guiro(c, d, b, t, tr, ch) {
    const long = ch === "X", n = long ? 9 : 4, span = long ? 0.115 : 0.04, g = tr.gain ?? 0.12;
    for (let i = 0; i < n; i++) burst(c, d, b, t + span * i / n, { dur: 0.016, gain: g * (long ? 0.55 + 0.45 * i / n : 0.8), band: (tr.band ?? 4200) * (1 + 0.35 * i / n), q: 2.2 });
  },
  // las tumbadoras: `x` la grave, `o` la aguda abierta, `s` el quemado
  conga(c, d, b, t, tr, ch) {
    const g = tr.gain ?? 0.2, hz = (tr.hz ?? 185) * (ch === "x" ? 0.74 : 1);
    if (ch === "s") { burst(c, d, b, t, { dur: 0.05, gain: g * 1.1, band: 1900, q: 1.1 }); osc(c, d, t, hz * 1.5, { type: "triangle", dur: 0.07, gain: g * 0.4, attack: 0.001, release: 0.05 }); return; }
    osc(c, d, t, hz * 1.12, { type: "sine", toHz: hz, dur: tr.dur ?? 0.2, gain: g, attack: 0.002, release: 0.16 });
    burst(c, d, b, t, { dur: 0.018, gain: g * 0.45, band: 1100, q: 0.9 });
  },
  // el cencerro: dos cuadradas que no son armónicas, secas; `X` en la boca, `x` en el cuello
  bell(c, d, b, t, tr, ch) {
    const k = ch === "X" ? 1 : 1.36, g = (tr.gain ?? 0.05) * (ch === "X" ? 1 : 0.6);
    for (const hz of [562, 845]) osc(c, d, t, hz * k, { type: "square", dur: ch === "X" ? 0.16 : 0.07, gain: g, attack: 0.001, release: 0.06, sustain: 0.25, filterHz: 3800, q: 0.8 });
  },
  // el acordeón: dos lengüetas casi iguales que se baten y una octava arriba; con línea escrita canta, sin ella, el acorde
  acordeon(c, d, b, t, tr, ch, m) {
    for (const n of m.note == null ? m.chord : [m.note]) for (const [k, det, g] of [[1, -7, 1], [1, 8, 1], [2, 3, 0.45]])
      osc(c, d, t, midiHz(n) * k, { type: tr.osc ?? "sawtooth", dur: m.len, detune: det, gain: (tr.gain ?? 0.06) * g / (m.note == null ? 1.7 : 1), attack: 0.014, release: Math.min(0.07, m.len * 0.4), sustain: 0.85, filterHz: tr.filterHz ?? 2600, q: 0.9 });
  },
  crash(c, d, b, t, tr) { burst(c, d, b, t, { dur: tr.dur ?? 0.95, gain: tr.gain ?? 0.09, high: tr.high ?? 5200, q: 0.5 }); },
  arp(c, d, b, t, tr, ch, m) {
    osc(c, d, t, midiHz(m.note), { type: tr.osc ?? "square", dur: m.len, gain: tr.gain ?? 0.05,
      attack: 0.003, release: m.len * 0.6, sustain: 0.4, filterHz: tr.filterHz ?? 2600, q: 1, sweep: true });
  },
  lead(c, d, b, t, tr, ch, m) {
    const o = { type: tr.osc ?? "square", dur: m.len, gain: tr.gain ?? 0.05, attack: tr.attack ?? 0.01,
      release: m.len * 0.5, sustain: 0.7, filterHz: tr.filterHz ?? 3200, q: 0.8 };
    osc(c, d, t, midiHz(m.note), o);
    if (tr.detune) osc(c, d, t, midiHz(m.note), { ...o, detune: tr.detune, gain: o.gain * 0.6 });
  },
  pad(c, d, b, t, tr, ch, m) {
    for (const n of m.chord) {
      for (const det of [-(tr.detune ?? 8), tr.detune ?? 8]) {
        osc(c, d, t, midiHz(n), { type: tr.osc ?? "sawtooth", dur: m.len, gain: (tr.gain ?? 0.025) / 2,
          attack: tr.attack ?? 0.35, release: tr.release ?? 0.4, sustain: 0.85,
          filterHz: tr.filterHz ?? 1200, q: 0.5, detune: det });
      }
    }
  },
  pluck(c, d, b, t, tr, ch, m) {
    // a marimba-ish pluck: the fundamental plus a quiet fourth partial, both
    // dying fast — wood, not a synth
    const len = Math.min(m.len, tr.dur ?? 0.35);
    osc(c, d, t, midiHz(m.note), { type: "sine", dur: len, gain: tr.gain ?? 0.09, attack: 0.002, release: len * 0.9, sustain: 0.3 });
    osc(c, d, t, midiHz(m.note) * 4, { type: "sine", dur: len * 0.3, gain: (tr.gain ?? 0.09) * 0.18, attack: 0.001, release: len * 0.25, sustain: 0.2 });
  },
};

/**
 * LA PARTE de la canción en que cae el compás (`arrangement`: [{ bars, play: [ids], open: [de, a] }], en ciclo): qué pistas
 * suenan (`null`: todas), y cuánto está abierto el filtro de lo que canta, que se mueve a lo largo de la parte.
 */
export function sectionAt(station, bar) {
  const A = station.arrangement;
  if (!A) return { play: null, open: 1, first: false, last: false };
  let k = bar % A.reduce((n, s) => n + s.bars, 0), i = 0;
  while (k >= A[i].bars) k -= A[i++].bars;
  const { bars, play, open: [a, b] = [1, 1] } = A[i];
  return { play, open: a + (b - a) * (bars > 1 ? k / (bars - 1) : 1), first: k === 0, last: k === bars - 1 };
}

/** The pattern a track plays on bar `bar`: a variant by phrase, a fill at the end. */
function patternFor(station, tr, ti, bar) {
  const every = station.fillEvery || 8;
  if (tr.fill && bar % every === every - 1) return tr.fill;
  const pats = tr.patterns;
  if (pats.length === 1) return pats[0];
  // the variant changes with the PHRASE (4 bars), not with every bar, or the
  // groove never settles long enough to be one
  return pats[Math.floor(hash01(Math.floor(bar / 4), ti, 17) * pats.length)];
}

/**
 * Schedule one bar of `station` into `dest` starting at absolute time `t0`.
 * `state` carries the lead's last note across bars. Exported so the offline
 * render can drive it without the live wrapper.
 */
export function scheduleBar(ctx, dest, noiseBuf, station, bar, t0, state = {}) {
  const steps = station.steps || 16, step = 240 / station.bpm / steps;   // a 16th; with 12 steps, the triplets of a 6/8
  const scale = station.scale;
  const prog = station.progression;
  const degree = prog[bar % prog.length];
  const root = station.root;
  const chordDeg = [degree, degree + 2, degree + 4];
  const swing = station.swing || 0;
  const part = sectionAt(station, bar), on = (tr) => (!part.play || part.play.includes(tr.id))
    && (!tr.when || (tr.when === "first" ? part.first : part.last));
  // EL BOMBO AGACHA A LOS DEMÁS (`pump`): lo que canta baja con cada golpe y vuelve antes del siguiente
  let tonal = dest;
  const kick = station.pump && station.tracks.findIndex((tr) => tr.verb === "kick" && on(tr));
  if (station.pump && kick >= 0) {
    tonal = ctx.createGain(); tonal.connect(dest);
    const hits = patternFor(station, station.tracks[kick], kick, bar);
    for (let i = 0; i < steps; i++) if (hits[i] !== "." && hits[i] !== "-") {
      tonal.gain.setTargetAtTime(1 - station.pump, t0 + i * step, 0.006);
      tonal.gain.setTargetAtTime(1, t0 + i * step + 0.05, step * 0.8);
    }
  }

  station.tracks.forEach((track, ti) => {
    if (!on(track)) return;
    const drum = DRUMS.has(track.verb), tr = drum || part.open === 1 ? track : { ...track, filterHz: (track.filterHz ?? 1200) * part.open };
    let out = drum ? dest : tonal;
    if (tr.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = tr.pan; p.connect(out); out = p; }
    if (tr.echo && state.echo) {
      const mixG = ctx.createGain(), send = ctx.createGain(); send.gain.value = tr.echo;
      mixG.connect(out); mixG.connect(send); send.connect(state.echo); out = mixG;
    }
    const pat = patternFor(station, tr, ti, bar);
    const oct = 12 * (tr.octave || 0);
    const chord = (tr.voicing ? tr.voicing.map((v) => degree + v) : chordDeg).map((d) => root + oct + degreeSemis(scale, d));
    // the lead is seeded by the PHRASE and the bar within it, so a phrase
    // repeats once before the next one walks somewhere else
    const phrase = Math.floor(bar / 8);
    const inPhrase = bar % 4;
    let arpI = 0, noteI = 0;
    // `notes`: la línea escrita, en grados de la escala, un renglón por compás; si no, cada verbo escoge la suya
    const line = tr.notes?.[bar % tr.notes.length];
    if (tr.verb === "lead" && state[ti] === undefined) state[ti] = degree + 4;
    for (let i = 0; i < steps; i++) {
      const ch = pat[i];
      if (ch === "." || ch === "-" || ch === undefined) continue;
      if (tr.density !== undefined && hash01(phrase, inPhrase * 16 + i, ti + 3) > tr.density) continue;
      // a held note runs until the next hit; `-` extends it
      let n = 1;
      while (i + n < steps && pat[i + n] === "-") n++;
      const len = n * step * (tr.gate ?? 0.9);
      const t = t0 + i * step + (i % 2 ? swing * step : 0);
      const m = { len, chord };
      if (DRUMS.has(tr.verb)) {
        // nothing to pick
      } else if (line) {
        m.note = root + oct + degreeSemis(scale, line[noteI++ % line.length]);
      } else if (tr.verb === "bass" || tr.verb === "sub") {
        // x = the chord's root, 3 = its third, 5 = a fifth above, 8 = the octave
        m.note = ch === "3" ? chord[1] : chord[0] + (ch === "5" ? 7 : ch === "8" ? 12 : 0);
      } else if (tr.verb === "arp") {
        const seq = tr.order || [0, 1, 2, 1];
        const k = seq[arpI++ % seq.length];
        m.note = chord[k % 3] + 12 * Math.floor(k / 3);
      } else if (tr.verb === "lead") {
        // a walk on the scale: mostly steps, sometimes a leap, and on the
        // downbeats it lands on a chord tone so the line agrees with the bass
        const r = hash01(phrase, inPhrase * 16 + i, ti);
        let d = state[ti] + (r < 0.3 ? -1 : r < 0.6 ? 1 : r < 0.75 ? 2 : r < 0.9 ? -2 : 0);
        if (i % 4 === 0) {
          d = chordDeg.reduce((best, c) => {
            const L = scale.length;
            const cc = c + L * Math.round((d - c) / L);
            return Math.abs(cc - d) < Math.abs(best - d) ? cc : best;
          }, d + 99);
        }
        const lo = tr.low ?? 0, hi = tr.high ?? 11;
        d = Math.max(lo, Math.min(hi, d));
        state[ti] = d;
        m.note = root + oct + degreeSemis(scale, d);
      } else if (tr.verb === "pluck") {
        const k = Math.floor(hash01(phrase, inPhrase * 16 + i, ti + 9) * 4);
        m.note = chord[k % 3] + (k === 3 ? 12 : 0);
      } else if (tr.verb === "pad" || tr.verb === "stab") {
        m.chord = chord;
      }
      const play = PLAY[tr.verb];
      if (play) play(ctx, out, noiseBuf, t, tr, ch, m);
    }
  });
  return steps * step;
}

/**
 * The live radio: owns an output gain into `dest` and schedules bars as
 * `tick()` is called. `stations` is the registry block.
 */
export function createRadio(ctx, dest, noiseBuf, stations) {
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(dest);
  let station = null, stationId = null;
  let bar = 0, nextAt = 0, state = {};
  let live = [];                 // [{ gain, end }] — the bars in flight

  function dropQueued(fade = 0.08) {
    const now = ctx.currentTime;
    for (const b of live) {
      b.gain.gain.cancelScheduledValues(now);
      b.gain.gain.setTargetAtTime(0, now, fade / 3);
      const g = b.gain;
      setTimeout(() => { try { g.disconnect(); } catch { /* gone */ } }, (fade + 0.3) * 1000);
    }
    live = [];
  }

  return {
    get station() { return stationId; },
    setStation(id) {
      if (id === stationId) return;
      dropQueued(0.5);           // the crossfade: the old bar fades as the new starts
      stationId = id;
      station = (id && stations[id] && !id.startsWith("_")) ? stations[id] : null;
      bar = 0; state = {}; nextAt = ctx.currentTime + 0.05;
    },
    /** `level` 0..1 — call every frame while the radio should be heard. */
    tick(level) {
      const now = ctx.currentTime;
      out.gain.setTargetAtTime(Math.max(0, level), now, 0.25);
      live = live.filter((b) => b.end > now - 1);
      if (!station || level <= 0.001) { nextAt = Math.max(nextAt, now + 0.05); return; }
      if (now < nextAt - 0.3) return;                    // the next bar is queued
      const t0 = Math.max(now + 0.05, nextAt);
      const g = ctx.createGain();
      g.gain.value = 1;
      g.connect(out);
      const len = scheduleBar(ctx, g, noiseBuf, station, bar, t0, state);
      live.push({ gain: g, end: t0 + len + 1 });
      bar++;
      nextAt = t0 + len;
    },
    /** Silence now and forget what was queued (pause, menus). */
    stop() {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      dropQueued(0.06);
      nextAt = ctx.currentTime;
    },
    get level() { return out.gain.value; },
  };
}

/** Render `seconds` of a station offline; returns the mono PCM. */
export async function renderStation(OfflineCtx, station, noiseFn, { seconds = 20, rate = 44100, gain = 1 } = {}) {
  const ctx = new OfflineCtx(1, Math.ceil(rate * seconds), rate);
  const g = ctx.createGain();
  g.gain.value = gain;
  g.connect(ctx.destination);
  const buf = noiseFn(ctx);
  const state = {};
  let t = 0.02, bar = 0;
  while (t < seconds) { t += scheduleBar(ctx, g, buf, station, bar++, t, state); }
  const out = await ctx.startRendering();
  return out.getChannelData(0);
}
