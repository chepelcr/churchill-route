// LAS DIECINUEVE PANTALLAS, RECORRIDAS DE VERDAD.
//
// POR QUÉ EXISTE. `tests/test_screens.py` prueba que los ids del registro y los
// componentes de cada pantalla coinciden, que ningún `when` está sin proveer y
// que el registro no lleva maquetado. Lo que NO puede ver es si la pantalla
// sigue DIBUJANDO: un slot que devuelve `null`, una región que nadie monta o un
// `when` que resultó falso siempre pintan una pantalla que se ve deliberada, sin
// una excepción y sin una advertencia. Ése es exactamente el fallo que el
// registro existe para hacer imposible, y es invisible en revisión.
//
// Así que esto abre cada pantalla y cuenta sus bloques. No compara píxeles —eso
// sería frágil por otra razón— sino que exige que lo que el registro promete
// para esa pantalla ESTÉ EN EL DOM.
//
// Playwright NO es dependencia del juego: si no está, esto sale 0 con una nota.
const url = new URL("#inicio", process.argv[2] || "http://localhost:8799/").href;
let chromium;
try { ({ chromium } = await import("playwright")); }
catch { console.log("[screens] playwright not installed — skipped (npm i -D playwright)"); process.exit(0); }

const CHROME = process.env.PLAYWRIGHT_CHROMIUM
  || "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const browser = await chromium.launch({ executablePath: CHROME }).catch(() => chromium.launch());
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
// en una máquina sin tarjeta gráfica el mundo 3D de atrás se come el reloj: SCREENS_LOW=1 lo deja en calidad baja
if (process.env.SCREENS_LOW) await page.addInitScript(() => {
  if (!localStorage.getItem("churchill_tuning_v1")) localStorage.setItem("churchill_tuning_v1", '{"resolution":"baja"}');
});
const errors = [];
page.on("pageerror", (e) => errors.push((e.stack || e.message).split("\n").slice(0, 3).join("\n   ")));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const t = m.text();
  if (/favicon|ERR_CONNECTION|Failed to load resource/.test(t)) return;
  errors.push("console: " + t.slice(0, 200));
});
// UNA ADVERTENCIA DE `Slots` ES UN FALLO AQUÍ. El intérprete avisa una vez por
// consola cuando un id no tiene componente y sigue — que es lo correcto en
// tiempo de ejecución y justo lo que hay que cazar en una prueba.
page.on("console", (m) => {
  if (m.text().includes("[screens]")) errors.push("Slots: " + m.text().slice(0, 200));
});
let bad = 0;
const fail = (m) => { console.log("[screens] FAIL — " + m); bad++; };

// EL LOGO PASA EN SEGUNDOS: con la máquina ocupada, preguntar por él después de cargar llega tarde. La página misma lo anota
// apenas aparece, y si nunca apareció sigue siendo un fallo.
await page.addInitScript(() => {
  new MutationObserver(() => { if (document.querySelector(".boot-screen .boot-logo")) window.__sawLogo = true; }).observe(document, { childList: true, subtree: true });
});
await (await import("./lib/onboarded.mjs")).skipNativity(page);
await page.goto(url, { waitUntil: "commit" });

const count = (sel) => page.locator(sel).count();
const seen = async (sel, n, what) => {
  const got = await count(sel);
  if (got < n) fail(`${what}: se esperaban >= ${n} de \`${sel}\` y hay ${got}`);
  return got;
};
// SE PULSA POR ESTRUCTURA, NUNCA POR TEXTO. El juego se publica en dos idiomas
// y el idioma sale de `localStorage`, así que un `has-text("Siguiente")` es una
// prueba que falla al cambiar de idioma y, peor, al cambiar una palabra de la
// copia — dos cosas que no tienen nada que ver con si la pantalla dibuja.
const click = async (sel, i = 0) => {
  const el = page.locator(sel).nth(i);
  await el.waitFor({ state: "visible", timeout: 30000 });   // holgado: con la máquina ocupada, retirar el aviso de la portada tarda
  await el.click();
  await page.waitForTimeout(520);
  await page.locator(".port-flip").waitFor({ state: "detached" });   // la hoja que va en el aire lleva una copia de la página
};
const report = { done: [], push(name) { this.done.push(name); console.log(`[screens] ${name}`); }, join(sep) { return this.done.join(sep); }, get length() { return this.done.length; } };

