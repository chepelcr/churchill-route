// Vite de desarrollo con VITE_SEASONS_API_URL. Pasar como segundo argumento una respuesta v4 de /v1/seasons/active.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", m => { if (m.type() === "log") console.log(m.text()); });
  if (process.argv[3]) await page.route("**/v1/seasons/active*", route =>
    route.fulfill({ path: process.argv[3], contentType: "application/json" }));
  await page.route("**/villa-test.html", route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(new URL("villa-test.html", process.argv[2]).href);
  await page.evaluate(async () => {
    const seasons = await import("/src/content/seasons.js");
    window.seasons = seasons;
    seasons.startSeasonUpdates();
  });
  await page.waitForFunction(() => window.seasons.villa(), null, { timeout: 8000 });
  const report = await page.evaluate(async () => {
    const { villa, offset } = window.seasons;
    const { WORLD2D: W } = await import("/src/world2d/index.js");
    const { state, pedestrians } = await import("/src/game/state.js");
    const { loadProgress } = await import("/src/game/progress.js");
    const { parkWalkFloor, parkFooting, updateParkWalk, openPhoto, closePhoto, resetPhoto, framePhoto, orbitParkWalk, zoomParkWalk } = await import("/src/game/parkWalk.js");
    const { occupied, changingSeats, passengerGate } = await import("/src/game/villaGuests.js");
    const { visit, updateVisit, ridePhase, advanceVisitors, lighting, ringBell, updateBell, leaveRide, wishes, boardwalkFloor, railBlocked, accessRails, nearby } = await import("/src/game/villa.js");
    const { exitWaypoints } = await import("/src/game/carouselExit.js");
    const { onPromenade } = await import("/src/game/strollers.js");
    const { SURFACE } = await import("/src/game/surfaces.js");
    const { mounts, boardingEdge, isSleigh, rideDuration, seatPose, berth, exitAngle, rideAngle, boarding } = await import("/src/domain/carousel.js");
    const item = villa().fixtures.find(it => it.kind === "carousel"), scene = villa().nativity;
    await W.ready(item.x, item.y, 1000, 1000);
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    const step = () => advanceVisitors(0.1, parkWalkFloor);
    const guests = () => pedestrians.filter(p => p.villaGuest && !p.dead);
    const place = W.CENTRO.places.find(p => p.id === "mora");
    const yellow = W.visibleTiles(place.x0,place.y0,place.x1,place.y1).flatMap(t => t.trees)
      .find(t => t.k === "cana_fistula" && Math.hypot(t.x - item.x, t.y - item.y) < 7 * W.PX_PER_M);
    check(yellow && window.seasons.seasonTreeHidden(yellow), "tree over carousel");
    check(!villa().plantLights.some(p => Math.hypot(p.x - yellow.x, p.y - yellow.y) < 1.5), "orphan tree lights");
    // El mismo pase de suelo se usa en el lienzo puro y debajo de los modelos.
    const { drawSeasonShadows } = await import("/src/render/c2d/seasons.js");
    const { withCanvasContext } = await import("/src/render/c2d/gfx.js");
    const { setDayCycle } = await import("/src/game/daynight.js");
    const { sunShadow } = await import("/src/render/c2d/shadows.js");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const outlines = [], render = context.fill.bind(context);
    context.fill = path => outlines.push(path);
    const solids = window.seasons.seasonFixtures(place);
    for (const hour of [0.14, 0.43, 0.75]) {
      setDayCycle(true, hour);
      outlines.length = 0;
      withCanvasContext(context, () => drawSeasonShadows(place));
      if (hour === 0.75) {
        check(!outlines.length, "solar shadow at night");
        continue;
      }
      check(outlines.length === solids.length, "incomplete shadow pass");
      for (const kind of new Set(solids.map(p => p.kind))) {
        const i = solids.findIndex(p => p.kind === kind), obj = solids[i];
        context.resetTransform();
        context.clearRect(0, 0, 1024, 1024);
        context.translate(512 - obj.x, 512 - obj.y);
        render(outlines[i]);
        const data = context.getImageData(256,256,512,512).data;
        check(data.some((v,j) => j%4 === 3 && v), "empty shadow " + kind);
        if (kind === "christmas-tree") {
          const s = sunShadow(obj.heightM * 0.58);
          check(context.isPointInPath(outlines[i], 512 + s.dx, 512 + s.dy), "tree shadow against sun");
        }
      }
    }
    setDayCycle(false);
    state.weather = "sunny";
    const waypoints = exitWaypoints(item);
    check(waypoints.length === 4, "exit should have two bends");
    const [gate, bend, turnSouth, landing] = waypoints;
    check(turnSouth.x < bend.x && landing.y > turnSouth.y, "exit should turn west and then south");
    for (const [start, end] of [[gate, bend], [bend, turnSouth], [turnSouth, landing]]) {
      for (let i = 0; i <= 20; i++) {
        const x = start.x + (end.x - start.x) * i / 20;
        const y = start.y + (end.y - start.y) * i / 20;
        check(boardwalkFloor(x, y) !== null && parkFooting(x, y), "gap in carousel exit");
        check(W.surfaceAt(x, y) !== SURFACE.ACERA, "carousel exit reaches the sidewalk");
      }
    }
    // La línea central no detecta si el talud atraviesa las tablas junto a la baranda.
    const {paths,deckHeight} = await import("/src/game/villa.js");
    const {reliefAt} = await import("/src/render/centroRelief.js");
    const ground = p => W.groundZAt(p.x,p.y) + reliefAt(p.x,p.y);
    const base = ground(item);
    for (const [center,a,b,width,axis] of paths(item).slice(1)) {
      for (let i=0; i<=72; i++) {
        const along = a + (b-a)*i/72;
        const z = base + deckHeight(item,center,a,b,along,axis);
        for (let j=0; j<=16; j++) {
          const cross = center + width*(j/16-.5);
          const pt = axis === "u" ? offset(item,along,cross) : offset(item,cross,along);
          check(z-ground(pt)>.01,"césped en la salida del carrusel "+[center,i,j]);
        }
      }
    }
    const stepOff = { x: landing.x + (landing.x - turnSouth.x) / 4, y: landing.y + (landing.y - turnSouth.y) / 4 };
    check([landing, stepOff].every(({ x, y }) => onPromenade(place, x, y) && parkFooting(x, y)), "exit does not connect to the park path");
    function local(p, ref) {
      const a = ref.angle ?? ref.ang, c = Math.cos(a), s = Math.sin(a);
      const x = (p.x - (ref.x ?? ref.ox)) / W.PX_PER_M, y = (p.y - (ref.y ?? ref.oy)) / W.PX_PER_M;
      return [(x*c+y*s).toFixed(2),(y*c-x*s).toFixed(2)];
    }
    // Las tres pendientes deben admitir una silla hasta el sendero sur.
    const first = offset(item, 1.5, item.widthM/2 + 0.32);
    const route = [first, ...waypoints, stepOff];
    let maxRise=0;
    for (let i=1; i<route.length; i++) {
      const a=route[i-1], b=route[i];
      const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/W.PX_PER_M/0.032);
      let floor=parkWalkFloor(a.x,a.y);
      for (let k=1;k<=n;k++) {
        const x=a.x+(b.x-a.x)*k/n, y=a.y+(b.y-a.y)*k/n;
        const h=parkWalkFloor(x,y);
        maxRise=Math.max(maxRise,Math.abs(h-floor));
        check(parkFooting(x,y) && Math.abs(h-floor)<=0.03, "salida "+i+" paso "+k+" desnivel "+(h-floor));
        floor=h;
      }
    }
    const { parkObstacle } = await import("/src/game/parkObstacles.js");
    const { maintainStrollers, advanceStroller, paradePath } = await import("/src/game/strollers.js");
    for (const id of ["tanque","plataforma"]) {
      const building = place.structures.find(s=>s.id===id);
      for (const tier of building.tiers.filter(t=>t.pts && t.z0===0 && !t.facet)) {
        const pts=tier.pts;
        for (let i=0; i<pts.length; i+=2) {
          const j=(i+2)%pts.length;
          for (const f of [0,0.28,0.5,0.72]) {
            const px=pts[i]+(pts[j]-pts[i])*f, py=pts[i+1]+(pts[j+1]-pts[i+1])*f;
            for (let side=0;side<8;side++) {
              const x=px+Math.cos(side*Math.PI/4)*W.PX_PER_M*0.49;
              const y=py+Math.sin(side*Math.PI/4)*W.PX_PER_M*0.49;
              check(!parkFooting(x,y), "clipping at "+id);
            }
          }
        }
      }
    }
    const strollers=[];
    maintainStrollers(strollers,{x:place.ox,y:place.oy},20);
    check(strollers.length>=12, "park empty");
    for(let f=0;f<1200;f++) for(const peer of strollers) {
      advanceStroller(peer,0.1);
      check(!parkObstacle(place,peer.x,peer.y,W.PX_PER_M*0.55),"NPC inside structure");
    }
    check(paradePath(villa().route).length>2, "drummer missing");
    let board = 0, exit = 0, still = 0, moving = 0;
    const visits = new Set(), activities = new Set(), gaps = new Map();
    step();
    const people = guests();
    const initialQueue = people.filter(p => p.queueIndex != null);
    const arch = villa().fixtures.find(p => p.id === "salida-oeste-central");
    check(initialQueue.length >= 4 && +local(initialQueue[0], item)[1] < -8.62, "missing queue at ramp");
    check(initialQueue.slice(2).every(p => {
      const [across, along] = local(p, arch).map(Number);
      return across > 0 && across < arch.widthM / 2 && Math.abs(along) < arch.widthM * 0.41;
    }), "line must turn under one side of the tunnel");
    // El costado libre admite al jugador en silla con la fila formada.
    const savedWalk = state.parkWalk, savedPlayer = state.player;
    state.player = { avatar: { wheelchair: { enabled: true } } };
    state.parkWalk = { direct: true, actor: offset(item, -0.66, -12.1) };
    for (let n = 0; n <= 80; n++) {
      const p = offset(item, -0.66, -12 + n * 0.07);
      check(parkFooting(p.x, p.y, true), "queue blocked wheelchair at " + n);
      state.parkWalk.actor = p;
    }
    state.parkWalk = savedWalk;
    state.player = savedPlayer;
    const order = [...initialQueue];
    let minGap = Infinity, waiting = 0, arrived = 0, openGates = 0;
    for (let f = 0; f < 4200; f++) {
      const before = ridePhase(item), seats = people.map(p => p.slot);
      step();
      const angle = ridePhase(item);
      if (before === angle) still++; else moving++;
      // Un asiento reservado todavía puede pertenecer a alguien a pie.
      const line = people.filter(p => p.queueIndex != null);
      for (let i = 0; i < line.length; i++) {
        const p = line[i];
        for (const q of line.slice(i + 1)) minGap = Math.min(minGap, Math.hypot(p.x - q.x, p.y - q.y) / W.PX_PER_M);
        check(Math.abs(ground(p) + p.baseM - parkWalkFloor(p.x, p.y)) < 0.001, "visitor above ramp");
        if (p.slot != null) {
          check(!p.rider && parkFooting(p.x, p.y), "passenger left ramp");
          check(!line.some(q => q !== p && q.queueIndex === 0), "premature advance");
        }
      }
      const visitor = passengerGate();
      if (visitor && !visitor.rider?.seated && visitor.queueIndex == null) {
        const [u, v] = local(visitor, item).map(Number);
        if (Math.abs(v + boardingEdge(item.widthM / 2)) < 0.01 && Math.abs(u) < 0.01) {
          check(Math.abs(ground(visitor) + visitor.baseM - parkWalkFloor(visitor.x, visitor.y)) < 0.001, "floating at top");
          waiting++;
        } else if (waiting) {
          check(waiting >= 10, "did not wait for boarding");
          if (isSleigh(visitor.slot)) {
            check(visitor.gate === 1, "stepped toward a closed sleigh");
            openGates++;
          }
          arrived++;
          waiting = 0;
        }
      }
      const taken = new Set();
      for (const [i,p] of people.entries()) {
        check(Number.isFinite(p.x + p.y + p.ang + p.baseM), "invalid visitor");
        if (p.slot != null) {
          check(!taken.has(p.slot), "duplicate seat");
          taken.add(p.slot);
          if (seats[i] == null) {
            if (order.length) check(order.shift() === p, "overtaking in line");
            board++;
          }
        } else {
          if (seats[i] != null) exit++;
          if (p.activity) activities.add(p.activity);
          if (p.wait > 0 && +local(p,scene)[1] < -4 && Math.abs(+local(p,scene)[0]) < 2) visits.add(p.seed);
          if (!parkFooting(p.x,p.y)) gaps.set(p.path.length + "/" + p.next, [local(p,place),local(p,scene)]);
        }
      }
      check(mounts.some((_, i) => isSleigh(i) && !occupied(i)), "no accessible seat");
    }
    check(openGates > 0 && !order.length, "missing sleigh or stalled queue");
    check(minGap >= 1.49 && arrived >= board - 1, "spacing or boarding " + [minGap,arrived,board]);
    console.log(JSON.stringify({board,exit,still,moving,minGap,arrived,openGates,visits:[...visits],activities:[...activities],gaps:[...gaps]}));
    check(board > 5 && exit > 5 && moving > still && still > 100, "automatic cycle");
    check(visits.size >= 2 && activities.size === 2, "villa tour");
    check(!gaps.size, "invalid path");
    for (let slot = 0; slot < mounts.length; slot++) {
      const r = item.widthM / 2;
      const pose = seatPose(slot, berth(slot), r);
      check(Math.abs(pose.u) < 1e-6 && pose.v < 0, "entrance");
      const last = rideAngle(slot, 0, rideDuration, r);
      check(Math.cos(last + slot * 2 * Math.PI / mounts.length - exitAngle(r)) > 0.999999, "exit");
      check(Math.abs(rideAngle(slot, 0, boarding + 30, r) - berth(slot) - 4 * Math.PI) < 1e-6, "laps");
    }
    state.progress = loadProgress();
    state.progress.coins = 250;
    state.paused = false;
    state.player = { avatar: { wheelchair: { enabled: false } } };
    const walk = state.parkWalk = { phase: "walking", footHeightM: 0, actor: { ang: 0, ...offset(item,0,-6.45) } };
    for (let n = 0; n < 600 && !changingSeats(); n++) step();
    check(changingSeats(), "transfer missing");
    for (const invalid of [-1, 8, 0.5, null]) visit(walk, invalid);
    check(!walk.visit && state.progress.coins === 250, "invalid reservation");
    visit(walk, people.find(p => p.slot != null).slot);
    check(!walk.visit && state.progress.coins === 250, "charged occupied seat");
    for (const type of ["snow", "deer", "chestnut", "sleigh", "chair"]) {
      const chair = type === "chair";
      state.player.avatar.wheelchair.enabled = chair;
      Object.assign(walk.actor, offset(item,0,-6.45));
      if (chair) {
        // en silla también se aborda arriba de la rampa de la entrada
        check(nearby(walk) === item, "wheelchair cannot board from the entry ramp");
        visit(walk, 0); check(!walk.visit, "wheelchair on deer");
      }
      const slot = mounts.findIndex((m,i) => m === (chair ? "sleigh" : type) && !occupied(i));
      if (slot < 0) throw Error("no seat " + type);
      const coins = state.progress.coins;
      state.progress.coins = 24;
      visit(walk, slot);
      check(!walk.visit && state.progress.coins === 24, "insufficient credit");
      state.progress.coins = coins;
      visit(walk, slot); visit(walk, slot);
      if (type === "snow") check(walk.visit?.pending, "did not wait for NPC transfer");
      check(walk.visit && coins === state.progress.coins + 25, "price");
      let mounted = false;
      for (let i = 0; i < 550 && walk.visit; i++) {
        updateVisit(walk,0.1); step();
        check(!occupied(slot), "seat taken during trip");
        check(Number.isFinite(walk.footHeightM + walk.actor.ang), "invalid height");
        if (walk.visit?.rider?.seated === 1) mounted = true;
      }
      check(!walk.visit && mounted && parkFooting(walk.actor.x,walk.actor.y), "boarding or landing");
    }
    // Pedir bajar a mitad del giro conserva la plaza y alinea el trineo con la salida.
    state.player.avatar.wheelchair.enabled = false;
    Object.assign(walk.actor, offset(item,0,-6.45));
    const slot = mounts.findIndex((_, i) => isSleigh(i) && !occupied(i));
    visit(walk, slot);
    let braked = false;
    for (let i = 0; i < 300 && walk.visit; i++) {
      if (walk.visit.elapsed >= 7) leaveRide(walk);
      updateVisit(walk,0.1); step();
      if (walk.visit?.brake) braked = true;
      check(!occupied(slot), "early departure lost seat");
    }
    check(braked && !walk.visit && parkFooting(walk.actor.x, walk.actor.y), "early exit");
    const { economy } = await import("/src/game/economy.js");
    const { designs, lanternDesign, duration, bellRadius } = await import("/src/domain/villaLights.js");
    const fixture = kind => villa().fixtures.find(p => p.kind === kind);
    const bell = fixture("villa-bell"), mail = fixture("christmas-mail");
    check(villa().fixtures.filter(p => p.kind === "villa-garden").length === 6, "garden count");
    check(!ringBell(walk), "remote bell");
    const { villaTour } = await import("/src/render/cameras/villaTour.js");
    const { entryLane, rampEnd } = await import("/src/domain/villaAccess.js");
    const workshop = fixture("lantern-workshop");
    for (const f of [item, workshop, mail]) {
      const edges = accessRails(f);
      check(edges.length === (f === item ? 8 : f === mail ? 4 : 2), "missing handrails");
      for (const {from,to} of edges) {
        const p = offset(f, (from[0]+to[0])/2, (from[1]+to[1])/2);
        check(railBlocked(p.x,p.y,0.2) && !parkFooting(p.x,p.y), "rail crossing");
      }
    }
    const radius = item.widthM/2;
    const [,start] = entryLane(radius), end = rampEnd(radius);
    // la entrada es una rampa: sube pareja, sin peldaños, y a pie se aborda arriba, no al pie
    let rise = 0, previous = null;
    for (let n = 0; n <= 80; n++) {
      const p = offset(item,0.38,start+(end-start)*n/80), h = boardwalkFloor(p.x,p.y);
      if (previous != null) { check(h >= previous - 1e-9, "the entry ramp dips"); rise = Math.max(rise, h - previous); }
      previous = h;
    }
    check(rise < 0.03, "a step in the entry ramp " + rise);
    state.player.avatar.wheelchair.enabled = false;
    Object.assign(walk.actor, offset(item, 0.4, start + 0.6));
    check(!nearby(walk), "boarding from the foot of the ramp");
    // y se sube igual en silla: la misma rampa, por cualquier lado de su ancho
    state.player.avatar.wheelchair.enabled = true;
    for (const [ref,u,a,b] of [[item,-0.6,start-0.15,-6.43],[item,0.7,start-0.15,-6.43],[workshop,0,4.5,1.95],[mail,0,4.5,1.24]]) {
      let last;
      for (let n=0; n<=120; n++) {
        const p = offset(ref,u,a+(b-a)*n/120);
        const h = parkWalkFloor(p.x,p.y);
        check(parkFooting(p.x,p.y), ref.kind+" blocked ramp "+n);
        check(last == null || Math.abs(last-h) <= 0.03, ref.kind+" curb "+n+" "+(h-last));
        last = h;
        Object.assign(walk.actor,p);
      }
      check(nearby(walk) === ref, ref.kind+" interaction");
    }
    const lamps = () => window.seasons.seasonFixtures(place).filter(p=>p.kind==="villa-lamp");
    const { islandCorners } = await import("/src/domain/parkLamps.js");
    check(lamps().length === islandCorners.length, "lamp count");
    const { seasonLights } = await import("/src/render/seasonLights.js");
    const { nativityRoof } = await import("/src/domain/nativity.js");
    const sources = (items, time) => seasonLights(items, !!villa(),
      time == null ? null : { time, color: "#16cabc" }, W.groundZAt);
    const teal = l => l.rgb.join() === "22,202,188";
    check(sources(lamps()).every(l => l.rgb.join() === "255,255,255" && l.intensity < 0.3), "dim white corners");
    const ornament = kind => villa().fixtures.find(it => it.kind === kind);
    const cribLights = sources([scene]);
    const [u, v, height] = nativityRoof.star, at = offset(scene, u, v);
    check(cribLights.some(l => l.heightM === height && Math.hypot(l.x - at.x, l.y - at.y) < 0.001), "roof star offset");
    check(cribLights.every(l => l.decor && l.r <= 5 * W.PX_PER_M && Number.isFinite(l.heightM)), "overhead manger spot");
    check(cribLights.some(l => l.heightM < 2) && cribLights.some(l => l.heightM > 5 && l.heightM < 7), "rails or curtain dark");
    const tunnel = ornament("light-tunnel"), tank = ornament("tank-wreath"), tree = ornament("christmas-tree");
    const unlitTunnel = sources([tunnel]);
    const partial = sources([tunnel], tunnel.waveStart + 0.33);
    check(partial.some(teal) && !partial.every(teal) && partial.length > unlitTunnel.length, "tunnel lights out of phase");
    check(sources([tunnel], tunnel.waveStart + 1.2).every(teal), "wave did not reach end of tunnel");
    check(sources([tunnel], duration).every((l, i) => l === unlitTunnel[i]), "wave did not clear");
    const tankLights = sources([tank], 3);
    check(tankLights.every(teal) && tankLights.some(l => l.heightM > 17) && tankLights.some(l => l.heightM < 2), "tank lights");
    const tip = time => sources([tree], time).find(l => l.heightM > tree.heightM * 0.9);
    check(!teal(tip(16)) && teal(tip(18)) && !teal(tip(duration)), "tree star out of phase");
    const strands = villa().fixtures.filter(p => p.kind === "villa-strand");
    check(strands.length === 14, "strand count");
    const { bulbFalloff } = await import("/src/render/lightModel.js");
    const street = sources(strands), wave = sources(strands, 16);
    check(!sources(strands, 12).some(teal) && wave.every(teal) &&
      sources(strands, duration).every((l,i) => l === street[i]), "avenue wave timing");
    for (let j = 1; j < 6; j++) {
      const a = strands[j], b = strands[j + 7];
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      const level = lamps => lamps.reduce((sum, l) => sum + l.intensity * bulbFalloff(
        ((x - l.x)**2 + (y - l.y)**2 + ((l.heightM + l.baseM - W.groundZAt(x, y)) * W.PX_PER_M)**2) / (l.r*l.r)), 0);
      check(level(wave) > 0.2 && level(wave) > 1.6 * level(street), "avenue floor dark at " + j);
    }
    for (let j = 0; j < 8; j++) {
      const a = Math.PI * j / 4;
      const p = r => offset(bell, Math.cos(a)*r, Math.sin(a)*r);
      Object.assign(walk.actor,p(bellRadius+0.02));
      check(!ringBell(walk), "bell beyond radius");
      Object.assign(walk.actor,p(2.1));
      check(parkFooting(walk.actor.x,walk.actor.y) && ringBell(walk), "bell approach "+j);
      const show = walk.lights;
      check(show.gates.length === 7, "missing arch");
      const poses = new Set();
      for (let i = 0; i < duration*30; i++) {
        const pose = villaTour(show, i/30, W.PX_PER_M, W.groundZAt);
        check([...pose.eye,...pose.aim,pose.fovDeg].every(Number.isFinite), "invalid camera");
        poses.add(pose.eye.join());
      }
      check(poses.size > 500, "static tour");
      check([0,6,15].map(t=>villaTour(show,t,W.PX_PER_M,W.groundZAt,true).eye.join())
        .every((v,i,all)=>v===all[0]), "reduced motion");
      delete walk.lights;
    }
    state.progress.coins = 500;
    check(economy.buyHoliday("lantern") && economy.buyHoliday("lantern"), "second lantern");
    const draft = { ...lanternDesign(designs[0]), id: 1, name: "Paseo", power: 1.4, pulse: true, glow: "#ffdcaa" };
    check(economy.draftLantern(1,draft) && loadProgress().holiday.lanterns[0].draft.name === "Paseo", "draft");
    check(!economy.saveLantern({ ...draft, power: 42 }) && !economy.saveLantern({ ...draft, king: "bad" }), "bad kit");
    check(economy.saveLantern(draft) && economy.saveLantern({ ...lanternDesign(designs[2]), id: 2 }, false), "save kit");
    const saved = loadProgress().holiday;
    check(saved.active === 1 && !saved.lanterns[0].draft && saved.lanterns[0].pulse && saved.lanterns[1].ready, "kit state");
    Object.assign(walk.actor, offset(workshop,0,1.74));
    visit(walk,"lantern");
    check(walk.visit?.gift, "no handoff");
    for (let i=0;i<40;i++) updateVisit(walk,.1);
    check(!walk.visit && economy.holiday.active === 1 && !walk.postcard, "handoff changed kit");
    Object.assign(walk.actor, offset(mail,0,1.24));
    visit(walk, wishes[0]);
    for (let i = 0; i < 40; i++) updateVisit(walk,0.1);
    check(!walk.visit && walk.postcard.color === draft.color, "postcard");
    Object.assign(walk.actor, offset(bell,0,1.48));
    check(parkFooting(walk.actor.x,walk.actor.y) && !parkFooting(bell.x,bell.y), "bell access");
    state.villaClock = 31;
    check(ringBell(walk) && !ringBell(walk) && lighting().color === draft.color, "bell sequence");
    walk.bellChoice = designs[2];
    state.villaClock += 0.5;
    check(ringBell(walk) && lighting().color===designs[2].color && walk.postcard.color===draft.color,
      "explicit color with letter and equipped lantern");
    const sequence = new Set([lighting().color]);
    const startTime = lighting().start;
    for (let i=0;i<4;i++) {
      state.villaClock += 0.5;
      check(ringBell(walk) && lighting().start===startTime, "repeat restarted camera");
      sequence.add(lighting().color);
    }
    check(sequence.size===5 && walk.postcard.color===draft.color, "bell colors");
    const { bellAt } = await import("/src/domain/villaDelivery.js");
    const { handItems, band } = await import("/src/avatar/holiday.js");
    const drummer = { gear: band };
    const { sfx } = await import("/src/game/audio.js");
    const strike = sfx.strikeBell;
    let count = 0;
    sfx.strikeBell = () => count++;
    try {
      for (const side of [1, -1]) {
        if (side < 0) {
          Object.assign(walk.actor, offset(bell, .4, -1.55));
          check(ringBell(walk), "bell from the other side");
        }
        const start = walk.bellPull.start;
        for (const t of [.42, .54, .69, .76]) {
          state.villaClock = start + t;
          check(updateBell(walk), "bell gesture missing");
          const kit = handItems(drummer, walk);
          check(kit.drum && kit.hideRightStick, "drum must stay on with the right hand free");
          check(handItems(economy.holiday, walk).light?.id === 1, "lantern disappeared during pull");
          const [forward, h, right] = walk.bellPull.reach.R;
          const hand = offset({ ...walk.actor, angle:walk.actor.ang }, forward + .12, right);
          const grip = bellAt(t, side).grip, target = offset(bell, grip[0], grip[1]);
          check(Math.hypot(hand.x-target.x,hand.y-target.y) < .001 && Math.abs(h-grip[2]) < .001, "hand missed rope");
        }
        state.villaClock = start + 1.25;
        check(!updateBell(walk) && !walk.bellPull, "hand did not release rope");
        check(!handItems(drummer, walk).hideRightStick, "stick did not return after the pull");
        check(handItems(economy.holiday, walk).light?.id === 1, "pull changed the active lantern");
      }
      check(count === 2, "one sound per pull");
    } finally { sfx.strikeBell = strike; }
    Object.assign(walk.actor, offset(bell,0,1.48));
    state.villaClock = startTime+duration;
    check(!lighting(), "lights did not finish");
    economy.saveLantern(null);
    delete walk.postcard;
    walk.palette = 2;
    check(ringBell(walk) && lighting().color === designs[2].color, "free palette");
    state.villaClock += duration;
    const original = walk.actor.ang;
    walk.lookPitch = walk.cameraPitch = 0.29;
    walk.lookYaw = walk.cameraFacing = 0.4;
    state.walkZoom = 0.8;
    // la cámara de fotos es la de caminar: abrirla no mueve la vista, y se mueve con los mismos topes
    openPhoto(walk);
    check(walk.photo && walk.lookPitch === 0.29 && state.walkZoom === 0.8 && walk.actor.ang === original, "the photo keeps the walking view");
    orbitParkWalk(200, -300); zoomParkWalk(4);
    check(state.walkZoom === 2.4 && Math.abs(walk.lookPitch + 1.02) < 1e-9 && !ringBell(walk), "landscape");
    framePhoto(walk, true);
    check(walk.photo.subject && walk.actor.ang === walk.cameraFacing + Math.PI && walk.lookPitch === 0.08, "portrait");
    resetPhoto(walk);
    check(walk.lookYaw === 0.4 && state.walkZoom === 0.8, "recenter");
    framePhoto(walk, false);
    check(walk.actor.ang === original && walk.lookPitch === 0.29, "back to the walking view");
    closePhoto(walk);
    check(!walk.photo && state.walkZoom === 0.8 && walk.actor.ang === original && walk.lookPitch === 0.29, "restore");
    // Retiro del catálogo mientras el jugador estaba en la pasarela.
    Object.assign(walk.actor, offset(item,0,-6.45), { ph: 0 });
    state.player.avatar = (await import("/src/avatar/index.js")).DEFAULT_AVATAR;
    walk.visit = { id: item.id, start: { ...walk.actor }, ride: true };
    walk.stride = walk.gait = 0;
    villa().end = 0;
    check(!window.seasons.seasonTreeHidden(yellow), "tree still hidden after season");
    check(lamps().length===islandCorners.length, "permanent lamps");
    check(sources(lamps()).every(l => l.intensity === 1 && !l.rgb), "park lighting after the season");
    check(!parkFooting(walk.actor.x,walk.actor.y), "path should have expired");
    updateParkWalk(0.016);
    check(!walk.visit && parkFooting(walk.actor.x,walk.actor.y), "guest trapped after season");
    return { board, exit, still, moving, nativity: visits.size, tickets: 6, lanterns: 2, lights: 2, approaches: 8, rampRise: +rise.toFixed(4), maxRise, colors: sequence.size, strollers: strollers.length };
  });
  assert.deepEqual(errors, []);
  console.log(report);
} finally {
  await browser.close();
}
