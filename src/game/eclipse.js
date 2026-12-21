import SIM from "../content/simulation.json" with { type: "json" };

const { minLit, chance, delayS, transitionS, totalityS } = SIM.day.eclipse;
const duration = transitionS * 2 + totalityS;

// Evento visual de Recorrer. El tiempo de juego sigue corriendo en la noche
// fija de la villa, aunque la hora del cielo y la fase lunar estén detenidas.
export class LunarEclipse {
  constructor() { this.reset(); }

  reset() {
    this.elapsed = null;
    this.amount = 0;
    this.shadowOffset = -3;
  }

  step(dt, night, lit, random = Math.random) {
    if (night <= 0) return this.reset();
    if (this.elapsed == null) {
      if (night < 0.98 || lit < minLit) return;
      // Un sorteo por noche. Infinity deja la noche resuelta incluso si el
      // jugador se queda en la villa mucho después de que pase la sombra.
      this.elapsed = random() < chance
        ? -(delayS[0] + random() * (delayS[1] - delayS[0])) : Infinity;
    }
    if (this.elapsed === Infinity) return;
    this.elapsed += dt;
    const k = Math.max(0, Math.min(1, this.elapsed / transitionS, (duration - this.elapsed) / transitionS));
    this.amount = k * k * (3 - 2 * k) * night;
    // El centro de la sombra recorre el disco en radios lunares.
    this.shadowOffset = (this.elapsed < duration / 2 ? -3 : 3) * (1 - k);
    if (this.elapsed >= duration) this.elapsed = Infinity;
  }
}
