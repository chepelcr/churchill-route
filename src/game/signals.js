// LOS SEMÁFOROS CAMBIAN (`simulation.json → signals`): cada uno gobierna la esquina que tiene al lado, con dos turnos —la calle que él mira y
// la que la cruza— y el mismo reloj para los que comparten esquina. Lo leen los carros (`stopAt`), la gente (`walkS`) y el dibujo (`lensOf`). Puro.
const near = (a, b) => Math.abs(Math.cos(a - b)) > Math.SQRT1_2;

export function makeSignals(K, list, cornerNear) {
  const posts = new Map(), nodes = [];
  for (const s of list) {
    const c = cornerNear(s.x, s.y); if (!c || c.arms.length < 3) continue;
    let node = nodes.find((n) => n.c === c); if (!node) nodes.push(node = { c, x: c.x, y: c.y, ang: s.ang || 0, lag: nodes.length * 5.3 });
    posts.set(`${s.x},${s.y}`, { node, ang: s.ang || 0 });
  }
  const half = K.greenS + K.amberS + K.clearS;
  let t = 0;
  // en qué va el turno de quien anda con rumbo `ang`: { light, left } — cuánto le queda a esa luz
  function phase(node, ang) {
    const p = (t + node.lag + (near(ang, node.ang) ? 0 : half)) % (2 * half);
    return p < K.greenS ? { light: "green", left: K.greenS - p } : p < K.greenS + K.amberS ? { light: "amber", left: K.greenS + K.amberS - p } : { light: "red", left: 2 * half - p };
  }
  return {
    nodes, advance: (dt) => { t += dt; },
    /** Qué lente va encendido en ese poste: 0 roja, 1 amarilla, 2 verde; o -1 si no gobierna ninguna esquina. */
    lensOf(s) { const p = posts.get(`${s.x},${s.y}`); return p ? { red: 0, amber: 1, green: 2 }[phase(p.node, p.ang).light] : -1; },
    /** Segundos que a la gente le quedan para cruzar un brazo de rumbo `ang` en esa esquina (los carros de ese brazo, en rojo); Infinity sin semáforo. */
    walkS(c, ang) { const node = nodes.find((n) => n.c === c); if (!node) return Infinity; const p = phase(node, ang); return p.light === "red" ? Math.max(0, p.left) : 0; },
    /** A cuántos píxeles de su centro tiene que parar un carro por la luz, o Infinity. */
    stopAt(c, reach) {
      for (const n of nodes) {
        const dx = n.x - c.x, dy = n.y - c.y, d = dx * Math.cos(c.ang) + dy * Math.sin(c.ang), arm = n.c.arms.find((a) => Math.cos(a.ang - c.ang) < -0.9);
        if (!arm || d < 0 || Math.abs(dy * Math.cos(c.ang) - dx * Math.sin(c.ang)) > arm.off) continue;
        const line = d - (n.stop ??= Math.max(...n.c.arms.map((a) => a.off)) * 1.25); if (line < 0 || line > reach) continue;
        const p = phase(n, c.ang); if (p.light === "red" || (p.light === "amber" && line > c.v * p.left)) return line;
      }
      return Infinity;
    },
  };
}