// ---- boot -----------------------------------------------------------------
// SE ESPERA AL ELEMENTO, no a un reloj: en una máquina cargada el arranque tarda más y la prueba miraba antes
const arrives = (sel) => page.locator(sel).first().waitFor({ state: "attached", timeout: 15000 }).catch(() => {});
await arrives(".boot-screen");
await seen(".boot-screen", 1, "boot");
await seen(".boot-water", 1, "boot (el agua es el marco, no un slot)");
await arrives(".boot-loading");
if (!await page.evaluate(() => window.__sawLogo)) fail("boot.logo: `.boot-logo` no salió nunca");
await seen(".boot-lockup .boot-emblem", 1, "boot.art (emblema junto al nombre)");
await seen(".boot-title .brand-title__line", 2, "boot.art (título oficial)");
await seen(".boot-wave", 4, "boot (el mar es el marco, no un slot)");
await seen(".boot-loading", 1, "boot.loading");
report.push("boot");

// ---- intro → la bienvenida (el perfil de playwright siempre es nuevo) ------
// LA BIENVENIDA ES PARA TODOS: sin perfil guardado, los mensajes del puerto, y
// después el nombre y el personaje. Una partida nueva termina en la explanada.
const screen = () => page.evaluate(() => document.body.dataset.gameScreen);
await arrives(".intro-page");
await seen(".intro-page", 1, "intro (un perfil nuevo ve los mensajes del puerto)");
await seen(".intro-text", 1, "intro.text");
await seen(".intro-dots .dot", 3, "intro.dots");
await click(".intro-page .btn.gold");
await page.waitForTimeout(400);
await click(".intro-page .btn.gold");
await page.waitForTimeout(400);
await seen(".intro-support", 1, "intro.support (sólo en la última)");
report.push("intro");
await click(".intro-page .btn.gold");                       // la última: a la bienvenida
if (await screen() !== "profile") fail(`la intro no lleva al perfil sino a «${await screen()}»`);
await seen(".profile-name-input:not(.profile-age-input)", 1, "profile (bienvenida): el nombre");
if (await count(".profile-page .page-head .btn.secondary")) fail("profile (bienvenida): no hay vuelta atrás");
if (await count(".profile-nav")) fail("profile (bienvenida): la barra no va en la bienvenida");
if (!(await page.locator(".profile-main .btn.gold").isDisabled())) fail("profile (bienvenida): se puede seguir sin nombre");
await page.locator(".profile-name-input:not(.profile-age-input)").fill("  Ñandú  😀 ");
const typed = await page.locator(".profile-name-input:not(.profile-age-input)").inputValue();
if (typed !== "Ñandú ") fail(`profile: el nombre no se limpia al escribir (${JSON.stringify(typed)})`);
await click(".profile-main .btn.gold");
if (await screen() !== "avatar") fail("profile (bienvenida): «Siguiente» no abre el editor");
report.push("profile (bienvenida)");

