// LAS PIEZAS QUE SE REPITEN Y SE MUEVEN (`c2d/rigPiece.js`): las góndolas de la rueda, las cabinas del martillo, las sillas.
// Cada una se arma una vez por nombre y se pone tantas veces como la pidan en el cuadro, con una matriz por copia: antes
// cada juego de la feria rehacía todos sus triángulos en cada cuadro.
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Sphere } from "three";
import { Faces } from "./geometry.js";
import { meshRig } from "./rigMesh.js";

const KEEP = 600;
export function createParts(group, materials) {
  const kinds = new Map(), local = new Matrix4(), world = new Matrix4();
  let frame = 0;
  function build(paint, { gloss = false, pixel = null, vehicle = false } = {}) {
    const faces = new Faces(), lights = new Faces(), decals = new Map();
    const onDecal = (src, pts, uvs) => { if (!decals.has(src)) decals.set(src, { pos: [], uv: [] }); const D = decals.get(src); for (let i = 1; i + 1 < pts.length; i++) for (const k of [0, i, i + 1]) { D.pos.push(...pts[k]); D.uv.push(uvs[k][0], 1 - uvs[k][1]); } };
    const R = meshRig(faces, 0, 0, 0, 1, 0, null, { emissive: lights, onDecal });
    paint(R); R.flush();
    const layers = [[faces, pixel ? materials.pixels(pixel).solid : vehicle ? materials.vehicles : gloss ? materials.gloss : materials.structures, true], [lights, materials.lenses, false]].filter(([f]) => f.n)
      .map(([f, material, shadow]) => ({ geometry: f.mesh(material).geometry, material, shadow, mesh: null }));
    for (const [src, D] of decals) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(D.pos, 3)); geometry.setAttribute("uv", new Float32BufferAttribute(D.uv, 2)); geometry.computeVertexNormals();
      layers.push({ geometry, material: materials.sheet(src), shadow: true, mesh: null });
    }
    return layers;
  }
  function grow(K, room) {
    for (const L of K.layers) {
      const old = L.mesh, mesh = L.mesh = new InstancedMesh(L.geometry, L.material, room);
      mesh.name = `pieza:${K.name}`;
      if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); group.remove(old); old.dispose(); }
      mesh.boundingSphere = K.ball;   // las copias están regadas por el juego: la esfera es la de todas (`end`)
      mesh.castShadow = L.shadow; mesh.receiveShadow = L.shadow;
      group.add(mesh);
    }
    K.room = room;
  }
  // la esfera que encierra todas las copias: con ella la pieza se salta cuando ninguna está a la vista
  function around(K) {
    if (K.reach === undefined) {
      K.reach = 0;
      for (const L of K.layers) { L.geometry.computeBoundingSphere(); const b = L.geometry.boundingSphere; K.reach = Math.max(K.reach, b.center.length() + b.radius); }
    }
    const c = K.ball.center.set(0, 0, 0); let r = 0;
    for (let i = 0; i < K.n; i++) { c.x += K.at[i][0] / K.n; c.y += K.at[i][1] / K.n; c.z += K.at[i][2] / K.n; }
    for (let i = 0; i < K.n; i++) r = Math.max(r, Math.hypot(K.at[i][0] - c.x, K.at[i][1] - c.y, K.at[i][2] - c.z));
    K.ball.radius = r + K.reach;
  }
  return {
    begin() { frame++; for (const K of kinds.values()) K.n = 0; },
    /** Una copia de `name` en el marco `F` del aparejo que está en (X, Y, Z) girado `rot`. */
    add(name, X, Y, Z, rot, { p, f, up, s }, paint, opts) {
      let K = kinds.get(name);
      if (!K) { kinds.set(name, K = { name, layers: build(paint, opts), n: 0, room: 0, at: [], ball: new Sphere() }); grow(K, 2); }
      if (K.n >= K.room) grow(K, K.room * 2);
      K.seen = frame;
      const c = Math.cos(rot), q = Math.sin(rot), x = (v) => v[0] * c - v[1] * q, z = (v) => v[0] * q + v[1] * c;
      local.set(x(f), x(up), x(s), X + x(p), f[2], up[2], s[2], Y + p[2], z(f), z(up), z(s), Z + z(p), 0, 0, 0, 1);
      world.copy(local);
      for (const L of K.layers) L.mesh.setMatrixAt(K.n, world);
      K.at[K.n] ||= [0, 0, 0]; K.at[K.n][0] = X + x(p); K.at[K.n][1] = Y + p[2]; K.at[K.n][2] = Z + z(p);
      K.n++;
    },
    end() {
      for (const [name, K] of kinds) {
        if (K.n) around(K);
        for (const L of K.layers) { L.mesh.count = K.n; L.mesh.visible = K.n > 0; if (K.n) L.mesh.instanceMatrix.needsUpdate = true; }
        if (frame - K.seen > KEEP) { for (const L of K.layers) { group.remove(L.mesh); L.mesh.dispose(); L.geometry.dispose(); } kinds.delete(name); }
      }
    },
  };
}
