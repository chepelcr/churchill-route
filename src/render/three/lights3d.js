// Las mismas fuentes que en el lienzo. La luz difusa cubre toda la vista y
// se combina gradualmente con los focos y las sombras de las luces cercanas.
import {
  CircleGeometry, MathUtils, Mesh, PointLight, ShadowMaterial, SpotLight, Vector3,
} from "three";
import { lampsInView } from "../c2d/nightlights.js";
import { LIGHT, lampLight } from "../lightModel.js";
import { tuning } from "../../game/tuning.js";
import { createLampField } from "./lampField.js";

// Cuando dos luces intercambian el último foco, su parte directa ya vale
// cero. La luz que falta la aporta el mapa, también en calidad baja.
function allocate(lights, limit, range) {
  lights.sort((a, b) => a.d - b.d);
  const edge = Math.min(range, lights[limit]?.d ?? range);
  for (let i = 0; i < Math.min(limit, lights.length); i++) {
    const r = lights[i];
    r.direct = edge > 0 ? 0.85 * (1 - MathUtils.smoothstep(r.d, edge * 0.45, edge)) : 0;
  }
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
function aimFrom(light, r, groundAt, ppm) {
  const V3 = LIGHT.view3d, f = r.from, G0 = groundAt(f.x, f.y), sx = f.x / ppm, sz = f.y / ppm, sy = G0 + f.heightM;
  light.position.set(sx, sy, sz);
  light.target.position.set(r.X, r.G, r.Z);
  light.target.updateMatrixWorld();
  light.color.setRGB(r.Lt.rgb[0], r.Lt.rgb[1], r.Lt.rgb[2]).convertSRGBToLinear();
  const span = Math.hypot(r.X - sx, r.G - sy, r.Z - sz), poolM = r.Lt.rPx / ppm;
  light.distance = span + poolM * V3.reachK;
  light.angle = Math.min(V3.coneDeg * Math.PI / 180, Math.atan2(poolM, span));
  if (light.castShadow) light.shadow.camera.far = light.distance;
  light.intensity = (f.candela ?? V3.towerCandela) * r.Lt.intensity * r.direct;
}

export function createLampLights(scene, renderer) {
  const field = createLampField(renderer);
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
  function placePoints(points) {
    allocate(points, PL.length, 15);
    PL.forEach((light, i) => {
      const r = points[i];
      if (!r?.direct) { light.intensity = 0; return; }
      const { Lt, X, G, Z, radius } = r;
      light.position.set(X, G + Lt.heightM, Z);
      light.color.setRGB(...Lt.rgb).convertSRGBToLinear();
      light.distance = radius;
      light.intensity = V3.pointCandela * Lt.intensity * r.direct;
    });
  }
  let shadowsFor = -1;
  const setShadows = (k) => {
    if (k === shadowsFor) return;
    shadowsFor = k;
    near.forEach((l, i) => { l.castShadow = i < k; });
  };

  const was = near.map(() => ({ at: new Vector3(NaN), lit: false }));
  return {
    apply: field.apply,
    /** Los mapas de sombra de las lámparas, por turnos (`index.js → takeTurns`): el que cambió de lámpara, en el acto. Todos
     *  existen desde el principio, aunque estén apagados: sin su mapa la tarjeta no dibuja nada de lo que lo lee. */
    takeTurns(turn, T) {
      near.forEach((l, i) => {
        l.shadow.autoUpdate = false; const w = was[i], lit = l.castShadow && l.intensity > 0;
        if (l.castShadow && !l.shadow.map || lit && (!w.lit || !(w.at.distanceTo(l.position) < T.lampM) || turn % T.lamps[Math.min(i, T.lamps.length - 1)] === 1)) { l.shadow.needsUpdate = true; w.at.copy(l.position); }
        w.lit = lit;
      });
    },
    /**
     * Un cuadro. `view`: el rectángulo (px de mundo) que se ilumina; `strength`: `lightLevel()`; `eye`: el ojo
     * (metros de three); `groundAt(x, y)`: la altura del suelo en metros para un punto en px; `ppm`.
     */
    update({ view, strength, eye, groundAt, ppm, mixed = false, focus = null }) {
      const Q = tuning.quality(), active = Math.min(SPOTS, Q.lampLights ?? SPOTS);
      setShadows(Math.min(active, Q.lampShadows ?? 0));
      field.caves(eye, strength, ppm);
      const on = strength > 0.001;
      if (!on) {
        for (const l of near) l.intensity = 0;
        for (const l of PL) l.intensity = 0;
        for (const d of discs) d.visible = false;
        field.update(view, ppm, []);
        return;
      }
      const ranked = [], points = [], pools = [], bulbs = [];
      const fx = focus ? focus.x / ppm : eye.x, fz = focus ? focus.y / ppm : eye.z;
      for (const lamp of lampsInView(view)) {
        if (lamp.decor) { bulbs.push(lamp); continue; }
        if (lamp.beam) { if (lamp.player) ranked.push({ d: -1, beam: lamp }); continue; }
        const Lt = lampLight(lamp, strength);
        if (!Lt.intensity) continue;
        const X = lamp.x / ppm, Z = lamp.y / ppm, G = lamp.baseM ?? groundAt(lamp.x, lamp.y);   // `baseM`: su alto se mide desde otro piso (el del tablado, sobre el agua)
        // `first`: la que no se puede quedar sin foco si está cerca (la que alumbra al DJ)
        const r = { d: Math.hypot(X - fx, Z - fz) * (lamp.first ? 0.2 : 1), X, G, Z, Lt, from: lamp.from, shadow: lamp.shadow, first: lamp.first, direct: 0 };
        r.radius = Lt.rPx / ppm;
        if (lamp.beacon) {
          // El par de haces gira en el mapa de luz sin ocupar focos de la calle.
          r.beacon = lamp.beacon;
          r.gain = 1;
        } else if (lamp.fill || lamp.soft) {
          // bajo un techo (`fill`), o una luz que tiñe sin foco propio (`soft`): baña a su altura para abajo
          r.gain = lamp.soft ? V3.soft.gain : V3.fillGain;
          if (lamp.soft) r.wash = V3.soft.falloffK;
        } else if (lamp.point) {
          r.gain = 0.52;
          points.push(r);
        } else if (lamp.from) {
          r.gain = (lamp.from.candela ?? V3.towerCandela) / (Math.PI * lamp.from.heightM ** 2);
          ranked.push(r);
        } else {
          // Aproximar en el mapa la caída del mismo foco sobre el pavimento.
          const st = Lt.spec.stand25 || {};
          r.lens = lamp.lensM ?? Math.max(0.5, Lt.heightM - Math.max(st.lensDropM ?? 0.4, st.headM?.[1] ?? 0) - V3.lensClearM);
          r.cone = Math.min(V3.coneDeg * Math.PI / 180, Math.atan2(r.radius * V3.reachK, r.lens));
          r.penumbra = V3.penumbra;
          r.gain = Math.min(V3.maxGroundGain, V3.candela / (Math.PI * Math.min(r.lens, V3.refLensM) ** 2));
          ranked.push(r);
        }
        pools.push(r);
      }
      allocate(ranked, active, 48);
      // LA SOMBRA ES DE QUIEN ALUMBRA A LA GENTE: el foco que tira sombra es la cabeza móvil del medio (`shadow`; siempre la
      // misma, para que no salte de una a otra) o la lámpara más cercana, nunca el foco fijo del DJ
      if (!ranked[0]?.beam) {
        const cast = ranked.slice(0, active), k = cast.findIndex((r) => r.shadow && r.d < 34), i = k >= 0 ? k : cast.findIndex((r) => !r.first);
        if (i > 0) ranked.unshift(...ranked.splice(i, 1));
      }
      placePoints(points);
      field.update(view, ppm, pools, bulbs, strength);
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
        if (!r?.direct) { light.intensity = 0; disc.visible = false; return; }
        if (r.from) { aimFrom(light, r, groundAt, ppm); disc.visible = false; return; }
        const { Lt, lens: lensM } = r, reachM = (Lt.rPx / ppm) * V3.reachK;
        light.position.set(r.X, r.G + lensM, r.Z);
        light.target.position.set(r.X, r.G, r.Z);
        light.target.updateMatrixWorld();
        // el color ya viene por `lampGain`; la luz en three va en lineal
        light.color.setRGB(Lt.rgb[0], Lt.rgb[1], Lt.rgb[2]).convertSRGBToLinear();
        light.distance = Math.hypot(reachM, lensM);
        light.angle = r.cone;
        light.intensity = Math.PI * lensM ** 2 * r.gain * Lt.intensity * r.direct;
        // la que uno tiene cerca caminando alumbra por lo menos esto en el suelo, o la sombra que tira no se nota
        if (light.castShadow && !mixed && eye.y - r.G < V3.footLit.eyeM) light.intensity = Math.max(light.intensity, V3.footLit.ground * lensM ** 2 * Math.min(1, strength) * (1 - MathUtils.smoothstep(r.d, V3.footLit.fullM, V3.footLit.reachM)));
        if (light.castShadow) light.shadow.camera.far = light.distance;
        disc.visible = mixed && light.castShadow;
        if (disc.visible) {
          disc.position.set(r.X, r.G + 0.04, r.Z);
          disc.scale.setScalar(reachM);
          disc.material.opacity = V3.shadowOpacity * Math.min(1, Lt.intensity) * r.direct;
        }
      });
    },
  };
}
