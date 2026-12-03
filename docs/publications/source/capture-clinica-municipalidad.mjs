// node docs/publications/source/capture-clinica-municipalidad.mjs http://localhost:8736 <carpeta> [toma]
// La captura usa el Canvas y los portones del juego. Requiere Vite dev, Playwright y FFmpeg.
import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";

const [origin, out, only] = process.argv.slice(2);
const takes = ["clinica-lateral", "clinica-galeria", "clinica-adoquin", "muni-norte-sur", "muni-tunel", "clinica-portones", "olas"];
if (!origin || !out || (only && !takes.includes(only))) {
  throw new Error(`Indique la URL de Vite, la carpeta de salida y, opcionalmente, una toma: ${takes.join(", ")}`);
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

async function captureSurf() {
  const url = new URL("/reel-audio", origin).href;
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: "<button>Olas</button>" }));
  await page.goto(url);
  await page.evaluate(async () => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (node, ...args) {
      if (node === this.context.destination) {
        window.surfOutput = this.context.createMediaStreamDestination();
        connect.call(this, window.surfOutput);
      }
      return connect.call(this, node, ...args);
    };
    const { sfx } = await import("/src/game/audio.js");
    window.recordSurf = async () => {
      sfx.waves(1);
      const recorder = new MediaRecorder(window.surfOutput.stream);
      return new Promise((resolve) => {
        recorder.ondataavailable = async ({ data }) => resolve(Array.from(new Uint8Array(await data.arrayBuffer())));
        recorder.start();
        setTimeout(() => recorder.stop(), 10_000);
      });
    };
  });
  await page.getByRole("button", { name: "Olas" }).click();
  const bytes = await page.evaluate(() => window.recordSurf());
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-af",
    "highpass=f=75,loudnorm=I=-18:TP=-3:LRA=8", "-ar", "48000", join(out, "olas.wav")], { input: Buffer.from(bytes) });
}

