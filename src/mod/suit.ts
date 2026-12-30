/**
 * The bearer's suit and the ten Weatherstones.
 *
 * Suit pieces are modelled in bone space, because CLEO+ hangs them straight on
 * the skeleton: X runs along the bone (up the spine, down the limbs) and, on the
 * torso and head, Y points forward. Limb pieces are symmetrical around X, so one
 * model fits both sides.
 */
import type { RingLight } from "./config";
import { Mesh, type Collision, type RGBA, type V3 } from "./rw";
import { aim, bake, cross, lathe, mix, norm, torus, type Model } from "./shapes";

type Xf = (p: V3) => V3;
const same: Xf = (p) => p;
const chain = (outer: Xf, inner: Xf): Xf => (p) => outer(inner(p));
const solid = (c: number[]): RGBA => [c[0], c[1], c[2], 255];
const glow = (c: number[]): RGBA => [c[0], c[1], c[2], 254];
const speck: Collision = { sphere: { center: [0, 0, 0], radius: 0.1 } };
const cloth = (alpha = 255) => {
  const m = new Mesh();
  m.material({ color: [255, 255, 255, alpha], texture: "rw_grain" });
  return m;
};

// ------------------------------------------------------------------- looks
export type Plate = { id: string; name: string; plate: number[]; trim: number[] };
export const PLATES: Plate[] = [
  { id: "night", name: "Night", plate: [36, 42, 56], trim: [84, 94, 114] },
  { id: "bone", name: "Bone", plate: [216, 208, 192], trim: [140, 130, 118] },
  { id: "oxide", name: "Oxide", plate: [112, 50, 42], trim: [176, 100, 76] },
];
type Palette = { plate: RGBA; trim: RGBA; light: RGBA; hot: RGBA };
export const paletteFor = (plate: Plate, ring: RingLight): Palette => ({ plate: solid(plate.plate), trim: solid(plate.trim), light: glow(ring.base), hot: glow(ring.hot) });

// ------------------------------------------------------------------ pieces
export type PieceName = "rw_s_head" | "rw_s_chest" | "rw_s_belt" | "rw_s_uarm" | "rw_s_farm" | "rw_s_thigh" | "rw_s_calf";
/** Which bones each piece hangs on, with its offset along the bone. */
export const WORN: { piece: PieceName; bone: number; at: V3 }[] = [
  { piece: "rw_s_head", bone: 5, at: [0, 0, 0] },
  { piece: "rw_s_chest", bone: 3, at: [0, 0, 0] },
  { piece: "rw_s_belt", bone: 2, at: [-0.04, 0, 0] },
  { piece: "rw_s_uarm", bone: 22, at: [0, 0, 0] },
  { piece: "rw_s_uarm", bone: 32, at: [0, 0, 0] },
  { piece: "rw_s_farm", bone: 23, at: [0, 0, 0] },
  { piece: "rw_s_farm", bone: 33, at: [0, 0, 0] },
  { piece: "rw_s_thigh", bone: 51, at: [0, 0, 0] },
  { piece: "rw_s_thigh", bone: 41, at: [0, 0, 0] },
  { piece: "rw_s_calf", bone: 52, at: [0, 0, 0] },
  { piece: "rw_s_calf", bone: 42, at: [0, 0, 0] },
];
/** The chest socket that holds a Weatherstone (bone 3). */
export const SOCKET: V3 = [0.13, 0.172, 0];

/** Turns a shape built around Z into one built around X, squashed front to back. */
const along = (depth = 1, y = 0, xf: Xf = same): Xf => (p) => xf([p[2], p[0] * depth + y, p[1]]);

