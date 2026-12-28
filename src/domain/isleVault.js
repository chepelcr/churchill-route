// El tren pasa por el borde norte del salón de este a oeste. La vía se curva
// al salir. Medimos sobre el riel desde el cruce del eje del disco, en metros.
const centers = new WeakMap();
const underGold = (H, [, v, z]) => z < H.floorM + 12 && v < H.at[1] && v >= H.at[1] - H.rM[1];
const ease = (x) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

export function vaultView(H, T, seatM) {
  if (!centers.has(T)) {
    const i = T.rows.findIndex(({ p }, j) => j && underGold(H, p) && p[0] <= H.at[0] && T.rows[j - 1].p[0] > H.at[0]);
    if (i < 0) return 0;
    const x = T.rows[i - 1].p[0];
    centers.set(T, (i - 1 + (x - H.at[0]) / (x - T.rows[i].p[0])) * T.L / T.N);
  }
  const d = ((seatM % T.L) + T.L) % T.L - centers.get(T);
  return ease((d + H.viewM) / H.turnM) * ease(1 - (d - H.exitM) / H.returnM);
}

// El destello del disco sigue siendo breve aunque se amplíe la panorámica.
export function starFlash(H, p) {
  return p && underGold(H, p) ? ease(1 - Math.abs(p[0] - H.at[0]) / H.flashM) : 0;
}
