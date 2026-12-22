// src/render/three/crowdBodies.js — LA GENTE DE LA GRADA CON CUERPO: vóxeles de verdad, por cientos.
//
// Un `SkinnedMesh` por persona (`avatars.js`) son dieciséis huesos en la CPU y una llamada de dibujo cada una. Aquí hay una
// malla INSTANCIADA por aspecto (`stands.looks`), y los gestos (`game/fans.js`) se arman una sola vez: las matrices de los
// huesos de cada cuadro de cada gesto van en una textura y el sombreador las lee. A cada persona le quedan siete números
// —de qué gesto viene, a cuál va, en qué va cada uno— y con eso respira, voltea, aplaude o se para sin costar CPU.
import {
  DataTexture, FloatType, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, NearestFilter, RGBAFormat,
  DynamicDrawUsage, Uint8BufferAttribute,
} from "three";
import FOOTBALL from "../../content/football.json";
import { BONES, crownRows, rigOf, statureOf } from "../../avatar/voxel.js";
import { boneMatrices } from "../../avatar/skeleton.js";
import { modelFor } from "../../avatar/models.js";
import { FAN_CLIPS, fanPose } from "../../game/fans.js";
import AVATARS from "../../assets/avatars.json" with { type: "json" };
import { buildGeometry } from "./avatars.js";

const FRAMES = FOOTBALL.stands.frames, NB = BONES.length, ROWS = FAN_CLIPS.length * FRAMES, TEX_W = NB * 3;
const CLIP = Object.fromEntries(FAN_CLIPS.map((c, i) => [c, i * FRAMES]));

const HEAD = `
attribute float aBone; attribute vec4 aFrom; attribute vec3 aTo; uniform sampler2D uPoses;
mat4 poseRow(int row, int b) {
  vec4 x = texelFetch(uPoses, ivec2(b, row), 0), y = texelFetch(uPoses, ivec2(b + 1, row), 0), z = texelFetch(uPoses, ivec2(b + 2, row), 0);
  return mat4(x.x, y.x, z.x, 0.0, x.y, y.y, z.y, 0.0, x.z, y.z, z.z, 0.0, x.w, y.w, z.w, 1.0);
}
mat4 poseAt(vec3 f, int b) { return poseRow(int(f.x + 0.5), b) * (1.0 - f.z) + poseRow(int(f.y + 0.5), b) * f.z; }
mat4 fanBone() {
  int b = int(aBone + 0.5) * 3;
  if (aFrom.w > 0.999) return poseAt(aTo, b);
  return poseAt(aFrom.xyz, b) * (1.0 - aFrom.w) + poseAt(aTo, b) * aFrom.w;
}`;

