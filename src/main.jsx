import { isNative } from "./app/native.js";
import "./render/lowCamera.js";   // primero: `?camaraBaja=` baja el pinhole antes de que lo copie ningún pintor
import React from "react";
import ReactDOM from "react-dom/client";
// Self-hosted fonts (bundled woff2 — the game works fully offline / in the APK)
import "@fontsource/bungee/400.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/600.css";
import "./game/index.js";   // side-effect: builds the engine, sets window.Game
import App from "./ui/App.jsx";
import { applyEditorContent } from "./game/editorContent.js";
import "./styles.css";

applyEditorContent();
const root = ReactDOM.createRoot(document.getElementById("root"));
if (__RELEASE_CHANNEL__ !== "main" && new URLSearchParams(location.search).get("fase0") === "1") {
  import("./ui/PhaseZero.jsx").then(({ default: PhaseZero }) => {
    root.render(<PhaseZero><App /></PhaseZero>);
  }).catch(() => root.render(<App />));
} else root.render(<App />);

// Register the offline service worker (served from the site root). Inside the
// Capacitor shell the app is already local — a SW would only cache stale bundles.
if ("serviceWorker" in navigator && !isNative()) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("SW registration failed:", e));
  });
}
