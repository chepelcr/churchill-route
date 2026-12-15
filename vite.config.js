import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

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

export default defineConfig({
  base: "/",
  define: {
    __APP_VERSION__: JSON.stringify("v" + pkg.version),
    "import.meta.env.VILLA_PUBLIC": JSON.stringify(season),
  },
  plugins: [react()],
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
