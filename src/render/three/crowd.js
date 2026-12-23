// src/render/three/crowd.js — LA GRADERÍA LLENA EN 3D: las personas de Tsuru, con cuerpo, y de lámina las del fondo.
//
// Las más cercanas a la cámara (`effects.json → quality.<nivel>.standBodies`) son cuerpos de vóxeles animados
// (`crowdBodies.js`). Las que pasan de ahí —y las que todavía no tienen su modelo— son UN cuadro con su mismo modelo
// horneado (`avatar/bake2d.js`), del lado y con la inclinación con que la cámara lo ve. Todas las láminas van en una sola
// malla con un atlas, alumbradas como lo demás. Hornear tiene presupuesto por cuadro: mientras el cuadro que toca se
// hornea, se usa otro de la misma persona, así nadie desaparece al cambiar la vista.
import {
  BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Frustum, Matrix4, LinearMipmapLinearFilter, Mesh,
  MeshLambertMaterial, Sphere, SRGBColorSpace, Vector3,
} from "three";
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import { createCrowdBodies } from "./crowdBodies.js";
import { tuning } from "../../game/tuning.js";
import { bakeCrowdFrame } from "../c2d/avatar2d.js";
import { crownRows, statureOf } from "../../avatar/index.js";

const C = AVATARS.crowd3d, TAU = Math.PI * 2, DIRS = AVATARS.sprite2d.dirs;
const ELEVS = [C.lowElevDeg, AVATARS.sprite2d.elevDeg].map((d) => d * Math.PI / 180);
const [CW, CH] = C.cell, [AW, AH] = C.atlas, COLS = Math.floor(AW / CW), ROWS = Math.floor(AH / CH);

