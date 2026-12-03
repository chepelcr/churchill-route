// node retime-portones.mjs <toma original.mp4> <toma rápida.mp4> <tiempos.json> <cuatro cruces en segundos>
// Conserva el gesto de apertura y comprime los enlaces sin cortar la toma.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const [input, output, timings, ...args] = process.argv.slice(2);
const crossings = args.map(Number);
if (!input || !output || !timings || crossings.length !== 4 || !crossings.every(Number.isFinite)) {
  throw new Error("Indique la toma, los dos archivos de salida y los cuatro tiempos de cruce de la captura.");
}
const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration",
  "-of", "default=noprint_wrappers=1:nokey=1", input], { encoding: "utf8" }).trim());
const target = 15;
// Dos segundos de aproximación dejan ver cómo arranca el portón. Medio segundo
// después del cruce mantiene a la moto a velocidad normal hasta librarlo.
const normal = crossings.map((time) => [Math.max(0, time - 2), Math.min(duration, time + 0.55)]);
if (normal.some(([a, b], i) => b <= a || (i > 0 && a <= normal[i - 1][1])) || !(duration > target)) {
  throw new Error("Los cruces deben estar en orden y separados para retimar el recorrido.");
}
const realTime = normal.reduce((sum, [a, b]) => sum + b - a, 0);
const factor = (target - realTime) / (duration - realTime);
const at = (t) => factor * t + (1 - factor) * normal.reduce((sum, [a, b]) =>
  sum + Math.max(0, Math.min(t, b) - a), 0);
const windows = normal.map(([a, b]) => `max(0,min(T,${b})-${a})`).join("+");
const filter = `setpts='(${factor}*T+${1 - factor}*(${windows}))/TB',fps=30,tpad=stop_mode=clone:stop_duration=0.1`;
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", input, "-vf", filter, "-frames:v", "450", "-an",
  "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output], { stdio: "inherit" });
writeFileSync(timings, JSON.stringify({
  labels: normal.map(([a]) => Math.round(at(a) * 30) / 30),
  crossings: crossings.map((t) => Math.round(at(t) * 30) / 30),
}, null, 2) + "\n");
