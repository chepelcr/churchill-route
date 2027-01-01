// EL CARACOL DE UNA TORRE (`domain/spiralTower.js`): sus peldaños, su pasamanos y las lucecitas de su eje. Lo usan el Faro y el tanque.
const TAU = Math.PI * 2;
export const on = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
export const patch = (R, r0, r1, a, b, z0, z1, ink) => R.poly([on(r0, a, z0), on(r0, b, z0), on(r1, b, z1), on(r1, a, z1)], ink);
export const flat = (R, r0, r1, a, b, z, ink) => R.poly([on(r0, a, z), on(r1, a, z), on(r1, b, z), on(r0, b, z)], ink);

/** `posts`: la escalera va suelta y su pasamanos se para en el peldaño; si no, va anclado a la pared. */
export function treads(R, D, I, { lift = 0.04, rail: ink, posts = false }) {
  const S = D.stairs, steps = Math.round(S.turns * S.stepsPerTurn), da = TAU / S.stepsPerTurn, rise = D.rise, c = S.coreRM;
  for (let i = 0; i < steps; i++) {
    const a = D.angleOf(i * da), b = a + da, z = (i + 0.5) * rise + lift, r = D.innerR(z) + 0.02, m = (a + b) / 2, tread = [on(c, a, z), on(r, a, z), on(r, m, z), on(r, b, z), on(c, b, z)];
    R.poly(tread, i % 2 ? I.step : I.stepAlt); R.poly([on(c, a, z - rise - 0.1), on(r, a, z - rise - 0.1), on(r, a, z), on(c, a, z)], I.riser);
    R.poly([on(c, a, z - rise - 0.1), on(r, a, z - rise - 0.1), on(r, m, z - 0.13), on(r, b, z - 0.1), on(c, b, z - 0.1)], I.soffit);
    const rail = (q, k, h = 0.95) => on(D.innerR(q) - 0.09, k, q + h); R.line([rail(z, a), rail(z + rise, b)], 0.055, ink);
    if (posts) { R.poly([on(r, a, z - rise - 0.1), on(r, b, z - 0.1), on(r, b, z), on(r, a, z)], I.riser); R.line([rail(z, a, 0.5), rail(z + rise, b, 0.5)], 0.035, ink); if (i % 3 === 0) R.line([rail(z, a), rail(z, a, 0)], 0.04, ink); }
    else if (i % 5 === 0) R.line([rail(z, a), on(D.innerR(z + 0.95) + 0.02, a, z + 0.95)], 0.04, ink);
  }
}
/** Las lucecitas del eje: una cada `everySteps` a la altura de la cabeza, con su resplandor alrededor. */
export function stairLamps(R, D, I, frame) {
  const S = D.stairs, steps = S.turns * S.stepsPerTurn, rise = D.FLOOR_M / steps, G = S.light;
  for (let i = Math.floor(G.everySteps / 2); i < steps; i += G.everySteps) {
    const a = D.angleOf(i * TAU / S.stepsPerTurn), z = Math.min(D.FLOOR_M - 0.3, i * rise + G.upM), r = S.coreRM;
    R.obox(on(r + 0.05, a, z), [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [-Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0], [0, 0, 0.17], frame);
    R.glow(on(r + 0.15, a, z), 0.1, I.lens);
    for (const [k, ink] of [[0.42, I.glowWide], [0.24, I.glow]]) for (let j = -3; j < 3; j++) { const p = a + j * 0.22, q = p + 0.22, d = r + 0.012 + (0.42 - k) * 0.03, up = (c) => k * Math.sqrt(Math.max(0, 1 - (c / 0.7) ** 2)); R.glowPoly([on(d, p, z - up(j * 0.22)), on(d, q, z - up((j + 1) * 0.22)), on(d, q, z + up((j + 1) * 0.22)), on(d, p, z + up(j * 0.22))], ink); }
  }
}
