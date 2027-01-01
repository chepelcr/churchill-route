// tools/lib/onboarded.mjs — LA BIENVENIDA ES PARA LA GENTE, NO PARA LAS HERRAMIENTAS.
//
// Desde que el juego pide el nombre y arma el personaje (`src/game/profile.js`), un
// navegador limpio arranca en los mensajes del puerto y después en el perfil: una
// herramienta que espera la portada se queda esperando ahí para siempre, y se lee
// como «el juego no carga». Esto deja guardado, ANTES de que corra el juego, un
// jugador que ya pasó por la bienvenida — con la versión que pide HOY
// `progression.json → onboarding`, no un número escrito a mano que la próxima
// subida dejaría viejo.
//
//   import { onboard } from "./lib/onboarded.mjs";
//   await onboard(page);            // antes del primer page.goto
//
// Quien quiera PROBAR la bienvenida (smoke-screens) no lo llama, o borra la llave.

import { readFileSync } from "node:fs";

const ROOT = new URL("../../", import.meta.url);
const { onboarding } = JSON.parse(readFileSync(new URL("src/content/progression.json", ROOT), "utf8"));
const { DEFAULT_AVATAR } = await import(new URL("src/avatar/index.js", ROOT).href);

export const PLAYER_KEY = "churchill_player_v1";
export const TOOL_PLAYER = { v: 1, name: "Prueba", avatar: DEFAULT_AVATAR, onboarding: onboarding.version };

/** Corre DENTRO de la página: Playwright la serializa, así que no puede tocar nada de afuera. */
function seed([key, player]) {
  try {
    localStorage.setItem("churchill_intro_seen_v1", "1");
    localStorage.setItem(key, player);
    // Estas herramientas empiezan en Inicio. La entrada normal abre el Faro.
    if (!location.hash) history.replaceState(null, "", "#inicio");
  } catch { /* modo privado: la herramienta verá la bienvenida y lo dirá */ }
}

const SEASON = JSON.parse(readFileSync(new URL("tests/fixtures/villa-mora-v4.json", ROOT), "utf8"));
const seasonId = JSON.stringify(SEASON).match(/"(navidad-mora-[^"]+)"/)?.[1] || null;
const NEW_YEAR = JSON.parse(readFileSync(new URL("src/content/simulation.json", ROOT), "utf8")).newYearShow.year;
/** El nacimiento de esta temporada y el Año Nuevo ya vistos, y la invitación a la villa (en temporada sale en la portada, encima de los botones) cerrada con su «Ahora no». */
export const skipNativity = async (page) => {
  await page.addInitScript(([id, year]) => { try { if (id) localStorage.setItem("churchill_nativity_v1", id); localStorage.setItem("churchill_newyear_v1", year); } catch { /* modo privado */ } }, [seasonId, NEW_YEAR]);
  await page.addLocatorHandler(page.locator("dialog.nativity-notice"), (d) => d.locator(".btn.secondary").click());
};

/** Marca la intro, la bienvenida y el nacimiento como vistos en cada documento que abra `page` (`{ nativity: true }`: las funciones, sin ver). */
export async function onboard(page, { nativity = false } = {}) {
  if (!nativity) await skipNativity(page);
  return page.addInitScript(seed, [PLAYER_KEY, JSON.stringify(TOOL_PLAYER)]);
}
