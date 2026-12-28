// LO QUE UN JUEGO DE LA ISLA LE PIDE AL MUNDO VIVO: registrar una luz, a qué alto está el tablado, dónde anda el ojo, quien camina (`walker`) y todos los que andan por la isla (`walkers`: [u, v, z]).
// Va por aquí, y no con un `import`, para que sus formas (`iriria.js`, `teleferico.js`) se puedan armar en un hilo aparte
// (`three/still.worker.js`) sin arrastrar el mundo entero. Lo conecta `attractions.js`; sin conectar, no hace nada.
export const LIVE = { emitLight() {}, deckZ: () => 0, hexRgb: () => null, islePoint: () => null, walker: () => null, lifts: () => ({}), walkers: () => [] };