// ---- el editor del personaje ------------------------------------------------
const categories = await seen(".avatar-tab", 10, "avatar.tabs: las diez categorías");
if (await count("#avatar-tab-holder")) fail("avatar: el alta ya pidió los datos del titular");
await seen(".avatar-editor-stage canvas", 1, "avatar.stage");
// abre en 3D: el dado se compara en el dibujo plano, que no gira ni respira
await click(".avatar-editor-stage ~ * .tool-pill[aria-pressed], .tool-pill[aria-pressed='true']");
await page.waitForTimeout(300);
const stagePixels = () => page.locator(".avatar-editor-stage canvas").evaluate((c) => c.toDataURL());
const look0 = await stagePixels();
await click(".avatar-stage-tools .tool-action");          // el dado
if (await stagePixels() === look0) fail("avatar: «Otro al azar» no cambió el personaje");
// NINGUNA CATEGORÍA DESBORDA LA PÁGINA en un teléfono acostado: lo que no cabe se desplaza en su cuadrícula.
await page.setViewportSize({ width: 844, height: 390 });
await page.waitForTimeout(300);
for (let i = 0; i < categories; i++) {
  await page.locator(".avatar-tab").nth(i).click();
  await page.waitForTimeout(250);
  const fits = await page.evaluate(() => {
    const panel = document.querySelector(".avatar-panel").getBoundingClientRect();
    const foot = document.querySelector(".avatar-foot").getBoundingClientRect();
    return document.scrollingElement.scrollHeight <= innerHeight + 1
      && panel.bottom <= foot.top + 1 && foot.bottom <= innerHeight + 1;
  });
  if (!fits) fail(`avatar: la categoría ${i + 1} desborda la página a 844×390`);
}
await page.setViewportSize({ width: 1280, height: 800 });
await page.waitForTimeout(300);
await click(".avatar-foot .btn.gold");                      // ¡Listo!
await page.locator('.port-talk[data-step="hello"]').waitFor({ timeout: 95000 });
if (await screen() !== "playing" || await count(".drive-tuning")) fail("avatar: la bienvenida es a pie, sin ajustes de manejo");
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("churchill_player_v1") || "null"));
if (!saved || saved.name !== "Ñandú" || !(saved.onboarding >= 2)) {
  fail(`avatar: la bienvenida no quedó guardada (${JSON.stringify(saved && { name: saved.name, onboarding: saved.onboarding })})`);
}
report.push("avatar");

// ---- llegar a la portada ----------------------------------------------------
// recargar y no `goto`: ir a la misma dirección con «#inicio» no vuelve a abrir la página
await page.reload({ waitUntil: "load" });
await page.locator(".modes .mode").first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600);
await seen(".title-page", 1, "title");
await seen(".modes .mode", 4, "title.modes");
await seen(".title-tools .tool-pill", 4, "title (la fila de herramientas es el marco)");
await seen(".title-greeting", 1, "title.greeting (tu nombre)");
await seen(".title-tools .avatar-pill canvas", 1, "title: el círculo con tu cara");
if (await count(".more-items .tool-pill") !== 2) {
  fail("title: el menú ☰ queda con agradecimientos y sonido — el engranaje se fue al perfil");
}
report.push("title");

