// Vite solo anuncia archivos presentes en la compilación. El nombre original
// se conserva para que también funcione en servidores sensibles a mayúsculas.
export function findVillaRecording(names) {
  return [...names].sort().find(name => {
    const key = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    return /^los peces en el rio\.(mp3|ogg|m4a|wav)$/.test(key.replace(/[ _-]+/g, " "));
  }) ?? null;
}

// Conservamos un único elemento conectado al bus de música. Solo el ciclo
// del juego puede iniciar la reproducción, incluso al cambiar de pista.
export function createVillaRadio(media, extra) {
  const first = media.src;
  let current = first;
  let retryAt = 0;
  media.loop = !extra;

  function switchTrack(failed) {
    if (!current) return;
    if (media.loop) {
      if (failed) current = null;
      return;
    }
    media.loop = failed; // Si falla una pista, repetir la que queda.
    current = current === first ? extra : first;
    media.src = current;
    retryAt = 0;
  }

  media.addEventListener("ended", () => switchTrack(false));
  media.addEventListener("error", () => switchTrack(true));
  return {
    pause() {
      if (!media.paused) media.pause();
      retryAt = 0;
    },
    tick(now) {
      if (!current) return null;
      if (media.paused && now >= retryAt) {
        retryAt = now + 1;
        media.play().catch(() => {});
      }
      // El desfile solo conoce la sincronización de la primera pista.
      return current === first && !media.paused && media.readyState >= 2
        ? media.currentTime : null;
    },
  };
}
