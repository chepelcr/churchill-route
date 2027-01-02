// EL SET DE DJ URTECH — sus canciones, una detrás de otra y mezcladas. La canción es data (`audio.json → voices.dj.songs`, con
// la misma forma de una emisora de la radio más su `arrangement`: entrada, subida, bajón, golpe y salida) y la banda es la
// de la radio (`radio.js → scheduleBar`). Todas van al mismo tempo (`voices.dj.bpm`, el pulso de la pantalla de la tarima),
// así que la salida de una y la entrada de la otra, que son puro ritmo, se pisan `mixBars` compases como mezcla un DJ.
//
// LA ORQUESTA DE LA TARIMA (`voices.dj.orchestra`) y las emisoras con `playlist` corren en este mismo plato, con sus canciones grabadas. La de la tarima,
// además de salir por los parlantes, pasa por su MESA EN VIVO (`desk`, `liveDesk.js`), que pone a cada instrumento donde está su músico.
//
// Sin DOM y sin `window`: el juego y el render de afuera (`tools/render-dj.mjs`, la música del reel) corren lo mismo.
import { scheduleBar } from "./radio.js";
import { recordedBar } from "./recorded.js";

/** Cuántos compases tiene: los de su arreglo, o los que dice ella (`bars`), si sólo existe grabada. */
export const songBars = (song) => song.bars ?? song.arrangement.reduce((n, s) => n + s.bars, 0);
const tempo = (dj, song) => song.bpm || dj.bpm;

// EL COMPÁS DE QUIEN BAILA Y DE QUIEN TOCA: los golpes corren de una canción a la otra sin volver a cero, y cada una empieza en un
// múltiplo de una frase de baile, así que nadie pierde el paso. `pickup`: los golpes que van antes de su primer tiempo fuerte (entre una
// canción y la otra queda sitio para ellos, o el compás se devolvería)
const PHRASE = 16, PICKUP = 2, phrases = (song, rest = 0) => Math.ceil((songBars(song) * 4 + PICKUP + rest) / PHRASE) * PHRASE;
/** `over`: los golpes que lleva terminada (0 mientras suena). `then`, si se sabe: la que sigue, y en qué golpe de ésta arranca. */
export const beatOf = (song, at, base = 0, then = null) => ({ song, rhythm: song.rhythm || null, at, beats: base + at - (song.pickup || 0), over: Math.max(0, at - songBars(song) * 4), then });

/** ¿La salida de una se pisa con la entrada de la otra? Sólo al mismo tempo, y si la que sale no termina en su golpe final. */
const blends = (dj, a, b) => dj.songs.length > 1 && !a.ends && !b.ends && tempo(dj, a) === tempo(dj, b);
/**
 * DE UNA CANCIÓN A LA OTRA, en golpes de la que termina: { song, at (en cuál arranca), mix, rest }. O se pisan `mixBars` compases, o hay un descanso:
 * nada en un plato o en la radio, y para gente que toca (`restS`) lo que dura un aplauso, cerrado en media frase para que el baile no pierda el paso.
 */
function after(dj, n) {
  const a = dj.songs[n], b = dj.songs[(n + 1) % dj.songs.length], long = songBars(a) * 4, mix = blends(dj, a, b);
  const from = long - (a.pickup || 0), rest = mix || !dj.restS ? 0 : Math.ceil((from + dj.restS * tempo(dj, a) / 60) / (PHRASE / 2)) * PHRASE / 2 - from;
  return { song: b, mix, rest, at: mix ? long - dj.mixBars * 4 : long + rest };
}