export function createCrowd(group, applyLamps) {
  let mesh = null, tex = null, g = null, used = 0, fresh = 0, wait = 0;
  const cells = new Map(), byLook = new Map(), wanted = [];
  let people = [];
  const bodies = createCrowdBodies(group, applyLamps), cone = new Frustum(), ball = new Sphere(new Vector3(), 2.6), clip = new Matrix4();
  const look = new Vector3(), up = new Vector3(), right = new Vector3();

  function build() {
    const canvas = document.createElement("canvas");
    canvas.width = AW; canvas.height = AH;
    g = canvas.getContext("2d");
    tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearMipmapLinearFilter;
    const material = new MeshLambertMaterial({ map: tex, alphaTest: 0.42, side: DoubleSide });
    applyLamps?.(material);
    mesh = new Mesh(new BufferGeometry(), material);
    mesh.name = "gradería";
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  function room(n) {
    const geo = mesh.geometry;
    if ((geo.attributes.position?.count || 0) >= n * 4) return;
    const size = Math.ceil(n * 1.25);
    geo.dispose();
    const fill = (k) => { const a = new Float32BufferAttribute(new Float32Array(size * 4 * k), k); a.setUsage(DynamicDrawUsage); return a; };
    mesh.geometry = new BufferGeometry();
    mesh.geometry.setAttribute("position", fill(3)); mesh.geometry.setAttribute("uv", fill(2));
    // la normal hacia arriba: les da la luz del cielo y del sol como a la gradería, mire a donde mire la lámina
    const nor = new Float32Array(size * 12); for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    mesh.geometry.setAttribute("normal", new Float32BufferAttribute(nor, 3));
    const idx = []; for (let i = 0; i < size; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
    mesh.geometry.setIndex(idx);
  }
  function bake({ key, profile, dir, elev, seated, arms }) {
    const s = bakeCrowdFrame(profile, dir * TAU / DIRS, ELEVS[elev], C.cellPx, seated, arms);
    if (!s) return false;
    if (used >= COLS * ROWS) { cells.clear(); byLook.clear(); used = 0; g.clearRect(0, 0, AW, AH); }
    const x = (used % COLS) * CW, y = Math.floor(used / COLS) * CH, k = Math.min(1, (CW - 2) / s.w, (CH - 2) / s.h);
    g.clearRect(x, y, CW, CH);
    g.drawImage(s.canvas, 0, 0, s.w, s.h, x + 1, y + 1, s.w * k, s.h * k);
    // en celdas del avatar: cuánto hay a cada lado de los pies, y arriba y abajo de ellos
    const cell = { u0: (x + 1) / AW, u1: (x + 1 + s.w * k) / AW, v0: 1 - (y + 1) / AH, v1: 1 - (y + 1 + s.h * k) / AH,
      l: s.ax / C.cellPx, r: (s.w - s.ax) / C.cellPx, t: s.ay / C.cellPx, b: (s.h - s.ay) / C.cellPx };
    cells.set(key, cell); byLook.set(profile, cell); used++; fresh++;
    return true;
  }

  return {
    begin() { people = []; },
    /** Una persona: `X, Y, Z` en metros de three (los pies), `facing` del mundo, `heightM` su coronilla. */
    add(p) { people.push(p); },
    /** Con la cámara ya puesta: elige el cuadro de cada una y gira su lámina hacia ella. */
    face(camera) {
      bodies.begin();
      if (!people.length) { bodies.hide(); if (mesh) mesh.visible = false; return; }
      if (!mesh) build();
      camera.updateMatrixWorld();
      // sólo quien se ve; con cuerpo, los más cercanos
      cone.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const seen0 = people.filter((p) => { ball.center.set(p.X, p.Y + 1, p.Z); return cone.intersectsSphere(ball); });
      const most = tuning.quality().standBodies ?? 0, eye = camera.position;
      if (seen0.length > most) { for (const p of seen0) p.d = (p.X - eye.x) ** 2 + (p.Y - eye.y) ** 2 + (p.Z - eye.z) ** 2; seen0.sort((a, b) => a.d - b.d); }
      const flat = [...bodies.draw(seen0.slice(0, most)), ...seen0.slice(most)];
      // toda la gradería a la vista tiene cuerpo: no hay láminas que armar (y la malla puede no tener atributos todavía)
      if (!flat.length) { mesh.visible = false; return; }
      room(flat.length);
      right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1); look.setFromMatrixColumn(camera.matrixWorld, 2);
      const steep = Math.max(0, look.y), elev = steep > C.steep ? 1 : 0, pos = mesh.geometry.attributes.position.array, uv = mesh.geometry.attributes.uv.array;
      // hacia la cámara, para que el escalón de atrás no le corte la cabeza a quien se ve desde arriba
      const push = C.pushM[0] + (C.pushM[1] - C.pushM[0]) * steep, E = camera.position;
      let n = 0;
      wanted.length = 0;
      for (const p of flat) {
        // de qué lado se la ve: desde arriba, desde abajo de la pantalla; de cerca, desde donde está el ojo
        const vx = elev ? -up.x : E.x - p.X, vz = elev ? -up.z : E.z - p.Z, fx = Math.cos(p.facing), fz = Math.sin(p.facing);
        const alpha = Math.atan2(vx * -fz + vz * fx, vx * fx + vz * fz), dir = ((Math.round(alpha / TAU * DIRS) % DIRS) + DIRS) % DIRS;
        const key = `${p.look}|${dir}|${elev}|${p.seated || 0}|${p.arms || ""}`;
        let c = cells.get(key);
        if (!c) { if (wanted.length < 24) wanted.push({ key, profile: p.profile, dir, elev, seated: p.seated, arms: p.arms }); c = byLook.get(p.profile); }
        if (!c) continue;
        const m = p.heightM / crownRows() * statureOf(p.profile), bx = p.X + look.x * push, by = p.Y + look.y * push, bz = p.Z + look.z * push;
        let o = n * 12;
        for (const [a, b] of [[-c.l, c.t], [c.r, c.t], [c.r, -c.b], [-c.l, -c.b]]) {
          pos[o++] = bx + (right.x * a + up.x * b) * m; pos[o++] = by + (right.y * a + up.y * b) * m; pos[o++] = bz + (right.z * a + up.z * b) * m;
        }
        uv.set([c.u0, c.v0, c.u1, c.v0, c.u1, c.v1, c.u0, c.v1], n * 8);
        n++;
      }
      const t0 = performance.now(), seen = new Set();
      for (const w of wanted) { if (performance.now() - t0 > C.bakeMs) break; if (!seen.has(w.key)) { seen.add(w.key); bake(w); } }
      // el atlas sube a la tarjeta de a varios cuadros horneados, no por cada uno
      if (fresh && (++wait >= C.uploadEvery || !wanted.length)) { tex.needsUpdate = true; fresh = 0; wait = 0; }
      mesh.geometry.setDrawRange(0, n * 6);
      mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.uv.needsUpdate = true;
      mesh.visible = n > 0;
    },
    count: () => people.length,
  };
}
