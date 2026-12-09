// El velo avanza con la profundidad bajo la cubierta y con el mismo reloj en ambos motores.
const smooth = (level) => level * level * (3 - 2 * level);

export function coverTarget(depthM, rampM) {
  return smooth(Math.max(0, Math.min(1, depthM / rampM)));
}

export function vehicleCoverDepth(p, veh, depthAt) {
  const half = (veh?.w || 20) / 2;
  const dx = Math.cos(p.a || 0) * half, dy = Math.sin(p.a || 0) * half;
  return Math.max(depthAt(p.x + dx, p.y + dy), depthAt(p.x, p.y), depthAt(p.x - dx, p.y - dy));
}

export function createCoverVeil(fadeS, minAlpha) {
  let level = 0, lastTime = null;
  return {
    update(tSeconds, target) {
      const dt = lastTime === null ? 0 : Math.max(0, Math.min(0.1, tSeconds - lastTime));
      lastTime = tSeconds;
      const step = dt / fadeS;
      level = target > level ? Math.min(target, level + step) : Math.max(target, level - step);
      return level;
    },
    level: () => level,
    alpha: () => 1 - smooth(level) * (1 - minAlpha),
  };
}