function addPiece(m: Mesh, name: PieceName, c: Palette, xf: Xf, mask: boolean) {
  const ring = (x: number, r: number, t: number, col: RGBA, depth = 1, y = 0, seg = 12) => torus(m, r, t, seg, 4, col, 0, (p) => along(depth, y, xf)([p[0], p[1], p[2] + x]));
  if (name === "rw_s_chest") {
    lathe(m, [[0.158, -0.17], [0.168, -0.04], [0.2, 0.1], [0.196, 0.2], [0.118, 0.275]], 12, (t, s) => mix(c.plate, c.trim, (s % 3 === 0 ? 0.45 : 0) + t * 0.15), 0, along(0.74, 0.012, xf));
    ring(-0.165, 0.16, 0.011, c.light, 0.74, 0.012);
    ring(0.262, 0.128, 0.016, c.trim, 0.8, 0.012);
    // two bright seams running from the shoulders into the socket
    for (const s of [-1, 1])
      lathe(m, [[0.009, 0], [0.013, 0.09], [0, 0.17]], 4, c.light, 0, chain(xf, aim([SOCKET[0] + 0.02, SOCKET[1] - 0.018, s * 0.035], [0.75, -0.32, s])));
    // the socket itself: a raised collar, empty until a stone is worn
    lathe(m, [[0.056, 0], [0.066, 0.016], [0.05, 0.026]], 8, c.trim, 0, chain(xf, aim([SOCKET[0], SOCKET[1] - 0.034, 0], [0, 1, 0])));
    torus(m, 0.058, 0.007, 10, 4, c.light, 0, chain(xf, aim([SOCKET[0], SOCKET[1] - 0.008, 0], [0, 1, 0])));
    // three lights down the back
    for (let i = 0; i < 3; i++) lathe(m, [[0, 0], [0.02, 0.02], [0, 0.075]], 4, c.light, 0, chain(xf, aim([-0.08 + i * 0.1, -0.142 - i * 0.006, 0], [1, 0, 0])));
  }
  if (name === "rw_s_belt") {
    lathe(m, [[0.15, -0.12], [0.172, -0.05], [0.166, 0.05], [0.15, 0.09]], 12, (_t, s) => (s % 2 ? c.plate : mix(c.plate, c.trim, 0.35)), 0, along(0.76, 0.01, xf));
    ring(0.03, 0.17, 0.013, c.trim, 0.76, 0.01);
    lathe(m, [[0, 0], [0.034, 0.02], [0, 0.034]], 6, c.light, 0, chain(xf, aim([0.03, 0.128, 0], [0, 1, 0])));
  }
  if (name === "rw_s_uarm") {
    lathe(m, [[0.03, -0.075], [0.098, -0.05], [0.114, 0.03], [0.086, 0.1], [0.07, 0.13], [0.066, 0.25]], 9, (t, s) => mix(c.plate, c.trim, t < 0.45 ? 0.35 + (s % 3 ? 0 : 0.35) : 0), 0, along(1, 0, xf));
    ring(0.075, 0.103, 0.01, c.light);
    ring(0.245, 0.068, 0.009, c.trim);
  }
  if (name === "rw_s_farm") {
    lathe(m, [[0.052, 0.01], [0.074, 0.05], [0.066, 0.14], [0.058, 0.19], [0.078, 0.245]], 9, (t, s) => mix(c.plate, c.trim, t > 0.75 ? 0.6 : s % 3 ? 0.05 : 0.35), 0, along(1, 0, xf));
    ring(0.055, 0.075, 0.008, c.light);
    ring(0.243, 0.078, 0.009, c.light);
  }
  if (name === "rw_s_thigh") {
    lathe(m, [[0.09, 0.05], [0.118, 0.1], [0.108, 0.24], [0.092, 0.37]], 10, (t, s) => mix(c.plate, c.trim, s % 5 === 0 ? 0.5 : t * 0.12), 0, along(1, 0, xf));
    ring(0.1, 0.117, 0.009, c.light);
    ring(0.365, 0.093, 0.01, c.trim);
  }
  if (name === "rw_s_calf") {
    lathe(m, [[0.05, -0.075], [0.096, -0.03], [0.098, 0.04], [0.08, 0.09], [0.086, 0.18], [0.068, 0.33], [0.088, 0.41]], 10, (t, s) => mix(c.plate, c.trim, t < 0.4 ? 0.5 : s % 5 === 0 ? 0.5 : 0.05), 0, along(1, 0, xf));
    ring(0.062, 0.094, 0.009, c.light);
    ring(0.405, 0.088, 0.009, c.light);
  }
  if (name === "rw_s_head") {
    if (mask) {
      lathe(m, [[0.05, -0.085], [0.088, -0.05], [0.112, 0.04], [0.118, 0.11], [0.098, 0.18], [0.045, 0.222], [0, 0.23]], 12, (t, s) => mix(c.plate, c.trim, s >= 1 && s <= 4 && t < 0.75 ? 0.05 : 0.3), 0, along(1.14, 0.022, xf));
      // two slanted eye slits
      for (const s of [-1, 1]) lathe(m, [[0, 0], [0.013, 0.02], [0, 0.082]], 4, c.hot, 0, chain(xf, aim([0.066, 0.146, s * 0.014], [0.34, -0.36, s])));
      lathe(m, [[0, 0], [0.011, 0.03], [0, 0.1]], 4, c.light, 0, chain(xf, aim([0.125, 0.152, 0], [0.85, -0.42, 0])));
    } else {
      for (const s of [-1, 1]) lathe(m, [[0, 0], [0.036, 0.008], [0.026, 0.026], [0, 0.03]], 7, (t) => (t > 0.5 ? c.light : c.trim), 0, chain(xf, aim([0.07, 0.01, s * 0.098], [0, 0, s])));
    }
    // an open ring that stands behind the head, broken at the bottom
    const seg = 18;
    for (let i = 0; i < seg; i++) {
      const at = (k: number): V3 => {
        const a = Math.PI * (-0.32 + (k / seg) * 1.64);
        return [0.09 + Math.sin(a) * 0.185, -0.135, Math.cos(a) * 0.185];
      };
      const [a, b] = [at(i), at(i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const r = 0.006 + 0.01 * Math.sin((Math.PI * (i + 0.5)) / seg);
      lathe(m, [[r, 0], [r, len * 1.04]], 4, i % 6 === 2 ? c.hot : c.light, 0, chain(xf, aim(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]])));
    }
  }
}

