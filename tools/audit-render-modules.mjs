// Inventario de los módulos de render del cliente. Los workers se emiten
// aparte. Una exportación omitida aún puede tener consumidores en herramientas.
import { readdirSync } from "node:fs";
import { relative } from "node:path";
import { build } from "vite";

const { output } = await build({ logLevel: "error",
  build: { write: false, reportCompressedSize: false, minify: false } });
const files = readdirSync("src/render", { recursive: true })
  .filter(file => file.endsWith(".js")).map(file => "src/render/" + file).sort();
const included = new Map();
for (const chunk of output) {
  if (chunk.type !== "chunk") continue;
  for (const [id, info] of Object.entries(chunk.modules)) {
    const name = relative(".", id);
    if (files.includes(name)) included.set(name, { chunk: chunk.fileName, omitted: info.removedExports });
  }
}
console.log(JSON.stringify({
  total: files.length,
  inPageChunks: included.size,
  other: files.filter(name => !included.has(name)),
  workers: output.filter(chunk => chunk.fileName.includes("worker-")).map(chunk => chunk.fileName),
  omittedExports: [...included.values()].reduce((n, module) => n + module.omitted.length, 0),
  modules: Object.fromEntries([...included].sort(([a], [b]) => a.localeCompare(b))),
}, null, 2));
