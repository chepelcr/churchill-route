// EL CATÁLOGO PARA TSURU: junta los precios del juego en una lista y la escribe en `src/content/shop-catalog.generated.json`, con la
// huella de su contenido (`digest`) y un número de versión que sube solo cuando algo cambia. node tools/export-shop.mjs [--check: sólo compara]
// Después se copia a Tsuru, que es quien cobra: su prueba compara la huella.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { portFinds } from "../src/domain/port.js";
import { giftCatalog, shopCatalog } from "../src/domain/shopCatalog.js";

const at = (p) => new URL("../" + p, import.meta.url), read = (p) => JSON.parse(readFileSync(at(p), "utf8"));
const [es, en] = ["es", "en"].map((l) => read(`src/i18n/${l}.json`)), text = (k) => { if (!es[k] || !en[k]) throw Error("sin texto: " + k); return { es: es[k], en: en[k] }; };
export function build() {
  const FERIA = read("src/render/c2d/feriaAssets.json"), ECONOMY = read("src/content/economy.json"), strip = ({ _note, ...o }) => o;
  const list = read("content/world/attractions.json"), all = [].concat(list.attractions || list), rides = all.filter((a) => FERIA[a.kind]?.view3d?.ride).map((a) => a.id);
  const season = read("tests/fixtures/villa-mora-v4.json").seasons[0];
  const body = { schema: 1, items: shopCatalog(text, season), gifts: giftCatalog(rides), finds: { "isle-relic": FERIA.iriria.view3d.isle.hollow.relic.coins, ...portFinds }, earn: strip(ECONOMY.earn.limits) };
  return { digest: createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16), ...body };
}
const OUT = "src/content/shop-catalog.generated.json", VERSION = "src/content/shop-version.generated.json";
export const written = () => ({ catalog: read(OUT), version: read(VERSION) });
if (process.argv[1]?.endsWith("export-shop.mjs")) {
  const c = build(), old = existsSync(at(OUT)) ? written().catalog : { version: 0 };
  if (process.argv.includes("--check")) { if (old.digest !== c.digest) { console.error("el catálogo exportado está viejo: node tools/export-shop.mjs"); process.exit(1); } }
  else {
    const version = old.digest === c.digest ? old.version : old.version + 1;
    writeFileSync(at(OUT), JSON.stringify({ version, ...c }) .replace(/\{"sku"/g, '\n{"sku"') + "\n");
    writeFileSync(at(VERSION), JSON.stringify({ version, digest: c.digest }) + "\n");
    console.log(`${c.items.length} artículos, ${c.gifts.length} regalos, versión ${version} (${c.digest})`);
  }
}