// el set entero, canción por canción: de qué golpe a cuál manda cada una (la que entró mezclada ya va adelantada) y lo que dura
const rounds = new WeakMap();
function round(dj) {
  let R = rounds.get(dj.songs); if (R) return R;
  const legs = dj.songs.map((song, i) => { const then = after(dj, i), from = after(dj, (i || dj.songs.length) - 1).mix ? dj.mixBars * 4 : 0, to = songBars(song) * 4 + then.rest; return { song, then, from, to, s: (to - from) * 60 / tempo(dj, song), beats: phrases(song, then.rest) }; });
  rounds.set(dj.songs, (R = { legs, s: legs.reduce((n, l) => n + l.s, 0), beats: legs.reduce((n, l) => n + l.beats, 0) }));
  return R;
}
/** Qué suena a los `seconds` segundos de un set que no para, y en qué golpe va: con el sonido apagado la pista también sabe qué se baila. */
export function songAt(dj, seconds) {
  const R = round(dj), turn = Math.floor(seconds / R.s); let left = seconds - turn * R.s, base = turn * R.beats;
  for (const l of R.legs) {
    if (left < l.s) return beatOf(l.song, l.from + left * tempo(dj, l.song) / 60, base, l.then);
    left -= l.s; base += l.beats;
  }
  return beatOf(R.legs[0].song, R.legs[0].from, base, R.legs[0].then);
}

/** Lo que va antes de los parlantes: el eco a tres corcheas (con su cola oscura) y un compresor que lo pega todo. */
export function djChain(ctx, dest, dj) {
  const glue = ctx.createDynamicsCompressor(), E = dj.echo, G = dj.glue;
  glue.threshold.value = G.thresholdDb; glue.ratio.value = G.ratio; glue.attack.value = G.attackS; glue.release.value = G.releaseS; glue.knee.value = 8;
  const echo = ctx.createDelay(2), back = ctx.createGain(), dark = ctx.createBiquadFilter();
  echo.delayTime.value = 60 / dj.bpm * E.beats; back.gain.value = E.feedback; dark.type = "bandpass"; dark.frequency.value = E.hz; dark.Q.value = 0.5;
  echo.connect(dark); dark.connect(back); back.connect(echo); dark.connect(glue);
  glue.connect(dest);
  return { input: glue, echo, out: dest };
}

/**
 * Un compás del set en `t0`: el de la canción y, en su salida, el de la que entra. Devuelve lo que dura. Una canción con grabación
 * en el estante (`shelf`) suena grabada, derecho a `chain.out`; las demás las toca la banda sintética, por su compresor.
 */
export function djBar(ctx, chain, noise, dj, at, t0, dest = chain.input, { shelf = null, out = chain.out, desk = null } = {}) {
  const play = (n, bar) => {
    const song = { ...dj.songs[n], bpm: tempo(dj, dj.songs[n]) }, tape = shelf?.get(song);
    if (tape) {
      const barS = 240 / song.bpm, bars = songBars(song), live = desk?.take(song, tape, bar, bars, barS, t0);
      return recordedBar(ctx, live ? [out, live] : out, tape, bar, bars, barS, t0, dj.recordedLevel ?? 1);
    }
    if (tape === null) return 240 / song.bpm;      // viene en camino: callada, que a la mitad no cambie de banda
    const st = ((at.lines ??= {})[n] ??= {});
    st.echo = chain.echo;
    return scheduleBar(ctx, dest, noise, song, bar, t0, st);
  };
  const n = at.song % dj.songs.length, next = (n + 1) % dj.songs.length, left = songBars(dj.songs[n]) - at.bar, mix = blends(dj, dj.songs[n], dj.songs[next]);
  if (shelf && left <= dj.mixBars + 8) shelf.get(dj.songs[next]);      // la que sigue, con tiempo
  const len = play(n, at.bar);
  if (left <= dj.mixBars && mix) play(next, dj.mixBars - left);
  if (++at.bar >= songBars(dj.songs[n])) { at.song = next; at.bar = mix ? dj.mixBars : 0; shelf?.keep([dj.songs[next]]); }
  return len;
}

