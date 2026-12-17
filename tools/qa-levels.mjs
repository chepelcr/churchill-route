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
    const { mounts, isSleigh, rideDuration, seatPose, berth, exitAngle, rideAngle, boarding } = await import("/src/domain/carousel.js");
    const item = villa().fixtures.find(it => it.kind === "carousel"), scene = villa().nativity;
    await W.ready(item.x, item.y, 1000, 1000);
    const {paths,deckHeight}=await import("/src/game/villa.js");
    const {reliefAt}=await import("/src/render/centroRelief.js");
    const land=p=>W.groundZAt(p.x,p.y)+reliefAt(p.x,p.y)-W.groundZAt(item.x,item.y)-reliefAt(item.x,item.y);
    for(const [x,a,b,w,axis] of paths(item)){
      console.log(x,a,b,w,axis);
      for(let i=0;i<=12;i++){
        const v=a+(b-a)*i/12;
        const h=deckHeight(item,x,a,b,v,axis);
        const l=Array.from({length:15},(_,i)=>land(axis?offset(item,v,x+(i-7)*w/14):offset(item,x+(i-7)*w/14,v)));
        console.log(...[v,h,Math.max(...l),l[0],l[7],l[14]].map(x=>x.toFixed(2)));
      }
    }
  })
}finally{await browser.close()}
