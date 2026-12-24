// src/render/three/avatars.js — LA GENTE DE TSURU EN 3D: UN ESQUELETO POR PERSONA, LA MALLA POR ASPECTO.
//
// El modelo tallado (`avatar/voxel.js`, por `avatar/models.js`) se vuelve una geometría INDEXADA con el hueso
// de cada vértice, compartida por todas las personas que se visten igual. Cada persona es un `SkinnedMesh` con
// su propio esqueleto de 16 huesos: por cuadro sólo cambian sus rotaciones (`game/gait.js → gaitPose`), así
// que una persona más cuesta una llamada de dibujo y su sombra, no volver a armar caras.
//
// Las personas se piden por DUEÑO (el objeto que la entrega cada cuadro: el actor del paseo, un peatón): una
// que no se pidió en este cuadro se esconde, y una que no se pide en un rato se suelta.
import {
  Frustum, Matrix4, Sphere, Vector3, Bone, BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Skeleton, SkinnedMesh, SphereGeometry, Uint16BufferAttribute,
} from "three";
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import ACTORS from "../../assets/actors.json" with { type: "json" };
import { BONES, PARENT, rigOf, statureOf } from "../../avatar/voxel.js";
import { reachArms, legScale } from "../../avatar/skeleton.js";
import { costumePieces, costumeReach, heldPieces, heldReach, robedBody } from "../../avatar/costumes.js";
import { chairMeshes, seatInChair } from "../../avatar/wheelchair.js";
import { modelFor, pumpModels } from "../../avatar/models.js";
import { advanceGait, gaitPose, newGait } from "../../game/gait.js";

const KEEP_FRAMES = 120;
const OFFSCREEN_M = 14;   // cuánto fuera del cuadro sigue contando alguien: lo más larga que sale su sombra
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** La geometría de un modelo tallado: posiciones en CELDAS, colores lineales, un hueso por vértice. */
export function buildGeometry(carved) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(carved.positions, 3));
  g.setAttribute("normal", new BufferAttribute(carved.normals, 3));
  const lin = new Float32Array(carved.colors.length);
  for (let i = 0; i < lin.length; i++) lin[i] = toLinear(carved.colors[i]);
  g.setAttribute("color", new BufferAttribute(lin, 3));
  const n = carved.skin.length, idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { idx[i * 4] = carved.skin[i]; w[i * 4] = 1; }
  g.setAttribute("skinIndex", new Uint16BufferAttribute(idx, 4));
  g.setAttribute("skinWeight", new BufferAttribute(w, 4));
  g.setIndex(new BufferAttribute(carved.indices, 1));
  g.computeBoundingSphere();
  return g;
}


