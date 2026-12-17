// Tiempos en segundos. Los objetos y las manos comparten el mismo punto de agarre.
function slide(t,a,b) {
  const k = Math.max(0, Math.min(1, (t-a)/(b-a)));
  return k*k*(3-2*k);
}
export function postcardAt(t) {
  const present = slide(t,.42,1.29), insert = slide(t,1.53,2.23);
  // El buzón tiene la ranura negra entre 1.26 y 1.53 m. Mantener el sobre
  // a esa altura y llevarlo hasta el plano de la ranura evita que parezca
  // deslizarse por debajo de la tapa roja.
  const v = .83 - .174*present - .78*insert;
  const h = 1.18 + .06*present - .03*insert;
  const tilt = .79*(1-present);
  const withdraw = slide(t,2.07,2.86);
  return {v,h,tilt, flap:1.42*(slide(t,1.23,1.56)-slide(t,2.24,2.6)),
    reach:[(1.05-v)*(1-withdraw)+.16*withdraw, h-.16-.23*withdraw, .46],
    received: Math.sin(Math.PI*slide(t,2.46,3.52))};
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
