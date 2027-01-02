// Contra Vite. Se mide el PCM estéreo que llega a la salida de Web Audio, sin
// altavoces ni conexión a una emisora. La persona está en el sendero al fondo de la isla.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL("/ride-mix", process.argv[2] || "http://localhost:8736/");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  const page = await browser.newPage();
  await page.route(url.href, (route) => route.fulfill({ contentType: "text/html", body: "<title>Iriria</title>" }));
  await page.goto(url.href);
  const result = await page.evaluate(async () => {
    const hz = 44100, duration = 17, audio = new OfflineAudioContext(2, duration * hz, hz);
    // Programar los cuadros en la línea de tiempo del contexto fuera de línea.
    let time = 0;
    window.AudioContext = function () {
      return new Proxy(audio, { get(ctx, key) {
        if (key === "state") return "running";
        if (key === "currentTime") return time;
        const v = ctx[key];
        return typeof v === "function" ? v.bind(ctx) : v;
      } });
    };
    performance.setResourceTimingBufferSize(3000);
    const { feriaSounds, isleSounds } = await import("/src/game/feriaSound.js");
    // Vite puede agregar una versión a cada dependencia. Usar las mismas
    // instancias del mezclador y del tren que está moviendo feriaSounds.
    const load = (path) => import(performance.getEntriesByType("resource").find((r) => new URL(r.name).pathname === path)?.name ?? path);
    const { WORLD2D: W } = await load("/src/world2d/index.js");
    const { sfx } = await load("/src/game/audio.js");
    const { rideAt, motionOf } = await load("/src/game/feriaRides.js");
    const { coasterTrack } = await load("/src/game/coasterTrack.js");
    const { isleOf } = await load("/src/domain/isle.js");
    const { fromIsle, isleLevel } = await load("/src/game/isleWalk.js");
    const A = W.ATTRACTIONS.find((a) => a.kind === "iriria"), { V, rot } = rideAt(A);
    await W.ready(A.x, A.y, 1600, 1200);
    const T = coasterTrack(V), G = isleOf(V), M = motionOf(A, V, 0);
    const radial = (q) => Math.hypot(...q.p.slice(0, 2));
    const far = T.rows.reduce((a, b) => radial(a) > radial(b) ? a : b);
    const close = (q) => Math.hypot(...q.p.map((v, i) => v - far.p[i]));
    const walk = G.trails.find((t) => t.id === "norte").rows.reduce((a, b) => close(a) < close(b) ? a : b);
    const [x, y] = fromIsle(...walk.p), up = walk.p[2];
    const listener = { x, y, up, isleZ: isleLevel() + up, yaw: rot + Math.atan2(far.f[1], far.f[0]) - Math.PI / 2 };
    const center = T.rows.indexOf(far) * T.L / T.N + V.cars * V.coaster.gapM / 2;
    window.dispatchEvent(new Event("pointerdown"));
    M.sim = true;
    M.s = center;
    const step = 1 / 30;
    for (let i = 0; i < 6 / step; i++) M.s -= T.at(M.s - V.cars * V.coaster.gapM / 2).v * step;
    for (let i = 0; i < 16 / step; i++) {
      time = i * step;
      if (time >= 15) { sfx.quiet(); break; }
      M.v = T.at(M.s - V.cars * V.coaster.gapM / 2).v;
      M.s += M.v * step;
      feriaSounds(listener, step, null, time);
      isleSounds(listener, step);
    }
    const data = await audio.startRendering(), L = data.getChannelData(0), R = data.getChannelData(1);
    const rms = (a, t, end) => {
      let sum = 0;
      for (let i = t * hz; i < end * hz; i++) sum += a[i] ** 2;
      return Math.sqrt(sum / ((end - t) * hz));
    };
    const band = (start, end) => [rms(L, start, end), rms(R, start, end)];
    let peak = 0;
    for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    return { stationM: radial(walk), trackM: close(walk), peak, before: band(3, 5), pass: band(5, 7),
      after: band(7, 9), rear: band(12, 14), quiet: band(16, 17) };
  });
  console.log(result);
  assert.ok(result.stationM > 155 && result.trackM < 12);
  assert.ok(result.peak < 1 && Math.min(...result.pass) > 0.01);
  assert.ok(result.before[0] > 1.25 * result.before[1] && result.after[1] > 1.25 * result.after[0]);
  assert.ok(Math.min(...result.rear) > 0.0001 && Math.max(...result.quiet) < 0.0001);

  // Escuchar el set en vivo por el mezclador local y verificar los dos
  // controles por separado. Nunca conectar la transmisión externa.
  await page.reload();
  const dj = await page.evaluate(async () => {
    // Derivaciones de sólo lectura después del volumen general y del de música.
    let output;
    const meters = [], connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...args) {
      if (dest === this.context.destination) output = this;
      if (dest === output || this === output) {
        const meter = this.context.createAnalyser();
        meter.fftSize = 4096;
        connect.call(this, meter);
        // …y cada oído por aparte
        const split = this.context.createChannelSplitter(2);
        meter.sides = [0, 1].map((i) => { const side = this.context.createAnalyser(); side.fftSize = 4096; connect.call(split, side, i); return side; });
        connect.call(this, split);
        meters.push(meter);
      }
      return connect.call(this, dest, ...args);
    };
    performance.setResourceTimingBufferSize(3000);
    const { feriaSounds, isleSounds } = await import("/src/game/feriaSound.js");
    const load = (path) => import(performance.getEntriesByType("resource").find((r) => new URL(r.name).pathname === path)?.name ?? path);
    const { WORLD2D: W } = await load("/src/world2d/index.js");
    const { sfx } = await load("/src/game/audio.js");
    const { bandSpots, djSpeakers, djLevelAt, djLevel, stageSound } = await import("/src/game/djSound.js");
    const { setStageAct } = await load("/src/game/stageAct.js"), { speakersOf } = await load("/src/domain/feriaPosts.js");
    const { fromIsle, isleLevel } = await load("/src/game/isleWalk.js");
    const ride = (kind) => W.ATTRACTIONS.find((a) => a.kind === kind);
    const wheel = ride("rueda"), cars = ride("chocones"), towers = djSpeakers(ride("dj"));
    sfx.setDjStream(null);
    window.dispatchEvent(new Event("pointerdown"));
    AudioNode.prototype.connect = connect;
    const music = meters[1 + Object.keys(sfx.mix.buses).indexOf("music")];
    const samples = new Float32Array(music.fftSize);
    const peak = (meter) => {
      meter.getFloatTimeDomainData(samples);
      return samples.reduce((v, x) => Math.max(v, Math.abs(x)), 0);
    };
    const power = (meter) => { meter.getFloatTimeDomainData(samples); return samples.reduce((n, x) => n + x * x, 0) / samples.length; };
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const run = async (a, id) => {
      let djPeak = 0, mixedPeak = 0;
      for (let i = 0; i < 48; i++) {
        const room = feriaSounds(a, 1 / 30, id, performance.now() / 1000);
        sfx.dj(djLevel(a), room);
        await wait(34);
        djPeak = Math.max(djPeak, peak(music));
        mixedPeak = Math.max(mixedPeak, peak(meters[0]));
      }
      return { ...sfx.mix, djPeak, mixedPeak };
    };
    const prior = (a) => Math.max(...towers.map((q) => djLevelAt(Math.hypot(a.x - q.x, a.y - q.y) / W.PX_PER_M)));
    const atWheel = await run(wheel, wheel.id), atCars = await run(cars, cars.id);
    const path = Array.from({ length: 31 }, (_, i) => djLevel({
      x: wheel.x + (cars.x - wheel.x) * i / 30, y: wheel.y + (cars.y - wheel.y) * i / 30,
    }));
    const line = djLevel({ x: wheel.x, y: wheel.y + W.PX_PER_M * 12 });
    // UNA TORRE DE ESQUINA toca lo que suene en la tarima, sea la orquesta o DJ Urtech, y llega por su lado: a la derecha de quien mira al oeste
    const F = W.FERIA[0], tower = speakersOf(F).find((q) => q.corner && q.x > F.cx && q.y < F.cy), foot = { x: tower.x, y: tower.y + 5 * W.PX_PER_M }, corner = {};
    for (const act of ["orchestra", "dj"]) {
      setStageAct(act);
      let left = 0, right = 0, n = 0;
      for (let i = 0; i < 400 && n < 60; i++) {
        const heard = stageSound(foot, Math.PI);
        sfx.dj(heard.level, 1, heard);
        await wait(34);
        const [l, r] = music.sides.map(peak); if (Math.max(l, r) > 0.005) n++;
        if (n > 20) { left = Math.max(left, l); right = Math.max(right, r); }
      }
      corner[act] = { left, right };
    }
    // DE CERCA TOCA LA ORQUESTA, NO LOS PARLANTES: a un lado de la tarima, todos los músicos quedan de un mismo oído; al darse vuelta, del otro
    setStageAct("orchestra");
    const spots = bandSpots(ride("dj")), mid = { x: spots.reduce((n, p) => n + p.x, 0) / spots.length, y: spots.reduce((n, p) => n + p.y, 0) / spots.length };
    const wing = [...spots].sort((a, b) => Math.hypot(b.x - mid.x, b.y - mid.y) - Math.hypot(a.x - mid.x, a.y - mid.y))[0], d = Math.hypot(wing.x - mid.x, wing.y - mid.y);
    const beside = { x: wing.x + (wing.x - mid.x) / d * 5 * W.PX_PER_M, y: wing.y + (wing.y - mid.y) / d * 5 * W.PX_PER_M }, across = Math.atan2(wing.y - mid.y, wing.x - mid.x) - Math.PI / 2, near = [];
    for (const yaw of [across, across + Math.PI]) {
      let l = 0, r = 0, n = 0, want = null, gain = 0, pa = 0;
      for (let i = 0; i < 400 && n < 75; i++) {
        const heard = stageSound(beside, yaw); want = heard.band.reduce((q, v, k) => (q[k % 2] += v * v, q), [0, 0]).map(Math.sqrt);
        sfx.dj(heard.level, 1, heard); await wait(34);
        const m = sfx.mix; if (m.djNear > 0.9 * m.djNearGoal && Math.max(...music.sides.map(peak)) > 0.005) n++;
        if (n > 25) { const [a, b] = music.sides.map(power); l += a; r += b; gain = m.djNear; pa = m.dj; }
      }
      near.push({ left: Math.sqrt(l), right: Math.sqrt(r), want, gain, pa, song: sfx.mix.djSong });
    }
    setStageAct(null);
    sfx.setMusicVolume(0); await wait(320);
    const onlyRides = sfx.mix.buses, muted = peak(music);
    sfx.setMusicVolume(1); sfx.setSfxVolume(0); await wait(320);
    const onlyDj = sfx.mix.buses;
    const [x, y] = fromIsle(-90, 80);
    const cave = isleSounds({ x, y, isleZ: isleLevel() + 1 }, 3);
    return { original: [prior(wheel), prior(cars)], newLevel: [djLevel(wheel), djLevel(cars)],
      musicPeak: [atWheel.djPeak, atCars.djPeak], totalPeak: [atWheel.mixedPeak, atCars.mixedPeak], muted,
      gain: [atWheel.dj, atCars.dj], line, between: Math.min(...path), stage: djLevel(towers[0]),
      outside: djLevel({ x: 0, y: 0 }), corner, near, cave, onlyRides, onlyDj };
  });
  console.dir(dj, { depth: 4 });
  assert.ok(Math.min(...dj.musicPeak) > 0.005 && Math.max(...dj.totalPeak) < 1 && dj.muted < 0.001);
  assert.ok(Math.min(...dj.gain) > 0.3 && dj.line > 0.45 && dj.between > 0.45);
  assert.ok(dj.stage === 1 && dj.outside === 0 && dj.cave === 0);
  for (const [who, q] of Object.entries(dj.corner)) assert.ok(q.left > 0.005 && q.right > 1.3 * q.left, `la torre de la esquina no suena por su lado con ${who}: ${JSON.stringify(q)}`);
  for (const q of dj.near) {
    assert.ok(q.gain > 0.3 && q.pa < q.gain / 2, `de cerca siguen mandando los parlantes: ${JSON.stringify(q)}`);
    const i = q.want[0] > q.want[1] ? "left" : "right", o = i === "left" ? "right" : "left"; assert.ok(q[i] > 1.5 * q[o], `los músicos no suenan por su lado: ${JSON.stringify(q)}`);
  }
  assert.ok((dj.near[0].left - dj.near[0].right) * (dj.near[1].left - dj.near[1].right) < 0, "al darse vuelta cambian de oído");
  assert.ok(dj.onlyRides.music < 0.001 && dj.onlyRides.ambience > 0.99);
  assert.ok(dj.onlyDj.music > 0.99 && dj.onlyDj.ambience < 0.001);
} finally {
  await browser.close();
}
