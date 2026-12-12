import { DEFAULT_AVATAR, normalizeAvatar } from "../../avatar/index.js";
import { state } from "../../game/state.js";
import { parade, paths, ridePhase, deckHeight } from "../../game/villa.js";
import { PX_PER_M } from "../../domain/units.js";
import { sink3d } from "../sink3d.js";
import { makeRig } from "./rig3d.js";
import { queueOverLike } from "./bodies.js";
import { ctx } from "./gfx.js";
import { paintAvatarSprite } from "./avatar2d.js";
import { carouselFrame, carouselSeats } from "./carousel.js";
import MATERIALS from "../../assets/materials.json" with { type: "json" };

const V = MATERIALS.seasons.villa;
const gold = V.gold, cream = V.cream, red = V.red, pine = V.pine;
const ease = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t));

function deck(R, item) {
  R.at(0.07, () => {
    for (const [x, a, b, width] of paths(item)) {
      const n = Math.ceil((b - a) / 0.36);
      const rows = Array.from({ length: n + 1 }, (_, j) => {
        const v = a + (b - a) * j / n;
        const z = deckHeight(item, x, a, b, v);
        return [-1, 1].map(side => [x + side * width / 2, v, z]);
      });
      for (let i = 0; i < n; i++) {
        const [l, r] = rows[i], [u, v] = rows[i + 1];
        R.poly([l, r, v, u], i % 2 ? V.planks : V.deck);
        R.line([l, r], 0.014, V.joint);
        for (const [p, q] of [[l, u], [r, v]]) {
          R.line([p, q], 0.055, V.edge);
          if (i % 4 === 1) R.glow(p, 0.06, cream);
        }
      }
    }
  });
}

export function pavilion(R, item) {
  deck(R, item);
  carouselFrame(R, { rM: item.widthM / 2, holiday: true });
}
export function ride(R, item) {
  if (!sink3d()?.fixedRig) pavilion(R, item);
  carouselSeats(R, item.widthM / 2, ridePhase(item));
}

export function mailbox(R, item) {
  deck(R, item);
  const trip = state.parkWalk?.visit;
  const t = trip?.id === item.id ? trip.elapsed : 0;
  const insert = ease((t - 1.6) / 0.78), approach = ease((t - 0.55) / 1.05);
  const tilt = 1.4 * (ease((t - 1.55) / 0.38) - ease((t - 2.32) / 0.42));
  R.at(1.6, () => {
    R.box(0, 0, 0, 0.18, 1, 0.81, pine);
    R.box(0, 0, 0.18, 1.26, 0.88, 0.65, red);
    R.box(0, -0.125, 1.26, 1.53, 0.88, 0.4, V.slot);
    for (const side of [-1, 1]) R.box(0.391 * side, 0, 1.26, 1.54, 0.1, 0.65, red);
    R.box(0, 0, 1.53, 1.68, 0.93, 0.7, red);
    R.box(0, 0, 1.68, 1.76, 1, 0.78, gold);
    R.box(0, 0, 1.76, 1.91, 1.05, 0.8, pine);
    R.poly(R.circle([0, 0.329, 0.85], [1, 0, 0], [0, 0, 1], 0.195, 16), gold);
    R.line([[-0.15, 0.36, 0.85], [0, 0.36, 0.73], [0.15, 0.36, 0.85]], 0.028, cream);
    if (t > 2.42) R.glow([0, 0.36, 0.86], 0.15 * Math.sin((t - 2.42) * Math.PI / 1.18), cream);
    const z = 1.53 - 0.24 * Math.cos(tilt), v = 0.332 - 0.24 * Math.sin(tilt);
    R.poly([[-0.34, 0.332, 1.53], [0.34, 0.332, 1.53], [0.34, v, z], [-0.34, v, z]], gold);
    if (t > 0.5 && t < 2.38) {
      const len = 0.31 * (1 - insert), y = 0.334 + 0.26 * (1 - approach);
      R.box(0, y + len / 2, 1.357, 1.375, 0.48, len, cream);
      if (len > 0.12) R.box(-0.15, y + len - 0.06, 1.375, 1.382, 0.09, 0.07, pine);
    }
  });
}

const profile = normalizeAvatar({ ...DEFAULT_AVATAR, top: { id: "jacket", color: red },
  bottom: { id: "jeans", color: V.navy }, accessories: [{ id: "cap", color: red }] });
export function drawDrummer(view) {
  const { x, y, angle, beat } = parade;
  if (!parade.path.length || x < view.x0 - 35 || x > view.x1 + 35 || y < view.y0 - 35 || y > view.y1 + 35) return;
  queueOverLike({ x, y, paint() {
    const R = makeRig(ctx, x, y, angle, PX_PER_M, state.cam, "cam", MATERIALS.seasons.shade, 2.6);
    const reach = {}, sticks = [];
    for (const side of [-1, 1]) {
      const phase = (beat + (side > 0 ? 0 : 1)) * Math.PI;
      const raise = Math.pow(Math.abs(Math.sin(phase / 2)), 0.82);
      const hand = [0.32, side * 0.32, 1.37 + 0.18 * raise];
      reach[side > 0 ? "R" : "L"] = [hand[0], hand[2], hand[1]];
      sticks.push([hand, [0.65 - 0.15 * raise, side * 0.105, 1.29 + 0.55 * raise]]);
    }
    const person = { x, y, facing: angle, heightM: 2.35, reach };
    const sink = sink3d();
    if (sink) sink.avatar?.(parade, profile, person);
    else paintAvatarSprite(ctx, profile, { ...person, floorZ: 0, ppm: PX_PER_M, moving: true, ph: state.villaClock * 6,
      force: true, lean: h => { const p = R.P(0, 0, h); return [p[0] - x, p[1] - y]; } });
    R.at(1.35, () => {
      for (const side of [-1, 1]) R.line([[0, side * 0.22, 1.66], [0.38, side * 0.23, 1.16]], 0.065, gold);
      const ring = h => R.circle([0.59, 0, h], [1, 0, 0], [0, 1, 0], 0.32, 16);
      const low = ring(0.9), high = ring(1.27);
      for (let i = 0; i < 16; i++) {
        const j = (i + 1) % 16;
        R.poly([low[i], low[j], high[j], high[i]], i % 2 ? red : V.drum);
        R.line([i % 2 ? low[i] : high[i], i % 2 ? high[j] : low[j]], 0.019, cream);
      }
      R.poly(high, cream);
      for (const r of [low, high]) R.line([...r, r[0]], 0.046, gold);
      for (const stick of sticks) {
        R.line(stick, 0.036, V.stick);
        R.dot(stick[1], 0.039, cream);
      }
    });
    R.flush();
  } });
}
