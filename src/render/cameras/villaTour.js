// Un mismo reloj guía el encendido y el vuelo. Puntos en metros relativos
// al tanque: tiempo, ojo, centro de interés y apertura vertical.
const flight = [
  [0, 5.47,11.01,2.29, 1.66,9.89,1.65,55],
  [.84, 5.42,10.76,2.09, 1.66,9.89,1.58,53],
  [1.09, 5.54,10.84,2.29, 1.66,9.89,1.65,55],
  [1.52, 3.9,15,7, 1.2,5,6,62],
  [2.1, -2,15,18, 0,0,16.1,64],
  [3.4, -12,4,24, -1,-9,15,65],
  [4.9, -11,-23,29, -19,-66,3,69],
  [6.2, -4,-42,26, -23,-43,3,69],
  [7.5, 8,-44,21, 2,-24,4,68],
  [8.7, 22,-33,16, 9,-16,3,68],
  [9.8, 23,-20,16, 13,-3,4,66],
  [11.2, 16,-6,13, 2,13,4,67],
  [12.6, 5,8,8.4, 0,27,3.9,66],
  [13.55, 0.4,16,4.3, 0,33,3.4,66],
  [14.8, 0,26,3.3, 0.7,46,5.2,63],
  [16.1, -2,33,5.6, 0.7,46,9,60],
  [17.65, -2.7,37,14.6, 0.7,46,17.4,55],
  [18.7, 0,39.4,18.25, 0.7,46,18.84,49],
  [19, 0.45,39.6,18.54, 0.7,46,18.84,48],
];

// Desde el otro sendero, mirar también por encima del hombro derecho.
// El ascenso rodea la campana por fuera antes de reunirse con el vuelo.
const reverseFlight = [
  [0, -1.87,7.79,2.29, 1.94,8.91,1.65,55],
  [.84, -1.82,8.04,2.09, 1.94,8.91,1.58,53],
  [1.09, -1.94,7.96,2.29, 1.94,8.91,1.65,55],
  [1.52, -4,10,7, 1.2,5,6,62],
  ...flight.slice(4),
];

// Hermite con tangentes en segundos. Sin frenazos en los empalmes.
export function glide(keys, time) {
  const i = Math.max(0, keys.findLastIndex(k => k[0] <= time));
  const a = keys[i], b = keys[i+1];
  if (!b) return a.slice(1);
  const prev = keys[i-1] || a, next = keys[i+2] || b;
  const span = b[0]-a[0], t = Math.max(0,(time-a[0])/span), s = 1-t;
  return a.slice(1).map((value,k) => {
    const j=k+1;
    const m = (b[j]-prev[j])/(b[0]-prev[0]), n = (next[j]-a[j])/(next[0]-a[0]);
    return value + (b[j]-value)*t*t*(3-2*t) + span*t*s*(m*s-n*t);
  });
}

export function villaTour(show, time, ppm, ground, reducedMotion = false) {
  const {origin,tree} = show;
  const c = Math.cos(origin.angle), s = Math.sin(origin.angle);
  const base = ground(origin.x,origin.y);
  const point = (u,v,h) => [origin.x+(u*c-v*s)*ppm,origin.y+(u*s+v*c)*ppm,base+h];
  if (reducedMotion || !tree) return { eye:point(90,-6,76), aim:point(0,-6,6), fovDeg:61, up:[0,0,1], free:1 };
  const [x,y,z,u,v,h,fovDeg] = glide(show.side < 0 ? reverseFlight : flight, time);
  const a = Math.max(0,Math.min(1,(time-12.6)/3)), mix = a*a*(3-2*a);
  const aim = point(u,v,h), end = point(0.7,46,0);
  aim[0] += (tree.x-end[0])*mix;
  aim[1] += (tree.y-end[1])*mix;
  aim[2] += (ground(tree.x,tree.y)-base+(tree.heightM-20.3)*0.928)*mix;
  return {eye:point(x,y,z),aim,fovDeg,up:[0,0,1],free:1};
}
