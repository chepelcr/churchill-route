// EL RITMO (`effects.json → view3d.pace`): cuando la tarjeta no alcanza a sostener los cuadros con la cámara abajo, la escena se pinta con
// menos puntos y se estira a la pantalla —se ve un pelo más suave, y no a tirones—; al rato de ir bien se prueba a subir de nuevo.
// Si lo lento es el cálculo y no la tarjeta, bajar la nitidez no ayuda y no se toca. Puro: `node --test tools/test-pace.mjs`.
const mid = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

export function createPace(T) {
  let step = 0, gaps = [], work = [], calm = 0, wait = T.retryS, tried = -1e9, now = 0;
  return {
    get k() { return T.steps[step]; },
    /** Un cuadro: `gap` lo que tardó en llegar (ms), `cpu` lo que ocupó el cálculo, `target` lo que debería durar. Devuelve la escala. */
    tick(gap, cpu, target) {
      if (!(gap > 0) || gap > T.pauseMs) { gaps = []; work = []; return T.steps[step]; }   // una pausa o una carga, no un cuadro
      gaps.push(gap); work.push(cpu); now += gap / 1000;
      if (gaps.length < T.frames) return T.steps[step];
      const g = mid(gaps), c = mid(work); gaps = []; work = [];
      if (g > target * T.slowK) {
        calm = now;
        if (c < g * T.cpuK && step < T.steps.length - 1) { if (now - tried < T.regretS) wait = Math.min(T.mostS, wait * 2); step++; }
      } else if (step && now - calm > wait) { step--; tried = calm = now; }
      return T.steps[step];
    },
  };
}
