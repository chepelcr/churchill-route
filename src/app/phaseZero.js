// Solo la entrada voluntaria de fase 0 conecta el registrador. El juego normal
// no carga el panel, no consulta almacenamiento de la prueba ni abre una red.
export let study = null;
export function setStudy(session) { study = session; }