export function suitModels(ring: RingLight, plate: Plate, mask: boolean, fit: number): Record<PieceName, Model> {
  const c = paletteFor(plate, ring);
  const out = {} as Record<PieceName, Model>;
  for (const name of new Set(WORN.map((w) => w.piece))) {
    const m = cloth();
    // "fit" widens a piece without stretching it along the bone
    addPiece(m, name, c, (p) => [p[0], p[1] * fit, p[2] * fit], mask);
    bake(m, name === "rw_s_head" || name === "rw_s_chest" || name === "rw_s_belt" ? [0.6, 0.65, 0.35] : [-0.35, 0.75, 0.45], 0.7);
    out[name] = { mesh: m, col: speck };
  }
  return out;
}

// ------------------------------------------------------------ Weatherstones
export type Stone = { n: number; name: string; power: string; cooldown: number; cost: number; color: [number, number, number] };
export const STONES: Stone[] = [
  { n: 1, name: "Stormglass", power: "Lightning hits every alien within 45 metres. With none around, it hits where you look.", cooldown: 12, cost: 15, color: [255, 236, 110] },
  { n: 2, name: "Mistveil", power: "You vanish for 12 seconds. Aliens, police and everyone else lose track of you.", cooldown: 25, cost: 12, color: [186, 204, 214] },
  { n: 3, name: "Hoarfrost", power: "Every alien nearby is locked in ice for 9 seconds.", cooldown: 25, cost: 15, color: [142, 226, 255] },
  { n: 4, name: "Galeknot", power: "Launches you where you're looking and throws back anything close.", cooldown: 5, cost: 8, color: [120, 236, 190] },
  { n: 5, name: "Hailfall", power: "Six exploding hailstones land in a circle around you. You aren't hurt.", cooldown: 20, cost: 18, color: [112, 142, 236] },
  { n: 6, name: "Morningdew", power: "Heals you and your bearers, fills your armour and restores half your charge.", cooldown: 40, cost: 0, color: [84, 168, 255] },
  { n: 7, name: "Longdusk", power: "The whole world slows to a third of its speed for 8 seconds.", cooldown: 30, cost: 12, color: [255, 142, 66] },
  { n: 8, name: "Mirage", power: "Three copies of you appear. Aliens attack them for 14 seconds.", cooldown: 30, cost: 15, color: [244, 122, 216] },
  { n: 9, name: "Moonwake", power: "Puts you back where you were 8 seconds ago, with the health you had then.", cooldown: 20, cost: 10, color: [214, 204, 255] },
  { n: 10, name: "Aurora", power: "A lucky gift: healing, a big gun, a fast car, money or a clean record.", cooldown: 60, cost: 10, color: [122, 255, 214] },
];