// ---- tu perfil, Ajustes y el editor ------------------------------------------
await click(".title-tools .avatar-pill");
if (await screen() !== "profile") fail("title: el círculo no abre el perfil");
// SIN BARRA ARRIBA: Ajustes y el menú principal van sobre la biblioteca; la sesión espera a las cuentas
if (await count(".profile-page .page-head button")) fail("profile: sin cuentas, la cabecera no lleva botones");
await seen(".profile-menu .btn", 3, "profile: biblioteca, ajustes y menú principal");
await seen(".port-see", 1, "profile: ver sellos");
await seen(".port-portrait .profile-avatar", 1, "profile: personaje en la hoja izquierda");
if (await count(".profile-edit-avatar") !== 1 || await count(".port-owner button")) fail("profile: debe haber un único lápiz junto a la firma");
await seen(".port-left .port-boat", 1, "profile: marca de agua en la hoja del titular");
await click(".port-signature .profile-edit-avatar");
await click("#avatar-tab-holder");
await seen(".profile-name-input:not(.profile-age-input)", 1, "profile.edit: el nombre se edita en Titular");
await click(".avatar-page .page-head .btn.secondary");
// CANJEAR A MANO: un código que no existe lo dice; el de verdad da los pases una sola vez
await click(".port-code");
const redeem = async (code) => { await page.locator(".redeem input").fill(code); await click(".redeem .btn"); };
const ridePasses = () => page.evaluate(() => window.Game.state.progress.ridePasses.length);
await redeem("nada");
await seen(".redeem [role=status].warn", 1, "redeem: un código que no existe avisa");
if (await ridePasses()) fail("redeem: un código inventado dio pases");
await redeem(" UrTech ");
const givenPasses = await ridePasses();
if (givenPasses < 10) fail(`redeem: el código dio ${givenPasses} pases`);
await seen("dialog.reward li", 1, "reward: el aviso dice qué se recibió");
await seen("dialog.reward .reward-actions .btn", 2, "reward: ir a su lugar o volver al menú");
await page.keyboard.press("Escape"); await page.waitForTimeout(300);
await redeem("https://churchill.jcampos.dev/?qr=urtech");
if (await ridePasses() !== givenPasses) fail("redeem: canjear otra vez cambió los pases");
if (await count("dialog.reward li")) fail("reward: un código repetido dice que entregó algo");
await page.keyboard.press("Escape"); await page.waitForTimeout(300);
if (await screen() !== "profile" || await count("dialog.reward")) fail("reward: cerrar el aviso no deja en el perfil");
await click(".port-return");
// LA BIBLIOTECA con dos fotos guardadas: la hoja las abre y las elimina
await page.evaluate(async () => {
  const c = Object.assign(document.createElement("canvas"), { width: 320, height: 180 });
  c.getContext("2d").fillRect(0, 0, 200, 180);
  const blob = await new Promise((done) => c.toBlob(done, "image/jpeg"));
  await new Promise((done, bad) => {
    const open = indexedDB.open("churchill-park", 1);
    open.onsuccess = () => { const tx = open.result.transaction("photos", "readwrite"); for (const [i, place] of ["mora", "feria"].entries()) tx.objectStore("photos").add({ date: Date.now() + i, blob, place }); tx.oncomplete = () => { open.result.close(); done(); }; tx.onerror = bad; };
    open.onupgradeneeded = () => open.result.createObjectStore("photos", { keyPath: "date" });
  });
});
await click(".port-library");
if (await screen() !== "library") fail("profile: no abre la hoja de biblioteca");
await seen(".library-tile img", 2, "library.photos: la cuadrícula");
await click(".library-tile");
await seen(".library-viewer img", 1, "library: la foto abierta");
page.once("dialog", (d) => d.accept());
await click(".library-viewer .btn", 2);
await page.waitForFunction(() => document.querySelectorAll(".library-tile").length === 1, null, { timeout: 5000 }).catch(() => {});
if (await count(".library-tile") !== 1) fail("library: eliminar no quitó una foto");
await click(".library-page .title-tools .btn", 1);
await seen(".library-objects", 1, "library.objects");
await page.keyboard.press("Escape"); await page.waitForTimeout(520);
if (await screen() !== "profile") fail("library: Escape no vuelve al perfil");
await seen(".port-library", 1, "library: de vuelta al pasaporte");
report.push("library");
await click(".profile-menu .btn", 1);                        // ajustes
if (await screen() !== "settings") fail("profile: el engranaje no abre Ajustes");
// LAS CUATRO PESTAÑAS SON REGIONES: cada una monta sus filas y ninguna queda vacía
await seen(".page-card .avatar-tab", 4, "settings: las cuatro pestañas");
for (let i = 0; i < 4; i++) {
  await click(".page-card .avatar-tab", i);
  await seen("#settings-panel .set-row", 3, `settings: la pestaña ${i} trae sus filas`);
  const zoom = await count('#settings-panel input[type="range"][min="60"][max="140"]');
  if (zoom !== (i === 2 ? 1 : 0)) fail("settings: el zoom sólo aparece en Juego");
  if (!await page.locator("#settings-panel .set-row").evaluateAll(rows =>
    rows.every(row => getComputedStyle(row).backgroundColor === "rgba(0, 0, 0, 0)"))) {
    fail("settings: las opciones deben ir directamente sobre el papel");
  }
}
// LA HOJA SE PASA Y NO DEJA NADA: hay una copia girando mientras cambia la página, y al terminar se fue
const flipped = await page.evaluate(async () => {
  document.querySelector("#settings-tab-sound").click();
  const turning = !!document.querySelector(".port-flip .port-turning .port-half");
  await new Promise((done) => setTimeout(done, 900));
  return { turning, left: document.querySelectorAll(".port-flip").length, clip: document.querySelector(".port-scene").style.clipPath };
});
if (!flipped.turning || flipped.left || flipped.clip) fail("settings: la hoja no pasa de página o deja su copia encima " + JSON.stringify(flipped));
// CON LA MUESCA DEL TELÉFONO la cabecera y las pestañas siguen adentro del papel
const notch = await page.context().newCDPSession(page);
for (const [width, height, insets] of [[844, 390, { top: 0, left: 59, right: 59, bottom: 21 }], [360, 640, { top: 47, left: 0, right: 0, bottom: 34 }]]) {
  await notch.send("Emulation.setSafeAreaInsetsOverride", { insets });
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(200);
  const out = await page.evaluate(() => {
    const sheet = document.querySelector(".port-wide").getBoundingClientRect();
    return [".page-head", ".page-head .btn", ".settings-credits", ".avatar-tabs-bar", ".avatar-tab:last-child", ".station-pick .btn:last-child"].filter((sel) => {
      const q = document.querySelector(".port-wide " + sel).getBoundingClientRect();
      return q.left < sheet.left + 3 || q.right > sheet.right - 3 || q.top < sheet.top + 3;
    });
  });
  if (out.length) fail(`settings: se sale del pasaporte a ${width}x${height}: ${out.join(", ")}`);
}
await notch.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
await page.setViewportSize({ width: 1280, height: 800 });
await page.waitForTimeout(200);
const stationLayout = await page.locator(".station-row").evaluate((row) => {
  const labelBottom = Math.max(...Array.from(row.querySelectorAll("span.set-lbl, span.set-desc"), (s) => s.getBoundingClientRect().bottom));
  const buttons = Array.from(row.querySelectorAll(".station-pick button"), (b) => b.getBoundingClientRect());
  return buttons.length > 1 && buttons[0].top > labelBottom &&
    buttons.every((b) => Math.abs(b.top - buttons[0].top) < 1 && b.height > 0);
});
if (!stationLayout) fail("settings: todas las emisoras deben compartir una fila debajo de la descripción");
report.push("settings");
await click(".page-head .btn.secondary");
if (await screen() !== "profile") fail("settings: al salir no volvió al perfil");
await click(".profile-edit-avatar");
if (await screen() !== "avatar") fail("profile: «Editar» no abre el editor");
await click(".avatar-page .page-head .btn.secondary");
if (await screen() !== "profile") fail("avatar: «Volver» no lleva al perfil");
report.push("profile");
await click(".profile-menu .btn", 2);
if (await screen() !== "title") fail("profile: «Menú principal» no lleva a la portada");

