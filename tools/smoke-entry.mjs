// Prueba el HTML compilado, antes de que React o el service worker puedan ayudar.
//   node tools/smoke-entry.mjs http://localhost:8799/
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  const url = new URL("/?render=2d#garaje", process.argv[2] || "http://localhost:8799/");
  const paths = [];
  await page.route("**/*", async route => {
    const req = route.request();
    if (req.isNavigationRequest()) paths.push(new URL(req.url()).pathname);
    if (paths.length === 1 && req.resourceType() === "script" && /\/assets\/index-/.test(req.url())) {
      return route.fulfill({ status: 404, body: "missing" });
    }
    return route.continue();
  });
  await page.goto(url.href, { waitUntil: "commit" });
  url.pathname = "/index.html";
  await page.waitForURL(url.href);
  await page.waitForFunction(() => !!window.Game?.VEHICLES.jeep);
  assert.deepEqual(paths, ["/", "/index.html"]);
  console.log("Portada recuperada tras el 404 sin perder parámetros ni fragmento.");
} finally {
  await browser.close();
}
