// EL CARRUSEL DE LA FERIA: el mismo carrusel tallado de la villa —espejos en el centro, escudos de luz, cornisa de
// focos— en su propio tema (`materials.json → carousels.feria`): sin adornos de Navidad, con su techo de otro color y,
// en vez de venados y trineos, caballos y carretas pintadas. Gira todo junto: el plato, los espejos y el techo.
import { mounts, isSleigh, canopyBase, platform, TURN } from "../../domain/carousel.js";
import { carouselMount, occupied, seatFrame, steady, turned } from "../../game/feriaMotion.js";
import { carouselKit } from "./christmasCarousel.js";
import { bushings, holidaySeat, pole } from "./holidaySeats.js";
import { piece } from "./rigPiece.js";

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
    piece(R, `montura:${type}`, { ...F, p: [F.p[0], F.p[1], lift] }, (R) => R.at(1, () => { holidaySeat(R, type); if (!isSleigh(i)) pole(R); }));
    if (!isSleigh(i)) piece(R, "montura:casquillos", F, (R) => R.at(1, () => bushings(R)));
    if (occupied("carousel", V, i, M) && i !== M.mine) R.at(2, () => crew?.sit(R, `carrusel${i}`, V.person, seatFrame("carousel", V, rM, M, i), { guest: M.seats?.[i] }));
  });
}
