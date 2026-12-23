// LAS PIEZAS QUE SE REPITEN Y SE MUEVEN (`c2d/rigPiece.js`): las góndolas de la rueda, las cabinas del martillo, las sillas.
// Cada una se arma una vez por nombre y se pone tantas veces como la pidan en el cuadro, con una matriz por copia: antes
// cada juego de la feria rehacía todos sus triángulos en cada cuadro.
import { InstancedMesh, Matrix4 } from "three";
import { Faces } from "./geometry.js";
import { meshRig } from "./rigMesh.js";

const KEEP = 600;
export function createParts(group, materials) {
  const kinds = new Map(), local = new Matrix4(), world = new Matrix4();
  let frame = 0;
  function build(paint) {
    const faces = new Faces(), lights = new Faces(), R = meshRig(faces, 0, 0, 0, 1, 0, null, { emissive: lights });
    paint(R); R.flush();
    return [[faces, materials.structures, true], [lights, materials.lenses, false]].filter(([f]) => f.n)
      .map(([f, material, shadow]) => ({ geometry: f.mesh(material).geometry, material, shadow, mesh: null }));
  }
  function grow(K, room) {
    for (const L of K.layers) {
      const old = L.mesh, mesh = L.mesh = new InstancedMesh(L.geometry, L.material, room);
      if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); group.remove(old); old.dispose(); }
      mesh.frustumCulled = false;   // las copias están regadas por el juego; la caja de una sola no dice nada
      mesh.castShadow = L.shadow; mesh.receiveShadow = L.shadow;
      group.add(mesh);
    }
    K.room = room;
  }
  return {
    begin() { frame++; for (const K of kinds.values()) K.n = 0; },
    /** Una copia de `name` en el marco `F` del aparejo que está en (X, Y, Z) girado `rot`. */
    add(name, X, Y, Z, rot, { p, f, up, s }, paint) {
      let K = kinds.get(name);
      if (!K) { kinds.set(name, K = { layers: build(paint), n: 0, room: 0 }); grow(K, 2); }
      if (K.n >= K.room) grow(K, K.room * 2);
      K.seen = frame;
      const c = Math.cos(rot), q = Math.sin(rot), x = (v) => v[0] * c - v[1] * q, z = (v) => v[0] * q + v[1] * c;
      local.set(x(f), x(up), x(s), X + x(p), f[2], up[2], s[2], Y + p[2], z(f), z(up), z(s), Z + z(p), 0, 0, 0, 1);
      world.copy(local);
      for (const L of K.layers) L.mesh.setMatrixAt(K.n, world);
      K.n++;
    },
    end() {
      for (const [name, K] of kinds) {
        for (const L of K.layers) { L.mesh.count = K.n; L.mesh.visible = K.n > 0; if (K.n) L.mesh.instanceMatrix.needsUpdate = true; }
        if (frame - K.seen > KEEP) { for (const L of K.layers) { group.remove(L.mesh); L.mesh.dispose(); L.geometry.dispose(); } kinds.delete(name); }
      }
    },
  };
}
