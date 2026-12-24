import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { readFileSync } from "node:fs";
// La villa pública la empaca `vite.config.js` sólo en las ramas que se publican (GITHUB_REF); la prueba declara
// la misma temporada por su cuenta para no depender de en qué rama ni en qué máquina corre.
const season = JSON.parse(readFileSync(new URL("../tests/fixtures/villa-mora-v4.json", import.meta.url), "utf8")).seasons[0];
const server = await createServer({server:{host:"127.0.0.1",port:0,watch:null,hmr:false},
  define:{"import.meta.env.VITE_SEASONS_API_URL":JSON.stringify(""), "import.meta.env.VILLA_PUBLIC":JSON.stringify(season)}});
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
try {
  // [Date, Age, ¿nació?]: el Date del CDN es de cuándo guardó su copia, y Age lo que lleva guardada
  for (const [header, age, expected] of [
    ["Fri, 25 Dec 2026 01:59:50 GMT",0,false],
    ["Fri, 25 Dec 2026 02:00:00 GMT",0,true],
    ["Thu, 24 Dec 2026 12:54:04 GMT",47150,false],
    ["Thu, 24 Dec 2026 12:54:04 GMT",47160,true],
    [null,0,false],
    ["Thu, 07 Jan 2027 06:00:00 GMT",0,false],
  ]) {
    const page = await browser.newPage();
    await page.clock.setFixedTime(new Date("2026-12-26T12:00:00Z"));
    await page.route("**/calendario.html", r=>r.fulfill({contentType:"text/html",body:"<body></body>"}));
    await page.route("**/?villa-hora", r=>header ? r.fulfill({headers:{Date:header,Age:String(age)},body:""}) : r.abort());
    await page.goto("http://127.0.0.1:"+server.httpServer.address().port+"/calendario.html");
    const info = await page.evaluate(async()=>{
      const s = await import("/src/content/seasons.js");
      const stop = s.startSeasonUpdates();
      const initially = !!s.activeNativity()?.infant;
      await new Promise(r=>setTimeout(r,250));
      const info = [initially, !!s.activeNativity()?.infant, !!s.villa()];
      stop();
      return info;
    });
    assert.deepEqual(info,[false,expected,!header?.includes("Jan")]);
    await page.close();
  }
  console.log("Calendario de la villa verificado antes y después de las 8 de la noche, con la copia vieja del CDN, sin red y al terminar.");
} finally {
  await browser.close();
  await server.close();
}
