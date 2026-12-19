// src/render/three/storm3d.js — LA TORMENTA EN 3D: la lluvia que cae y el tornado que se ve desde abajo.
//
// El lienzo pinta la lluvia en su pasada de pantalla y el tornado en el suelo, como un anillo visto desde arriba;
// caminando o con el dron esa pasada no está encima y no llovía. Aquí la lluvia son gotas de verdad alrededor del
// ojo, tantas y tan inclinadas como fuerte es la tormenta (`daynight.js → stormForce`), y el tornado (`game/tornado.js`,
// el mismo que tira del carro) es un embudo que sube del suelo hasta las nubes, girando, con su falda de polvo y el
// escombro dando vueltas. Lo que se mide —cuántas gotas, el alto del embudo, sus anchos— está en
// `materials.json → storm3d`; la forma y el giro son código.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, LatheGeometry,
  LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, Points, PointsMaterial, RepeatWrapping, Vector2,
} from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

const S = MATERIALS.storm3d;
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Las rayas del embudo: aire en espiral, más claro y más oscuro, sobre transparente. */
function swirlTexture() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 256;
  const g = c.getContext("2d");
  for (let i = 0; i < 46; i++) {
    const x = hash(i) * 128, w = 4 + hash(i + 9) * 14, a = 0.18 + hash(i + 3) * 0.5;
    const light = hash(i + 5) > 0.5;
    g.strokeStyle = light ? `rgba(225,215,195,${a})` : `rgba(70,62,52,${a})`;
    g.lineWidth = w;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 70, 256); g.stroke();
    g.beginPath(); g.moveTo(x - 128, 0); g.lineTo(x - 58, 256); g.stroke();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export function createStorm(scene) {
  // ——— LA LLUVIA: rayas en una caja que viaja con el ojo ———
  const N = S.rain.drops, [BX, BY, BZ] = S.rain.boxM;
  const rainGeo = new BufferGeometry();
  const pos = new Float32Array(N * 6);
  rainGeo.setAttribute("position", new BufferAttribute(pos, 3));
  const rainMat = new LineBasicMaterial({ color: new Color(S.rain.color), transparent: true, opacity: 0, depthWrite: false });
  const rain = new LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  // ——— EL TORNADO: dos embudos girando al revés, la falda de polvo y el escombro ———
  const tex = swirlTexture();
  const profile = S.tornado.profile.map(([r, h]) => new Vector2(r, h));
  const funnelMat = new MeshLambertMaterial({ color: new Color(S.tornado.color), map: tex, transparent: true,
    opacity: S.tornado.opacity, side: DoubleSide, depthWrite: false });
  const innerMat = funnelMat.clone();
  innerMat.color = new Color(S.tornado.inner);
  innerMat.map = tex.clone(); innerMat.map.repeat.set(2, 1); innerMat.map.needsUpdate = true;
  const funnel = new Mesh(new LatheGeometry(profile, 40), funnelMat);
  const inner = new Mesh(new LatheGeometry(profile.map((p) => new Vector2(p.x * 0.72, p.y)), 32), innerMat);
  const skirtMat = funnelMat.clone();
  skirtMat.opacity = S.tornado.skirtOpacity;
  skirtMat.color = new Color(S.tornado.dust);
  const skirt = new Mesh(new LatheGeometry(S.tornado.skirt.map(([r, h]) => new Vector2(r, h)), 36), skirtMat);
  const D = S.tornado.debris;
  const debrisGeo = new BufferGeometry();
  const dpos = new Float32Array(D * 3);
  debrisGeo.setAttribute("position", new BufferAttribute(dpos, 3));
  const debris = new Points(debrisGeo, new PointsMaterial({ color: new Color(S.tornado.debrisColor), size: 0.9, sizeAttenuation: true }));
  debris.frustumCulled = false;
  const tornado = new Group();
  tornado.add(funnel, inner, skirt, debris);
  tornado.visible = false;
  scene.add(tornado);

  return {
    /**
     * Un cuadro. `eye`: la posición de la cámara (metros de three); `t`: segundos; `force`: la lluvia, 0..1
     * (`stormForce`); `show`: cuánto se ve la tormenta 3D (sin la pasada de pantalla del lienzo encima, 1);
     * `tor`: el tornado del juego (px de mundo) o null; `groundAt(x, z)`: la altura del suelo en metros; `ppm`.
     */
    update({ eye, t, force, show, tor, groundAt, ppm, dark, ceilingM = Infinity }) {
      const amount = Math.max(0, Math.min(1, force)) * show;
      rain.visible = amount > 0.02;
      if (rain.visible) {
        const n = Math.round(N * Math.min(1, 0.25 + amount));
        const speed = S.rain.speedMS, len = S.rain.lengthM * (0.7 + amount * 0.6), wind = S.rain.windMS * amount;
        for (let i = 0; i < N; i++) {
          const k = i * 6;
          if (i >= n) { pos.fill(0, k, k + 6); continue; }
          const fall = (hash(i * 3.1) * BY + t * speed * (0.85 + hash(i) * 0.3)) % BY;
          const x = eye.x + ((hash(i * 1.7) * BX + t * wind) % BX) - BX / 2;
          const z = eye.z + ((hash(i * 2.3) * BZ + t * wind * 0.4) % BZ) - BZ / 2;
          const y = eye.y + BY * 0.55 - fall;
          pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
          pos[k + 3] = x - wind * len / speed; pos[k + 4] = y - len; pos[k + 5] = z - wind * 0.4 * len / speed;
        }
        rainGeo.attributes.position.needsUpdate = true;
        rainMat.opacity = S.rain.opacity * amount;
        rainMat.color.set(S.rain.color).lerp(new Color(S.rain.nightColor), dark);
      }
      tornado.visible = !!tor;
      if (tor) {
        const X = tor.x / ppm, Z = tor.y / ppm, R = (tor.r / ppm) * S.tornado.radiusK;
        tornado.position.set(X, groundAt(tor.x, tor.y), Z);
        // desde arriba el embudo no puede subir hasta el ojo (su boca se vería como un anillo gigante): se queda bajo
        // la cámara, a `ceilingK` de su altura sobre el suelo
        const top = S.tornado.profile.at(-1)[1], hk = Math.min(1, (ceilingM * S.tornado.ceilingK) / top);
        tornado.scale.set(R * Math.max(0.35, hk), hk, R * Math.max(0.35, hk));
        funnel.rotation.y = t * S.tornado.spin;
        inner.rotation.y = -t * S.tornado.spin * 1.4;
        skirt.rotation.y = t * S.tornado.spin * 0.6;
        funnelMat.map.offset.y = -t * 0.35;
        innerMat.map.offset.y = -t * 0.5;
        // el escombro en órbitas propias: el mismo hash cada cuadro, así no hierve
        for (let i = 0; i < D; i++) {
          const h = hash(i * 7.13), rr = 0.25 + h * 0.75, a = t * (1.1 + h * 1.4) + h * Math.PI * 2;
          const y = (hash(i * 3.7) * 0.6 + 0.02) * S.tornado.debrisHeightM * (0.6 + 0.4 * Math.sin(t * 0.7 + i));
          dpos[i * 3] = Math.cos(a) * rr * (1 + y / 40); dpos[i * 3 + 1] = Math.abs(y); dpos[i * 3 + 2] = Math.sin(a) * rr * (1 + y / 40);
        }
        debrisGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}
