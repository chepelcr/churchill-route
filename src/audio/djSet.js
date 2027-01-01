// EL SET DE DJ URTECH — sus canciones, una detrás de otra y mezcladas. La canción es data (`audio.json → voices.dj.songs`, con
// la misma forma de una emisora de la radio más su `arrangement`: entrada, subida, bajón, golpe y salida) y la banda es la
// de la radio (`radio.js → scheduleBar`). Todas van al mismo tempo (`voices.dj.bpm`, el pulso de la pantalla de la tarima),
// así que la salida de una y la entrada de la otra, que son puro ritmo, se pisan `mixBars` compases como mezcla un DJ.
//
// Sin DOM y sin `window`: el juego y el render de afuera (`tools/render-dj.mjs`, la música del reel) corren lo mismo.
import { scheduleBar } from "./radio.js";

export const songBars = (song) => song.arrangement.reduce((n, s) => n + s.bars, 0);

/** Qué canción va a los `seconds` segundos de un set que no para: con el sonido apagado la pista también sabe qué se baila. */
export function songAt(dj, seconds) {
  let bar = (seconds * dj.bpm / 240) % dj.songs.reduce((n, s) => n + songBars(s), 0);
  return dj.songs.find((s) => (bar -= songBars(s)) < 0) || dj.songs[0];
}

/** Lo que va antes de los parlantes: el eco a tres corcheas (con su cola oscura) y un compresor que lo pega todo. */
export function djChain(ctx, dest, dj) {
  const glue = ctx.createDynamicsCompressor(), E = dj.echo, G = dj.glue;
  glue.threshold.value = G.thresholdDb; glue.ratio.value = G.ratio; glue.attack.value = G.attackS; glue.release.value = G.releaseS; glue.knee.value = 8;
  const echo = ctx.createDelay(2), back = ctx.createGain(), dark = ctx.createBiquadFilter();
  echo.delayTime.value = 60 / dj.bpm * E.beats; back.gain.value = E.feedback; dark.type = "bandpass"; dark.frequency.value = E.hz; dark.Q.value = 0.5;
  echo.connect(dark); dark.connect(back); back.connect(echo); dark.connect(glue);
  glue.connect(dest);
  return { input: glue, echo };
}

/** Un compás del set en `t0`: el de la canción y, en su salida, el de la que entra. Devuelve lo que dura. */
export function djBar(ctx, chain, noise, dj, at, t0, dest = chain.input) {
  const play = (n, bar) => {
    const song = { ...dj.songs[n], bpm: dj.bpm }, st = ((at.lines ??= {})[n] ??= {});
    st.echo = chain.echo;
    return scheduleBar(ctx, dest, noise, song, bar, t0, st);
  };
  const n = at.song % dj.songs.length, left = songBars(dj.songs[n]) - at.bar;
  const len = play(n, at.bar);
  if (left <= dj.mixBars && dj.songs.length > 1) play((n + 1) % dj.songs.length, dj.mixBars - left);
  if (++at.bar >= songBars(dj.songs[n])) { at.song = (n + 1) % dj.songs.length; at.bar = dj.songs.length > 1 ? dj.mixBars : 0; }
  return len;
}

/** El set en vivo: `tick(true)` cada cuadro mientras se oye; un compás en cola a la vez, en su propio nodo. */
export function createDjSet(ctx, dest, noise, dj, start = 0) {
  const chain = djChain(ctx, dest, dj), at = { song: start % dj.songs.length, bar: 0 };
  let nextAt = 0, live = [];
  return {
    get song() { return dj.songs[at.song % dj.songs.length].id; },
    get rhythm() { return dj.songs[at.song % dj.songs.length].rhythm || null; },
    tick(on) {
      const now = ctx.currentTime;
      live = live.filter((b) => b.end > now || (b.g.disconnect(), false));
      if (!on) { nextAt = Math.max(nextAt, now); return; }
      if (now < nextAt - 0.6) return;
      const t0 = Math.max(now + 0.06, nextAt), g = ctx.createGain();
      g.connect(chain.input);
      nextAt = t0 + djBar(ctx, chain, noise, dj, at, t0, g);
      live.push({ g, end: nextAt + 1.5 });
    },
    /** Callar y olvidar lo que estaba en cola (pausa, menús). */
    stop() {
      const now = ctx.currentTime;
      for (const { g } of live) { g.gain.setTargetAtTime(0, now, 0.03); setTimeout(() => g.disconnect(), 400); }
      live = []; nextAt = now;
    },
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
