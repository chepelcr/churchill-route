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
    const { parkWalkFloor, parkFooting, updateParkWalk, openPhoto, closePhoto, resetPhoto, orbitParkWalk, zoomParkWalk } = await import("/src/game/parkWalk.js");
    const { occupied, changingSeats } = await import("/src/game/villaGuests.js");
    const { visit, updateVisit, ridePhase, advanceVisitors, lighting, ringBell, leaveRide, wishes, boardwalkFloor, railBlocked, accessRails, nearby } = await import("/src/game/villa.js");
    const { exitWaypoints } = await import("/src/game/carouselExit.js");
    const { onPromenade } = await import("/src/game/strollers.js");
    const { SURFACE } = await import("/src/game/surfaces.js");
    const { mounts, isSleigh, rideDuration, seatPose, berth, exitAngle, exitLane, rideAngle, boarding } = await import("/src/domain/carousel.js");
    const item = villa().fixtures.find(it => it.kind === "carousel"), scene = villa().nativity;
    await W.ready(item.x, item.y, 1000, 1000);
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    const step = () => advanceVisitors(0.1, parkWalkFloor);
    const guests = () => pedestrians.filter(p => p.villaGuest && !p.dead);
    const place = W.CENTRO.places.find(p => p.id === "mora");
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
    for (let f = 0; f < 4200; f++) {
      const before = ridePhase(item), seats = people.map(p => p.slot);
      step();
      const angle = ridePhase(item);
      if (before === angle) still++; else moving++;
      const taken = new Set();
      for (const [i,p] of people.entries()) {
        check(Number.isFinite(p.x + p.y + p.ang + p.baseM), "invalid visitor");
        if (p.slot != null) {
          check(!taken.has(p.slot), "duplicate seat");
          taken.add(p.slot);
          if (seats[i] == null) board++;
        } else {
          if (seats[i] != null) exit++;
          if (p.activity) activities.add(p.activity);
          if (p.wait > 0 && +local(p,scene)[1] < -4 && Math.abs(+local(p,scene)[0]) < 2) visits.add(p.seed);
          if (!parkFooting(p.x,p.y)) gaps.set(p.path.length + "/" + p.next, [local(p,place),local(p,scene)]);
        }
      }
      check(mounts.some((_, i) => isSleigh(i) && !occupied(i)), "no accessible seat");
    }
    console.log(JSON.stringify({board,exit,still,moving,visits:[...visits],activities:[...activities],gaps:[...gaps]}));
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
      // en silla se embarca por la salida: la montura espera allí y vuelve allí
      const dock = exitAngle(r), atDock = seatPose(slot, rideAngle(slot, 0, boarding, r, dock), r);
      check(Math.abs(Math.atan2(atDock.v, atDock.u) - dock) < 1e-6, "accessible berth");
      check(Math.cos(rideAngle(slot, 0, rideDuration, r, dock) + slot * 2 * Math.PI / mounts.length - dock) > 0.999999, "accessible exit");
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
        // la escalera no es para la silla: se aborda arriba de la rampa de la salida
        check(!nearby(walk), "wheelchair boards from the stairs");
        Object.assign(walk.actor, offset(item, exitLane, item.widthM / 2 + 0.9));
        check(nearby(walk) === item, "wheelchair cannot board from the exit ramp");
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
    const { designs, duration, bellRadius } = await import("/src/domain/villaLights.js");
    const fixture = kind => villa().fixtures.find(p => p.kind === kind);
    const bell = fixture("villa-bell"), mail = fixture("christmas-mail");
    check(villa().fixtures.filter(p => p.kind === "villa-garden").length === 6, "garden count");
    check(!ringBell(walk), "remote bell");
    const { villaTour } = await import("/src/render/cameras/villaTour.js");
    const { steps, entryLane, stairEnd } = await import("/src/domain/villaAccess.js");
    const workshop = fixture("lantern-workshop");
    for (const f of [item, workshop, mail]) {
      const edges = accessRails(f);
      check(edges.length === (f === item ? 8 : 2), "missing handrails");
      for (const {from,to} of edges) {
        const p = offset(f, (from[0]+to[0])/2, (from[1]+to[1])/2);
        check(railBlocked(p.x,p.y,0.2) && !parkFooting(p.x,p.y), "rail crossing");
      }
    }
    const radius = item.widthM/2;
    const [,start] = entryLane(radius), end = stairEnd(radius);
    const stairLevels = new Set();
    for (let n = 0; n < 80; n++) {
      const p = offset(item,0.38,start+(end-start)*(n+0.5)/80);
      stairLevels.add(boardwalkFloor(p.x,p.y).toFixed(4));
    }
    check(stairLevels.size === steps, "missing step");
    // la entrada del carrusel es sólo escalera: a pie se aborda arriba; la silla no la sube (sube por la salida)
    state.player.avatar.wheelchair.enabled = false;
    Object.assign(walk.actor, offset(item, 0.4, start + 0.6));
    check(!nearby(walk), "boarding from the foot of the stairs");
    Object.assign(walk.actor, offset(item, 0.4, -radius - 1.1));
    check(nearby(walk) === item, "carousel interaction");
    let riser = 0;
    for (let n = 1; n <= 120; n++) {
      const p = offset(item, -0.6, start + (end - start) * n / 120), q = offset(item, -0.6, start + (end - start) * (n - 1) / 120);
      riser = Math.max(riser, parkWalkFloor(p.x, p.y) - parkWalkFloor(q.x, q.y));
    }
    check(riser > 0.03 && riser <= 0.29, "stairs climbable on foot but not in a chair " + riser);
    for (const [ref,u,a,b] of [[workshop,0,4.5,1.95],[mail,0,4.5,1.24]]) {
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
    check(villa().fixtures.filter(p => p.kind === "villa-strand").length === 14, "strand count");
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
    const draft = { ...designs[0], id: 1, name: "Paseo", power: 1.4, pulse: true, glow: "#ffdcaa" };
    check(economy.draftLantern(1,draft) && loadProgress().holiday.lanterns[0].draft.name === "Paseo", "draft");
    check(!economy.saveLantern({ ...draft, power: 42 }) && !economy.saveLantern({ ...draft, trim: "bad" }), "bad kit");
    check(economy.saveLantern(draft) && economy.saveLantern({ ...designs[2], id: 2 }, false), "save kit");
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
    state.villaClock = startTime+duration;
    check(!lighting(), "lights did not finish");
    economy.saveLantern(null);
    delete walk.postcard;
    walk.palette = 2;
    check(ringBell(walk) && lighting().color === designs[2].color, "free palette");
    state.villaClock += duration;
    const original = walk.actor.ang;
    walk.lookPitch = 0.29;
    state.walkZoom = 0.8;
    openPhoto(walk);
    orbitParkWalk(200, -300); zoomParkWalk(4);
    check(state.walkZoom === 2 && walk.lookPitch < -1.39 && !ringBell(walk), "landscape");
    walk.photo.subject = true;
    resetPhoto(walk);
    check(walk.actor.ang === walk.lookYaw + Math.PI && state.walkZoom === 1, "portrait");
    closePhoto(walk);
    check(!walk.photo && state.walkZoom === 0.8 && walk.actor.ang === original && walk.lookPitch === 0.29, "restore");
    // Retiro del catálogo mientras el jugador estaba en la pasarela.
    Object.assign(walk.actor, offset(item,0,-6.45), { ph: 0 });
    state.player.avatar = (await import("/src/avatar/index.js")).DEFAULT_AVATAR;
    walk.visit = { id: item.id, start: { ...walk.actor }, ride: true };
    walk.stride = walk.gait = 0;
    villa().end = 0;
    check(lamps().length===islandCorners.length, "permanent lamps");
    check(!parkFooting(walk.actor.x,walk.actor.y), "path should have expired");
    updateParkWalk(0.016);
    check(!walk.visit && parkFooting(walk.actor.x,walk.actor.y), "guest trapped after season");
    return { board, exit, still, moving, nativity: visits.size, tickets: 6, lanterns: 2, lights: 2, approaches: 8, steps, maxRise, colors: sequence.size, strollers: strollers.length };
  });
  assert.deepEqual(errors, []);
  console.log(report);
} finally {
  await browser.close();
}
