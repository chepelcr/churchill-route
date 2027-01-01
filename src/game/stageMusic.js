// EL COMPÁS DE LA TARIMA, uno solo para quien toca, las luces, el público y tu personaje: el de la canción que está sonando
// (`audio.js → stageBeat`). Grabando cuadro por cuadro (`state.showS`) manda ese reloj y no el parlante.
import { state } from "./state.js";
import { sfx } from "./audio.js";

const PHRASE = 16;
let was = null, shift = 0;
/** { song, rhythm, beats, at }: la canción, su ritmo, los golpes corridos (no vuelven a cero entre canciones) y los de la canción. */
export function stageBeat() {
  if (state.showS != null) return sfx.stageBeat(state.showS, true);
  const q = sfx.stageBeat(performance.now() / 1000);
  // al empezar a oírse la tarima (o al dejar de oírse) cambia quién lleva la cuenta: se corre en frases enteras, así nadie brinca de paso
  if (was != null && Math.abs(q.beats + shift - was) > PHRASE / 2) shift = Math.round((was - q.beats) / PHRASE) * PHRASE;
  was = q.beats + shift;
  return { ...q, beats: was };
}