/** Adds an extruded convex outline. Points are counter-clockwise seen from the front (+d). */
function slab(m: Mesh, pts: [number, number][], d0: number, d1: number, c: RGBA, xf: Xf) {
  const P = (i: number, d: number) => xf([pts[i][0], pts[i][1], d]);
  const dark = mix(c, [0, 0, 0, c[3]], 0.35);
  for (let i = 1; i < pts.length - 1; i++) {
    m.face(P(0, d1), P(i, d1), P(i + 1, d1), c);
    m.face(P(0, d0), P(i + 1, d0), P(i, d0), dark);
  }
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    m.quad(P(i, d0), P(j, d0), P(j, d1), P(i, d1), i % 2 ? dark : mix(c, dark, 0.5));
  }
}

/** Draws stone n, about 1 unit across, facing +d in (u, v, d) space. */
export function addStone(m: Mesh, n: number, xf: Xf) {
  const s = STONES[n - 1];
  const c = glow(s.color);
  const hot = glow(s.color.map((v) => v + (255 - v) * 0.6));
  const deep = glow(s.color.map((v) => v * 0.6));
  const turn = (a: number): Xf => (p) => xf([p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]]);
  if (n === 1) {
    slab(m, [[-0.18, 0.02], [0.14, 0.02], [0.32, 0.5], [0, 0.5]], 0, 0.2, hot, xf);
    slab(m, [[-0.22, -0.5], [0.3, 0.1], [-0.06, 0.1]], 0.02, 0.18, c, xf);
  }
  if (n === 2)
    [[0.05, 0.3, 0.3], [-0.06, 0, 0.44], [0.07, -0.3, 0.26]].forEach(([x, y, w], i) => slab(m, [[x - w, y], [x - w * 0.6, y - 0.1], [x + w * 0.6, y - 0.1], [x + w, y], [x + w * 0.6, y + 0.1], [x - w * 0.6, y + 0.1]], i * 0.04, 0.12 + i * 0.05, i === 1 ? hot : c, xf));
  if (n === 3) {
    for (let i = 0; i < 6; i++) slab(m, [[0.05, 0], [0.24, -0.075], [0.5, 0], [0.24, 0.075]], 0, 0.14, i % 2 ? c : hot, turn((i * Math.PI) / 3));
    slab(m, Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 0.13, Math.sin((i * Math.PI) / 3) * 0.13] as [number, number]), 0, 0.22, hot, xf);
  }
  if (n === 4) for (let i = 0; i < 3; i++) slab(m, [[0.02, -0.04], [0.32, -0.16], [0.5, 0.1], [0.22, 0.14]], i * 0.02, 0.16 + i * 0.02, i ? c : hot, turn((i * Math.PI * 2) / 3 + 0.3));
  if (n === 5)
    for (const [x, y, r] of [[-0.18, 0.18, 0.26], [0.22, 0.24, 0.18], [0.12, -0.2, 0.27], [-0.3, -0.24, 0.15]])
      lathe(m, [[0, -r * 0.6], [r * 0.85, -r * 0.2], [r * 0.85, r * 0.35], [0, r * 0.8]], 6, (t) => (t > 0.5 ? hot : c), 0, (p) => xf([p[0] + x, p[1] + y, p[2] + 0.12]));
  if (n === 6) lathe(m, [[0, -0.42], [0.25, -0.3], [0.34, -0.08], [0.2, 0.2], [0, 0.55]], 8, (t) => (t < 0.45 ? c : hot), 0, (p) => xf([p[0], p[2], p[1] * -0.6 + 0.12]));
  if (n === 7) {
    slab(m, Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 0.42, Math.sin((i / 8) * Math.PI) * 0.42 + 0.02] as [number, number]), 0, 0.18, c, xf);
    for (const [y, w] of [[-0.14, 0.44], [-0.28, 0.3], [-0.42, 0.15]]) slab(m, [[-w, y - 0.04], [w, y - 0.04], [w, y + 0.04], [-w, y + 0.04]], 0, 0.12, hot, xf);
  }
  if (n === 8) [[-0.24, 0, deep], [0.24, 0.04, c], [0, 0.1, hot]].forEach(([x, d, col]) => slab(m, [[(x as number) - 0.24, 0], [x as number, -0.46], [(x as number) + 0.24, 0], [x as number, 0.46]], d as number, (d as number) + 0.1, col as RGBA, xf));
  if (n === 9) {
    const seg = 10;
    const pt = (i: number, inner: boolean): [number, number] => {
      const a = Math.PI * (0.28 + (i / seg) * 1.44);
      const o: [number, number] = [Math.cos(a) * 0.46, Math.sin(a) * 0.46];
      const k = Math.sin((i / seg) * Math.PI) * 0.24;
      return inner ? [o[0] * (1 - k / 0.46), o[1] * (1 - k / 0.46)] : o;
    };
    for (let i = 0; i < seg; i++) {
      const q = i === 0 ? [pt(0, false), pt(1, false), pt(1, true)] : i === seg - 1 ? [pt(i, false), pt(i + 1, false), pt(i, true)] : [pt(i, false), pt(i + 1, false), pt(i + 1, true), pt(i, true)];
      slab(m, q, 0, 0.18, i % 2 ? c : hot, xf);
    }
  }
  if (n === 10) {
    const bands = [[122, 255, 214], [150, 210, 255], [206, 160, 255], [255, 170, 220], [255, 220, 150]];
    bands.forEach((b, i) => slab(m, [[-0.05, -0.42], [0.05, -0.42], [0.1, 0.42 - Math.abs(i - 2) * 0.05], [0, 0.52 - Math.abs(i - 2) * 0.05], [-0.1, 0.42 - Math.abs(i - 2) * 0.05]], i * 0.015, 0.12 + i * 0.015, glow(b), (p) => turn((2 - i) * 0.36)([p[0], p[1] + 0.05, p[2]])));
  }
}

