import { Group, Matrix4, Mesh, PerspectiveCamera, Vector3 } from "three";
import { createRideMirrors, reflectionPanels, setReflectionCamera } from "../src/render/three/rideMirrors.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { TURN, mounts, isSleigh, rideHeight, seatPose, rideAngle, transferPose, rideDuration, boarding, spinning, exitAngle, berth, canopyBase, mirrorCount, mirrorLayout, orbit, platform, rimRadius } from "../src/domain/carousel.js";
import FERIA from "../src/render/c2d/feriaAssets.json" with { type: "json" };
import { carousel } from "../src/render/c2d/carousel.js";
import { christmasFrame, mirrorPanels } from "../src/render/c2d/christmasCarousel.js";
import { holidaySeat, gate, pole, bushings, sleighSeat } from "../src/render/c2d/holidaySeats.js";
import MATERIALS from "../src/assets/materials.json" with { type: "json" };
import { rampHinge, rampLean, rampRun } from "../src/domain/carreta.js";
import { meshRig } from "../src/render/three/rigMesh.js";

test("Las ocho plazas conservan su radio y los dos trineos van al ras", () => {
  const highs = mounts.map(() => 0);
  for (let f = 0; f < 360; f++) {
    const phase = f * TURN / 360;
    for (let i = 0; i < mounts.length; i++) {
      const { u, v, lift } = seatPose(i, phase, 5.2);
      assert.ok(Math.abs(Math.hypot(u, v) - 3.432) < 1e-6);
      assert.ok(lift >= 0 && lift <= 0.34);
      highs[i] = Math.max(highs[i], lift);
    }
  }
  assert.deepEqual(highs, [0.34, 0.34, 0.34, 0, 0.34, 0.34, 0.34, 0]);
});

test("Ambas variantes generan geometría válida para Three", () => {
  for (const holiday of [true, false]) {
    let count = 0, tallest = 0;
    const rig = meshRig({ triangle(a, b, c, color) {
      assert.ok(color);
      assert.ok([...a, ...b, ...c].every(Number.isFinite));
      tallest = Math.max(tallest, a[1], b[1], c[1]);
      count++;
    } }, 0, 0, 0, 1, 0);
    if (holiday) {
      // el armado entero: la base y lo que gira (el centro con sus espejos y el techo)
      christmasFrame(rig, { widthM: 10.4, heightM: rideHeight(10.4) });
      for (const type of mounts) {
        holidaySeat(rig, type);
        if (type === "sleigh") { gate(rig); sleighSeat(rig); }
        else { pole(rig); bushings(rig); }
      }
    } else carousel(rig, { rM: 6.72, t: 1.36, ph: 0, V: FERIA.carrusel.view3d });
    rig.flush();
    if (holiday) {
      assert.ok(Math.abs(tallest - 11.81) < 0.02);
      assert.ok(count > 10000 && count < 70000);
    } else {
      assert.ok(tallest > 8 && tallest < 16, `alto ${tallest}`);
      assert.ok(count > 5000 && count < 120000, `caras ${count}`);
    }
  }
});

test("El carrusel de la feria: cuatro carretas típicas, cada una con su buey adelante, y nada de Navidad", () => {
  const { villa, feria, rides } = MATERIALS.carousels;
  assert.equal(feria.seats.length, mounts.length);
  feria.seats.forEach((s, i) => { const [kind, name] = s.split(":"); assert.equal(kind, i % 2 ? "buey" : "carreta"); assert.ok(i % 2 ? rides.ox.coats[name] && rides.ox.blanket[name] : rides.cart.paints[name], s); });
  assert.equal(new Set(feria.seats).size, mounts.length, "no se repite ninguna");
  assert.ok(villa.seats.includes("sleigh"));
});

test("La carreta cabe en el plato, su rampa llega al piso y no toca al buey", () => {
  const C = MATERIALS.carousels.rides.cart, r = 6.72, o = r * orbit, W = C.wheel;
  assert.ok(Math.hypot(o + W.yM + W.thickM / 2 + 0.17, Math.abs(W.xM) + 0.05) < rimRadius(r), "la bocina se sale");
  assert.ok(Math.hypot(o + W.yM + W.thickM / 2, Math.abs(W.xM) + W.rM) < rimRadius(r), "la rueda se sale");
  assert.ok(Math.hypot(o + C.widthM / 2 + C.flareM, C.lengthM / 2 + 0.1) < rimRadius(r), "la baranda se sale");
  const a = rampLean(1); assert.ok(Math.abs(rampHinge[2] + Math.cos(a) * C.ramp.lenM - platform) < 1e-6, "el pie no apoya");
  const turn = TURN / mounts.length, rump = [o * Math.sin(turn) - 1.08 * Math.cos(turn), o * (1 - Math.cos(turn)) - 1.08 * Math.sin(turn)];
  assert.ok(Math.hypot(rump[0] - rampHinge[0] - rampRun, rump[1] - rampHinge[1]) > 0.6, "la rampa pega en el buey");
});

