// src/render/three/lights3d.js — EL ALUMBRADO EN 3D, de la MISMA fuente que el del lienzo.
//
// El lienzo hace la noche como una capa que las lámparas perforan (`c2d/nightlights.js`): pide las lámparas que
// alcanzan la vista a `lampsInView` —el alumbrado de los tiles más las fuentes registradas: torres de estadio,
// feria, muelles, temporada— y les lee el tipo a `lights.json`. Aquí se pide lo mismo y se ilumina en 3D: cada
// lámpara deja su POZO DE LUZ en el suelo (un disco suave, del color y del radio de su tipo) y las más
// cercanas al ojo son luces de verdad, para que alumbren también paredes, gente y vehículos. Cuánto alumbran lo
// dice `lightLevel()` (`daynight.js`), el mismo número que enciende las lámparas en 2D. Una lámpara nueva, de un
// tipo nuevo o de una fuente nueva, aparece en las dos vistas a la vez: no hay una lista de luces del 3D.
import {
  AddEquation, CanvasTexture, CircleGeometry, Color, CustomBlending, OneMinusDstColorFactor, DynamicDrawUsage, InstancedMesh,
  Mesh, MeshBasicMaterial, Object3D, OneFactor, PlaneGeometry, PointLight, ShadowMaterial, SpotLight,
} from "three";
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { lampsInView } from "../c2d/nightlights.js";
import { LAMP_POOL_R } from "../../domain/units.js";
import { LIGHT, lampLight } from "../lightModel.js";
import { tuning } from "../../game/tuning.js";

const L3 = MATERIALS.light3d;

/** El disco del pozo: una caída suave del centro al borde (`materials.json → light3d.falloff`), sin borde marcado. */
function poolTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d"), grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, a] of L3.falloff) grad.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

