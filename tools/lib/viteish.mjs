// LOS PINTORES EN NODE: importan JSON como lo permite Vite, sin `with { type: "json" }`. Se importa antes que ellos.
import { registerHooks } from "node:module";
registerHooks({
  load(url, context, next) {
    if (url.split("?")[0].endsWith(".json")) return next(url, { ...context, importAttributes: { type: "json" } });
    const out = next(url, context); if (!/\/src\/[^?]+\.jsx?$/.test(url)) return out;
    const text = out.source?.toString() || ""; return text.includes("import.meta.") ? { ...out, source: text.replaceAll("import.meta.glob(", "(() => ({}))(").replaceAll("import.meta.env", "({})") } : out;
  },
});
