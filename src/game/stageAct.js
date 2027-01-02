// QUIÉN TOCA EN LA TARIMA DE LA FERIA — la ORQUESTA DEL PUERTO (`audio.json → voices.dj.act`) o DJ URTECH, uno solo para lo que se ve, lo que suena
// y cómo se baila. Él sale con su enlace (`progression.json → launch.links.urtech.act`), con una transmisión en vivo (`voices.dj.source: "stream"` o
// `Game.setDjStream`), con `?tarima=dj` para probar, o con `Game.setStageAct("dj")`. Puro: sin DOM.
import AUDIO from "../assets/audio.json" with { type: "json" };
import { STAGE_ACT, STAGE_ACT_VALUES } from "../domain/vocabulary.generated.js";

const DJ = AUDIO.voices.dj, asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tarima");
let act = STAGE_ACT_VALUES.includes(asked) ? asked : DJ.source === "stream" ? STAGE_ACT.DJ : DJ.act;
const usual = act;

export const stageAct = () => act;
export const isOrchestra = () => act === STAGE_ACT.ORCHESTRA;
/** Quién sube a la tarima de ahora en adelante; sin decir quién, el de siempre. */
export function setStageAct(who) { act = STAGE_ACT_VALUES.includes(who) ? who : usual; }
