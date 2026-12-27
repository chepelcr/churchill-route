// La Ruta del Churchill — service worker (Vite build).
//
// Vite fingerprints assets (/assets/*-<hash>.js|css), so a hardcoded precache
// list would go stale on every build. Instead this uses runtime caching:
//   - navigations & same-origin GETs: network-first, fall back to cache, then
//     to the cached app shell ("/") when fully offline.
//   - cross-origin (Google Fonts, versioned CDN): cache-first.
// Bump CACHE to invalidate old entries on deploy.
const CACHE = "churchill-v12";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => self.skipWaiting())
  );
});

// EL AVISO DE VERSIÓN NUEVA (`src/app/updates.js`) le pide al service worker que espera que tome el mando ya
self.addEventListener("message", (e) => {
  if (e.data?.type === "skip-waiting") self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// LA RAÍZ SE PIDE COMO `/index.html`: el CDN guarda `/` aparte (y una copia por compresión), y esa copia se quedó tres
// despliegues atrás mientras `/index.html` ya traía la nueva. La barra sigue diciendo `/`. Una respuesta que no
// sirva (error o redirigida, que una navegación no acepta) cae a la dirección original
async function page(req, url) {
  const opts = { cache: "no-cache", credentials: "same-origin" };
  if (url.pathname === "/") {
    const res = await fetch("/index.html" + url.search, opts);
    if (res.ok && !res.redirected) return res;
  }
  return fetch(req.url, opts);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Las sesiones y los datos de la cuenta solo se consultan por red.
  if (req.headers.has("Authorization") || /^\/(auth|rest)(\/|$)/.test(url.pathname)) return;

  // El catálogo temporal usa su propia copia validada y respeta el calendario.
  if (url.pathname.endsWith("/v1/seasons/active")) return;

  // Never intercept ad/analytics traffic: cache-first would answer beacons
  // and ad requests from cache, so impressions/events would silently stop
  // reaching Google. Let those hit the network directly.
  if (/(^|\.)(accounts\.google\.com|google-analytics\.com|analytics\.google\.com|googletagmanager\.com|googlesyndication\.com|doubleclick\.net|googleadservices\.com)$/.test(url.hostname)) return;

  if (url.origin === self.location.origin) {
    // Una respuesta de error no debe reemplazar una copia válida. El HTML de
    // respaldo sólo sirve para una navegación, nunca para un módulo o una imagen.
    // UNA NAVEGACIÓN SE REVALIDA SIEMPRE (`no-cache`): el `index.html` es lo que dice qué build cargar, y servido de
    // la caché HTTP del navegador una recarga podía seguir abriendo el viejo. `version.json` nunca se guarda
    // ni la pregunta por la página publicada (`updates.js → servedEntry`, `/?t=…`): guardarla llenaría la caché
    if (url.pathname === "/version.json" || ((url.pathname === "/" || url.pathname === "/index.html") && url.searchParams.has("t"))) return;
    const response = req.mode === "navigate" ? page(req, url) : fetch(req);
    e.waitUntil(response.then(res => {
      if (res.status !== 200) return;
      const copy = res.clone();
      return caches.open(CACHE).then(c => c.put(req, copy));
    }).catch(() => {}));
    e.respondWith(response.catch(async () =>
      await caches.match(req, { ignoreSearch: true }) ||
      (req.mode === "navigate" && await caches.match("/")) || Response.error()
    ));
  } else {
    // cache-first for immutable cross-origin assets (fonts, versioned CDN)
    e.respondWith(
      caches.match(req).then((hit) =>
        hit || fetch(req).then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
      )
    );
  }
});
