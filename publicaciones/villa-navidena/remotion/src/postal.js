const smooth = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t));
export function postal(f) {
  const travel = smooth((f - 246) / 45);
  const slide = smooth((f - 292) / 15);
  const release = smooth((f - 307) / 11);
  const away = smooth((f - 307) / 15);
  const x = 450 + 68 * (1 - travel);
  const y = 469 + 178 * (1 - travel) - 145 * slide;
  return {
    x, y: y - 95 * release, turn: -9 * (1 - travel),
    handX: x + 164 + 420 * away, handY: y + 101 + 295 * away,
    flap: smooth((f - 292) / 5) - smooth((f - 314) / 8),
    pulse: smooth((f - 322) / 5) - smooth((f - 327) / 10),
  };
}
