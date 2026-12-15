import { gateStart, gateEnd, treeStart } from "../../domain/villaLights.js";

// La cámara y los focos comparten los instantes del catálogo. Cada túnel tiene
// su propia toma para no cruzar edificios al pasar de una diagonal a la otra.
export function villaTour(show, time, ppm, ground, reducedMotion = false) {
  const { origin, gates = [], tree } = show;
  const smooth = n => (n = Math.max(0, Math.min(1, n)), n*n*(3-2*n));
  function shot(ref, eye, aim, fovDeg) {
    const {x,y,angle} = ref, c = Math.cos(angle), s = Math.sin(angle), base = ground(x,y);
    const world = ([u,v,z]) => [x + (u*c - v*s)*ppm, y + (u*s + v*c)*ppm, base + z];
    return {eye:world(eye), aim:world(aim), fovDeg, up:[0,0,1], free:1};
  }
  if (reducedMotion || !tree) return shot(origin,[90,-6,76],[0,-6,6],61);
  if (time < gateStart || (!gates.length && time < gateEnd)) {
    const k = smooth(time / gateStart), a = -0.58 + k * 1.46, r = 13 + 8*k;
    return shot(origin,[r*Math.sin(a),r*Math.cos(a),20+6*k],[0,0,origin.heightM*(0.86-0.16*k)],58);
  }
  if (time < gateEnd) {
    const span = (gateEnd-gateStart)/gates.length;
    const i = Math.min(gates.length-1,Math.floor((time-gateStart)/span));
    const gate = gates[i], k = smooth((time-gate.waveStart)/span);
    if (gate.reverse) {
      // Contraplano elevado. Al bajar se ven primero el lazo y luego el sendero.
      return shot(gate,[-4.6+5.8*k,13.2-5*k,8.7-5.1*k],[0,-1.3-k,gate.heightM*0.45],62);
    }
    const sign = i % 2 === 0 ? 1 : -1;
    return shot(gate,[sign*(1.6-1.9*k),-12.5+6*k,4.3-1.5*k],[0,1.6+k,gate.heightM*0.49],65);
  }
  if (time < treeStart) {
    const k = smooth((time-gateEnd)/(treeStart-gateEnd));
    return shot(origin,[0,11+15*k,5+2*k],[0,33+10*k,3+5*k],65);
  }
  const k = smooth((time-treeStart)/3.5), a = -0.58+1.15*k, r = 23-12*k;
  return shot(tree,[r*Math.sin(a),-r*Math.cos(a),7+14*k],[0,0,tree.heightM*(0.4+0.51*k)],55);
}
