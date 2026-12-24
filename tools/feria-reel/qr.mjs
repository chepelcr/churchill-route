// EL CÓDIGO QR de las piezas de la feria, como SVG con los cuadritos redondeados (`afiche.mjs`, `montar-qr.mjs`). pip install segno
import { execFileSync } from "node:child_process";
export const py = (code, ...args) => execFileSync("python3", ["-c", code, ...args], { encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } });
export function qrSvg(link) {
  const rows = JSON.parse(py("import segno,json,sys\nprint(json.dumps([[int(c) for c in r] for r in segno.make(sys.argv[1],error='q',micro=False).matrix]))", link));
  // el código: cuadritos redondeados, y los tres ojos enteros
  const n = rows.length, eye = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  let svg = ""; rows.forEach((r, y) => r.forEach((c, x) => { if (c && !eye(x, y)) svg += `<rect x="${x + 0.04}" y="${y + 0.04}" width=".92" height=".92" rx=".26"/>`; }));
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) svg += `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.5" fill="none" stroke="#14103a" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx=".8" fill="#c2187c"/>`;
  return `<svg viewBox="0 0 ${n} ${n}" fill="#14103a" width="100%" height="100%">${svg}</svg>`;
}
