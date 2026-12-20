import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// La Ruta del Churchill — served at the domain root (CNAME churchill.jcampos.dev),
// so base is "/". Output goes to dist/ for the GitHub Pages workflow.
// Respaldo público para el estreno en web y APK. Solo la temporada y su
// calendario real. Nunca se empacan la hora del ensayo ni la figura reservada.
const release = ["refs/heads/development", "refs/heads/main"].includes(process.env.GITHUB_REF);
const season = release
  ? JSON.parse(readFileSync(new URL("./tests/fixtures/villa-mora-v4.json", import.meta.url), "utf8")).seasons[0]
  : null;
if (season?.pack.placements.some(p => p.infant)) throw Error("El catálogo inicial debe ser público");

// LA VERSIÓN DE ESTE BUILD (`src/app/updates.js`): el commit y la hora en que se armó. Va adentro del juego
// (`__BUILD_ID__`) y en `/version.json`, que el juego consulta sin caché para saber si hay uno más nuevo publicado.
// En el servidor de desarrollo es "dev" y no se busca nada: ahí manda el HMR
const commit = (process.env.GITHUB_SHA || (() => { try { return execSync("git rev-parse HEAD").toString().trim(); } catch { return "local"; } })()).slice(0, 12);
const BUILD_ID = process.env.npm_lifecycle_event === "dev" ? "dev" : `${commit}-${Date.now().toString(36)}`;
const versionFile = () => ({
  name: "churchill-version",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json",
      source: JSON.stringify({ build: BUILD_ID, version: "v" + pkg.version, commit }) + "\n" });
  },
});

export default defineConfig({
  base: "/",
  define: {
    __APP_VERSION__: JSON.stringify("v" + pkg.version),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
    // la rama que se publica (`services.json → updates.sites`): el APK pregunta por su versión al sitio de su rama
    __RELEASE_CHANNEL__: JSON.stringify(release ? process.env.GITHUB_REF.replace("refs/heads/", "") : null),
    "import.meta.env.VILLA_PUBLIC": JSON.stringify(season),
  },
  plugins: [react(), versionFile()],
  build: {
    outDir: "dist",
    target: "es2020",
    assetsInlineLimit: 0, // keep world-data etc. as real files, not inlined
  },
  server: {
    port: 8734,
    host: true,
  },
});
