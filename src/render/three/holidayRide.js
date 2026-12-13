import { Color, DoubleSide, Group, MeshBasicMaterial, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderTarget } from "three";
import { Faces } from "./geometry.js";
import { meshRig } from "./rigMesh.js";
import { choices, mounts, seatPose, sleighFloor, orbit, platform } from "../../domain/carousel.js";
import { holidaySeat, gate, pole, sleighSeat } from "../c2d/holidaySeats.js";
import { mirrorPanels } from "../c2d/christmasCarousel.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

function piece(material, paint) {
  const faces = new Faces(), rig = meshRig(faces, 0, 0, 0, 1, 0);
  paint(rig);
  rig.flush();
  const mesh = faces.mesh(material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// Un solo atlas con las cuatro vistas interiores. Se hornea al construir el carrusel.
// Cada espejo refleja el rayo de la cámara hacia la órbita y consulta la plaza correspondiente.
function reflection(renderer, models, radius) {
  const scene = new Scene(), basic = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  const atlas = new WebGLRenderTarget(256 * choices.length, 384);
  for (const [i, model] of models.entries()) {
    const m = model.clone();
    m.material = basic;
    m.position.x = (i + 0.5) * 2.6;
    scene.add(m);
  }
  const camera = new OrthographicCamera(0, choices.length * 2.6, 4, 0, 0.1, 10);
  camera.position.z = 5;
  const old = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
  try {
    renderer.setRenderTarget(atlas);
    renderer.setClearAlpha(0);
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(old);
    renderer.setClearAlpha(alpha);
    basic.dispose();
  }
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      atlas: { value: atlas.texture }, phase: { value: 0 }, radius: { value: radius * orbit },
      silver: { value: new Color(MATERIALS.seasons.villa.mirror) },
    },
    vertexShader: `
      varying vec3 ray, pt;
      void main() {
        pt = position;
        vec3 eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        ray = reflect(pt - eye, normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pt, 1.);
      }`,
    fragmentShader: `
      varying vec3 ray, pt;
      uniform sampler2D atlas;
      uniform float phase, radius;
      uniform vec3 silver;
      void main() {
        vec3 d = normalize(ray);
        float b = dot(pt.xz, d.xz);
        float a = max(0.0001, dot(d.xz, d.xz));
        float dist = (sqrt(b*b + a*(radius*radius-dot(pt.xz,pt.xz))) - b) / a;
        vec3 hit = pt + dist*d;
        float stepAngle = 6.283185307 / ${mounts.length}.0;
        float cell = (atan(hit.z, hit.x) - phase) / stepAngle;
        float slot = floor(cell + 0.5);
        float kind = mod(slot, ${choices.length}.0);
        float lift = kind == 3. ? 0. : 0.17 * (1. - cos(4. * (phase + slot*stepAngle)));
        vec2 uv = vec2(0.5 + (cell-slot)*stepAngle*radius / 2.6, (hit.y-lift)/4.);
        vec3 tint = silver * (0.68 + 0.26 * smoothstep(0.5,3.5,hit.y));
        if (all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
          vec4 mount = texture2D(atlas, vec2((kind+uv.x)/${choices.length}.0,uv.y));
          tint = mix(tint, mount.rgb, 0.81 * mount.a);
        }
        float sheen = smoothstep(0.95,1.,cos(7.*pt.y+10.*(pt.x+pt.z)));
        gl_FragColor = vec4(tint + 0.1 * sheen, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.addEventListener("dispose", () => atlas.dispose());
  return material;
}

export function createHolidayRide(renderer, material, radius) {
  const group = new Group();
  const models = choices.map(type => piece(material, R => holidaySeat(R, type)));
  const door = piece(material, gate), rod = piece(material, pole), bench = piece(material, sleighSeat);
  const glass = reflection(renderer, models, radius);
  const mirrors = piece(glass, R => mirrorPanels(R, radius, true));
  mirrors.castShadow = mirrors.receiveShadow = false;
  group.add(mirrors);
  const seats = mounts.map(type => {
    const root = new Group(), model = models[choices.indexOf(type)].clone();
    root.add(model);
    const flap = type === "sleigh" ? door.clone() : null;
    const seat = flap && bench.clone();
    if (flap) {
      flap.position.set(0, sleighFloor, -0.598);
      root.add(flap, seat);
    } else root.add(rod.clone());
    group.add(root);
    return { root, model, flap, seat };
  });
  // El disco gira con las varillas. Una banda interior deja libre la junta con el zócalo.
  const disc = piece(material, R => {
    const r = radius * 0.812;
    R.poly(R.circle([0,0,platform],[1,0,0],[0,1,0],r,64), MATERIALS.seasons.villa.berry);
    for (const { u, v } of mounts.map((_, i) => seatPose(i, 0, radius))) R.dot([u,v,platform],0.088,MATERIALS.seasons.villa.gold);
  });
  group.add(disc);
  return {
    group,
    update(phase, slot, open, wheelchair) {
      disc.rotation.y = -phase;
      glass.uniforms.phase.value = phase;
      seats.forEach(({ root, model, flap, seat }, i) => {
        const { u, v, angle, lift } = seatPose(i, phase, radius);
        root.position.set(u, 0, v);
        root.rotation.y = -angle;
        model.position.y = lift;
        if (seat) seat.visible = i !== slot || !wheelchair;
        if (flap) flap.rotation.x = i === slot ? -1.84 * open : 0;
      });
    },
    dispose() {
      for (const m of [...models, door, rod, bench, mirrors, disc]) m.geometry.dispose();
      glass.dispose();
    },
  };
}
