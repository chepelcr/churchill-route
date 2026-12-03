// node docs/publications/source/capture-clinica-municipalidad.mjs http://localhost:8736 <carpeta> [toma]
// La captura usa el Canvas y los portones del juego. Requiere Vite dev, Playwright y FFmpeg.
import { chromium } from "playwright";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";

const [origin, out, only, mode] = process.argv.slice(2);
const check = mode === "--check";
const takes = ["clinica-lateral", "clinica-galeria", "clinica-adoquin", "muni-norte-sur", "muni-tunel", "clinica-portones", "recorrido-continuo", "olas"];
if (!origin || !out || (only && !takes.includes(only)) || (mode && (!check || only !== "recorrido-continuo"))) {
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

const clinicRouteM = [[106, 64.75], [46, 64.75], [46, 52], [40, 40], [26.02, 38],
  [26.02, -11.36], [-9, -11.36], [-9, 40.35],
  [26.02, 40.35], [40, 40.35], [46, 52], [46, 64.75], [106, 64.75]];

async function captureTunnel({ take, clinicRouteM, check }) {
  const continuous = take === "recorrido-continuo";
  const G = window.Game, S = G.state, W = window.WORLD2D;
  const { tunnelAt, tunnelFloor, tunnelGradeAlong, tunnelLength, tunnelPoints, tunnelSection } =
    await window.importGameModule("/src/game/municipalTunnel.js");
  const { render } = await window.importGameModule("/src/render/Renderer.js");
  const { updateGates, resetGates } = await window.importGameModule("/src/game/gates.js");
  const { setDayCycle, nightLevel } = await window.importGameModule("/src/game/daynight.js");
  const output = document.createElement("canvas");
  const original = document.querySelector("#game-canvas");
  output.width = original.width; output.height = original.height;
  const paste = output.getContext("2d");
  const start = tunnelPoints[0], end = tunnelPoints.at(-1);
  await W.ready(...start);
  if (!check) G.setCaptureView("driver");
  for (let frame = 0; !check && !document.querySelector("#game-perspective") && frame < 300; frame++) {
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  const scene = document.querySelector("#game-perspective");
  if (!check && !scene) throw new Error("No se abrió la cámara de grabación WebGL");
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
  const exit = continuous ? [end, [end[0] + 0.4, end[1] + 22],
    [end[0] - 27, end[1] + 22], [end[0] - 70, end[1] + 24.5]]
    : [end, [end[0] + 0.4, end[1] + 19], [end[0] + 22, end[1] + 19.5], [end[0] + 80, end[1] + 19.5]];
  const approachPx = 47, exitPx = 82;
  const tunnelFrames = continuous ? 175 : 255;
  const frames = continuous ? 770 : tunnelFrames;
  const clipEnds = { tunnel: tunnelFrames / 30, clinic: 16.9, ride: frames / 30 };
  const crossings = [], gates = G.gates.list().filter(g => g.id.startsWith("hist_sanrafael:"));
  const gateSides = new Map(), expected = ["av2:entra", "c13:sale", "paseo:entra", "av2:sale"];
  const lane = (x, y) => W.surfaceAt(x, y);
  const nearestGate = (v) => Math.min(...gates.map(g => Math.hypot(v[0] - g.mx, v[1] - g.my))) / W.PX_PER_M;
  const { cx, cy, ang, slope, hw, hh } = W.PARCELS.find(p => p.id === "hist_sanrafael");
  const clinic = clinicRouteM.map(([u, v]) => {
    const x = u - hw / W.PX_PER_M + slope * (v - hh / W.PX_PER_M), y = v - hh / W.PX_PER_M;
    return [cx + W.PX_PER_M * (x * Math.cos(ang) - y * Math.sin(ang)),
      cy + W.PX_PER_M * (x * Math.sin(ang) + y * Math.cos(ang))];
  });

  // La velocidad baja antes de cada portón. La posición y la apertura usan el
  // mismo reloj de trayecto, aun cuando los enlaces se aceleren para el reel.
  const buildRoute = (points, watchGates) => {
    const path = [points[0]], distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (let i = 1; i < points.length - 1; i++) {
      const [prev, b, next] = points.slice(i - 1, i + 2);
      const a = middle(b, prev, Math.min(0.4, 14 / distance(b, prev)));
      const c = middle(b, next, Math.min(0.4, 14 / distance(b, next)));
      for (let j = 0; j <= 10; j++) {
        const f = j / 10;
        path.push(middle(middle(a, b, f), middle(b, c, f), f));
      }
    }
    path.push(points.at(-1));
    const samples = [{ point: path[0], time: 0 }];
    let time = 0;
    for (let i = 1; i < path.length; i++) {
      const length = distance(path[i - 1], path[i]), steps = Math.max(1, Math.ceil(length / 2));
      for (let j = 1; j <= steps; j++) {
        const point = middle(path[i - 1], path[i], j / steps);
        const speed = watchGates ? lerp(5.1, 42, smooth(10, 20, nearestGate(point))) : 25;
        time += length / (steps * speed * W.PX_PER_M);
        const surface = lane(...point);
        if (surface !== 3 && surface !== 7) throw new Error(`El recorrido sale de la calzada (${surface}) en ${point.map(n => n.toFixed(1))}`);
        samples.push({ point, time });
      }
    }
    return { samples, time };
  };
  const routeAt = (route, t) => {
    const time = Math.max(0, Math.min(route.time, t));
    const i = route.samples.findIndex(s => s.time >= time);
    if (i <= 0) return route.samples[0].point;
    const a = route.samples[i - 1], b = route.samples[i];
    return middle(a.point, b.point, (time - a.time) / (b.time - a.time || 1));
  };
  await W.ready(28680, 19450, 1400, 1450);
  resetGates();
  const throughClinic = continuous && buildRoute([exit.at(-1), [28741, 19377], ...clinic], true);
  const around = continuous && buildRoute([clinic.at(-1), [28635, 19382], [28797, 19372],
    [28778, 19215], [28759, 19062], [28942, 19045], [28958, 19361], [28970, 19726],
    [28852, 19731], [28653, 19743]], false);
  let routeTime = 0, nightAt = null;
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
    const distance = lerp(-approachPx + 0.01, tunnelLength + exitPx - 0.01,
      Math.min(1, frame / (tunnelFrames - 1)));
    const inTown = continuous && frame >= tunnelFrames;
    let pose = surface(distance), yaw = headingAt(distance);
    const deltaT = 1 / 30;
    if (inTown) {
      const inClinic = seconds < clipEnds.clinic;
      const route = inClinic ? throughClinic : around;
      const startT = inClinic ? clipEnds.tunnel : clipEnds.clinic;
      const duration = (inClinic ? clipEnds.clinic : clipEnds.ride) - startT;
      const time = (seconds - startT) * route.time / duration;
      const pos = routeAt(route, time), ahead = routeAt(route, time + 0.055), back = routeAt(route, time - 0.055);
      yaw = Math.atan2(ahead[1] - back[1], ahead[0] - back[0]);
      pose = [...pos, W.groundZAt(...pos)];
      const gateDt = inClinic ? Math.max(deltaT, time - routeTime) : deltaT;
      routeTime = time;
      updateGates(gateDt, { x: pos[0], y: pos[1] });
      for (const g of gates) {
        const dx = pos[0] - g.mx, dy = pos[1] - g.my;
        const side = Math.sign(dx * g.inx + dy * g.iny), lateral = Math.abs(dx * g.dx + dy * g.dy);
        if (side && gateSides.has(g.id) && gateSides.get(g.id) !== side && lateral < g.span * 0.45) {
          const event = g.id.split(":").at(-1) + (side > 0 ? ":entra" : ":sale");
          if (event !== expected[crossings.length] || G.gates.open(g.id) < 0.9 || G.gates.collide({ x: pos[0], y: pos[1], vx: 0, vy: 0 })) {
            throw new Error(`Cruce inesperado o cerrado: ${event}, apertura ${G.gates.open(g.id)}`);
          }
          crossings.push([event, +seconds.toFixed(2)]);
        }
        if (side) gateSides.set(g.id, side);
      }
    }
    const [x, y, zM] = pose;
    const delta = yaw - S.p.a;
    S.p.a += Math.atan2(Math.sin(delta), Math.cos(delta)) * 0.32;
    if (continuous) {
      const hour = lerp(0.23, 0.55, smooth(0, 13.3, seconds)) + 0.24 * smooth(10.3, 23.0, seconds);
      setDayCycle(true, hour);
      if (nightAt === null && nightLevel() >= 0.5) nightAt = +seconds.toFixed(2);
    }
    S.p.vx = (x - S.p.x) * 30; S.p.vy = (y - S.p.y) * 30;
    Object.assign(S.p, { x, y, speed: Math.hypot(S.p.vx, S.p.vy) });
    S.inMunicipalTunnel = !inTown && distance > 0 && distance < tunnelLength;
    S.zM = zM;
    const sample = S.inMunicipalTunnel ? tunnelAt(x, y) : null;
    S.grade = sample ? tunnelGradeAlong(sample, S.p.a) : 0;
    const level = smooth(-26, 39, distance) * (1 - smooth(tunnelLength + 10, tunnelLength + 58, distance));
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
    if (inTown) {
      const inClinic = seconds < clipEnds.clinic;
      const ahead = inClinic ? 12 : 28;
      const sea = smooth(21.8, 25.0, seconds);
      const frameZoom = inClinic ? lerp(2.1, 3.15, 1 - smooth(4, 19, nearestGate([x, y]))) : lerp(1.8, 1.62, sea);
      S.cam.x += (x + Math.cos(S.p.a) * ahead - S.cam.x) * 0.27;
      S.cam.y += (y + Math.sin(S.p.a) * ahead + 150 * sea - S.cam.y) * 0.27;
      S.cam.zoom += (frameZoom - S.cam.zoom) * 0.15;
    } else {
      S.cam.x = aim[0];
      S.cam.y = aim[1];
    }
    if (check) continue;
    // El fundido toma la misma planta, zoom y rumbo arriba. Siempre se
    // actualiza la toma hasta que deja de verse, incluso durante la salida.
    const blend = !inTown
      ? smooth(-45, -12, distance) * (1 - smooth(tunnelLength + 46, tunnelLength + 80, distance))
      : 0;
    if (blend > 0 || view) G.setCaptureView({ eye, aim: target, blend });
    else if (frame > 0) G.setCaptureView(null);
    view = blend > 0;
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
  if (continuous && crossings.length !== expected.length) throw new Error(JSON.stringify({ expected, crossings }));
  return { crossings, nightAt, end: frames / 30 };
}

async function captureTake({ take, clinicRouteM }) {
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

  const clinic = clinicRouteM.map(([u, v]) => at(u, v));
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
    const tunnelTake = take === "muni-tunel" || take === "recorrido-continuo";
    if (check) {
      console.log(await page.evaluate(captureTunnel, { take, clinicRouteM, check }));
      continue;
    }
    console.log(`Grabando ${take}`);
    const output = join(out, `${take}.mp4`);
    const temporary = join(out, `${take}.part.mp4`);
    encoder = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "pipe:0",
      "-an", "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", temporary],
      { stdio: ["pipe", "ignore", "inherit"] });
    const encoded = once(encoder, "close");
    try {
      const result = await page.evaluate(tunnelTake ? captureTunnel : captureTake, { take, clinicRouteM, check });
      encoder.stdin.end();
      const [code] = await encoded;
      if (code !== 0) throw new Error(`FFmpeg terminó con código ${code} en ${take}`);
      await rename(temporary, output);
      console.log(take, `${result.end.toFixed(2)} s`, result.crossings, result.nightAt != null ? `noche: ${result.nightAt}s` : "");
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
