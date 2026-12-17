import { Group } from "three";
import { Faces } from "./geometry.js";
import { meshRig } from "./rigMesh.js";
import { choices, mounts, seatPose, sleighFloor, orbit, platform } from "../../domain/carousel.js";
import { holidaySeat, gate, pole, sleighSeat } from "../c2d/holidaySeats.js";
import { mirrorPanels } from "../c2d/christmasCarousel.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

function piece(material, paint) {
  const faces = new Faces(), rig = meshRig(faces, 0, 0, 0, 1, 0);
  paint(rig);
  rig.flush();
  const mesh = faces.mesh(material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function createHolidayRide(renderer, material, radius) {
  const group = new Group();
  const models = choices.map(type => piece(material, R => holidaySeat(R, type)));
  const door = piece(material, gate), rod = piece(material, pole), bench = piece(material, sleighSeat);
  const mirrors = piece(material, R => mirrorPanels(R, radius, true));
  mirrors.castShadow = mirrors.receiveShadow = false;
  group.add(mirrors);
  const seats = mounts.map(type => {
    const root = new Group(), model = models[choices.indexOf(type)].clone();
    root.add(model);
    const flap = type === "sleigh" ? door.clone() : null;
    const seat = flap && bench.clone();
    if (flap) {
      flap.position.set(0, sleighFloor, -0.598);
      root.add(flap, seat);
    } else root.add(rod.clone());
    group.add(root);
    return { root, model, flap, seat };
  });
  // El disco gira con las varillas. Una banda interior deja libre la junta con el zócalo.
  const disc = piece(material, R => {
    const r = radius * 0.812;
    R.poly(R.circle([0,0,platform],[1,0,0],[0,1,0],r,64), MATERIALS.seasons.villa.berry);
    for (const { u, v } of mounts.map((_, i) => seatPose(i, 0, radius))) R.dot([u,v,platform],0.088,MATERIALS.seasons.villa.gold);
  });
  group.add(disc);
  return {
    group, reflect: () => 0,
    update(phase, slot, open, wheelchair) {
      disc.rotation.y = -phase;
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
      for (const m of [...models, door, rod, bench, mirrors, disc]) m.geometry.dispose();
    },
  };
}