// ---- supporters / shop --------------------------------------------------------
await page.locator(".more-items .tool-pill").last().click();        // mute
await page.locator(".more-items .tool-pill").first().click();      // heart
await page.waitForTimeout(600);
if (await count(".page-card")) {
  const tiers = await count(".sup-groups"), empty = await count(".sup-empty");
  if (!tiers && !empty) fail("supporters: ni lista ni el bloque de vacío");
  report.push("supporters");
  await click(".page-head .btn.secondary");
}
await page.locator(".title-tools .coin-tool").click();
await page.waitForTimeout(700);
await seen(".store-page .avatar-tab", 3, "shop.tabs");
await seen(".store-page #shop-panel", 1, "shop: el panel de la pestaña abierta");
await seen(".store-page .workshop-ride .veh-preview", 1, "shop: el vehículo a la izquierda, como en el garaje");
if (await count(".store-page #shop-tab-boats")) fail("shop: las lanchas están guardadas y salen igual");
report.push("shop");
await click(".page-head .btn.secondary");

// El birrete vuelve a Piri. Los ajustes esperan al inicio de la conducción.
await click(".title-tools .tool-pill", 1);
await page.locator('.port-talk[data-step="hello"]').waitFor({ timeout: 95000 });
await page.reload({ waitUntil: "load" });
await page.locator(".modes .mode").first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600);