/** El set en vivo: `tick(true)` cada cuadro mientras se oye; un compás en cola a la vez, en su propio nodo. */
export function createDjSet(ctx, dest, noise, dj, start = 0, shelf = null, desk = null) {
  const chain = djChain(ctx, dest, dj), at = { song: start % dj.songs.length, bar: 0 };
  let nextAt = 0, live = [], queued = [], base = 0;
  return {
    get song() { return dj.songs[at.song % dj.songs.length].id; },
    get bar() { return at.bar; },
    /** Qué se está oyendo en este instante —lo que ya salió por el parlante, que con audífonos inalámbricos va atrasado— y en qué golpe va (`beatOf`), o null si está
     *  callado. El primer compás cuenta desde que está en cola, con los golpes en negativo: quien toca ya se está alistando. */
    get playing() {
      const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - (desk?.lagS || 0), up = queued.filter((q) => now < q.t0 + q.len + q.rest + 0.25), b = up.reverse().find((q) => q.t0 <= now) || up.at(-1);
      return b ? beatOf(b.song, (b.bar + (now - b.t0) / b.len) * 4, b.base, b.then) : null;
    },
    /** La que está por sonar, mientras llega su grabación: medio compás antes de donde va a arrancar. */
    get cue() { const n = at.song % dj.songs.length; return beatOf(dj.songs[n], at.bar * 4 - 2, base, after(dj, n)); },
    get recorded() { return !!shelf?.held.includes(this.song); },
    tick(on) {
      const now = ctx.currentTime;
      live = live.filter((b) => b.end > now || (b.g.disconnect(), b.r.disconnect(), false));
      if (!on) { nextAt = Math.max(nextAt, now); return; }
      if (now < nextAt - 0.6) return;
      // la grabación de la que toca todavía viene: el set la espera; si no se pudo y no hay partitura que la sustituya, sigue con otra
      const tape = shelf?.get(dj.songs[at.song % dj.songs.length]);
      if (tape === null || (!tape && !dj.songs[at.song % dj.songs.length].tracks)) {
        nextAt = Math.max(nextAt, now);
        if (tape !== null) Object.assign(at, { song: (at.song + 1) % dj.songs.length, bar: 0 });
        return;
      }
      const t0 = Math.max(now + 0.06, nextAt), g = ctx.createGain(), r = ctx.createGain();
      g.connect(chain.input); r.connect(chain.out);
      const bars = at.bar, was = at.song % dj.songs.length, song = dj.songs[was], then = after(dj, was), len = djBar(ctx, chain, noise, dj, at, t0, g, { shelf, out: r, desk });
      const last = at.song !== was || at.bar <= bars, rest = last ? then.rest * 60 / tempo(dj, song) : 0;
      nextAt = t0 + len + rest;
      queued = [...queued.slice(-3), { t0, len, rest, bar: bars, song, base, then }];
      if (last) base += phrases(song, then.rest);
      live.push({ g, r, end: t0 + len + (bars >= songBars(song) - 1 ? 4 : 1.5) });
    },
    /** Callar y olvidar lo que estaba en cola (pausa, menús). */
    stop() {
      const now = ctx.currentTime;
      for (const { g, r } of live) for (const n of [g, r]) { n.gain.setTargetAtTime(0, now, 0.03); setTimeout(() => n.disconnect(), 400); }
      live = []; queued = []; nextAt = now; desk?.stop();
    },
    /** Se fue: además suelta las grabaciones abiertas. */
    close() { this.stop(); shelf?.keep([]); },
  };
}

/** Un tramo del set a un archivo: `plan` es [{ song: id, from: compás, bars }], corridos. Devuelve los canales. */
export async function renderDj(OfflineCtx, dj, noiseFn, plan, { rate = 44100, tailS = 0, gain = dj.level } = {}) {
  const bar = 240 / dj.bpm, seconds = plan.reduce((n, p) => n + p.bars, 0) * bar + tailS;
  const ctx = new OfflineCtx(2, Math.ceil(rate * seconds), rate), out = ctx.createGain();
  out.gain.value = gain; out.connect(ctx.destination);
  const chain = djChain(ctx, out, dj), noise = noiseFn(ctx);
  // compás por compás, con el contexto en pausa: programar el set entero de una vez son miles de osciladores esperando turno
  const bars = plan.flatMap((p) => { const song = { ...dj.songs.find((s) => s.id === p.song), bpm: dj.bpm }, st = { echo: chain.echo }; return Array.from({ length: p.bars }, (_, i) => [song, p.from + i, st]); });
  bars.forEach(([song, n, st], i) => {
    const play = () => scheduleBar(ctx, chain.input, noise, song, n, i * bar + 0.02, st);
    if (i) ctx.suspend(i * bar).then(() => { play(); ctx.resume(); }); else play();
  });
  const buf = await ctx.startRendering();
  return [buf.getChannelData(0), buf.getChannelData(1)];
}
