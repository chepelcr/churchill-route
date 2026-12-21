// Medir píxeles de la escena, no solo cuántas lámparas registró el juego.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", port: 0, watch: null, hmr: false } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM, args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage();
  const html = await server.transformIndexHtml("/lights.html",
    '<body><script type="module">import * as three from "three"; window.three = three;</script></body>');
  await page.route("**/lights.html", route => route.fulfill({ contentType: "text/html", body: html }));
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port + "/lights.html");
  await page.waitForFunction(() => !!window.three);
  const results = await page.evaluate(async () => {
    const T = window.three;
    const { createLampLights } = await import("/src/render/three/lights3d.js");
    const { registerLampSource } = await import("/src/render/c2d/nightlights.js");
    const { tuning } = await import("/src/game/tuning.js");
    const { PX_PER_M: ppm, LAMP_POOL_R } = await import("/src/domain/units.js");
    const renderer = new T.WebGLRenderer();
    renderer.setSize(32, 32);
    const scene = new T.Scene(), lights = createLampLights(scene, renderer);
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    camera.up.set(0, 0, -1);
    const floor = new T.Mesh(new T.PlaneGeometry(4, 4), lights.apply(new T.MeshLambertMaterial({ color: 0x808080 })));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const x = 112, z = 35;
    camera.position.set(x, 18, z);
    camera.lookAt(x, 0, z);
    // Una luminaria tras más de 360, lejos del ojo y fuera del eje central.
    const lamp = (a, b) => ({ x: a * ppm, y: b * ppm, type: "warm", r: 9 * ppm, heightM: 6 });
    const row = Array.from({ length: 400 }, (_, i) => lamp(i % 20 - 10, Math.floor(i / 20) - 10));
    const last = { ...lamp(x, z), r: LAMP_POOL_R, heightM: 4.5 };
    let bulbs = [];
    registerLampSource(() => [...row, last, ...bulbs]);
    const gl = renderer.getContext(), pixel = new Uint8Array(4);
    function sample(eyeX, height, strength = 1) {
      const eye = { x: eyeX, z }, r = 160 * ppm;
      const view = { x0: eyeX * ppm - r, y0: -r, x1: eyeX * ppm + r, y1: r };
      lights.update({ view, strength, eye, groundAt: () => 0, ppm });
      floor.position.set(x, height, z);
      renderer.render(scene, camera);
      gl.readPixels(16, 16, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return pixel[0];
    }
    const far = sample(0, 0), face = sample(0, 1.8), above = sample(0, 10);
    const walk = Array.from({ length: 113 }, (_, i) => sample(i, 0));
    const profiles = [];
    for (const heightM of [4.5, 7.5]) {
      last.heightM = heightM;
      for (const quality of ["alta", "media", "baja"]) {
        tuning.resolution = quality;
        const read = (eyeX) => [0, 4, 8, 12, 16, 20, 24, 27].map(d => {
          last.y = (z + d) * ppm;
          return sample(eyeX, 0);
        });
        profiles.push({ heightM, quality, remote: read(0), nearby: read(x) });
      }
    }
    last.y = z * ppm;
    const off = sample(x, 0, 0);
    last.intensity = 0;
    const disabled = sample(0, 0);
    // El foco más alto no atraviesa las gradas. La misma luz alcanza la
    // pared a su altura en cualquier vista, sin ocupar un SpotLight.
    const star = { ...lamp(x, z), decor: true, baseM: 3, heightM: 9, r: 4 * ppm, rgb: [255, 0, 0], intensity: 0.54 };
    bulbs = [star];
    const volume = {
      ground: sample(x, 0), hair: sample(x, 7), edge: sample(x, 9),
      near: sample(x, 12), far: sample(0, 12), day: sample(x, 12, 0),
    };
    bulbs = [{ ...star, rgb: [0, 255, 255] }];
    volume.teal = sample(x, 12);
    volume.green = pixel[1];
    const small = { ...star, heightM: 8, r: 2 * ppm, rgb: [0, 255, 0] };
    bulbs = [star, small];
    volume.overlap = sample(x, 12);
    volume.overlapGreen = pixel[1];
    bulbs = [star];
    volume.restored = sample(x, 12);
    volume.strayGreen = pixel[1];
    bulbs = [];
    volume.end = sample(x, 12);
    volume.endGreen = pixel[1];
    const jump = Math.max(...walk.slice(1).map((v, i) => Math.abs(v - walk[i])));
    return { volume, profiles, far, face, above, minimum: Math.min(...walk), near: walk.at(-1), jump, off, disabled };
  });
  console.log(JSON.stringify(results));
  const v = results.volume;
  assert.equal(v.ground + v.hair + v.day + v.teal + v.end + v.endGreen, 0, "stray light from ornaments");
  assert.ok(v.edge > 0 && v.edge < v.near && v.near < 128 && v.green > 50, "falloff, overexposure or wrong color");
  assert.equal(v.near, v.far, "ornament depends on view");
  assert.ok(v.overlapGreen > 0 && v.overlap === v.near, "overlapping lights interfere");
  assert.ok(v.restored === v.near && !v.strayGreen, "local updates leave a color behind");
  for (const { remote, nearby } of results.profiles) {
    for (const values of [remote, nearby]) {
      assert.ok(values[0] > 85 && values[2] > 58 && values[4] > 24, "weak street lighting");
      assert.ok(values.slice(1, -1).every((v, i) => v < values[i]), "light should fall with distance from the lamp");
      assert.equal(values.at(-1), 0);
    }
    assert.ok(remote.every((v, i) => Math.abs(v - nearby[i]) < 7), "lighting follows the viewer");
  }
  assert.ok(results.far > 50 && results.face > 50 && results.minimum > 50, "distant lamp went dark");
  assert.ok(results.jump < 8, "light popped when the nearest sources changed");
  assert.equal(results.above, 0, "light projected above the lamp");
  assert.equal(results.off, 0, "light texture survived daylight");
  assert.equal(results.disabled, 0, "disabled lamp");
} finally {
  await browser.close();
  await server.close();
}