// LA SOMBRA DE UN FOCO SE APAGA HACIA EL BORDE, como su luz: un `ShadowMaterial` que además multiplica por la caída
// del pozo (`light.stops`, aproximada con un smoothstep sobre el radio del disco), o el disco se vería como un borde
function fadingShadow() {
  const mat = new ShadowMaterial({ opacity: LIGHT.view3d.shadowOpacity, depthWrite: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("void main() {", "varying vec2 vDisc;\nvoid main() {\n  vDisc = position.xz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", "varying vec2 vDisc;\nvoid main() {")
      .replace("gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );",
        "gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) * ( 1.0 - smoothstep( 0.15, 1.0, length( vDisc ) ) ) );");
  };
  return mat;
}

// EL FOCO DE LOS FAROS DEL JUGADOR: desde la trompa, a `beamHeightM`, hacia donde alumbra el cono del lienzo, del
// mismo color y abriendo lo mismo (`lightModel.js → beamLights`)
function aimBeam(light, lamp, strength, groundAt, ppm) {
  const V3 = LIGHT.view3d, { ang, hw, c } = lamp.beam, cs = Math.cos(ang), sn = Math.sin(ang);
  const fx = lamp.x + cs * hw, fy = lamp.y + sn * hw, G = groundAt(fx, fy), reach = c.beam * V3.beamReachK;
  light.position.set(fx / ppm, G + V3.beamHeightM, fy / ppm);
  light.target.position.set((fx + cs * reach) / ppm, G, (fy + sn * reach) / ppm);
  light.target.updateMatrixWorld();
  const [R, Gc, B] = String(c.color).split(",").map((v) => (+v / 255) * LIGHT.beam.gain);
  light.color.setRGB(R, Gc, B).convertSRGBToLinear();
  light.distance = reach / ppm + 2;
  light.angle = Math.min(Math.PI / 2.2, c.spread * 1.15);
  light.intensity = V3.beamCandela * Math.max(0, (lamp.intensity ?? 1) * Math.min(1, strength + 0.5));
}

// UNA LUZ CON ORIGEN (`lamp.from`: la cabeza de la torre de un estadio): el foco sale de ahí, a su alto, y apunta
// INCLINADO al centro de su pozo en la cancha, abriendo lo justo para cubrirlo
function aimFrom(light, r, strength, groundAt, ppm) {
  const V3 = LIGHT.view3d, f = r.from, G0 = groundAt(f.x, f.y), sx = f.x / ppm, sz = f.y / ppm, sy = G0 + f.heightM;
  light.position.set(sx, sy, sz);
  light.target.position.set(r.X, r.G, r.Z);
  light.target.updateMatrixWorld();
  light.color.setRGB(r.Lt.rgb[0], r.Lt.rgb[1], r.Lt.rgb[2]).convertSRGBToLinear();
  const span = Math.hypot(r.X - sx, r.G - sy, r.Z - sz), poolM = r.Lt.rPx / ppm;
  light.distance = span + poolM * V3.reachK;
  light.angle = Math.min(V3.coneDeg * Math.PI / 180, Math.atan2(poolM, span));
  light.intensity = V3.towerCandela * r.Lt.intensity;
}

export function createLampLights(scene) {
  const MAX = L3.maxPools;
  const geo = new PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  // Mezcla de trama (screen), igual que en el mapa. Cada luz aporta una fracción del margen
  // que le queda a cada canal: destino + (1 - destino) × luz. Conserva el detalle de la piedra.
  // OneMinusDstColorFactor usa RGB. Premultiplicar aplica la caída radial antes de mezclar.
  const mat = new MeshBasicMaterial({
    map: poolTexture(), transparent: true, premultipliedAlpha: true, depthWrite: false,
    toneMapped: false, fog: false, blending: CustomBlending, blendEquation: AddEquation,
    blendSrc: OneMinusDstColorFactor, blendDst: OneFactor,
  });
  const pools = new InstancedMesh(geo, mat, MAX);
  pools.instanceMatrix.setUsage(DynamicDrawUsage);
  pools.frustumCulled = false;
  pools.count = 0;
  pools.renderOrder = 2;
  scene.add(pools);
  // LOS FOCOS: uno por lámpara cercana, del mismo color, fuerza y alcance que su pozo en el lienzo
  // (`lightModel.js → lampLight`), mirando hacia abajo desde su cabeza. Son siempre los mismos `SpotLight`: cambiar
  // cuántas luces hay en la escena recompila todos los materiales, así que los que sobran se apagan (intensidad 0).
  // Los primeros `lampShadows` (la calidad gráfica) tiran sombra
  const V3 = LIGHT.view3d, SPOTS = 8;
  const near = Array.from({ length: SPOTS }, () => {
    const light = new SpotLight(0xffffff, 0, 10, Math.PI / 3, V3.penumbra, V3.decay);
    light.castShadow = false;
    light.shadow.mapSize.set(V3.shadowMap, V3.shadowMap);
    light.shadow.bias = V3.shadowBias;
    // LA SOMBRA EMPIEZA A `shadowNearM` DE LA LUZ: lo que está pegado al foco —la carcasa de un farol de la calle, el
    // farolito de vidrio de los del parque— no entra al mapa de sombras, o tapa toda su luz y deja un cuadro negro
    // debajo; la gente y lo que pasa bajo el farol, más lejos, sí
    light.shadow.camera.near = V3.shadowNearM;
    scene.add(light, light.target);
    return light;
  });
  // EN EL MUNDO MIXTO EL SUELO ES EL LIENZO, así que la sombra de un foco no tiene dónde caer: un disco bajo cada
  // foco con sombra la recibe (`ShadowMaterial`: transparente salvo donde hay sombra)
  const discGeo = new CircleGeometry(1, 40);
  discGeo.rotateX(-Math.PI / 2);
  const discs = near.map(() => {
    const m = new Mesh(discGeo, fadingShadow());
    m.receiveShadow = true; m.visible = false; m.renderOrder = 1;
    scene.add(m);
    return m;
  });
  // LAS LUCES PUNTUALES: unas pocas, siempre las mismas (cambiar cuántas hay recompila los materiales)
  const PL = Array.from({ length: V3.pointLights }, () => {
    const light = new PointLight(0xffffff, 0, 4, V3.decay);
    scene.add(light);
    return light;
  });
  function placePoints(points, strength, groundAt, ppm, fx, fz) {
    points.sort((a, b) => ((a.x / ppm - fx) ** 2 + (a.y / ppm - fz) ** 2) - ((b.x / ppm - fx) ** 2 + (b.y / ppm - fz) ** 2));
    PL.forEach((light, i) => {
      const lamp = points[i];
      if (!lamp) { light.intensity = 0; return; }
      const Lt = lampLight(lamp, strength);
      light.position.set(lamp.x / ppm, groundAt(lamp.x, lamp.y) + Lt.heightM, lamp.y / ppm);
      light.color.setRGB(Lt.rgb[0], Lt.rgb[1], Lt.rgb[2]).convertSRGBToLinear();
      light.distance = Lt.rPx / ppm;
      light.intensity = V3.pointCandela * Lt.intensity;
    });
  }
  let shadowsFor = -1;
  const setShadows = (k) => {
    if (k === shadowsFor) return;
    shadowsFor = k;
    near.forEach((l, i) => { l.castShadow = i < k; });
  };
  const dummy = new Object3D(), color = new Color(), halo = new Color();

  return {
    /**
     * Un cuadro. `view`: el rectángulo (px de mundo) que se ilumina; `strength`: `lightLevel()`; `eye`: el ojo
     * (metros de three); `groundAt(x, y)`: la altura del suelo en metros para un punto en px; `ppm`.
     */
    update({ view, strength, eye, groundAt, ppm, mixed = false, focus = null, poolOpacity = 1 }) {
      const Q = tuning.quality(), active = Math.min(SPOTS, Q.lampLights ?? SPOTS);
      setShadows(Math.min(active, Q.lampShadows ?? 0));
      const on = strength > 0.02;
      // El piso del mapa ya trae la luz de sus faroles.
      mat.opacity = poolOpacity;
      pools.visible = on && !mixed && L3.groundPools;
      if (!on) { for (const l of near) l.intensity = 0; for (const l of PL) l.intensity = 0; for (const d of discs) d.visible = false; pools.count = 0; return; }
      const lamps = lampsInView(view);
      const ranked = [], points = [];
      // Contamos las lámparas que pueden coincidir cerca del centro de cada halo.
      // Una celda de medio radio evita atenuarlo por las luces de la otra acera.
      const cell = LAMP_POOL_R * L3.poolK / 2, crowd = new Map();
      const key = (l) => `${Math.floor(l.x / cell)},${Math.floor(l.y / cell)}`;
      for (const l of lamps) crowd.set(key(l), (crowd.get(key(l)) || 0) + 1);
      const around = (l) => {
        const cx = Math.floor(l.x / cell), cy = Math.floor(l.y / cell);
        let c = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) c += crowd.get(`${cx + dx},${cy + dy}`) || 0;
        return c;
      };
      // a qué lámparas les toca un foco: las más cercanas a lo que se mira (el centro del cuadro en el mundo mixto,
      // el ojo con la cámara libre)
      const fx = focus ? focus.x / ppm : eye.x, fz = focus ? focus.y / ppm : eye.z;
      for (const lamp of lamps) {
        // LOS FAROS: el del jugador es un foco, el primero de todos; los del tráfico alumbran sólo el suelo del lienzo
        if (lamp.beam) { if (lamp.player) ranked.push({ d: -1, beam: lamp }); continue; }
        // UNA LUZ CHICA QUE SALE DE UN PUNTO (el farol en la mano, la luz del Niño, la tira de una rampa): una luz
        // puntual a su alto, en todas las direcciones; ni foco hacia abajo ni pozo en el suelo
        if (lamp.point) { points.push(lamp); continue; }
        const Lt = lampLight(lamp, strength), X = lamp.x / ppm, Z = lamp.y / ppm, G = groundAt(lamp.x, lamp.y);
        ranked.push({ d: (X - fx) ** 2 + (Z - fz) ** 2, X, G, Z, Lt, from: lamp.from, lamp });
      }
      ranked.sort((a, b) => a.d - b.d);
      // LOS POZOS SON PARA LAS LÁMPARAS QUE SE QUEDAN SIN FOCO. Sólo hay `lampLights` focos (6 u 8): con la cámara
      // libre o a pie, todo farol más allá de ellos se quedaba apagado sobre el suelo y la noche parecía encender las
      // lámparas sólo al acercarse. Las cercanas las alumbra su foco (que también alumbra a la gente); las demás dejan
      // su pozo en el piso, a `farLiftM` para quedar sobre la acera y el adoquín levantados, que tapaban el de antes
      let n = 0;
      if (!mixed && L3.groundPools) {
        for (let i = active; i < ranked.length && n < MAX; i++) {
          const r = ranked[i];
          if (r.beam || !(r.Lt.intensity > 0)) continue;
          const rgb = r.Lt.spec.halo || [255, 224, 125], rM = (r.Lt.rPx / ppm) * L3.poolK;
          dummy.position.set(r.X, r.G + (L3.farLiftM ?? L3.liftM), r.Z);
          dummy.scale.set(rM * 2, 1, rM * 2);
          dummy.updateMatrix();
          pools.setMatrixAt(n, dummy.matrix);
          halo.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
          // Los vecinos aportan solo parte de su luz por la caída radial. El factor expresa brillo
          // en pantalla y se guarda en lineal porque Three lo convierte a sRGB al final del shader.
          const overlap = 1 + (around(r.lamp) - 1) * 0.5;
          color.copy(halo).multiplyScalar(L3.poolAlpha * strength / overlap).convertSRGBToLinear();
          pools.setColorAt(n, color);
          n++;
        }
      }
      pools.count = n;
      pools.instanceMatrix.needsUpdate = true;
      if (pools.instanceColor) pools.instanceColor.needsUpdate = true;
      placePoints(points, strength, groundAt, ppm, fx, fz);
      // LOS FAROS DEL JUGADOR VAN PRIMERO, en el foco que tira sombra: manejando, lo que alumbran es lo que uno mira, y
      // así una sombrilla o una persona frente al carro se alumbra de lado y tira su sombra hacia adelante (`d: -1`)
      near.forEach((light, i) => {
        const r = i < active ? ranked[i] : null, disc = discs[i];
        if (r?.beam) {
          aimBeam(light, r.beam, strength, groundAt, ppm);
          // su sombra cae adelante: el disco que la recibe va en el cono, entre la trompa y lo que alcanza
          disc.visible = mixed && light.castShadow;
          if (disc.visible) {
            const t = light.target.position, o = light.position;
            disc.position.set((o.x + t.x) / 2, t.y + 0.04, (o.z + t.z) / 2);
            disc.scale.setScalar(Math.hypot(t.x - o.x, t.z - o.z) / 2);
            disc.material.opacity = V3.shadowOpacity * Math.min(1, r.beam.intensity ?? 1);
          }
          return;
        }
        if (!r || !(r.Lt.intensity > 0)) { light.intensity = 0; disc.visible = false; return; }
        if (r.from) { aimFrom(light, r, strength, groundAt, ppm); disc.visible = false; return; }
        const { Lt } = r, h = Lt.heightM, reachM = (Lt.rPx / ppm) * V3.reachK;
        // EL FOCO SALE DE LA LENTE, bajo la cabeza del farol: a la altura de la cabeza, la carcasa del propio farol
        // (que también es 3D) tapaba toda su luz y dejaba un cuadrado de sombra
        const st = Lt.spec.stand25 || {}, lensM = Math.max(0.5, h - Math.max(st.lensDropM ?? 0.4, st.headM?.[1] ?? 0) - V3.lensClearM);
        light.position.set(r.X, r.G + lensM, r.Z);
        light.target.position.set(r.X, r.G, r.Z);
        light.target.updateMatrixWorld();
        // el color ya viene por `lampGain`; la luz en three va en lineal
        light.color.setRGB(Lt.rgb[0], Lt.rgb[1], Lt.rgb[2]).convertSRGBToLinear();
        light.distance = Math.hypot(reachM, lensM);
        light.angle = Math.min(V3.coneDeg * Math.PI / 180, Math.atan2(reachM, lensM));
        light.intensity = V3.candela * Lt.intensity;
        if (light.castShadow) light.shadow.camera.far = light.distance;
        disc.visible = mixed && light.castShadow;
        if (disc.visible) {
          disc.position.set(r.X, r.G + 0.04, r.Z);
          disc.scale.setScalar(reachM);
          disc.material.opacity = V3.shadowOpacity * Math.min(1, Lt.intensity);
        }
      });
    },
  };
}