/** Socket-sized, in chest-bone space: v is up the spine, d is forward. */
const worn: Xf = (p) => [p[1] * 0.1, p[2] * 0.1, p[0] * 0.1];
export function stoneModels(): Record<string, Model> {
  return Object.fromEntries(
    STONES.map((s) => {
      const m = cloth();
      addStone(m, s.n, worn);
      return [`rw_g${s.n}`, { mesh: m, col: speck }];
    }),
  );
}

// ------------------------------------------------------- figure and effects
/** A standing pose, used for the preview and for Mirage's copies. */
const JOINTS: Record<number, { at: V3; dir: V3; len: number; r: [number, number] }> = {
  2: { at: [0, 0, 1.02], dir: [0, 0, 1], len: 0.16, r: [0.15, 0.15] },
  3: { at: [0, 0, 1.18], dir: [0, 0, 1], len: 0.28, r: [0.155, 0.11] },
  5: { at: [0, 0.012, 1.555], dir: [0, 0, 1], len: 0.2, r: [0.085, 0.085] },
  22: { at: [0.195, 0, 1.4], dir: [0.3, 0, -0.95], len: 0.28, r: [0.056, 0.05] },
  23: { at: [0.28, 0, 1.13], dir: [0.16, 0.22, -0.96], len: 0.25, r: [0.046, 0.038] },
  51: { at: [0.1, 0, 0.93], dir: [0.06, 0.02, -1], len: 0.43, r: [0.086, 0.068] },
  52: { at: [0.125, 0.01, 0.5], dir: [0.03, -0.05, -1], len: 0.42, r: [0.064, 0.044] },
};
for (const [r, l] of [[22, 32], [23, 33], [51, 41], [52, 42]]) {
  const j = JOINTS[r];
  JOINTS[l] = { ...j, at: [-j.at[0], j.at[1], j.at[2]], dir: [-j.dir[0], j.dir[1], j.dir[2]] };
}
/** Bone frame: X along the bone, Y as close to forward as it can be. */
export function boneFrame(bone: number): Xf {
  const { at, dir } = JOINTS[bone];
  const X = norm(dir);
  const k = X[1];
  const Y = norm([-X[0] * k, 1 - X[1] * k, -X[2] * k]);
  const Z = cross(X, Y);
  return (p) => [0, 1, 2].map((i) => at[i] + X[i] * p[0] + Y[i] * p[1] + Z[i] * p[2]) as V3;
}

