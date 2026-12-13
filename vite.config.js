import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync, readFileSync } from "node:fs";
import { findVillaRecording } from "./src/audio/villaRadio.js";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const villaRecording = findVillaRecording(readdirSync(new URL("./public/audio/", import.meta.url)));

// La Ruta del Churchill — served at the domain root (CNAME churchill.jcampos.dev),
// so base is "/". Output goes to dist/ for the GitHub Pages workflow.
// GitHub Pages y su APK de prueba pueden adelantarse al adaptador de Amplify.
// No incluir este catálogo ni la fecha simulada de las pruebas en producción.
const preview = process.env.GITHUB_REF === "refs/heads/development"
  ? JSON.parse(readFileSync(new URL("./tests/fixtures/villa-mora-v4.json", import.meta.url), "utf8")).seasons[0]
  : null;
if (preview?.pack.placements.some(p => p.infant)) throw Error("El catálogo de prueba debe ser público");

export default defineConfig({
  base: "/",
  define: {
    __APP_VERSION__: JSON.stringify("v" + pkg.version),
    "import.meta.env.VILLA_PREVIEW": JSON.stringify(preview),
    "import.meta.env.VILLA_RECORDING": JSON.stringify(villaRecording),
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