async function captureTunnel() {
  const G = window.Game, S = G.state, W = window.WORLD2D;
  const { tunnelAt, tunnelFloor, tunnelGradeAlong, tunnelLength, tunnelPoints, tunnelSection } =
    await window.importGameModule("/src/game/municipalTunnel.js");
  const { render } = await window.importGameModule("/src/render/Renderer.js");
  const output = document.createElement("canvas");
  const original = document.querySelector("#game-canvas");
  output.width = original.width; output.height = original.height;
  const paste = output.getContext("2d");
  const start = tunnelPoints[0], end = tunnelPoints.at(-1);
  await W.ready(...start);
  G.setCaptureView("driver");
  for (let frame = 0; !document.querySelector("#game-perspective") && frame < 300; frame++) {
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  const scene = document.querySelector("#game-perspective");
  if (!scene) throw new Error("No se abrió la cámara de grabación WebGL");
  G.setCaptureView(null);
  S.attract = false;
  S.pendingOrder = S.carrying = null;
  S.cam.rot = 0;
  S.cam.shake = 0;
  S.cam.zoom = 1.48;
  Object.assign(S.p, { a: 0, x: start[0] - 9, y: start[1], vx: 0, vy: 0, speed: 0 });
  Object.assign(S.cam, { x: S.p.x, y: S.p.y });
  const smooth = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const middle = (a, b, t) => a.map((n, i) => lerp(n, b[i], t));
  const cubic = (points, t) => {
    const [a, b, c, d] = points;
    const ab = middle(a, b, t), bc = middle(b, c, t), cd = middle(c, d, t);
    return middle(middle(ab, bc, t), middle(bc, cd, t), t);
  };
  const approach = [[start[0] - 14, start[1] - 38], [start[0] - 19, start[1] - 12],
    [start[0] - 9, start[1] + 1.3], start];
  const exit = [end, [end[0] + 0.4, end[1] + 19],
    [end[0] + 22, end[1] + 19.5], [end[0] + 80, end[1] + 19.5]];
  const approachPx = 47, exitPx = 82;
  const frames = 255;
  const surface = (distance) => {
    if (distance < 0 || distance > tunnelLength) {
      const [x, y] = distance < 0 ? cubic(approach, Math.max(0, 1 + distance / approachPx))
        : cubic(exit, Math.min(1, (distance - tunnelLength) / exitPx));
      return [x, y, W.groundZAt(x, y)];
    }
    const q = tunnelSection(distance);
    return [q.x, q.y, tunnelFloor(W, q)];
  };
  const headingAt = (s) => {
    const a = surface(s - 1), b = surface(s + 1);
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  const [x0, y0, z0] = surface(-approachPx);
  Object.assign(S.p, { x: x0, y: y0, a: headingAt(-approachPx), vx: 0, vy: 0, speed: 0 });
  Object.assign(S.cam, { x: x0, y: y0, zoom: 3.65 });
  S.zM = z0;
  let view = false;
  for (let frame = 0; frame < frames; frame++) {
    const seconds = frame / 30;
    const distance = lerp(-approachPx + 0.01, tunnelLength + exitPx - 0.01, frame / (frames - 1));
    const [x, y, zM] = surface(distance);
    const delta = headingAt(distance) - S.p.a;
    S.p.a += Math.atan2(Math.sin(delta), Math.cos(delta)) * 0.32;
    S.p.vx = (x - S.p.x) * 30; S.p.vy = (y - S.p.y) * 30;
    Object.assign(S.p, { x, y, speed: Math.hypot(S.p.vx, S.p.vy) });
    S.inMunicipalTunnel = distance > 0 && distance < tunnelLength;
    S.zM = zM;
    const sample = S.inMunicipalTunnel ? tunnelAt(x, y) : null;
    S.grade = sample ? tunnelGradeAlong(sample, S.p.a) : 0;
    const level = smooth(-34, 39, distance) * (1 - smooth(tunnelLength + 10, tunnelLength + 58, distance));
    const aim = surface(distance + 15 * level);
    const tail = surface(distance - 23);
    const lowAngle = Math.atan2(tail[1] - aim[1], tail[0] - aim[0]);
    const overheadAngle = Math.PI / 2;
    const turn = (lowAngle - overheadAngle + 2 * Math.PI) % (2 * Math.PI);
    const orbit = overheadAngle + turn * level;
    const radius = lerp(0.7, Math.hypot(tail[0] - aim[0], tail[1] - aim[1]), level);
    const overhead = (S.cam.vh || 960) / (2 * S.cam.zoom * W.PX_PER_M * Math.tan(Math.PI * 66 / 360));
    const eye = [aim[0] + Math.cos(orbit) * radius, aim[1] + Math.sin(orbit) * radius,
      lerp(zM + overhead, tail[2] + 2.62, level)];
    const target = [aim[0], aim[1], lerp(zM, aim[2] + 1.08, level)];
    S.cam.x = aim[0];
    S.cam.y = aim[1];
    const desired = distance > -45 && distance < tunnelLength + 59;
    if (desired) G.setCaptureView({ eye, aim: target });
    else if (view) G.setCaptureView(null);
    view = desired;
    render(10 + seconds);
    const opacity = Number(original.style.opacity || 1);
    if (opacity < 1) paste.drawImage(scene, 0, 0, output.width, output.height);
    if (opacity > 0) {
      paste.globalAlpha = opacity;
      paste.drawImage(original, 0, 0, output.width, output.height);
      paste.globalAlpha = 1;
    }
    await window.writeReelFrame(output.toDataURL("image/jpeg", 0.9));
  }
  S.inMunicipalTunnel = false;
  return { crossings: [], end: frames / 30 };
}

async function captureTake(take) {
  const G = window.Game, S = G.state, W = window.WORLD2D;
  const { updateGates, resetGates } = await window.importGameModule("/src/game/gates.js");
  const { render } = await window.importGameModule("/src/render/Renderer.js");
  const ppm = W.PX_PER_M;
  const { cx, cy, ang, slope, hw, hh } = W.PARCELS.find((p) => p.id === "hist_sanrafael");
  const at = (u, v) => {
    const x = u - hw / ppm + slope * (v - hh / ppm), y = v - hh / ppm;
    return [cx + ppm * (x * Math.cos(ang) - y * Math.sin(ang)),
            cy + ppm * (x * Math.sin(ang) + y * Math.cos(ang))];
  };

  const clinic = [[106, 64.75], [46, 64.75], [46, 52], [40, 40], [26.02, 38],
    [26.02, -11.36], [-9, -11.36], [-9, 40.35],
    [26.02, 40.35], [40, 40.35], [46, 52], [46, 64.75], [106, 64.75]].map(([u, v]) => at(u, v));
  const routes = {
    "clinica-lateral": { points: [[28415, 19640], [28915, 19610]], duration: 5.5, zoom: 1.07 },
    "clinica-galeria": { points: [[28815, 19581], [28858, 19602]], duration: 3.5, zoom: 2.8 },
    "clinica-adoquin": { points: [[28944, 19620], [28944, 19405]], duration: 2.4, zoom: 2.7 },
    "muni-norte-sur": { points: [[28872, 19095], [28872, 19348]], duration: 4.5, zoom: 1.75 },
    "clinica-portones": { points: clinic, zoom: 2.0, ride: true },
  };
  const r = routes[take];
  const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const toward = (a, b, d) => mix(a, b, Math.min(0.4, d / distance(a, b)));
  const path = [r.points[0]];
  for (let i = 1; i < r.points.length - 1; i++) {
    const b = r.points[i], a = toward(b, r.points[i - 1], 5 * ppm), c = toward(b, r.points[i + 1], 5 * ppm);
    for (let step = 0; step <= 10; step++) {
      const f = step / 10;
      path.push(mix(mix(a, b, f), mix(b, c, f), f));
    }
  }
  path.push(r.points.at(-1));
  const lengths = path.map((p, i) => i ? distance(p, path[i - 1]) : 0);
  const total = lengths.reduce((a, b) => a + b, 0);
  let segment = 1, before = 0;
  const pointAt = (d) => {
    while (segment < path.length - 1 && d > before + lengths[segment]) before += lengths[segment++];
    return mix(path[segment - 1], path[segment], Math.min(1, (d - before) / lengths[segment]));
  };

  const gates = G.gates.list().filter((g) => g.id.startsWith("hist_sanrafael:"));
  const crossings = [], sides = new Map();
  const expected = ["av2:entra", "c13:sale", "paseo:entra", "av2:sale"];
  let edge = 0;
  resetGates();
  await W.ready(28680, 19450, 1250, 1250);
  S.attract = !r.ride;
  S.cam.rot = 0;
  S.cam.shake = 0;
  S.cam.zoom = r.zoom;
  [S.cam.x, S.cam.y] = path[0];
  [S.p.x, S.p.y] = path[0];
  S.p.a = Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]);
  const canvas = document.querySelector("#game-canvas");
  const dt = 1 / 30;
  let d = 0, t = 0;
  while (d < total) {
    if (r.ride) {
      const nearest = Math.min(...gates.map((g) => Math.hypot(g.mx - S.p.x, g.my - S.p.y) / ppm));
      const speed = 5.3 + 17.7 * Math.max(0, Math.min(1, (nearest - 10) / 8));
      d = Math.min(total, d + speed * ppm * dt);
      const [x, y] = pointAt(d);
      const heading = Math.atan2(y - S.p.y, x - S.p.x);
      const diff = heading - S.p.a;
      S.p.a += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 12);
      Object.assign(S.p, { x, y, vx: Math.cos(heading) * speed * ppm, vy: Math.sin(heading) * speed * ppm });
      const surface = W.surfaceAt(x, y);
      if (surface !== 3 && surface !== 7) throw new Error(`La moto sale de la calzada (${surface}) en ${x.toFixed(1)}, ${y.toFixed(1)}`);
      updateGates(dt, S.p);
      for (const g of gates) {
        const dx = x - g.mx, dy = y - g.my;
        const side = Math.sign(dx * g.inx + dy * g.iny);
        const lateral = Math.abs(dx * g.dx + dy * g.dy);
        if (side && sides.has(g.id) && sides.get(g.id) !== side && lateral < g.span * 0.45) {
          const event = g.id.split(":").at(-1) + (side > 0 ? ":entra" : ":sale");
          if (event !== expected[edge++] || G.gates.open(g.id) < 0.9 || G.gates.collide({ ...S.p })) {
            throw new Error(`Cruce inesperado o cerrado: ${event}, apertura ${G.gates.open(g.id)}`);
          }
          crossings.push([event, t.toFixed(2)]);
        }
        if (side) sides.set(g.id, side);
      }
      S.cam.x += (x - S.cam.x) * Math.min(1, dt * 6);
      S.cam.y += (y - S.cam.y) * Math.min(1, dt * 6);
      const zoom = r.zoom + 1.25 * Math.max(0, 1 - nearest / 15);
      S.cam.zoom += (zoom - S.cam.zoom) * Math.min(1, dt * 7);
    } else {
      const f = Math.min(1, t / r.duration);
      d = total * (f - 0.08 * Math.sin(2 * Math.PI * f));
      [S.cam.x, S.cam.y] = pointAt(d);
    }
    render(20 + t);
    await window.writeReelFrame(canvas.toDataURL("image/jpeg", 0.90));
    t += dt;
  }
  if (r.ride && crossings.length !== expected.length) throw new Error(JSON.stringify({ expected, crossings }));
  return { crossings, end: t };
}

