// src/game/rave.js — EL PÚBLICO DEL DJ: un montón de gente bailando frente a la tarima, no una orquesta en filas.
//
// Dónde se para cada quien sale de una semilla (`simulation.json → crowds.feriaAudience`): apretados adelante y más
// sueltos atrás, con grupitos que bailan entre ellos. Cada uno se mece en su lugar, se da vuelta y cambia de baile a su
// tiempo; el compás es uno solo, el de los parlantes. Puro: sin DOM.
import { hash01 } from "../render/c2d/primitives.js";

const TAU = Math.PI * 2;

/** `n` lugares frente a una tarima en (x, y) que mira a `ang`, con radio `r` en píxeles: `{ x, y, ang }`. */
export function raveSpots({ x, y, ang }, r, ppm, n, AU, free = () => true) {
  const out = [], fx = Math.cos(ang), fy = Math.sin(ang), [f0, f1] = AU.depthK, gap = AU.gapM * ppm;
  const put = (f, s, look) => {
    const p = { x: x + fx * f - fy * s, y: y + fy * f + fx * s, ang: look };
    if (!free(p.x, p.y) || out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < gap)) return false;
    out.push(p); return true;
  };
  for (let i = 0; out.length < n && i < n * 40; i++) {
    const h = (k) => hash01(i * 12.9 + k * 78.2 + 3.1);
    const u = h(1) ** AU.frontBias, f = (f0 + (f1 - f0) * u) * r;
    // más ancho atrás que contra la tarima, y sin borde recto
    const s = (h(2) + h(3) - 1) * AU.widthK * (0.75 + 0.45 * u) * r;
    if (!put(f, s, ang + Math.PI + (h(4) - 0.5) * 2 * AU.turnRad)) continue;
    // UN GRUPITO: uno o dos amigos al lado, viéndose
    if (h(5) < AU.groupChance) for (let k = 0; k < 1 + (h(6) > 0.5) && out.length < n; k++) {
      const a = h(7 + k) * TAU, d = gap * 1.15, me = out[out.length - 1 - k];
      if (put(f + Math.cos(a) * d, s + Math.sin(a) * d, 0)) {
        const q = out[out.length - 1];
        q.ang = Math.atan2(me.y - q.y, me.x - q.x);
        if (!k) me.ang = q.ang + Math.PI;
      }
    }
  }
  return out;
}

/** `n` lugares bien repartidos en la caja `[x0, y0, x1, y1]`: cada uno cae, de varios sitios libres al azar, en el que queda más lejos de
 *  los demás (`taken`), y ninguno a menos de `gap`. Algunos (`pairs`) traen a alguien al lado, para que no parezca sembrado. */
export function spreadSpots([x0, y0, x1, y1], n, gap, free, { taken = [], pairs = 0, seed = 0, tries = 32 } = {}) {
  const out = [], all = [...taken], h = (i, k) => hash01(i * 12.9 + k * 78.2 + seed * 31.7 + 5.3);
  const away = (x, y) => all.reduce((d, q) => Math.min(d, Math.hypot(q.x - x, q.y - y)), Infinity);
  const put = (x, y) => { const p = { x, y }; out.push(p); all.push(p); };
  for (let i = 0, miss = 0; out.length < n && miss < 20; i++) {
    let best = null, far = gap;
    for (let k = 0; k < tries; k++) {
      const x = x0 + (x1 - x0) * h(i, k * 2 + 1), y = y0 + (y1 - y0) * h(i, k * 2 + 2);
      if (!free(x, y)) continue;
      const d = away(x, y); if (d >= far) { far = d; best = [x, y]; }
    }
    if (!best) { miss++; continue; }
    put(...best);
    if (out.length < n && h(i, 91) < pairs) {
      const a = h(i, 92) * TAU, x = best[0] + Math.cos(a) * gap * 1.05, y = best[1] + Math.sin(a) * gap * 1.05;
      if (free(x, y) && away(x, y) >= gap) put(x, y);
    }
  }
  return out;
}

/** ¿(px, py) está en la pista: el frente de la tarima en (x, y) que mira a `ang`, con radio `r`? */
export function onDanceFloor({ x, y, ang }, r, AU, px, py) {
  const dx = px - x, dy = py - y, f = dx * Math.cos(ang) + dy * Math.sin(ang), s = dy * Math.cos(ang) - dx * Math.sin(ang);
  return f > 0 && f < AU.floor.depthK * r && Math.abs(s) < AU.floor.widthK * r;
}

/** EL RITMO CAMBIA CON LA CANCIÓN, pero nadie deja el paso a medias: pasa al que suena (`rhythm`) cuando termina su frase, la número `phrase`.
 *  `D` guarda con cuál va (`now`), con cuál venía (`was`) y en qué frase cambió (`since`). */
export function followRhythm(D, rhythm, phrase) {
  if (D.now == null) Object.assign(D, { now: rhythm, was: rhythm, since: phrase });
  else if (phrase !== D.phrase && D.now !== rhythm) Object.assign(D, { was: D.now, now: rhythm, since: phrase });
  D.phrase = phrase;
  return D;
}

/** SE ACABÓ LA CANCIÓN: aplaude mirando a la tarima (`look`), cada quien a su paso y sin compás, hasta que arranca la otra. `t`, un reloj en segundos. */
export function applaud(pe, look, t, dt) {
  pe.dance = "clap"; pe.reach = null; pe.ph = (t * (1.6 + pe.k * 0.7) + pe.k * 9) * TAU;
  pe.ang += Math.atan2(Math.sin(look - pe.ang), Math.cos(look - pe.ang)) * Math.min(1, dt * 5);
}

/** Baila: `beat` es el compás de los parlantes en radianes (una vuelta, dos tiempos). `pe.rave` = { x, y, ang, k }; `rhythm`, el de la canción. */
export function advanceRaver(pe, beat, AU, ppm, rhythm) {
  const { x, y, ang, k } = pe.rave, w = beat * 0.11 + k * TAU, sway = AU.swayM * ppm;
  pe.ph = beat + (k - 0.5) * AU.offBeat;
  pe.x = x + Math.sin(w) * sway; pe.y = y + Math.cos(w * 0.73 + k * 9) * sway;
  pe.ang = ang + Math.sin(w * 0.6 + k * 17) * AU.turnRad;
  // el baile cambia cada tantos compases, cada quien por su lado
  if (AU.rhythms) {
    // POR FRASES (`cumbia.js` y `ticos.js` del paquete): una vuelta de `ph` son `counts` tiempos; cada quien entra en su cuarto de la frase, siempre a tiempo
    const turns = pe.ph / Math.PI / AU.counts + Math.floor(k * 4) / 4;
    const C = AU.rhythms[followRhythm(pe.rave.beat ??= {}, rhythm in AU.rhythms ? rhythm : "cumbia", Math.floor(turns)).now], steps = C[pe.skirt ? "skirt" : "loose"];
    pe.dance = steps[Math.floor(hash01(k * 91.3) * steps.length)];
    pe.ph = turns * TAU;
    return;
  }
  const turn = Math.floor(beat / TAU / AU.changeBars + k);
  pe.dance = AU.dances[Math.floor(hash01(turn * 7.7 + k * 91.3) * AU.dances.length)];
}