// ---- Misiones: stagepick -> vehpick -> brief -------------------------------
await click('[data-mode="story"]', 0);
await page.waitForTimeout(700);
await seen(".stage-hero", 1, "stagepick");
const storyTitle = await page.locator(".story-shell .shell-title").innerText();
if (storyTitle.replace(/\s+/g, " ").trim() !== "LA RUTA DEL CHURCHILL") {
  fail(`stagepick: el título del juego está incompleto (${storyTitle})`);
}
await seen(".hero-num", 1, "stagepick.badges");
await seen(".hero-name", 1, "stagepick.name");
await seen(".hero-brief", 1, "stagepick.brief");
await seen(".hero-meta span", 3, "stagepick.meta");
await seen(".stage-dots .dot", 5, "stagepick.dots");
// un nivel CERRADO tiene su propio texto (qué nivel hay que superar): también tiene que dibujar
await page.locator(".stage-dots .dot.locked").last().click();
await page.waitForTimeout(400);
await seen(".hero-badge.no", 1, "stagepick.locked");
if (!(await page.locator(".hero-brief").innerText().catch(() => "")).trim()) fail("stagepick: un nivel cerrado no dice qué falta");
await page.locator(".stage-dots .dot").first().click();
await page.waitForTimeout(400);
report.push("stagepick");

await page.locator(".hero-play").click();
await page.waitForTimeout(800);
await seen(".picker-veh", 1, "vehpick.vehicle");
await seen(".vehicle-picker .carousel-arrow", 2, "vehpick.arrows");
if (await count(".vehicle-picker .swatches")) fail("vehpick: pintura fuera del garaje");
const landChips = await count(".vehicle-picker .dot");
report.push("vehpick");

await page.locator(".picker-veh .hero-play").click();
await page.waitForTimeout(700);
await seen(".garage-brief h2", 1, "brief.kicker");
await seen(".stage-brief .hero-shot img", 1, "brief.shot");
// cada pieza a la altura de su par en la tarjeta del vehículo
for (const [a, b, edge] of [[".veh-name", ".brief-name", "mid"], [".veh-stats", ".brief-text", "top"], [".workshop-action", ".brief-meta", "mid"]]) {
  const [ra, rb] = [await page.locator(".workshop " + a).boundingBox(), await page.locator(b).boundingBox()];
  const at = (r) => (edge === "top" ? r.y : r.y + r.height / 2);
  if (Math.abs(at(ra) - at(rb)) > 2) fail(`brief: ${b} no está a la altura de ${a} (${at(ra).toFixed(0)} / ${at(rb).toFixed(0)})`);
}
await seen(".workshop .hero-play", 1, "brief.go");
report.push("brief");
await click(".workshop .hero-play");
await seen(".panel h2", 1, "tutbrief.title");
await seen(".drive-tuning input[type=range]", 2, "tutbrief.tuning");
report.push("tutbrief");

