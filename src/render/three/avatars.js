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
  Bone, BufferAttribute, BufferGeometry, Group, MeshLambertMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute,
} from "three";
import { BONES, PARENT } from "../../avatar/voxel.js";
import { modelFor, pumpModels } from "../../avatar/models.js";
import { gaitPose, newGait } from "../../game/gait.js";

const KEEP_FRAMES = 120;
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** La geometría de un modelo tallado: posiciones en CELDAS, colores lineales, un hueso por vértice. */
function buildGeometry(carved) {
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

/** Las alturas de cadera, rodilla y tobillo (celdas) que el paso necesita, del modelo tallado. */
function rigOf(carved) {
  const j = carved.joints, at = (name) => j[BONES.indexOf(name)];
  return { hip: at("thighR")[1], knee: at("shinR")[1], ankle: at("footR")[1], tall: carved.tall };
}

export function createAvatarLayer(parent) {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const group = new Group();
  group.name = "avatares";
  parent.add(group);
  const shapes = new Map();   // el modelo tallado → { geometry, rig, joints, users }
  const people = new Map();   // dueño → { root, mesh, bones, shape, seen }
  const pose = { rot: new Float32Array(BONES.length * 3), root: [0, 0, 0] };
  const stats = { people: 0, shapes: 0, built: 0 };
  let frame = 0;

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
    mesh.frustumCulled = false;
    const root = new Group();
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
    p.shape.users--;
    people.delete(owner);
  }

  return {
    group, stats,
    begin() { frame++; pumpModels(); },
    /**
     * Una persona este cuadro. `o`: { X, Y, Z (metros de three, los pies), facing (rad, del mundo), heightM,
     * gait (estado de `gait.js`), seated, visible }. Devuelve false si su modelo todavía se está tallando.
     */
    draw(owner, profile, o) {
      const carved = modelFor(profile);
      if (!carved) return false;
      const shape = shapeFor(carved), p = personFor(owner, shape);
      p.seen = frame;
      p.root.visible = o.visible !== false;
      const cellM = o.heightM / shape.rig.tall;
      p.root.position.set(o.X, o.Y, o.Z);
      p.root.rotation.set(0, -o.facing, 0);
      p.root.scale.setScalar(cellM);
      gaitPose(o.gait || (p.still ??= newGait()), { ...shape.rig, cellM }, pose, { seated: o.seated });
      for (let i = 0; i < BONES.length; i++) p.bones[i].rotation.set(pose.rot[i * 3], pose.rot[i * 3 + 1], pose.rot[i * 3 + 2]);
      p.bones[0].position.set(p.rest[0].x + pose.root[0], p.rest[0].y + pose.root[1], p.rest[0].z + pose.root[2]);
      return true;
    },
    end() {
      for (const [owner, p] of people) {
        if (p.seen === frame) continue;
        p.root.visible = false;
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
