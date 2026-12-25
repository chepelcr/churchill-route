// LA DISTANCIA, SIN EL CUIDADO DE MÁS de `Math.hypot`, que se protege de números enormes que aquí no hay y por eso tarda varias
// veces lo que una raíz. Armar la isla la pide millones de veces.
export const hypot = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