export function createCrowdBodies(group, applyLamps) {
  const looks = new Map();   // aspecto → { mesh, n, room, from, to, k }
  const M4 = new Matrix4();
  let fresh = 0;

  function materialFor(poses) {
    const m = new MeshLambertMaterial({ vertexColors: true });
    applyLamps?.(m);
    const lamps = m.onBeforeCompile, lampKey = m.customProgramCacheKey?.bind(m);
    m.onBeforeCompile = (sh, r) => {
      lamps?.call(m, sh, r);
      sh.uniforms.uPoses = { value: poses };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${HEAD}`)
        .replace("#include <beginnormal_vertex>", "mat4 fanM = fanBone();\nvec3 objectNormal = normalize(mat3(fanM) * normal);")
        .replace("#include <begin_vertex>", "vec3 transformed = (fanM * vec4(position, 1.0)).xyz;");
    };
    m.customProgramCacheKey = () => `${lampKey?.() || ""}|gradería`;
    return m;
  }
  /** Los gestos de un aspecto, horneados en su textura: tres texeles por hueso, un renglón por cuadro. */
  function posesOf(carved, cellM) {
    const rig = { ...rigOf(carved), cellM }, data = new Float32Array(TEX_W * ROWS * 4), J = carved.joints;
    FAN_CLIPS.forEach((clip, c) => {
      for (let f = 0; f < FRAMES; f++) {
        const { M, T } = boneMatrices(J, fanPose(rig, J, clip, f / FRAMES));
        for (let b = 0; b < NB; b++) for (let i = 0; i < 3; i++) {
          const o = ((c * FRAMES + f) * TEX_W + b * 3 + i) * 4, r = M[b].slice(i * 3, i * 3 + 3);
          data[o] = r[0]; data[o + 1] = r[1]; data[o + 2] = r[2]; data[o + 3] = T[b][i] - (r[0] * J[b][0] + r[1] * J[b][1] + r[2] * J[b][2]);
        }
      }
    });
    const tex = new DataTexture(data, TEX_W, ROWS, RGBAFormat, FloatType);
    tex.minFilter = tex.magFilter = NearestFilter; tex.needsUpdate = true;
    return tex;
  }
  function build(p) {
    const carved = modelFor(p.profile);
    if (!carved || fresh > 0) return null;   // un aspecto por cuadro: hornear sus gestos toma un par de milisegundos
    fresh++;
    const k = statureOf(p.profile) / crownRows(), geo = buildGeometry(carved);
    geo.deleteAttribute("skinIndex"); geo.deleteAttribute("skinWeight");
    geo.setAttribute("aBone", new Uint8BufferAttribute(Uint8Array.from(carved.skin), 1));
    const L = { geo, k, mat: materialFor(posesOf(carved, AVATARS.gait.scale.walkTopM * k)), mesh: null, n: 0, room: 0 };
    looks.set(p.look, L);
    return L;
  }
  function grow(L, n) {
    if (L.mesh) { group.remove(L.mesh); L.mesh.dispose(); }
    L.room = Math.max(16, Math.ceil(n * 1.5));
    const attr = (size) => { const a = new InstancedBufferAttribute(new Float32Array(L.room * size), size); a.setUsage(DynamicDrawUsage); return a; };
    L.geo.setAttribute("aFrom", L.from = attr(4)); L.geo.setAttribute("aTo", L.to = attr(3));
    L.mesh = new InstancedMesh(L.geo, L.mat, L.room);
    L.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    L.mesh.name = "gradería con cuerpo"; L.mesh.frustumCulled = false; L.mesh.receiveShadow = true;
    group.add(L.mesh);
  }
  const put = (a, i, clip, k) => { const f = k * FRAMES, r = Math.floor(f) % FRAMES, base = CLIP[clip]; a.array[i] = base + r; a.array[i + 1] = base + (r + 1) % FRAMES; a.array[i + 2] = f - Math.floor(f); };

  return {
    begin() { fresh = 0; },
    /** Dibuja a `people` con cuerpo; devuelve a quienes todavía no tienen su modelo listo (van de lámina). */
    draw(people) {
      const by = new Map(), left = [];
      for (const p of people) { if (!looks.get(p.look) && !build(p)) { left.push(p); continue; } let l = by.get(p.look); if (!l) by.set(p.look, l = []); l.push(p); }
      for (const [look, L] of looks) {
        const mine = by.get(look);
        if (!mine) { if (L.mesh) L.mesh.visible = false; continue; }
        if (mine.length > L.room) grow(L, mine.length);
        mine.forEach((p, i) => {
          const s = p.heightM * L.k, c = Math.cos(p.facing), n = Math.sin(p.facing), F = p.fan;
          // el frente del modelo es +x; en three el mundo gira al revés alrededor de y
          M4.set(s * c, 0, -s * n, p.X, 0, s, 0, p.Y, s * n, 0, s * c, p.Z, 0, 0, 0, 1);
          L.mesh.setMatrixAt(i, M4);
          put(L.from, i * 4, F.a, F.ka); L.from.array[i * 4 + 3] = F.mix; put(L.to, i * 3, F.b, F.kb);
        });
        L.mesh.count = mine.length; L.mesh.visible = true;
        L.mesh.instanceMatrix.needsUpdate = L.from.needsUpdate = L.to.needsUpdate = true;
      }
      return left;
    },
    hide() { for (const L of looks.values()) if (L.mesh) L.mesh.visible = false; },
  };
}
