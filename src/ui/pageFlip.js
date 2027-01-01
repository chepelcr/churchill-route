// EL PASAPORTE SE HOJEA. Todo cambio de hoja (sellos, logros, ajustes y sus pestañas, la biblioteca) pasa por aquí: la
// mitad de la hoja que se deja gira sobre el lomo y al otro lado trae la mitad de la que sigue. React cambia la
// página de una vez, debajo; lo que gira son copias quietas, sin teclado ni lectura, que se van al terminar.
import { flushSync } from "react-dom";
import { sfx } from "../game/audio.js";

const TURN_MS = 620;
const HALFWAY = 0.42;       // la otra cara se copia cuando la hoja va casi de canto: para entonces ya llegó su foto
const MAX_STRETCH = 1.4;    // dos hojas de alto muy distinto (el teléfono parado) no son la misma: ahí sólo se funde
let settle = null;          // termina de una vez la hoja que va en el aire

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const liveScene = () => [...document.querySelectorAll(".port-scene")].filter((el) => !el.closest(".port-flip")).pop();
const make = (className, parent, style) => {
  const el = document.createElement("div");
  el.className = className;
  Object.assign(el.style, style);
  parent?.append(el);
  return el;
};

function picture(scene) {
  const { left, top, width, height } = scene.getBoundingClientRect();
  const copy = scene.cloneNode(true);
  // de la pantalla salen sus tintas y del escritorio sus reglas: cada copia viaja con las suyas
  const wrap = make(scene.closest(".screen-anim") ? "screen-anim" : "");
  make(scene.closest(".port-desk")?.className || "", wrap).append(copy);
  Object.assign(copy.style, { clipPath: "none", width: width + "px", height: height + "px" });
  const from = scene.querySelectorAll("canvas"), rolled = scene.querySelectorAll(".scrolly, .port-choices, .port-form, .avatar-tabs, .station-pick");
  copy.querySelectorAll("canvas").forEach((c, i) => { if (from[i].width && from[i].height) c.getContext("2d")?.drawImage(from[i], 0, 0); });
  // un id repetido confunde a quien lo busca; los de un dibujo se quedan, que el texto en arco se escribe sobre uno
  copy.querySelectorAll("[id]").forEach((el) => { if (!el.closest("svg")) el.removeAttribute("id"); });
  return { copy: wrap, left, top, width, height, scroll(node) {
    node.querySelectorAll(".scrolly, .port-choices, .port-form, .avatar-tabs, .station-pick").forEach((el, i) => {
      if (rolled[i]) { el.scrollTop = rolled[i].scrollTop; el.scrollLeft = rolled[i].scrollLeft; }
    });
  } };
}

// media hoja de una foto, puesta en `x` (px) dentro de `parent`
function half(shot, right, parent, x, y, className) {
  const face = make("port-half " + className, parent, {
    left: x + "px", top: y + "px", width: shot.width / 2 + "px", height: shot.height + "px",
  });
  const copy = shot.copy.cloneNode(true);
  const from = shot.copy.querySelectorAll("canvas");
  copy.querySelectorAll("canvas").forEach((c, i) => { if (from[i].width && from[i].height) c.getContext("2d")?.drawImage(from[i], 0, 0); });
  copy.querySelector(".port-scene").style.left = (right ? -shot.width / 2 : 0) + "px";
  face.append(copy);
  shot.scroll(copy);
  return face;
}

/** Pasa la hoja: `dir` 1 hacia adelante, -1 hacia atrás. `commit` cambia la página y corre siempre, haya hoja o no. */
export function flipPage(dir, commit) {
  settle?.();
  const before = liveScene();
  if (!before || calm() || document.hidden) { commit(); return; }
  const old = picture(before), dialog = before.closest("dialog");
  flushSync(commit);
  const scene = liveScene();
  if (!scene) return;
  sfx.play("page_turn");
  // el libro ya estaba abierto: la pantalla que llega no vuelve a entrar
  const screen = scene.closest(".screen-anim");
  if (screen) screen.style.animation = "none";
  const box = scene.getBoundingClientRect();
  if (Math.max(box.height / old.height, old.height / box.height) > MAX_STRETCH) {
    scene.animate([{ opacity: 0.1, transform: `translateX(${8 * dir}px)` }, {}], { duration: 260, easing: "ease-out" });
    return;
  }

  // Las copias viven fuera de la pantalla que React cambia, dentro del diálogo si el pasaporte es uno.
  const stage = make("port-flip", dialog || screen?.parentElement || document.body);
  stage.setAttribute("aria-hidden", "true");
  stage.inert = true;
  const o = stage.getBoundingClientRect();
  const axis = box.left + box.width / 2 - o.left, top = old.top - o.top;
  stage.style.perspectiveOrigin = `${axis}px ${box.top + box.height / 2 - o.top}px`;
  const fwd = dir > 0;
  // se ve sólo la mitad que la hoja va destapando; la otra llega pegada a ella
  scene.style.clipPath = fwd ? "inset(-60px -60px -60px 50%)" : "inset(-60px 50% -60px -60px)";
  half(old, !fwd, stage, fwd ? axis - old.width / 2 : axis, top, "still");
  const cast = make("port-cast", stage, { left: (fwd ? axis : axis - box.width / 2) + "px", top: box.top - o.top + "px", width: box.width / 2 + "px", height: box.height + "px" });
  cast.dataset.side = fwd ? "right" : "left";
  const leaf = make("port-turning", stage, { left: axis + "px" });
  const shade = (face, side) => { const s = make("port-shade", face); s.dataset.side = side; return s; };
  // la cara que se deja: hacia adelante es la derecha; hacia atrás, la izquierda, que ya viene volteada
  const leaving = half(old, fwd, leaf, 0, top, fwd ? "front" : "back");
  const timing = { duration: TURN_MS, easing: "cubic-bezier(.4,.02,.25,1)", fill: "both" };
  const pose = (k, skew) => ({ transform: `rotateY(${-180 * (fwd ? k : 1 - k)}deg) skewY(${skew}deg)` });
  const turn = leaf.animate([pose(0, 0), pose(0.25, -2.6), pose(0.5, -1.6), pose(0.75, 1.2), pose(1, 0)], timing);
  shade(leaving, fwd ? "left" : "right").animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.5 }, { opacity: 0.9 }], timing);
  cast.animate([{ opacity: 0.85 }, { opacity: 0 }], timing);

  let arriving = null, raf = 0;
  const reveal = () => {
    if (arriving || !scene.isConnected) return;
    scene.style.clipPath = "";
    const now = picture(scene);
    scene.style.clipPath = fwd ? "inset(-60px -60px -60px 50%)" : "inset(-60px 50% -60px -60px)";
    arriving = half(now, !fwd, leaf, 0, now.top - o.top, fwd ? "back" : "front");
    const s = shade(arriving, fwd ? "right" : "left").animate([{ opacity: 0.9 }, { opacity: 0.9, offset: 0.5 }, { opacity: 0 }], timing);
    s.currentTime = turn.currentTime;
  };
  const watch = () => {
    const k = turn.effect.getComputedTiming().progress;
    if (k >= HALFWAY) reveal();
    else raf = requestAnimationFrame(watch);
  };
  raf = requestAnimationFrame(watch);
  settle = () => {
    settle = null;
    cancelAnimationFrame(raf);
    turn.onfinish = null;
    stage.remove();
    scene.style.clipPath = "";
  };
  turn.onfinish = settle;
}