// ---- Recorrer: realmpick -> vehpick(agua) -> modebrief ---------------------
await page.reload({ waitUntil: "load" });
await page.locator(".modes .mode").first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600);
await click('[data-mode="explore"]', 0);
await page.waitForTimeout(700);
const realms = await count(".modes .mode");
// los penales y la feria siempre; la villa, en su temporada
if (await count('[data-realm="faro"]')) fail("realmpick: el Faro de Año Nuevo se ofrece en Historia");
if (realms !== 2 + await count('[data-realm="villa"]')) fail(`realmpick: tarjetas inesperadas ${realms}`);
report.push("realmpick");
if (await count('[data-realm="estero"]')) fail("realmpick: el estero está guardado y sale igual");
// el estero está guardado (`progression.json → water`): se recorre con `?estero`, para que siga dibujando
await page.goto(new URL("?estero#inicio", url).href, { waitUntil: "load" });
await page.locator(".modes .mode").first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600);
await click('[data-mode="explore"]', 0);
await page.waitForTimeout(700);
await page.locator('[data-realm="estero"]').click();
await page.waitForTimeout(800);
const waterChips = await count(".vehicle-picker .dot");
if (!waterChips) fail("vehpick(estero): ni un casco");
if (waterChips === landChips) {
  fail(`vehpick: el estero ofrece los mismos ${waterChips} vehículos que Historia `
     + `— el medio no llegó al selector`);
}
await page.locator(".picker-veh .hero-play").click();
await page.waitForTimeout(700);
await seen(".garage-brief h2", 1, "modebrief.kicker");
await seen(".stage-brief .hero-shot img", 1, "modebrief.shot");
report.push("modebrief");

// ---- playing: el HUD ------------------------------------------------------
await page.locator(".workshop .hero-play").click();
await page.waitForTimeout(2500);
await seen(".ui-layer", 1, "playing");
await seen(".hud-top .hud-card", 4, "playing: las cuatro tarjetas");
await seen(".hud-right .hud-btn", 3, "playing.tools");
await seen(".district-tab", 1, "playing.districtTab");
report.push("playing");

// ---- paused: la página, y lo que se abre desde ella vuelve con la partida detenida
await page.locator(".hud-right .hud-btn").last().click();
await page.waitForTimeout(600);
await seen(".pause-actions .btn", 1, "paused: continuar");
await seen(".profile-menu .btn", 3, "paused: biblioteca, ajustes y menú principal");
if (await count(".hud-right")) fail("paused: el HUD sigue detrás de la página");
for (const [sel, i, name] of [[".profile-edit-avatar", 0, "avatar"], [".port-library", 0, "library"], [".profile-menu .btn", 1, "settings"]]) {
  await click(".pause-page " + sel, i);
  if (await screen() !== name) fail(`paused: no abre ${name}`);
  if (!await page.evaluate(() => window.Game.state.paused && window.Game.state.running)) fail(`paused → ${name}: la partida no sigue detenida`);
  await click(".page-head .btn.secondary");
  if (await screen() !== "paused") fail(`${name}: no volvió a la pausa`);
}
report.push("paused");

// ---- over: se termina la corrida desde el propio estado --------------------
// Es como App lo hace: el lazo de la UI ve `over` y cambia de pantalla. Jugar
// hasta perder de verdad tomaría los tres minutos del Arcade.
await click(".pause-actions .btn", 0);            // reanudar
await page.evaluate(() => { window.Game.state.over = true; });
await page.waitForTimeout(700);
await seen(".results-stats .row", 2, "over: las filas del marcador");
await seen(".page-body .btn-row .btn", 2, "over: los botones");
report.push("over");

