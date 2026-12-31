// src/ui/avatar/PixelAvatar.jsx — TU PERSONAJE EN LA INTERFAZ, PÍXEL POR PÍXEL.
//
// Lo mismo que hace Tsuru Account con su `PixelCanvas`: el sprite se pinta a UN
// píxel de lienzo por celda y el navegador lo agranda con vecino más cercano, a
// escala ENTERA, para que cada celda siga siendo un cuadrado nítido. Con una
// escala fraccionaria unas filas salen de 3 px y otras de 4, y el pixel art se ve
// sucio sin que se sepa por qué.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FRAMES, HEAD_ROWS, Raster, SPRITE_SIZE, avatarKey, composeAvatar, cropSprite } from "../../avatar/index.js";

export const DIRECTIONS = ["front", "right", "back", "left"];

/** true si la persona le pidió al sistema menos movimiento. */
export function useReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;
    const update = () => setReduced(media.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** Si una media query se cumple, y que se entere cuando cambia. */
export function useMedia(query) {
  const [hit, setHit] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;
    const update = () => setHit(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [query]);
  return hit;
}

/** El cuadro de una animación: respira quieto, da pasos caminando; quieto en 0 si se pidió menos movimiento. */
export function useFrame(motion, playing = true) {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!playing || reduced) { setFrame(0); return undefined; }
    const id = setInterval(() => setFrame((f) => (f + 1) % FRAMES[motion]), motion === "walk" ? 130 : 650);
    return () => clearInterval(id);
  }, [motion, playing, reduced]);
  return frame;
}

/** Una cuadrícula de celdas en un lienzo, agrandada `scale` veces. */
export function PixelCells({ sprite, scale = 1, label, className = "", style }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const raster = new Raster(sprite.width, sprite.height);
    raster.grid(sprite.cells, 0, 0);
    ctx.putImageData(new ImageData(raster.data, sprite.width, sprite.height), 0, 0);
  }, [sprite]);
  return (
    <canvas ref={ref} width={sprite.width} height={sprite.height}
      className={`pixel-canvas ${className}`.trim()}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      style={{ width: sprite.width * scale, height: sprite.height * scale, ...style }} />
  );
}

// EL BASTÓN EN EL DIBUJO PLANO: Tsuru no tiene nada en la mano, así que se le pinta al lado de su mano derecha —a la
// izquierda de la pantalla de frente, a la derecha de espaldas—, del suelo a la cintura y con su gancho. Las mismas
// tintas del 3D; de lado, el cercano va encima del cuerpo y el lejano (mirando a la izquierda) detrás.
const STICK_INK = { wood: ["#9a5a2c", "#7a4420"], candy: ["#e0334a", "#fbf7ee"] };
const sticks = new WeakMap();
function withStick(sprite, direction, profile, kind) {
  if (!STICK_INK[kind] || profile.wheelchair?.enabled) return sprite;
  const key = direction + kind, memo = sticks.get(sprite) || {};
  if (memo[key]) return memo[key];
  const cells = sprite.cells.map((row) => [...row]), foot = Math.round(sprite.anchorY) - 1, top = foot - 21;
  const side = direction === "right" || direction === "left", out = direction === "front" || direction === "left" ? -1 : 1;
  const mid = (sprite.width - 1) / 2, c = Math.round(mid + out * (side ? 5 : 11));
  const dot = (r, col, i) => {
    if (!cells[r] || cells[r][col] === undefined) return;
    if (direction === "left" && cells[r][col]) return;
    cells[r][col] = STICK_INK[kind][kind === "candy" ? (i >> 1) % 2 : i % 5 === 0 ? 1 : 0];
  };
  for (let r = foot, i = 0; r >= top; r--, i++) dot(r, c, i);
  [[top - 1, 0], [top - 2, 1], [top - 2, 2], [top - 1, 3], [top, 3]].forEach(([r, d], i) => dot(r, c + d * (side ? (direction === "right" ? 1 : -1) : out), i + 1));
  memo[key] = { ...sprite, cells };
  sticks.set(sprite, memo);
  return memo[key];
}

/**
 * El personaje de cuerpo entero, a la escala entera más grande que quepa en su
 * caja (la mide con un ResizeObserver, así que el CSS decide el tamaño).
 */
export function AvatarStage({ profile, direction = "front", motion = "idle", playing = true, label,
  maxScale = 8, className = "", children, held = null }) {
  const frame = useFrame(motion, playing);
  const sprite = withStick(composeAvatar(profile, { direction, motion, frame }), direction, profile, held?.cane);
  const box = useRef(null);
  const [scale, setScale] = useState(3);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const s = Math.floor(Math.min(width / sprite.width, height / sprite.height));
      setScale(Math.max(1, Math.min(maxScale, s)));
    };
    fit();
    const watcher = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    watcher?.observe(el);
    return () => watcher?.disconnect();
  }, [maxScale, sprite.width, sprite.height]);
  return (
    <div ref={box} className={`avatar-stage ${className}`.trim()}>
      <PixelCells sprite={sprite} scale={scale} label={label} />
      {children}
    </div>
  );
}

/** La cabeza recortada, como la del retrato de Tsuru: para el círculo de la portada. */
export function headSprite(profile, direction = "front") {
  const full = composeAvatar(profile, { direction });
  const cells = full.cells.slice(0, HEAD_ROWS + full.height - SPRITE_SIZE.height);
  return cropSprite({ ...full, cells, height: cells.length });
}

export function AvatarHead({ profile, size = 40, label, direction = "front" }) {
  const key = avatarKey(profile);
  const sprite = useMemo(() => headSprite(profile, direction), [key, direction]); // eslint-disable-line react-hooks/exhaustive-deps
  const scale = Math.max(1, Math.floor(size / Math.max(sprite.width, sprite.height)));
  return <PixelCells sprite={sprite} scale={scale} label={label} className="avatar-head" />;
}

/** Una miniatura de opción: el sprite recortado, a la escala entera que quepa en `box`. */
export function Thumb({ sprite, box = 44 }) {
  const scale = Math.max(1, Math.min(4, Math.floor(box / Math.max(sprite.width, sprite.height))));
  return <PixelCells sprite={sprite} scale={scale} />;
}
