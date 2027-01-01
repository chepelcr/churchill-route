// LA ENTRADA Y LA CUENTA en el navegador, contra servidores de mentira (nada sale a la red). Arma su propio build con las
// direcciones de prueba, en una carpeta de paso: `pnpm smoke:account [carpeta para las capturas]`.
import { chromium } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, preview } from "vite";
import { TOOL_PLAYER, PLAYER_KEY, skipNativity } from "./lib/onboarded.mjs";

const shots = process.argv[2], API = "https://api.prueba", DB = "https://db.prueba";
Object.assign(process.env, { VITE_ACCOUNT_API_URL: API, VITE_ACCOUNT_CLIENT_ID: "juego", VITE_PROFILE_BACKEND_URL: DB, VITE_PROFILE_PUBLISHABLE_KEY: "publica" });
const outDir = mkdtempSync(join(tmpdir(), "cuenta-"));
await build({ build: { outDir, emptyOutDir: true }, logLevel: "error" });
const vite = await preview({ build: { outDir }, preview: { port: 8757 }, logLevel: "error" });
const url = vite.resolvedUrls.local[0], browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM });
const fails = [], check = (ok, what) => { console.log((ok ? "  ok    " : "  FALLA ") + what); if (!ok) fails.push(what); };

const jwt = (o) => `x.${Buffer.from(JSON.stringify(o)).toString("base64url")}.x`;
function cloud(page, seed = {}) {
  const S = { coins: 0, inventory: {}, version: 1, player: null, progress: null, avatar: {}, avatarVersion: 0, imports: [], confirmed: true, down: false, ...seed };
  const wallet = () => ({ coins: S.coins, owed: 0, version: S.version, inventory: S.inventory, equipped: {}, gifts: [] });
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" }, body: JSON.stringify(body) });
  const tokens = () => ({ AuthenticationResult: { IdToken: jwt({ sub: "ana", email: "ana@correo.cr" }), RefreshToken: "r", ExpiresIn: 3600 } });
  const serve = (fn) => async (route) => { if (S.down) return route.abort(); if (route.request().method() === "OPTIONS") return json(route, {}); return fn(route, route.request().postDataJSON?.() || {}); };
  page.route("https://cognito-idp.*/**", serve((route, b) => {
    const op = route.request().headers()["x-amz-target"].split(".")[1];
    if (op === "InitiateAuth" && b.AuthFlow === "CUSTOM_AUTH") return json(route, { ChallengeName: "CUSTOM_CHALLENGE", Session: "c" });
    if (op === "InitiateAuth" && b.AuthParameters.PREFERRED_CHALLENGE === "EMAIL_OTP") return json(route, { ChallengeName: "EMAIL_OTP", Session: "o" });
    if (op === "InitiateAuth" && b.AuthParameters.PASSWORD === "mala") return json(route, { __type: "NotAuthorizedException" }, 400);
    if (op === "RespondToAuthChallenge") return b.ChallengeResponses.ANSWER === "__request_link__" ? json(route, { ChallengeName: "CUSTOM_CHALLENGE" }) : json(route, tokens());
    if (op === "ConfirmSignUp") return b.ConfirmationCode === "123456" ? json(route, { Session: "s" }) : json(route, { __type: "CodeMismatchException" }, 400);
    return json(route, op === "InitiateAuth" ? tokens() : {});
  }));
  page.route(API + "/**", serve((route, b) => {
    const path = new URL(route.request().url()).pathname, m = route.request().method();
    if (path.endsWith("/import")) { S.imports.push(b); S.coins += b.coins; S.inventory = { ...S.inventory, ...b.inventory }; S.version++; return json(route, { imported: true, wallet: wallet() }); }
    if (path.endsWith("/sync")) return json(route, { results: b.ops.map((o) => ({ id: o.id, status: "ok" })), wallet: wallet(), catalog_version: 1 });
    if (path.includes("/churchill/")) return json(route, wallet());
    if (m === "PUT") { S.avatar = b.avatar; S.avatarVersion++; }
    return json(route, { avatar: S.avatar, avatar_version: S.avatarVersion });
  }));
  page.route(DB + "/**", serve((route, b) => {
    const fn = route.request().url().split("/rpc/")[1], all = () => ({ player: S.player, progress: S.progress });
    if (fn === "save_player") { S.player = { name: b.name, age: b.age, revision: (S.player?.revision || 0) + 1 }; return json(route, { ...all(), saved: true }); }
    if (fn === "save_progress") S.progress = { ...b.run };
    return json(route, all());
  }));
  return S;
}
async function open({ storage = {}, seed, path = "#inicio" } = {}) {   // `#inicio`: a la portada, que sin el sello del Faro el juego abre en la bienvenida
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, locale: "es-CR", serviceWorkers: "block", deviceScaleFactor: shots ? 2 : 1 }), page = await ctx.newPage();
  page.on("pageerror", (e) => check(false, "error en la página: " + e.message));
  await skipNativity(page);
  await page.addInitScript((s) => { if (sessionStorage.sembrado) return; sessionStorage.sembrado = "1"; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, { churchill_lang_v1: "es", churchill_music_v1: "0", churchill_tuning_v1: JSON.stringify({ resolution: "baja" }), ...storage });
  const S = cloud(page, seed);
  await page.goto(url + path, { waitUntil: "domcontentloaded" });
  return { page, S, at: (id, ms = 60000) => page.waitForFunction((want) => document.body.dataset.gameScreen === want && !document.querySelector(".boot-screen:not(.arrival)"), id, { timeout: ms }).then(() => true, () => false), done: () => ctx.close() };
}
const shot = (page, name) => (shots ? page.waitForTimeout(500).then(() => page.screenshot({ path: `${shots}/${name}.png` })) : null);
const known = { [PLAYER_KEY]: JSON.stringify(TOOL_PLAYER), churchill_intro_seen_v1: "1", churchill_tutorial_done_v1: "1", churchill_tutorial_played_v1: "1" };
const soon = async (fn) => { for (let i = 0; i < 40; i++) { if (fn()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const step = (page) => page.locator(".account-page").getAttribute("data-step");
const until = (page, s) => page.waitForSelector(`.account-page[data-step="${s}"]`, { timeout: 15000 }).then(() => true, () => false);

try {
  console.log("la entrada");
  { const { page, at, done } = await open({ storage: known });
    check(await at("account"), "al abrir sin haber entrado sale la entrada");
    const labels = await page.locator(".account-choices button").allInnerTexts();
    check(labels.length === 3 && /iniciar/i.test(labels[0]) && /crear/i.test(labels[1]) && /anónim/i.test(labels[2]), "iniciar sesión, crear cuenta y jugar anónimamente, en ese orden");
    await shot(page, "1-entrada");
    await page.locator(".account-choices button").nth(2).click(); check(await at("title"), "jugar anónimamente va a la portada");
    await page.reload(); check(await at("title"), "y al volver a abrir la entrada ya no sale");
    await page.locator(".avatar-pill").first().click().catch(() => {});
    if (await at("profile", 5000)) { await shot(page, "2-perfil"); await page.locator(".profile-page .title-tools button").first().click(); check(await at("account", 5000) && await step(page) === "start", "el perfil la vuelve a abrir"); } else check(false, "se abre el perfil");
    await done(); }

  console.log("entrar y llevar la partida");
  { const guest = { coins: 320, unlocked: ["carmen"], clearedStages: ["s1", "s2"], best: 900, port: { version: 2, sequence: 1, active: null, xp: 75, entries: { faro: { id: "faro", version: 1, status: "rewarded", completedAt: 500 }, s1: { id: "s1", version: 1, status: "rewarded", completedAt: 600 } } }, owned: ["bici", "tuktuk"], boosts: { shield: 2 } };
    const { page, S, at, done } = await open({ storage: { ...known, churchill_progress_v1: JSON.stringify(guest) }, seed: { coins: 50 } });
    await at("account"); await page.locator(".account-choices button").first().click(); await shot(page, "3-iniciar");
    await page.fill("[name=email]", "ana@correo.cr"); await page.locator(".account-form .btn-row button").nth(1).click(); check(await until(page, "password"), "con contraseña");
    await page.fill("[name=password]", "mala"); await page.locator(".account-form .btn.gold").click(); await page.waitForSelector("[role=alert]"); check(await step(page) === "password", "una contraseña mala avisa y deja probar otra vez"); await shot(page, "4-contrasena");
    await page.fill("[name=password]", "Clave#123"); await page.locator(".account-form .btn.gold").click();
    check(await until(page, "bring"), "pregunta por la partida del aparato"); await shot(page, "5-partida");
    await page.locator(".btn-row .btn.gold").click(); check(await at("title"), "y entra a la portada");
    check(S.imports.length === 1 && S.imports[0].coins === 320, "las monedas se llevaron una vez"); check(await soon(() => S.player?.name === TOOL_PLAYER.name), "el nombre pasó a la cuenta"); check(await soon(() => S.avatarVersion === 1), "y el personaje también");
    const now = await page.evaluate(() => ({ coins: window.Game.state.progress.coins, levels: window.Game.state.progress.clearedStages, guest: JSON.parse(localStorage.churchill_progress_v1).coins }));
    check(now.coins === 370 && now.levels.length === 2 && now.guest === 320, "saldo sumado, niveles juntos y la partida del aparato intacta");
    check(await soon(() => S.progress?.port?.faro === 500 && S.progress.port.s1 === 600), "el pasaporte del aparato llegó a la cuenta");
    await page.reload(); check(await at("title"), "la sesión sigue al recargar"); check(await page.evaluate(() => window.Game.state.progress.coins) === 370, "con su saldo");
    S.down = true; await page.reload(); check(await at("title"), "y sin conexión también se abre"); check(await page.evaluate(() => window.Game.state.progress.coins) === 370, "con su saldo guardado"); S.down = false;
    await page.locator(".avatar-pill").first().click(); await at("profile", 5000);
    check(await page.locator(".port-achievements").count() === 1 && /75 XP/.test(await page.locator(".port-profile, .profile-page, body").last().innerText()), "el pasaporte sale con la cuenta"); await shot(page, "6-pasaporte");
    await page.locator(".profile-page .title-tools button").first().click(); check(await until(page, "mine"), "el perfil abre la cuenta"); await shot(page, "6-cuenta");
    for (let i = 0; i < 2 && await step(page) === "mine"; i++) { await page.locator(".account-page .btn-row button").last().click(); await page.waitForTimeout(600); }
    check(await until(page, "start"), "cerrar sesión vuelve a la entrada"); check(await page.evaluate(() => window.Game.state.progress.coins) === 320, "y a la partida del aparato");
    await done(); }

  console.log("crear la cuenta de quien ya juega");
  { const { page, S, at, done } = await open({ storage: known });
    await at("account"); await page.locator(".account-choices button").nth(1).click(); await until(page, "create");
    await page.fill("[name=firstName]", "Ana"); await page.fill("[name=lastName]", "Mora"); await page.fill("[name=email]", "ana@correo.cr"); await page.fill("[name=newPassword]", "corta");
    check(await page.locator(".account-form .btn.gold").isDisabled(), "una contraseña débil no deja seguir"); await shot(page, "7-crear");
    await page.fill("[name=newPassword]", "Nueva#123"); await page.locator(".account-form .btn.gold").click(); check(await until(page, "verify"), "pide el código"); await shot(page, "8-codigo");
    await page.fill("[name=code]", "123456"); await page.locator(".account-form .btn.gold").click(); check(await at("title"), "y con él queda adentro"); check(await soon(() => S.player?.name === TOOL_PLAYER.name), "con su nombre");
    await done(); }

  console.log("alguien nuevo que crea su cuenta");
  { const { page, S, at, done } = await open();
    await at("account"); await page.locator(".account-choices button").nth(1).click(); check(await at("profile"), "primero su nombre");
    await page.locator(".profile-name-input").first().fill("Lucía"); await page.locator(".btn.gold").click(); check(await at("avatar"), "después su personaje");
    await page.locator(".btn.gold").last().click(); check(await at("account") && await step(page) === "create", "y al guardar, la cuenta");
    await page.fill("[name=firstName]", "Lucía"); await page.fill("[name=lastName]", "Mora"); await page.fill("[name=email]", "ana@correo.cr"); await page.fill("[name=newPassword]", "Nueva#123"); await page.locator(".account-form .btn.gold").click(); await until(page, "verify");
    await page.fill("[name=code]", "123456"); await page.locator(".account-form .btn.gold").click(); check(await at("title"), "y queda adentro"); check(await soon(() => S.player?.name === "Lucía" && S.avatarVersion === 1), "con el nombre y el personaje que hizo");
    await done(); }

  console.log("el enlace del correo");
  { const { page, at, done } = await open({ storage: known, path: "auth/magic/index.html#u=ana&t=pase", seed: { progress: { cleared: [], unlocked: [], best: 0, crossings: {}, port: { faro: 1 } } } });
    check(await at("title"), "el enlace entra solo, y con el sello en la cuenta no repite la bienvenida"); check(!(await page.evaluate(() => location.href)).includes("pase"), "y el pase no queda en la barra"); check(await page.evaluate(() => !!localStorage.churchill_session_v1), "con la sesión abierta");
    await done(); }
} finally { await browser.close(); await vite.close(); rmSync(outDir, { recursive: true, force: true }); }
console.log(fails.length ? `FALLAN ${fails.length}` : "BIEN");
process.exit(fails.length ? 1 : 0);
