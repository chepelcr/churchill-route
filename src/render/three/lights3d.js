// src/render/three/lights3d.js — EL ALUMBRADO EN 3D, de la MISMA fuente que el del lienzo.
//
// El lienzo hace la noche como una capa que las lámparas perforan (`c2d/nightlights.js`): pide las lámparas que
// alcanzan la vista a `lampsInView` —el alumbrado de los tiles más las fuentes registradas: torres de estadio,
// feria, muelles, temporada— y les lee el tipo a `lights.json`. Aquí se pide lo mismo y se ilumina en 3D: cada
// lámpara deja su POZO DE LUZ en el suelo (un disco que se suma, del color y del radio de su tipo) y las más
// cercanas al ojo son luces de verdad, para que alumbren también paredes, gente y vehículos. Cuánto alumbran lo
// dice `lightLevel()` (`daynight.js`), el mismo número que enciende las lámparas en 2D. Una lámpara nueva, de un
// tipo nuevo o de una fuente nueva, aparece en las dos vistas a la vez: no hay una lista de luces del 3D.
import {
  AddEquation, CanvasTexture, Color, CustomBlending, DstColorFactor, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial,
  Object3D, OneFactor, PlaneGeometry, PointLight,
} from "three";
import LIGHTS from "../../assets/lights.json" with { type: "json" };
import MATERIALS from "../../assets/materials.json" with { type: "json" };
import { lampsInView } from "../c2d/nightlights.js";
import { LAMP_POOL_R } from "../../domain/units.js";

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

export function createLampLights(scene) {
  const MAX = L3.maxPools;
  const geo = new PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  // LA LUZ TIÑE, NO PINTA: el pozo MULTIPLICA el suelo (suelo × (1 + luz)) en vez de sumarle color encima. Una
  // suma lleva cualquier suelo claro a blanco —la piedra del pasillo del parque, con diez lámparas encima, era
  // blanca—; un producto lo deja de su color, más claro y más cálido, y en lo oscuro sigue siendo oscuro
  const mat = new MeshBasicMaterial({ map: poolTexture(), transparent: true, depthWrite: false, toneMapped: false, fog: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: DstColorFactor, blendDst: OneFactor });
  const pools = new InstancedMesh(geo, mat, MAX);
  pools.instanceMatrix.setUsage(DynamicDrawUsage);
  pools.frustumCulled = false;
  pools.count = 0;
  pools.renderOrder = 2;
  scene.add(pools);
  const near = Array.from({ length: L3.pointLights }, () => {
    const light = new PointLight(0xffffff, 0, 10, 2);
    light.castShadow = false;
    scene.add(light);
    return light;
  });
  const dummy = new Object3D(), color = new Color(), halo = new Color();
  const specOf = (lamp) => LIGHTS.types[lamp.type] || LIGHTS.types.warm;

  return {
    /**
     * Un cuadro. `view`: el rectángulo (px de mundo) que se ilumina; `strength`: `lightLevel()`; `eye`: el ojo
     * (metros de three); `groundAt(x, y)`: la altura del suelo en metros para un punto en px; `ppm`.
     */
    update({ view, strength, eye, groundAt, ppm }) {
      const on = strength > 0.02;
      pools.visible = on;
      if (!on) { for (const l of near) l.intensity = 0; pools.count = 0; return; }
      const lamps = lampsInView(view);
      const ranked = [];
      let n = 0;
      // DONDE HAY MUCHAS LÁMPARAS JUNTAS, CADA UNA ALUMBRA MENOS: los pozos que se montan se multiplican, así que cada
      // uno se reparte entre los que le caen encima (una retícula del radio del pozo los cuenta)
      const cell = LAMP_POOL_R * L3.poolK, crowd = new Map();
      const key = (l) => `${Math.floor(l.x / cell)},${Math.floor(l.y / cell)}`;
      for (const l of lamps) crowd.set(key(l), (crowd.get(key(l)) || 0) + 1);
      const around = (l) => {
        const cx = Math.floor(l.x / cell), cy = Math.floor(l.y / cell);
        let c = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) c += crowd.get(`${cx + dx},${cy + dy}`) || 0;
        return c;
      };
      for (const lamp of lamps) {
        if (n >= MAX) break;
        const spec = specOf(lamp), rgb = spec.halo || [255, 224, 125];
        const rM = ((lamp.r || LAMP_POOL_R) / ppm) * L3.poolK;
        const X = lamp.x / ppm, Z = lamp.y / ppm, Y = groundAt(lamp.x, lamp.y) + L3.liftM;
        dummy.position.set(X, Y, Z);
        dummy.scale.set(rM * 2, 1, rM * 2);
        dummy.updateMatrix();
        pools.setMatrixAt(n, dummy.matrix);
        halo.setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
        // multiplicados, los pozos que se montan se COMPONEN: repartidos entre los n que caen juntos, (1 + a/n)^n no pasa
        // de e^a, o sea el suelo se aclara a lo sumo `e^poolAlpha` veces aunque haya diez lámparas encima
        color.copy(halo).multiplyScalar(L3.poolAlpha * strength / around(lamp));
        pools.setColorAt(n, color);
        const d = (X - eye.x) ** 2 + (Z - eye.z) ** 2;
        ranked.push({ d, X, Y, Z, rM, rgb, h: (spec.stand25?.heightM ?? L3.defaultHeightM) });
        n++;
      }
      pools.count = n;
      pools.instanceMatrix.needsUpdate = true;
      if (pools.instanceColor) pools.instanceColor.needsUpdate = true;
      // las más cercanas al ojo, luces de verdad: alumbran lo que se levanta
      ranked.sort((a, b) => a.d - b.d);
      near.forEach((light, i) => {
        const r = ranked[i];
        if (!r) { light.intensity = 0; return; }
        light.position.set(r.X, r.Y + r.h * 0.85, r.Z);
        light.color.setRGB(r.rgb[0] / 255, r.rgb[1] / 255, r.rgb[2] / 255);
        light.distance = r.rM * L3.reachK + r.h;
        light.intensity = L3.pointIntensity * strength;
      });
    },
  };
}
