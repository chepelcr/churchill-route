// tools/lib/xraySheet.js — LA RADIOGRAFÍA (`shot-avatars.mjs --bones`): el cuerpo transparente con sus huesos y articulaciones,
// posado con las mismas cuentas del juego (`boneMatrices`), para ver qué se dobla y dónde.
import { AdditiveBlending, BufferAttribute, BufferGeometry, ConeGeometry, Group, Mesh, MeshBasicMaterial, OrthographicCamera, Quaternion, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer } from "three";
import { BONES, PARENT, DEFAULT_AVATAR, normalizeAvatar, carveAvatar, rigOf, boneMatrices, gaitPose, newGait, advanceGait } from "../../src/avatar/index.js";

const CELL = 420, YAW = Math.PI / 180;
export function buildXray() {
  const who = normalizeAvatar({ ...DEFAULT_AVATAR, wheelchair: { enabled: false } }), carved = carveAvatar(who), rig = { ...rigOf(carved), cellM: 0.066 }, J = carved.joints;
  const walk = newGait(); for (let i = 0; i < 240; i++) advanceGait(walk, 1.5 / 60, 1 / 60, 0.55); walk.phase = 0.12;
  const pose = (st, o) => gaitPose(st, rig, { rot: new Float32Array(BONES.length * 3), root: [0, 0, 0] }, o);
  const shots = [["De frente", 0, pose(newGait())], ["De lado", -90, pose(newGait())], ["Caminando", -62, pose(walk)], ["Saludando", -28, pose(newGait(), { arms: "wave", ph: 0 })]];
  const out = document.createElement("canvas"); out.width = CELL * shots.length; out.height = CELL + 190; const g = out.getContext("2d");
  g.fillStyle = "#050b14"; g.fillRect(0, 0, out.width, out.height);
  const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(CELL, CELL + 130); r.setClearColor("#050b14");
  const cam = new OrthographicCamera(-17.5, 17.5, 22.9, -22.9, 0.1, 200);
  const flesh = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2, vertexShader: "varying vec3 n, e; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying vec3 n, e; void main() { float f = 1.0 - abs(dot(normalize(n), vec3(0.0, 0.0, 1.0))); gl_FragColor = vec4(vec3(0.16, 0.36, 0.55) * (0.16 + 0.75 * f * f), 1.0); }" });
  const bone = new MeshBasicMaterial({ color: "#e8f4ff", depthTest: false, transparent: true, opacity: 0.88 }), knot = new MeshBasicMaterial({ color: "#ffc45c", depthTest: false });
  shots.forEach(([name, yaw, ps], k) => {
    const { M, T } = boneMatrices(J, ps), P = carved.positions, N = carved.normals, n = carved.skin.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const w2 = carved.blend ? carved.blend[i] / 255 : 0;
      for (const [b, w] of [[carved.skin[i], 1 - w2], [carved.skin2?.[i] ?? 0, w2]]) { if (!w) continue; const m = M[b], x = P[i * 3] - J[b][0], y = P[i * 3 + 1] - J[b][1], z = P[i * 3 + 2] - J[b][2], p = N[i * 3], q = N[i * 3 + 1], s = N[i * 3 + 2];
        for (let a = 0; a < 3; a++) { pos[i * 3 + a] += w * (m[a * 3] * x + m[a * 3 + 1] * y + m[a * 3 + 2] * z + T[b][a]); nor[i * 3 + a] += w * (m[a * 3] * p + m[a * 3 + 1] * q + m[a * 3 + 2] * s); } }
    }
    const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("normal", new BufferAttribute(nor, 3)); geo.setIndex(new BufferAttribute(carved.indices, 1));
    const scene = new Scene(), root = new Group(); scene.add(root); root.add(new Mesh(geo, flesh));
    const kids = new Set(PARENT); const tip = (b) => { let far = -1, at = null; for (let i = 0; i < n; i++) if (carved.skin[i] === b) { const d = Math.hypot(P[i * 3] - J[b][0], P[i * 3 + 1] - J[b][1], P[i * 3 + 2] - J[b][2]); if (d > far) { far = d; at = pos.slice(i * 3, i * 3 + 3); } } return at; };
    const link = (a, b) => { const A = new Vector3(...a), B = new Vector3(...b), d = B.clone().sub(A), l = d.length(); if (l < 0.3) return; const w = Math.min(0.5, 0.1 + l * 0.09);
      for (const [from, len, up] of [[0, 0.22, false], [0.22, 0.78, true]]) { const m = new Mesh(new ConeGeometry(w, l * len, 6), bone); m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, up ? 1 : -1, 0), d.clone().normalize())); m.position.copy(A).addScaledVector(d, from + len / 2); m.renderOrder = 2; root.add(m); } };
    BONES.forEach((_, b) => { if (PARENT[b] >= 0) link(T[PARENT[b]], T[b]); if (!kids.has(b)) { const t = b === 3 ? [T[3][0], T[3][1] + 12, T[3][2]] : tip(b); if (t) link(T[b], t); } const small = /thumb|index|finger|toe/.test(BONES[b]); const m = new Mesh(new SphereGeometry(small ? 0.2 : 0.4, 12, 8), knot); m.position.set(...T[b]); m.renderOrder = 3; root.add(m); });
    const a = yaw * YAW, mid = 20; cam.position.set(Math.cos(a) * 60, mid + 6, -Math.sin(a) * -60); cam.lookAt(0, mid, 0); r.render(scene, cam);
    g.drawImage(r.domElement, k * CELL, 40); g.fillStyle = "#9fd0ff"; g.font = "20px sans-serif"; g.textAlign = "center"; g.fillText(name, k * CELL + CELL / 2, 32);
  });
  g.fillStyle = "#ffc45c"; g.font = "18px sans-serif"; g.fillText(`${BONES.length} huesos`, out.width / 2, out.height - 10);
  r.dispose(); return out.toDataURL("image/png");
}
