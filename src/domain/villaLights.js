// Decoraciones locales del plano Mora y Cañas. No crean pasos ni puntos de cobro.
export const gardens = [
  ["fawns", -13, -38], ["stars", -14, -75], ["flowers", 17, -70],
  ["beacon", 17, -15], ["skiff", -16, 51], ["churchill", 17, 51],
];
export const designs = [
  { name: "syrup", color: "#e8334b", trim: "#ffd875", shape: "box", motif: "heart" },
  { name: "gulf", color: "#16cabc", trim: "#fff1b7", shape: "hex", motif: "wave" },
  { name: "gold", color: "#ffbc32", trim: "#95233d", shape: "round", motif: "star" },
];
export const duration = 12;
export function colorOf(holiday, choice) {
  return holiday?.lanterns?.find(l => l.ready && l.id === holiday.active) || designs[choice] || designs[1];
}

export function addGardens(fixtures, site, toWorld) {
  const wreath = fixtures.find(p => p.kind === "tank-wreath");
  if (!wreath || !fixtures.some(p => p.kind === "carousel")) return;
  const gates = fixtures.filter(p => ["light-tunnel", "holiday-arch"].includes(p.kind));
  // Primero la esquina noroeste, luego la diagonal y los cruces. El último par mira al árbol.
  const v = p => (p.y - site.oy) * Math.cos(site.ang) - (p.x - site.ox) * Math.sin(site.ang);
  gates.sort((a, b) => v(a) - v(b));
  gates.forEach((p, i) => { p.waveStart = 1.1 + 7 * i / gates.length; });
  wreath.waveStart = 0;
  for (const p of fixtures) if (p.kind === "christmas-tree") p.waveStart = 8.35;
  for (const [scene, u, v] of [...gardens, ["bell", 1.8, 9.4]]) {
    const [x, y] = toWorld(u, v);
    fixtures.push({ id: "villa-" + scene, kind: scene === "bell" ? "villa-bell" : "villa-garden",
      scene, season: wreath.season, x, y, angle: site.ang, widthM: 3, heightM: 3.8 });
  }
}

// Retardo por foco. El destello acaba en la copa y la intensidad vuelve a la normalidad.
export function lightBand(t, start, position) {
  if (t < 0 || t >= duration || start == null) return 0;
  const tree = start >= 8;
  const age = t - start - (tree ? 2.15 : 0.68) * position;
  return Math.min(1, Math.max(0, age * 6), Math.max(0, (duration - t) * 2.2));
}
