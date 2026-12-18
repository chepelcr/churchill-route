// Tiempos en segundos. Los objetos y las manos comparten el mismo punto de agarre.
function slide(t,a,b) {
  const k = Math.max(0, Math.min(1, (t-a)/(b-a)));
  return k*k*(3-2*k);
}
// EL BUZÓN, en metros de su marco: la ranura es un hueco poco hondo entre 1.266 y 1.524 m, de la cara (v 0.333,
// con su marco de metal) al fondo negro (v 0.225), forrado de oscuro; debajo está el cuerpo rojo. La tapa cuelga
// de 1.53 y se abre hacia adentro.
export const mailSlot = { face: .333, back: .225, floor: 1.266, top: 1.524 };
export function postcardAt(t) {
  const present = slide(t,.42,1.29), insert = slide(t,1.53,2.23);
  // La mano la empuja hasta dejar el canto en la cara de la ranura; al soltarla sigue de largo, se inclina hacia
  // adentro y cae: se ve entrar por lo negro y hundirse detrás de la tapa, no desaparecer en la cara. El sobre va
  // a 1.38, por el medio de lo negro, lejos del rojo de abajo y del canto de la tapa abierta (1.49).
  // Primero termina de entrar plana; cuando su borde pasa la cara de la ranura (2,42 s), se inclina y cae.
  const fall = Math.max(0, Math.min(1, (t-2.23)/.6)) ** 2, tip = Math.max(0, Math.min(1, (t-2.42)/.41)) ** 2;
  const v = .83 - .174*present - .296*insert - .27*fall;
  const h = 1.32 + .06*present - .34*tip;
  const tilt = .79*(1-present) - 1.15*tip;
  const withdraw = slide(t,2.07,2.86), held = Math.max(v, .36);
  return {v,h,tilt, flap:1.42*(slide(t,1.23,1.56)-slide(t,2.72,3.05)),
    reach:[(1.05-held)*(1-withdraw)+.16*withdraw, h-.16-.23*withdraw+.34*tip, .46],
    received: Math.sin(Math.PI*slide(t,2.46,3.52))};
}
/**
 * Hasta dónde se ve la postal, medido a lo largo de ella desde el canto que da a quien la echa (0) hacia adentro:
 * lo que ya pasó al fondo negro, o bajó del piso de la ranura detrás de la cara roja, está dentro del buzón.
 * 0: no se ve nada. `length`: el largo de la postal.
 */
export function postcardShown({ v, h, tilt }, length = .31) {
  const c = Math.cos(tilt), s = Math.sin(tilt), S = mailSlot;
  const at = (y) => [v - y * c, h + y * s];
  const inside = (y) => { const [V, Z] = at(y); return V < S.back || (V < S.face && Z < S.floor); };
  if (inside(0)) return 0;
  // la parte visible es un tramo desde el canto: se busca dónde empieza lo de adentro
  let lo = 0, hi = length;
  if (!inside(hi)) return length;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (inside(mid)) hi = mid; else lo = mid; }
  return lo;
}
export function handoffAt(t) {
  const offer=slide(t,.27,1.38), take=slide(t,1.47,2.65);
  const v=-.27+.75*offer+.54*take;
  const h=1.78+.24*offer-.71*take+.12*Math.sin(Math.PI*take);
  const reach=slide(t,.54,1.42);
  return {v,h,ignite:slide(t,1.27,1.69),flash:Math.sin(Math.PI*slide(t,1.31,2.31)),
    artisan:[v+.92-take*1.32,h,-.04],
    hand:[.22+(1.35-v-.22)*reach,1.15+(h-1.31)*reach,-.55]};
}

// Punto de agarre compartido con la cuerda, en metros del marco de la campana.
// Al soltar, el extremo conserva la velocidad del tirón y se amortigua.
export const bellImpact = 0.64;
export function bellAt(t, side = 1) {
  const reach = slide(t, .12, .42) * (1 - slide(t, .78, 1.17));
  const tug = slide(t, .43, .69);
  const release = Math.max(0, t - .78);
  const spring = Math.exp(-release * 5) * Math.cos(release * 13);
  const v = side * .32 * tug * spring;
  const h = 1.61 - .47 * tug * (1 - slide(t,.78,1.1));
  const swing = Math.max(0, t - bellImpact);
  return {
    angle: side * .68 * Math.sin(swing * 11) * Math.exp(-swing * 1.87),
    grip: [0, v, h],
    knot: [0, v * 1.15, 1.27 - .41 * tug * (1 - slide(t,.78,1.13))],
    // La articulación es la muñeca, unos 12 cm antes del centro de la mano.
    hand: [.06 + (.74 - side * v) * reach, .95 + (h - .95) * reach, .41],
  };
}