// ---- Tren al Puerto: tramo -> garaje -> partida ----------------------------
// LA PARTIDA DEL MODO TREN ES UN CANVAS, y por eso tiene que estar acá: ni
// `tests/test_screens.py` ni `tests/test_railway_content.py` pueden ver si el
// lazo de dibujo arrancó. Un `<canvas>` montado y vacío se ve exactamente igual
// que uno pintando, así que además de contar bloques se le pregunta al propio
// estado de la partida si avanzó.
// está guardado (`progression.json → railway`): el menú sale con cuatro tarjetas, y con `?tren` se recorre
await page.reload({ waitUntil: "load" }); await page.locator(".modes .mode").first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600);
if (await count(".modes .mode") !== 4) fail("title: tenían que salir cuatro modos, sin el tren");
await page.goto(new URL("?tren#inicio", url).href, { waitUntil: "load" });
await page.locator(".modes .mode").first().waitFor({ timeout: 40000 }); await page.waitForTimeout(600);
await click('[data-mode="pacific-railway"]', 0);
await page.waitForTimeout(900);
await seen(".stage-hero canvas.railway-preview", 1, "railway.levels: el paisaje en vivo");
await seen(".stage-dots .dot", 9, "railway.levels: los nueve tramos de la línea");
await seen(".stage-dots .dot.locked", 8, "railway.levels: los ocho que esperan su arte");
await seen(".hero-meta span", 4, "railway.levels: los datos del tramo");
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(300);
await seen(".hero-badge.no", 1, "railway.levels: un tramo en construcción");
await page.keyboard.press("ArrowLeft");
await page.waitForTimeout(300);
report.push("railway.levels");

await click(".stage-hero .hero-play");
await page.waitForTimeout(600);
await seen(".railway-roster-grid .railway-card", 6, "railway.trains: las seis máquinas");
await seen(".railway-roster-grid canvas.railway-figure", 6, "railway.trains: los seis retratos");
report.push("railway.trains");

await click(".railway-roster .btn.gold");
await page.waitForTimeout(600);
await seen(".workshop canvas.railway-figure", 1, "railway.garage: el retrato del convoy");
await seen(".workshop-options .railway-ladder", 4, "railway.garage: las cuatro barras");
await seen(".workshop-ride .railway-stats > div", 4, "railway.garage: la ficha técnica");
// EL TOPE SE VE EN LA BARRA. La máquina de salida llega a 2 de 5 en velocidad,
// así que tiene que haber casillas apagadas: si no las hay, `caps` no llegó al
// dibujo y las seis máquinas vuelven a converger en la misma.
await seen(".workshop-options .railway-pips span.capped", 1, "railway.garage: el tope de la máquina");
report.push("railway.garage");

await click(".workshop-ride .btn.gold");
await page.waitForTimeout(900);
await seen(".railway-stage canvas.railway-canvas", 1, "railway.playing: el lienzo");
await seen(".railway-pedals .railway-pedal", 2, "railway.playing: los dos pedales");
await seen(".railway-dials .railway-dial", 2, "railway.playing: los dos cuadrantes");
await seen(".railway-dials .dial-needle", 2, "railway.playing: las agujas");
await seen(".railway-hud .railway-fuel .railway-meter", 1, "railway.playing: la aguja de combustible");
{
  // El tren arranca DETENIDO a propósito. Se acelera de verdad y se exige que
  // el kilometraje del HUD se mueva: medir sólo que el canvas existe prueba que
  // React montó, no que el juego corre.
  const km = () => page.locator(".railway-hud-mid .railway-chip").first().innerText();
  const before = await km();
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(2500);
  await page.keyboard.up("ArrowRight");
  const after = await km();
  if (before === after) fail(`railway.playing: el tren no se movió (${before} -> ${after})`);
}
report.push("railway.playing");

if (errors.length) fail("errores de página:\n   " + errors.join("\n   "));
if (bad) { await browser.close(); process.exit(1); }
console.log(`[screens] ok — ${report.length} pantallas recorridas y con sus bloques en el DOM: `
  + report.join(", "));
console.log("[screens] ok — el medio llega al selector (tierra "
  + landChips + " vehículos, estero " + waterChips + "), y en pausa el HUD se dibuja sin sus botones");
await browser.close();