test("El plato espera al jinete, da dos vueltas y la montura se detiene frente a la salida", () => {
  for (let i = 0; i < mounts.length; i++) {
    const angle = t => rideAngle(i, 1.2, t, 5.2);
    assert.equal(angle(1.5), berth(i));
    assert.equal(angle(boarding), berth(i));
    assert.ok(Math.abs(angle(boarding + spinning) - berth(i) - 2 * TURN) < 1e-9);
    const end = seatPose(i, angle(rideDuration), 5.2);
    assert.ok(Math.abs(Math.atan2(end.v, end.u) - exitAngle(5.2)) < 1e-8);
    assert.equal(angle(rideDuration - boarding), angle(rideDuration));
    const sleigh = isSleigh(i);
    for (let k = 0; k <= 340; k++) {
      const pose = transferPose(k / 100, sleigh);
      const reverse = transferPose(rideDuration - k / 100, sleigh);
      for (const field in pose) assert.ok(Math.abs(pose[field] - reverse[field]) < 1e-9);
      if (sleigh) assert.equal(pose.swing, 0);
    }
    assert.equal(transferPose(boarding, sleigh).seated, 1);
    assert.equal(transferPose(rideDuration, sleigh).seated, 0);
  }
});

test("El techo y los adornos caben en la isla, incluso con la plataforma de 10,4 metros", () => {
  let farthest = 0;
  const rig = meshRig({ triangle(...points) {
    for (const [x,y,z] of points.slice(0,3)) {
      assert.ok(Number.isFinite(x+y+z));
      farthest = Math.max(farthest, Math.hypot(x,z));
    }
  } }, 0, 0, 0, 1, 0);
  christmasFrame(rig, { widthM: 10.4, heightM: rideHeight(10.4) });
  for (const [i, type] of mounts.entries()) {
    const pose = seatPose(i, 1.2, 5.2);
    const seat = meshRig({ triangle(a,b,c) {
      for (const [x,y,z] of [a,b,c]) {
        assert.ok(Number.isFinite(x+y+z));
        assert.ok(Math.hypot(x,z) < 4.4);
      }
    } }, pose.u, pose.v, pose.angle, 1, pose.lift);
    holidaySeat(seat, type);
    seat.flush();
  }
  rig.flush();
  assert.ok(farthest >= 5.2 && farthest < 5.41);
});


test("Los doce espejos son cuadros de vidrio, sin reflejo, y sobre cada uno va su escudo de luz", () => {
  const V = MATERIALS.seasons.villa;
  const glass = new Set([V.mirror, V.mirrorShade, V.mirrorLight, V.silver]);
  const { center, halfWidth, low, spring, high } = mirrorLayout(5.2);
  const cells = [];
  mirrorPanels({ poly: (pts, ink) => cells.push({ pts, ink }), line() {}, glow() {}, glowLine() {}, dot() {} }, 5.2);
  // el mosaico es lo que va en el plano del espejo, 3 cm delante del marco
  const panes = new Set();
  let crown = 0, count = 0;
  for (const { pts, ink } of cells) {
    const [cx, cy] = pts.reduce(([a, b], [x, y]) => [a + x / pts.length, b + y / pts.length], [0, 0]);
    const k = Math.round(Math.atan2(cy, cx) / (TURN / mirrorCount)), a = k * TURN / mirrorCount;
    if (!pts.every(([x, y, z]) => Math.abs(x * Math.cos(a) + y * Math.sin(a) - center - 0.03) < 1e-9 && z <= high + 1e-9)) continue;
    assert.equal(pts.length, 4);
    assert.ok(glass.has(ink), `tinta de espejo ${ink}`);
    panes.add((k + mirrorCount) % mirrorCount);
    count++;
    for (const [x, y, z] of pts) {
      const side = -x * Math.sin(a) + y * Math.cos(a);
      assert.ok(Math.abs(side) <= halfWidth + 1e-9);
      assert.ok(z >= low - 1e-9);
      assert.ok(z <= spring + Math.sqrt(Math.max(0, halfWidth ** 2 - side ** 2)) + 1e-9, "el cuadro no se sale del arco");
      crown = Math.max(crown, z);
    }
  }
  assert.equal(panes.size, mirrorCount);
  assert.ok(count > mirrorCount * 60, `un mosaico de cuadros, no un vidrio (${count})`);
  assert.ok(crown > high - 0.06 && crown <= high + 1e-9, `el espejo sube hasta la franja de las luces (${crown})`);
  // la franja de arriba es de los escudos: vidrio que alumbra, uno por ventana, entre el espejo y el alero
  const lights = [];
  const rig = meshRig({ triangle() {} }, 0, 0, 0, 1, 0, null, { emissive: { triangle(a, b, c) { lights.push([a, b, c]); } } });
  mirrorPanels(rig, 5.2);
  rig.flush();
  const lit = new Set();
  for (const tri of lights) {
    const [x, y, z] = tri.reduce(([a, b, c], [u, v, w]) => [a + u / 3, b + v / 3, c + w / 3], [0, 0, 0]);
    // el aparejo de Three pone la altura en la y y el norte del lienzo en -z
    if (y > high && y < canopyBase) lit.add((Math.round(Math.atan2(-z, x) / (TURN / mirrorCount)) + mirrorCount) % mirrorCount);
  }
  assert.equal(lit.size, mirrorCount);
});

