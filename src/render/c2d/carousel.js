// EL CARRUSEL DE LA FERIA: el mismo carrusel tallado de la villa —espejos en el centro, escudos de luz, cornisa de
// focos— en su propio tema (`materials.json → carousels.feria`): sin adornos de Navidad, con su techo de otro color y,
// en vez de venados y trineos, carretas típicas, cada una con su buey adelante (`carretas.js`). Gira todo junto: el plato, los espejos y el techo.
import { mounts, orbit, platform } from "../../domain/carousel.js";
import { carouselMount, doorK, frame, inside, isCart, occupied, seatFrame, steady, turned } from "../../game/feriaMotion.js";
import { carouselKit } from "./christmasCarousel.js";
import { bushings, holidaySeat, pole } from "./holidaySeats.js";
import { rampHinge, rampLean } from "../../domain/carreta.js";
import { rampa } from "./carretas.js";
import { piece } from "./rigPiece.js";

const GLOSS = { gloss: true };   // esmalte brillante
const isMesh = (R) => R.C[2] > 1e5;
export function carousel(R, { rM, t, ph, V, crew, M = steady(V, t, ph), part = null }) {
  const kit = carouselKit(V.theme), I = kit.inks, item = { widthM: rM * 2, heightM: V.heightM };
  // en el lienzo, a plomo, el toldo tapa las monturas: su versión de arriba
  if (!isMesh(R)) { kit.christmasFrame(R, item, true, { spin: M.spin }); return; }
  if (part !== "live") kit.christmasFrame(R, item, false, { part: "base" });
  if (part === "still") return;
  piece(R, `carrusel:${V.theme}:${rM}`, turned(M.spin), (R) => {
    kit.rotor(R, item);
    R.at(platform, () => R.poly(R.circle([0, 0, platform], [1, 0, 0], [0, 1, 0], rM * 0.812, 64), I.berry));
  });
  mounts.forEach((_, i) => {
    const { F, lift } = carouselMount(V, rM, M, i), type = kit.seats[i % kit.seats.length];
    const cart = isCart(V, i), G = { ...F, p: [F.p[0], F.p[1], lift] };
    piece(R, `montura:${type}:${rM}`, G, (R) => R.at(1, () => { holidaySeat(R, type, rM * orbit); if (!cart) pole(R); }), GLOSS);
    if (cart) { const a = rampLean(doorK(M, i)), c = Math.cos(a), s = Math.sin(a); piece(R, `rampa:${type}`, inside(F, frame(rampHinge, [c, 0, -s], [s, 0, c])), (R) => R.at(1, () => rampa(R, type.split(":")[1])), GLOSS); }
    else piece(R, "montura:casquillos", F, (R) => R.at(1, () => bushings(R)));
    if (occupied("carousel", V, i, M) && i !== M.mine) R.at(2, () => crew?.sit(R, `carrusel${i}`, V.person, seatFrame("carousel", V, rM, M, i), { guest: M.seats?.[i] }));
  });
}
