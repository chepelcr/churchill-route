import { Group } from "three";
import { Faces } from "./geometry.js";
import { meshRig } from "./rigMesh.js";
import { mounts, isSleigh, sleighK, seatPose, sleighFloor, platform } from "../../domain/carousel.js";
import { holidaySeat, gate, pole, bushings, sleighSeat } from "../c2d/holidaySeats.js";
import { carouselKit } from "../c2d/christmasCarousel.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

// las mallas de cada pieza, por aparte: en `userData`, `clone()` las copiaba pasándolas por JSON (80 ms en el cuadro en que aparece el carrusel)
const meshesOf = new WeakMap();
// una pieza armada una vez: lo que tiene cuerpo y, aparte, lo que alumbra (focos y vidrios de luz)
function piece(materials, paint) {
  const faces = new Faces(), lights = new Faces(), rig = meshRig(faces, 0, 0, 0, 1, 0, null, { emissive: lights });
  paint(rig);
  rig.flush();
  const group = new Group(), meshes = [];
  for (const [f, material, shadow] of [[faces, materials.structures, true], [lights, materials.lenses, false]]) {
    if (!f.n) continue;
    const mesh = f.mesh(material);
    mesh.castShadow = mesh.receiveShadow = shadow;
    group.add(mesh);
    meshes.push(mesh);
  }
  meshesOf.set(group, meshes);
  return group;
}
const disposeOf = (group) => { for (const m of meshesOf.get(group) || []) m.geometry.dispose(); };

/**
 * EL CARRUSEL QUE GIRA (`item`: el del catálogo). Como uno de verdad, gira todo junto: el plato, el centro con sus
 * espejos y el techo (`rotor`), y las monturas, cada una con su barra subiendo y bajando con ella; la base es del
 * armado fijo (`c2d/villa.js → pavilion`).
 */
export function createHolidayRide(renderer, materials, item) {
  const radius = item.widthM / 2, { rotor, seats: types } = carouselKit(item.theme || "villa");   // qué monturas trae: `materials.json → carousels.villa.seats`
  const group = new Group();
  const models = types.map(type => piece(materials, R => holidaySeat(R, type)));
  const door = piece(materials, gate), rod = piece(materials, pole), bench = piece(materials, sleighSeat), bush = piece(materials, bushings);
  const crown = piece(materials, R => rotor(R, item));
  group.add(crown);
  const seats = mounts.map((_, i) => {
    const type = types[i % types.length], root = new Group(), model = models[i % types.length].clone();
    root.add(model);
    const flap = type === "sleigh" ? door.clone() : null;
    const seat = flap && bench.clone();
    if (flap) {
      flap.position.set(0, sleighFloor, -0.598 * sleighK);
      root.add(flap, seat);
    } else if (!isSleigh(i)) {
      // la barra va con el venado (sube y baja con él); los casquillos, con el plato
      model.add(rod.clone());
      root.add(bush.clone());
    }
    group.add(root);
    return { root, model, flap, seat };
  });
  // El disco gira con las varillas. Una banda interior deja libre la junta con el zócalo.
  const disc = piece(materials, R => {
    const r = radius * 0.812;
    R.poly(R.circle([0,0,platform],[1,0,0],[0,1,0],r,64), MATERIALS.seasons.villa.berry);
    for (const { u, v } of mounts.map((_, i) => seatPose(i, 0, radius))) R.dot([u,v,platform],0.088,MATERIALS.seasons.villa.gold);
  });
  group.add(disc);
  return {
    group, reflect: () => 0,
    update(phase, slot, open, wheelchair) {
      disc.rotation.y = crown.rotation.y = -phase;
      seats.forEach(({ root, model, flap, seat }, i) => {
        const { u, v, angle, lift } = seatPose(i, phase, radius);
        root.position.set(u, 0, v);
        root.rotation.y = -angle;
        model.position.y = lift;
        if (seat) seat.visible = i !== slot || !wheelchair;
        if (flap) flap.rotation.x = i === slot ? -1.84 * open : 0;
      });
    },
    dispose() {
      for (const g of [...models, door, rod, bench, bush, crown, disc]) disposeOf(g);
    },
  };
}