const bf = new Vector3(), bu = new Vector3(), bs = new Vector3(), bm = new Matrix4();   // el marco de quien va en un asiento
export function createAvatarLayer(parent, applyLamps = m => m) {
  const material = applyLamps(new MeshLambertMaterial({ vertexColors: true }));
  const litTrim = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const group = new Group();
  group.name = "avatares";
  parent.add(group);
  const shapes = new Map();   // el modelo tallado → { geometry, rig, joints, users }
  const people = new Map();   // dueño → { root, mesh, bones, shape, seen }
  const pose = { rot: new Float32Array(BONES.length * 3), root: [0, 0, 0] };
  const stats = { people: 0, shapes: 0, built: 0 };
  const paints = new Map();   // las tintas lisas de las sillas y las cañas, una por color
  const paint = (hex) => { let m = paints.get(hex); if (!m) { m = applyLamps(new MeshLambertMaterial({ color: new Color(hex) })); paints.set(hex, m); } return m; };
  let frame = 0, now = 0, looking = false;
  const view = new Frustum(), viewM = new Matrix4(), near = new Sphere(), eyeAt = new Vector3();
  const away = (X, Y, Z, r) => looking && !view.intersectsSphere(near.set(eyeAt.set(X, Y, Z), r));

  function shapeFor(carved) {
    let s = shapes.get(carved);
    if (!s) {
      s = { geometry: buildGeometry(carved), rig: rigOf(carved), joints: carved.joints, users: 0, seen: frame };
      shapes.set(carved, s);
      stats.built++;
    }
    s.seen = frame;
    return s;
  }

  function personFor(owner, shape) {
    let p = people.get(owner);
    if (p && p.shape === shape) return p;
    if (p) drop(owner, p);
    const bones = BONES.map((name) => { const b = new Bone(); b.name = name; return b; });
    BONES.forEach((_, i) => {
      const J = shape.joints[i], P = PARENT[i] >= 0 ? shape.joints[PARENT[i]] : [0, 0, 0];
      bones[i].position.set(J[0] - P[0], J[1] - P[1], J[2] - P[2]);
      if (PARENT[i] >= 0) bones[PARENT[i]].add(bones[i]);
    });
    const mesh = new SkinnedMesh(shape.geometry, material);
    mesh.add(bones[0]);
    mesh.bind(new Skeleton(bones));
    mesh.castShadow = mesh.receiveShadow = true;
    // su esfera no se mide (serían los huesos de cada cuadro): el cuerpo entero con los brazos abiertos cabe en su alto
    mesh.boundingSphere = new Sphere(new Vector3(0, shape.rig.tall / 2, 0), shape.rig.tall * 1.1);
    const root = new Group();
    root.rotation.order = "YXZ"; // primero hacia dónde mira, después cuánto se acuesta (el chofer en la curva)
    root.add(mesh);
    group.add(root);
    shape.users++;
    p = { root, mesh, bones, rest: bones.map((b) => b.position.clone()), shape, seen: frame };
    people.set(owner, p);
    return p;
  }

  function drop(owner, p) {
    group.remove(p.root);
    p.mesh.skeleton.dispose();
    for (const piece of [...(p.dress || []), ...(p.held || [])]) piece.geometry.dispose();
    dropChair(p);
    dropTowel(p);
    p.shape.users--;
    people.delete(owner);
  }

  /** Una malla de `avatar/` (colores sRGB) como geometría de three, con la luz del avatar. */
  function meshOf(M) {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(M.positions), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(M.normals), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(M.colors.map(toLinear)), 3));
    g.setIndex(new BufferAttribute(new Uint32Array(M.indices), 1));
    const mesh = new Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * LA SILLA DE RUEDAS (`avatar/wheelchair.js`, la misma que hornea el 2D), en celdas del avatar colgada de su raíz:
   * el marco quieto y una malla por rueda, que gira sobre su eje lo que la silla avanzó (`travel`, celdas) y va
   * inclinada como la del modelo. Se arma una vez por persona, cuerpo y silla.
   */
  function chairOf(p, chair, carved, travel) {
    if (!chair) { if (p.chair) p.chair.visible = false; return; }
    const key = `${chair.model}|${chair.color}`;
    if (!p.chair || p.chair.userData.key !== key || p.chair.userData.carved !== carved) {
      dropChair(p);
      const C = chairMeshes(carved, chair), g = new Group();
      g.userData = { key, carved, wheels: [], r: C.fit.r };
      g.add(meshOf(C.frame));
      for (const w of C.wheels) {
        const hub = new Group(), spin = meshOf(w.mesh);
        hub.position.set(w.hub[0], w.hub[1], w.hub[2]);
        hub.rotation.x = w.camber;
        hub.add(spin);
        g.add(hub);
        g.userData.wheels.push(spin);
      }
      p.chair = g;
      p.root.add(g);
    }
    p.chair.visible = true;
    const turn = -travel / p.chair.userData.r;
    for (const w of p.chair.userData.wheels) w.rotation.z = turn;
  }
  /**
   * LA TOALLA de quien toma el sol (`towel` = { ink, y: el suelo }): plana en la arena bajo su cuerpo acostado, que
   * va de los pies (la raíz) hacia la cabeza; girada como ella. En 2D la pinta el lienzo.
   */
  function towelOf(p, towel, o, lengthM) {
    if (!towel || !o.lying) { if (p.towel) p.towel.visible = false; return; }
    if (!p.towel || p.towel.userData.ink !== towel.ink) {
      dropTowel(p);
      const m = new Mesh(new BoxGeometry(1, 1, 1), paint(towel.ink));
      m.receiveShadow = true;
      m.userData.ink = towel.ink;
      p.towel = m;
      group.add(m);
    }
    const T = AVATARS.swim.towel, f = o.facing || 0, mid = lengthM / 2;
    p.towel.visible = o.visible !== false;
    p.towel.position.set(o.X - Math.cos(f) * mid, towel.y + T.thickM / 2, o.Z - Math.sin(f) * mid);
    p.towel.rotation.set(0, -f, 0);
    p.towel.scale.set(lengthM * T.lenK, T.thickM, lengthM * T.widthK);
  }
  function dropTowel(p) {
    if (!p.towel) return;
    group.remove(p.towel);
    p.towel.geometry.dispose();
    p.towel = null;
  }
  function dropChair(p) {
    if (!p.chair) return;
    p.root.remove(p.chair);
    p.chair.traverse((m) => m.geometry?.dispose());
    p.chair = null;
  }

  /** LA CAÑA DEL MUELLERO: de la mano hacia el agua (`rod.toward`, del mundo), subiendo. */
  /** EL TRAJE (el pesebre, `avatar/costumes.js`): cada pieza una malla colgada de su hueso; se arma una vez. */
  function dressOf(p, dress, carved) {
    const key = dress?.key || "";
    if (p.dressKey === key) return;
    for (const m of p.dress || []) { m.parent?.remove(m); m.geometry.dispose(); }
    p.dress = []; p.dressKey = key;
    if (!dress) return;
    for (const piece of costumePieces(carved, dress.look, dress.inks)) {
      const g = new BufferGeometry(), M = piece.mesh;
      g.setAttribute("position", new BufferAttribute(new Float32Array(M.positions), 3));
      g.setAttribute("normal", new BufferAttribute(new Float32Array(M.normals), 3));
      g.setAttribute("color", new BufferAttribute(new Float32Array(M.colors.map(toLinear)), 3));
      g.setIndex(new BufferAttribute(new Uint32Array(M.indices), 1));
      const mesh = new Mesh(g, piece.unlit ? litTrim : material);
      mesh.castShadow = mesh.receiveShadow = !piece.unlit;
      p.bones[BONES.indexOf(piece.bone)].add(mesh);
      p.dress.push(mesh);
    }
  }

  /** LO QUE LLEVA EN LA MANO (la tienda de temporada, `costumes.js → heldPieces`): se arma de nuevo si cambia. */
  function heldOf(p, held, carved) {
    const key = held ? JSON.stringify(held) : "";
    if (p.heldKey === key) return;
    for (const m of p.held || []) { m.parent?.remove(m); m.geometry.dispose(); }
    p.held = []; p.heldKey = key;
    for (const piece of heldPieces(carved, held)) {
      const g = new BufferGeometry(), M = piece.mesh;
      g.setAttribute("position", new BufferAttribute(new Float32Array(M.positions), 3));
      g.setAttribute("normal", new BufferAttribute(new Float32Array(M.normals), 3));
      g.setAttribute("color", new BufferAttribute(new Float32Array(M.colors.map(toLinear)), 3));
      g.setIndex(new BufferAttribute(new Uint32Array(M.indices), 1));
      const mesh = new Mesh(g, piece.unlit ? litTrim : material);
      mesh.castShadow = mesh.receiveShadow = !piece.unlit;
      p.bones[BONES.indexOf(piece.bone)].add(mesh);
      p.held.push(mesh);
    }
  }

  /** EL CASCO DEL CHOFER (`avatars.json → helmet3d`): un casquete pegado al hueso de la cabeza, en su tinta. */
  function helmetOf(p, ink) {
    if (!ink) { if (p.helmet) p.helmet.visible = false; return; }
    if (!p.helmet || p.helmet.userData.ink !== ink) {
      const head = p.bones[BONES.indexOf("head")];
      if (p.helmet) { head.remove(p.helmet); p.helmet.geometry.dispose(); }
      const H = AVATARS.helmet3d;
      const m = new Mesh(new SphereGeometry(H.radiusCells, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), paint(ink));
      m.position.y = H.liftCells;
      m.castShadow = true;
      m.userData.ink = ink;
      p.helmet = m;
      head.add(m);
    }
    p.helmet.visible = true;
  }

  function rodOf(p, rod, shape, facing) {
    if (!rod) { if (p.rod) p.rod.visible = false; return; }
    if (!p.rod) {
      const len = AVATARS.chair3d.rodCells;
      const m = new Mesh(new BoxGeometry(len, 0.5, 0.5), paint(rod.ink));
      m.position.x = len / 2;
      const g = new Group();
      g.add(m);
      g.castShadow = true;
      p.rod = g;
      p.root.add(g);
    }
    const hand = shape.joints[BONES.indexOf("handR")];
    p.rod.visible = true;
    p.rod.position.set(hand[0] + 2, hand[1] + 1, hand[2]);
    p.rod.rotation.set(0, -((rod.toward || 0) - facing), 0.45);
  }

  return {
    group, stats, away,
    lookFrom(camera) {
      looking = !!camera;
      if (camera) { camera.updateMatrixWorld(); view.setFromProjectionMatrix(viewM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    },
    begin() { frame++; now = performance.now() / 1000; pumpModels(); },
    /**
     * Una persona este cuadro. `o`: { X, Y, Z (metros de three, los pies), facing (rad, del mundo), heightM,
     * gait (estado de `gait.js`), seated, visible }. Devuelve false si su modelo todavía se está tallando.
     */
    draw(owner, profile, o) {
      const carved = modelFor(profile);
      if (!carved) return false;
      const shape = shapeFor(o.dress ? robedBody(carved, o.dress.look) : carved), p = personFor(owner, shape);
      p.seen = frame;
      p.root.visible = o.visible !== false;
      // sólo la silla, vacía (espera a su dueña junto al vehículo): la persona no se dibuja
      p.mesh.visible = !o.chairOnly;
      // `heightM` es la coronilla de una persona de estatura media (`voxel.js → crownRows`): la estatura y la
      // complexión de Tsuru, el pelo y el sombrero quedan como los dibujó, sin que nadie se reescale a su tope
      let cellM = o.heightM / shape.rig.crown * statureOf(profile);
      // Del asiento al extremo del pelo o sombrero. Conservamos la estatura siempre
      // que quepa, antes de resolver las manos y los pies con la escala definitiva.
      if (o.seated && o.headroomM != null) {
        const { tall, hip, seatDrop } = shape.rig;
        cellM = Math.min(cellM, o.headroomM * 0.97 / (tall - hip + seatDrop));
      }
      // SU PROPIO PASO, si quien la pide no trae uno (los peatones): avanza con lo que se movió desde el cuadro
      // anterior, así la fase sigue a la distancia de verdad y un salto de lugar (un respawn) no cuenta
      // (lo que se movió se cuenta siempre: con eso ruedan las ruedas de la silla)
      const moved0 = p.lx === undefined ? 0 : Math.hypot(o.X - p.lx, o.Z - p.lz), moved = moved0 < 3 ? moved0 : 0;
      const dt = p.lt === undefined ? 0 : Math.min(0.1, now - p.lt);
      p.lx = o.X; p.lz = o.Z; p.lt = now;
      // (`rollM`: lo que rodó sin moverse de lugar, la vista previa del editor)
      p.dist = (p.dist || 0) + moved + (o.rollM || 0);
      let gait = o.gait;
      if (!gait) {
        gait = p.gait ??= newGait();
        advanceGait(gait, moved, dt, shape.rig.hip * cellM); // su zancada, de SU cadera: una persona alta da pasos más largos
      }
      // FUERA DE CÁMARA (con su sombra y todo): ya dio su paso, y no hay para qué posarla
      p.away = away(o.X, o.Y + 1, o.Z, OFFSCREEN_M);
      if (p.away) { p.root.visible = false; if (p.towel) p.towel.visible = false; return true; }
      const jump = o.jump ? Math.abs(Math.sin((o.ph || 0) * ACTORS.person3d.jumpRate)) * o.jump : 0;
      p.root.position.set(o.X, o.Y + jump, o.Z);
      // acostada: un cuarto de vuelta alrededor de su derecha, desde los pies — boca arriba (en su toalla) la cara
      // al cielo; boca abajo (`"down"`, quien nada) la cara al agua y la cabeza hacia adelante
      p.root.rotation.set(o.roll || 0, -o.facing, o.lying === "down" ? -Math.PI / 2 : o.lying ? Math.PI / 2 : 0);
      // EN UN ASIENTO QUE SE VOLTEA (`basis`, hacia dónde mira y su arriba, en el mundo): el martillo, el barco, las sillas
      if (o.basis) {
        const { f, up } = o.basis;
        bf.set(f[0], f[2], f[1]); bu.set(up[0], up[2], up[1]); p.root.quaternion.setFromRotationMatrix(bm.makeBasis(bf, bu, bs.crossVectors(bf, bu)));
      }
      p.root.scale.setScalar(cellM);
      // los pies a su apoyo (`feet`, metros desde la raíz: adelante, arriba), en celdas
      // SENTADA SOBRE EL ASIENTO (`seatY`, metros de three): la raíz baja hasta que lo que queda bajo la cadera —el
      // muslo y la pelvis, `voxel.js → seatDropOf`— toca el asiento. Con la altura que daba el sprite plano la pelvis
      // de vóxeles quedaba metida en el asiento de la moto. Lo que venía medido desde los pies (manos, pies) se corre
      // lo mismo
      const rig = { ...shape.rig, cellM }, sitting = o.seated && !o.chair && o.seatY != null;
      let lift = 0;
      if (sitting) {
        gaitPose(gait, rig, pose, { seated: true });
        lift = (o.seatY - (shape.rig.hip + pose.root[1] - (shape.rig.seatDrop || 0)) * cellM - o.Y) / cellM;
        p.root.position.y += lift * cellM;
      }
      const toCells = (f) => f && f.map((v, i) => (v == null ? null : v / cellM - (i === 1 ? lift : 0)));
      const feet = o.feet ? { R: toCells(o.feet.R), L: toCells(o.feet.L), hub: toCells(o.feet.hub) } : null;
      gaitPose(gait, rig, pose, { rider: o.rider, seated: o.seated || !!o.chair, arms: o.arms, ph: o.ph, feet, reach: o.reach });
      // LAS MANOS A UN PUNTO (el manubrio, el timón): `reach` en metros de su marco (adelante, arriba, a su derecha)
      pose.scale = null;
      let knees = 0, thighBack = 0;
      // SENTADA CON LAS PIERNAS ESTIRADAS (`gait.js → seatedLegs`): el muslo y la canilla a lo largo de su hueso. El
      // estirón del muslo le engordaría la canilla (que va a 90° de él) y el de la canilla, el pie: se devuelven
      if (pose.legs) {
        // (con la rodilla a 90°, el largo del muslo cae en el espesor de la canilla)
        const { thigh: kT, knee: back = 0, shift = 0 } = pose.legs;
        thighBack = shift;
        pose.scale = legScale(pose);
        knees = back / kT; // la rodilla, `back` celdas más cerca de la cadera (en el marco del muslo, que va estirado)
      }
      // EN SU SILLA DE RUEDAS (`avatar/wheelchair.js`): sentada en ella y, sin otro papel para los brazos, con las
      // manos en el aro de empuje, que van con la rueda lo que la silla avanzó
      const travel = (p.dist || 0) / cellM;
      if (o.chair) seatInChair(carved, o.chair, pose, travel, !o.arms);
      if (o.dress) reachArms(pose, shape.joints, costumeReach(carved, o.dress.look));
      else if (o.reach) reachArms(pose, shape.joints, { R: toCells(o.reach.R), L: toCells(o.reach.L) });
      else if (o.held) reachArms(pose, shape.joints, heldReach(carved, o.held, o.bite));
      dressOf(p, o.dress, carved);
      heldOf(p, o.held, carved);
      // la comida va con la mano que se la lleva a la boca
      if (o.held?.food) { const h = heldReach(carved, o.held, o.bite); for (const m of p.held) m.position.set(...h.R.map((v, i) => v - h.from[i])); }
      const S = pose.scale;
      for (let i = 0; i < BONES.length; i++) {
        p.bones[i].rotation.set(pose.rot[i * 3], pose.rot[i * 3 + 1], pose.rot[i * 3 + 2]);
        p.bones[i].scale.set(S ? S[i * 3] : 1, S ? S[i * 3 + 1] : 1, S ? S[i * 3 + 2] : 1);
      }
      p.bones[0].position.set(p.rest[0].x + pose.root[0], p.rest[0].y + pose.root[1], p.rest[0].z + pose.root[2]);
      for (const s of ["R", "L"]) {
        const i = BONES.indexOf("shin" + s), t = BONES.indexOf("thigh" + s);
        p.bones[i].position.set(p.rest[i].x, p.rest[i].y + knees, p.rest[i].z);
        // el muslo arranca detrás de la pelvis (`gait.js → seatedLegs`)
        p.bones[t].position.set(p.rest[t].x - thighBack, p.rest[t].y, p.rest[t].z);
      }
      chairOf(p, o.chair, carved, travel);
      towelOf(p, o.towel, o, cellM * shape.rig.crown);
      rodOf(p, o.rod, shape, o.facing);
      helmetOf(p, o.helmet);
      return true;
    },
    /** Muestra o esconde a alguien dibujado ESTE cuadro (el chofer, en primera persona); a quien no se dibujó no
     *  lo vuelve a mostrar: el chofer de cuando ibas manejando se quedaba sentado en el vehículo estacionado. */
    visible(owner, on) { const p = people.get(owner); if (p) p.root.visible = !!on && p.seen === frame && !p.away; },
    end() {
      for (const [owner, p] of people) {
        if (p.seen === frame) continue;
        p.root.visible = false;
        if (p.towel) p.towel.visible = false; // la toalla va aparte de la raíz (no se acuesta con ella)
        if (frame - p.seen > KEEP_FRAMES) drop(owner, p);
      }
      for (const [carved, s] of shapes) {
        if (s.users > 0 || frame - s.seen < KEEP_FRAMES) continue;
        s.geometry.dispose();
        shapes.delete(carved);
      }
      stats.people = people.size;
      stats.shapes = shapes.size;
    },
  };
}