test("Cada cristal proyecta sus cuatro esquinas y refleja el ojo en el parque girado", () => {
  const camera = new PerspectiveCamera();
  const world = new Matrix4().makeRotationY(-0.37).setPosition(9123, 2.7, 5940);
  const panels = reflectionPanels(5.2);
  assert.equal(panels.length,12);
  for (const panel of panels) {
    const { center, normal, tangent, halfWidth, low, high } = panel;
    const eye = center.clone().addScaledVector(normal, 5.2).addScaledVector(tangent, 1.4);
    eye.y = 3.2;
    assert.ok(setReflectionCamera(camera, panel, eye, world));
    const reflected = eye.clone().addScaledVector(normal,-10.4).applyMatrix4(world);
    assert.ok(camera.position.distanceTo(reflected) < 1e-8);
    for (const side of [-1,1]) for (const top of [-1,1]) {
      const point = center.clone().addScaledVector(tangent,side*halfWidth);
      point.y = top > 0 ? high : low;
      const clip = point.applyMatrix4(world).project(camera);
      assert.ok(clip.distanceTo(new Vector3(side,top,-1)) < 1e-7);
    }
    assert.equal(setReflectionCamera(camera, panel, new Vector3(), world), false);
  }
});

test("Los espejos reparten el trabajo y restauran el destino y las sombras incluso ante un error", () => {
  const uniforms = { park: {}, live: {} };
  const group = new Group(), glass = new Mesh();
  glass.material.uniforms = uniforms;
  group.add(glass);
  const viewer = new PerspectiveCamera(60, 1, 0.1, 500);
  const old = {};
  let target = old;
  const calls = new Set();
  const renderer = {
    shadowMap: { autoUpdate:true, needsUpdate:true },
    getRenderTarget: () => target,
    setRenderTarget: value => { target = value; },
    render() {
      assert.equal(glass.visible,false);
      assert.equal(this.shadowMap.autoUpdate,false);
      assert.equal(this.shadowMap.needsUpdate,false);
      assert.ok(target.scissorTest);
      assert.ok(target.scissor.equals(target.viewport));
      calls.add(target.viewport.toArray().join());
    },
  };
  const live = createRideMirrors(renderer,glass,5.2);
  viewer.position.set(0,2.4,28);
  assert.equal(live.reflect(group,viewer),0);
  viewer.position.z = 7;
  viewer.lookAt(0,2.4,20);
  assert.equal(live.reflect(group,viewer),0);
  viewer.lookAt(0,2.4,0);
  for (let i=0; i<12; i++) assert.equal(live.reflect(group,viewer),1);
  const distinct = calls.size;
  assert.ok(distinct >= 3 && distinct <= 6);
  calls.clear();
  assert.equal(live.reflect(group,viewer,true),distinct);
  assert.equal(calls.size,distinct);
  assert.equal(uniforms.live.value.filter(Boolean).length, distinct);
  renderer.render = () => { throw Error("interrupción"); };
  assert.throws(() => live.reflect(group,viewer), /interrupción/);
  assert.equal(target,old);
  assert.equal(glass.visible,true);
  assert.deepEqual(renderer.shadowMap, { autoUpdate:true, needsUpdate:true });
  live.dispose();
  glass.material.dispose();
  glass.geometry.dispose();
});

test("Quien monta un venado lleva las piernas por fuera, también la persona más grande", async () => {
  const { legsInside } = await import("./lib/mountFit.mjs"), { biggest, riderLook } = await import("./lib/seatedBody.mjs");
  for (const who of [biggest(), ...[0, 1, 2, 3, 4, 5].map((i) => riderLook(i, { height: i % 3 }))]) for (const coat of ["snow", "deer", "chestnut"]) {
    for (const [part, o] of Object.entries(legsInside(who, coat).out)) assert.ok(o.deep < 0.04, `${coat}: ${part} se mete ${o.deep.toFixed(2)} m`);
  }
});