async function captureVideos() {
  await page.addInitScript(() => {
    localStorage.setItem("churchill_intro_seen_v1", "1");
    localStorage.setItem("churchill_lang_v1", "es");
  });
  await page.goto(new URL("?canvas&capture3d", origin).href);
  await page.waitForSelector(".title-page", { state: "attached" });
  await page.addStyleTag({ content: ".ui-layer { display: none !important; }" });
  let encoder;
  await page.exposeFunction("writeReelFrame", async (jpeg) => {
    if (!encoder.stdin.write(Buffer.from(jpeg.split(",")[1], "base64"))) await once(encoder.stdin, "drain");
  });
  await page.evaluate(async () => {
    const G = window.Game;
    G.setAttract(false);
    G.setCaptureView(null);
    G.startExplore({ vehicleKey: "scooter" });
    G.state.paused = true;
    window.__perfFlags = { minimap: false, compass: false };
    // Vite can append a timestamp after HMR. Use the same module instance as the game.
    window.importGameModule = (path) => {
      const loaded = performance.getEntriesByType("resource").find(({ name }) => new URL(name).pathname === path);
      return import(loaded?.name ?? path);
    };
    const { setDayCycle } = await window.importGameModule("/src/game/daynight.js");
    setDayCycle(true, 0.38);
    // Each frame gets an explicit render below, paired with its simulation time.
    window.requestAnimationFrame = () => 0;
  });

  for (const take of only ? [only] : takes.slice(0, -1)) {
    console.log(`Grabando ${take}`);
    const output = join(out, `${take}.mp4`);
    const temporary = join(out, `${take}.part.mp4`);
    encoder = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "pipe:0",
      "-an", "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", temporary],
      { stdio: ["pipe", "ignore", "inherit"] });
    const encoded = once(encoder, "close");
    try {
      const result = await page.evaluate(take === "muni-tunel" ? captureTunnel : captureTake, take);
      encoder.stdin.end();
      const [code] = await encoded;
      if (code !== 0) throw new Error(`FFmpeg terminó con código ${code} en ${take}`);
      await rename(temporary, output);
      console.log(take, `${result.end.toFixed(2)} s`, result.crossings);
    } catch (error) {
      encoder.stdin.end();
      await encoded.catch(() => {});
      await rm(temporary, { force: true });
      throw error;
    }
  }
}

try {
  if (only !== "olas") await captureVideos();
  if (!only || only === "olas") await captureSurf();
  if (errors.length) throw new Error(errors.join("\n"));
} finally {
  await browser.close();
}
