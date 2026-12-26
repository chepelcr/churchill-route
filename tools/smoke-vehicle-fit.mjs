// Contra Vite dev. Mide la silueta dibujada al girar el visor y el espacio
// libre de las cabinas con los mismos avatares que usa el tráfico.
import { chromium } from "playwright";
import { onboard } from "./lib/onboarded.mjs";
import actors from "../src/assets/actors.json" with { type: "json" };
import vehicles from "../src/assets/vehicles.json" with { type: "json" };

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await onboard(page);
  await page.goto(process.argv[2] || "http://localhost:8734/");
  await page.waitForFunction(() => window.Game?.state?.player?.avatar);
  const { shots, cabins } = await page.evaluate(async ({ traffic, drivers }) => {
    const [{ mountVehicle, riderBox }, { createAvatarLayer }, { modelNow }, { riderPose, scaledDriver }, { FREE_K }, { Group }] = await Promise.all([
      import("/src/render/three/vehicleTurntable.js"), import("/src/render/three/avatars.js"),
      import("/src/avatar/index.js"), import("/src/render/c2d/people3d.js"),
      import("/src/avatar/index.js"), import("/node_modules/three/build/three.module.js"),
    ]);
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:static;width:320px;height:180px";
    document.body.appendChild(canvas);
    const view = mountVehicle(canvas), gl = canvas.getContext("webgl2");
    const parent = new Group(), people = createAvatarLayer(parent), owner = {};
    const player = Game.state.player, original = player.avatar;
    let shots = 0, cabins = 0;
    for (const look of [original, { ...original, height: 2, accessories: [{ id: "hat" }] },
      { ...original, height: 2, hair: { ...original.hair, style: "afro" }, accessories: [{ id: "santa", color: "#cc283a" }] }]) {
      player.avatar = look;
      modelNow(look);
      for (const [key, v] of Object.entries({ ...Game.VEHICLES, ...traffic })) {
        if (!v.driver?.roofM) continue;
        const k = v.realM ? FREE_K : 1, d = scaledDriver(v.driver, k);
        const pose = riderPose(null, owner, look, d, drivers, 1, 1, null, 0, 0);
        people.begin();
        const ready = people.draw(owner, look, { ...pose, X: 0, Y: pose.baseM, Z: 0, facing: 0, seatY: pose.seatM });
        if (!ready) throw Error("El avatar de prueba aún no está listo. Reiniciá Vite.");
        people.end();
        parent.updateMatrixWorld(true);
        const top = riderBox({ profile: look, o: { ...pose, X: 0, Y: pose.baseM, Z: 0 } }).max.y;
        if (!(top > d.seatM && top < v.driver.roofM * k)) throw Error(key + " cabeza a " + top);
        cabins++;
      }
      for (const key of ["bici", "scooter", "pickup"]) {
        view.update(key, Game.VEHICLES[key]);
        // El lienzo se lee en el mismo cuadro, antes de que se vacíe el búfer.
        canvas.setPointerCapture = () => {};
        canvas.dispatchEvent(new PointerEvent("pointerdown"));
        const { width: w, height: h } = canvas, pixels = new Uint8Array(w * h * 4);
        for (let i = 0; i < 8; i++) {
          canvas.dispatchEvent(new PointerEvent("pointermove", { clientX: i * 56 }));
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          let first = h, last = -1;
          for (let j = 0; j < w * h; j++) if (pixels[j * 4 + 3]) {
            first = Math.min(first, Math.floor(j / w));
            last = Math.max(last, Math.floor(j / w));
          }
          if (first < h * 0.04 || last >= h * 0.96 || last - first < h * 0.35) {
            throw Error(key + " giro " + i + " filas " + first + "–" + last + " de " + h);
          }
          shots++;
        }
      }
    }
    view.dispose();
    return { shots, cabins };
  }, { traffic: actors.actors.traffic.kinds, drivers: vehicles.driver3d });
  console.log(shots, "vistas y", cabins, "cabinas OK");
} finally {
  await browser.close();
}