function addBody(m: Mesh, skin: RGBA, wear: RGBA) {
  for (const [bone, j] of Object.entries(JOINTS)) {
    const b = Number(bone);
    const flat = b === 2 || b === 3 ? 0.68 : 1;
    if (b === 5) lathe(m, [[0.05, -0.13], [0.05, -0.05], [0.082, 0], [0.094, 0.09], [0.07, 0.17], [0, 0.2]], 10, skin, 0, along(1.12, 0.02, boneFrame(5)));
    else lathe(m, [[j.r[0], -0.02], [(j.r[0] + j.r[1]) / 2, j.len / 2], [j.r[1], j.len]], 9, b === 23 || b === 33 ? skin : wear, 0, along(flat, 0, boneFrame(b)));
  }
  for (const s of [-1, 1]) {
    lathe(m, [[0.034, 0], [0.042, 0.06], [0.022, 0.16]], 7, skin, 0, aim([s * 0.325, 0.06, 0.885], [s * 0.08, 0.2, -1]));
    lathe(m, [[0.046, -0.07], [0.056, 0.02], [0.05, 0.13], [0.02, 0.2]], 7, wear, 0, (p) => aim([s * 0.138, 0, 0.05], [s * 0.1, 1, 0])([p[0], p[1] * 0.9, p[2]]));
  }
}

export const mannequin = (): Mesh => {
  const m = cloth();
  addBody(m, solid([126, 92, 72]), solid([30, 32, 38]));
  bake(m, [0.4, 0.6, 0.6], 0.5);
  return m;
};

/** Mirage's copy: the whole suited figure in translucent ring light. Origin at the hips, like a ped. */
export function echo(ring: RingLight): Model {
  const m = cloth(150);
  const c = { plate: glow(ring.base.map((v) => v * 0.8)), trim: glow(ring.base), light: glow(ring.hot), hot: glow([255, 255, 255]) };
  const down = (f: Xf): Xf => (p) => {
    const q = f(p);
    return [q[0], q[1], q[2] - 1];
  };
  const from = m.pos.length;
  addBody(m, glow(ring.base), glow(ring.base.map((v) => v * 0.6)));
  for (let i = from + 2; i < m.pos.length; i += 3) m.pos[i] -= 1;
  for (const w of WORN) addPiece(m, w.piece, c, down(chain(boneFrame(w.bone), (p) => [p[0] + w.at[0], p[1], p[2]])), true);
  return { mesh: m, col: speck };
}

/** Hoarfrost's prison: a jagged clump around a standing figure. */
export function ice(): Model {
  const m = new Mesh();
  m.material({ color: [255, 255, 255, 190], texture: "rw_hard" });
  const [a, b] = [solid([120, 196, 240]), solid([232, 250, 255])];
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * Math.PI * 2;
    const h = 1.5 + ((i * 5) % 4) * 0.28;
    lathe(m, [[0.34, 0], [0.42, h * 0.55], [0, h]], 5, (q) => mix(a, b, q), 0, aim([Math.cos(t) * 0.42, Math.sin(t) * 0.42, -1.05], [Math.cos(t) * 0.22, Math.sin(t) * 0.22, 1]));
  }
  return { mesh: m, col: speck };
}
