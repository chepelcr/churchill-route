// El tren cruza el borde norte del salón, de este a oeste. Usar el asiento
// de la persona, no la cabeza del tren, también para el destello del disco.
export function vaultView(H, [u, v, z]) {
  const x = u - H.at[0], y = v - H.at[1];
  if (z > H.floorM + 12 || y >= 0 || y < -H.rM[1]) return 0;
  const k = Math.min(1, Math.max(0, (H.viewM - Math.abs(x)) / H.turnM));
  return k * k * (3 - 2 * k);
}
export function starFlash(H, p) {
  if (!p || vaultView(H, p) < 0.99) return 0;
  const k = Math.max(0, 1 - Math.abs(p[0] - H.at[0]) / H.flashM);
  return k * k * (3 - 2 * k);
}
