/** Procedural models: ring constructs, halos, aliens, beacons and voxel blueprints. */
import type { Blueprint, RingLight } from "./config";
import { Mesh, type Box, type Collision, type RGBA, type Texture, type V3 } from "./rw";

type Xf = (p: V3) => V3;
const same: Xf = (p) => p;
type Paint = RGBA | ((t: number, side: number) => RGBA);
const paint = (p: Paint, t: number, side: number) => (typeof p === "function" ? p(t, side) : p);

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mix = (a: RGBA, b: RGBA, t: number): RGBA => a.map((v, i) => v + (b[i] - v) * t) as RGBA;

export function box(m: Mesh, a: V3, b: V3, c: RGBA, mat = 0, xf: Xf = same) {
  const p = (x: number, y: number, z: number) => xf([x ? b[0] : a[0], y ? b[1] : a[1], z ? b[2] : a[2]]);
  m.quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), c, mat);
  m.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), c, mat);
  m.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), c, mat);
  m.quad(p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), c, mat);
  m.quad(p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), c, mat);
  m.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), c, mat);
}

/** Revolves [radius, z] points (bottom to top) around Z. */
export function lathe(m: Mesh, profile: [number, number][], sides: number, color: Paint, mat = 0, xf: Xf = same, twist = 0) {
  const at = (i: number, s: number): V3 => {
    const a = ((s + i * twist) / sides) * Math.PI * 2;
    return xf([Math.cos(a) * profile[i][0], Math.sin(a) * profile[i][0], profile[i][1]]);
  };
  const last = profile.length - 1;
  for (let s = 0; s < sides; s++) {
    if (profile[0][0] > 0.001) m.face(xf([0, 0, profile[0][1]]), at(0, s + 1), at(0, s), paint(color, 0, s), mat);
    if (profile[last][0] > 0.001) m.face(xf([0, 0, profile[last][1]]), at(last, s), at(last, s + 1), paint(color, 1, s), mat);
    for (let i = 0; i < last; i++) {
      const c0 = paint(color, i / last, s);
      const c1 = paint(color, (i + 1) / last, s);
      if (profile[i][0] < 0.001) m.face(at(i, s), at(i + 1, s + 1), at(i + 1, s), [c0, c1, c1], mat);
      else if (profile[i + 1][0] < 0.001) m.face(at(i, s), at(i, s + 1), at(i + 1, s), [c0, c0, c1], mat);
      else m.quad(at(i, s), at(i, s + 1), at(i + 1, s + 1), at(i + 1, s), [c0, c0, c1, c1], mat);
    }
  }
}

export function torus(m: Mesh, R: number, r: number, seg: number, sides: number, color: Paint, mat = 0, xf: Xf = same) {
  const at = (i: number, j: number): V3 => {
    const a = (i / seg) * Math.PI * 2;
    const b = (j / sides) * Math.PI * 2;
    return xf([Math.cos(a) * (R + Math.cos(b) * r), Math.sin(a) * (R + Math.cos(b) * r), Math.sin(b) * r]);
  };
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < sides; j++) m.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), paint(color, j / sides, i), mat);
}

/** Moves local +Z onto `dir` and translates to `o`. */
export function aim(o: V3, dir: V3): Xf {
  const l = Math.hypot(...dir) || 1;
  const w = dir.map((v) => v / l) as V3;
  const ref: V3 = Math.abs(w[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const u = norm(cross(ref, w));
  const v = cross(w, u);
  return (p) => [0, 1, 2].map((k) => o[k] + u[k] * p[0] + v[k] * p[1] + w[k] * p[2]) as V3;
}
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Bakes directional light into vertex colours. Colours with alpha 254 stay unlit (glowing parts). */
export function bake(m: Mesh, light: V3, ambient = 0.5, from = 0) {
  const L = norm(light);
  for (let i = from * 4; i < m.tri.length; i += 4) {
    const v = [0, 1, 2].map((k) => m.tri[i + k]);
    const p = v.map((n) => m.pos.slice(n * 3, n * 3 + 3) as V3);
    const n = norm(cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]));
    const k = ambient + (1 - ambient) * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
    for (const q of new Set(v)) {
      if (m.col[q * 4 + 3] === 254 || m.col[q * 4 + 3] === 253) continue;
      for (let c = 0; c < 3; c++) m.col[q * 4 + c] *= k;
      m.col[q * 4 + 3] = 253; // lit once
    }
  }
}

const glow = (c: number[]): RGBA => [c[0], c[1], c[2], 254];
const solid = (c: number[]): RGBA => [c[0], c[1], c[2], 255];

// ---------------------------------------------------------------- textures
export function textures(): Texture[] {
  const size = 64;
  const hard = new Uint8Array(size * size * 4);
  const grain = new Uint8Array(size * size * 4);
  const r = rng(7);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      const a = edge < 3 ? 255 : edge < 6 ? 205 : 118 + Math.round(26 * Math.sin(((x + y) / size) * Math.PI));
      const v = edge < 3 ? 255 : 214;
      hard.set([v, v, v, a], i);
      const n = 206 + Math.floor(r() * 50);
      grain.set([n, n, n, 255], i);
    }
  return [
    { name: "rw_hard", size, alpha: true, rgba: hard },
    { name: "rw_grain", size, alpha: false, rgba: grain },
  ];
}

export type Model = { mesh: Mesh; col: Collision };
const LIGHT_ALPHA = 226;
const newLight = () => {
  const m = new Mesh();
  m.material({ color: [255, 255, 255, LIGHT_ALPHA], texture: "rw_hard" });
  return m;
};

// -------------------------------------------------------------- constructs
export function constructs(ring: RingLight): Record<string, Model> {
  const base = solid(ring.base);
  const hot = solid(ring.hot);
  const deep = solid(ring.base.map((v) => v * 0.62));
  const boxesOf = (list: { a: V3; b: V3; c?: RGBA }[]): Model => {
    const mesh = newLight();
    list.forEach((x) => box(mesh, x.a, x.b, x.c ?? base));
    return { mesh, col: { boxes: list.map((x) => ({ min: x.a, max: x.b })) } };
  };

  const wall = boxesOf(
    Array.from({ length: 7 }, (_, i) => {
      const x = -3.85 + i * 1.1;
      const h = 3.1 + [0, 0.35, 0.1, 0.55, 0.1, 0.35, 0][i];
      return { a: [x, -0.28 + (i % 2) * 0.1, 0] as V3, b: [x + 1.1, 0.18 + (i % 2) * 0.1, h] as V3, c: i % 2 ? base : mix(base, hot, 0.35) };
    }),
  );

  const span = boxesOf([
    { a: [-2, 0, -0.35], b: [2, 7, 0] },
    { a: [-2, 7, -0.35], b: [2, 14, 0] },
    { a: [-2.25, 0, -0.35], b: [-2, 14, 0.5], c: hot },
    { a: [2, 0, -0.35], b: [2.25, 14, 0.5], c: hot },
  ]);

  const ramp = (() => {
    const mesh = newLight();
    const [w, l, h] = [2.6, 9, 3.4];
    const A: V3[] = [[-w, 0, 0], [w, 0, 0], [w, l, 0], [-w, l, 0], [w, l, h], [-w, l, h]];
    mesh.quad(A[0], A[1], A[4], A[5], [hot, hot, base, base]);
    mesh.quad(A[3], A[2], A[1], A[0], deep);
    mesh.quad(A[2], A[3], A[5], A[4], base);
    mesh.face(A[1], A[2], A[4], base);
    mesh.face(A[3], A[0], A[5], base);
    const faces: [number, number, number][] = [[0, 1, 4], [0, 4, 5], [3, 2, 1], [3, 1, 0], [2, 3, 5], [2, 5, 4], [1, 2, 4], [3, 0, 5]];
    return { mesh, col: { mesh: { verts: A, faces } } };
  })();

  const cage = (() => {
    const mesh = newLight();
    const boxes: Box[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const [x, y] = [Math.cos(a) * 1.25, Math.sin(a) * 1.25];
      lathe(mesh, [[0.07, 0], [0.09, 1.4], [0.07, 2.8]], 4, (t) => (t === 0.5 ? hot : base), 0, (p) => [p[0] + x, p[1] + y, p[2]]);
      boxes.push({ min: [x - 0.12, y - 0.12, 0], max: [x + 0.12, y + 0.12, 2.8] });
    }
    for (const z of [0.1, 1.4, 2.75]) torus(mesh, 1.25, 0.11, 10, 4, z === 1.4 ? hot : base, 0, (p) => [p[0], p[1], p[2] + z]);
    lathe(mesh, [[1.25, 2.78], [0.7, 3.2], [0, 3.35]], 10, base);
    boxes.push({ min: [-1, -1, 2.8], max: [1, 1, 3.2] });
    return { mesh, col: { boxes } };
  })();

  const dome = (() => {
    const mesh = new Mesh();
    mesh.material({ color: [255, 255, 255, 120], texture: "rw_hard" });
    const R = 2.3;
    const prof = Array.from({ length: 9 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      return [Math.max(0, Math.cos(a) * R), Math.sin(a) * R] as [number, number];
    });
    lathe(mesh, prof, 12, (t) => mix(base, hot, Math.abs(t - 0.5) * 1.2), 0, same, 0.5);
    return { mesh, col: { sphere: { center: [0, 0, 0] as V3, radius: 0.1 } } };
  })();

  const pile = (() => {
    const mesh = newLight();
    lathe(mesh, [[0, 0], [1.1, 1.1], [1.5, 1.3], [1.5, 2.5], [0.55, 2.7], [0.55, 5.2], [0.8, 5.4], [0.8, 5.8]], 6, (t) => (t < 0.2 ? hot : t < 0.6 ? base : deep));
    return { mesh, col: { boxes: [{ min: [-1.3, -1.3, 0.6] as V3, max: [1.3, 1.3, 2.6] as V3 }] } };
  })();

  const lance = (() => {
    const mesh = newLight();
    const fwd = aim([0, -1.9, 0], [0, 1, 0]);
    lathe(mesh, [[0, 0], [0.16, 0.4], [0.1, 0.6], [0.1, 2], [0.44, 2.25], [0, 4.1]], 4, (t) => (t > 0.7 ? hot : base), 0, fwd);
    for (const s of [1, -1]) lathe(mesh, [[0, 0], [0.13, 0.4], [0, 1.4]], 4, base, 0, aim([s * 0.1, 0.2, 0], [s, -0.75, 0]));
    return { mesh, col: { sphere: { center: [0, 0, 0] as V3, radius: 0.1 } } };
  })();

  const sentry = (() => {
    const mesh = newLight();
    lathe(mesh, [[0, -0.75], [0.55, 0], [0, 0.95]], 4, (t) => (t === 0.5 ? hot : base));
    torus(mesh, 0.95, 0.09, 12, 4, base, 0, (p) => [p[0], p[1] * 0.92 - p[2] * 0.38, p[1] * 0.38 + p[2] * 0.92]);
    return { mesh, col: { sphere: { center: [0, 0, 0] as V3, radius: 0.1 } } };
  })();

  const halo = (() => {
    const mesh = newLight();
    torus(mesh, 0.62, 0.045, 16, 4, (_t, i) => (i % 4 === 0 ? hot : base), 0, (p) => [p[0], p[1], p[2] + p[0] * 0.28]);
    lathe(mesh, [[0, -0.14], [0.11, 0], [0, 0.14]], 4, hot, 0, (p) => [p[0] + 0.62, p[1], p[2] + 0.17]);
    return { mesh, col: { sphere: { center: [0, 0, 0] as V3, radius: 0.1 } } };
  })();

  return { rw_wall: wall, rw_ramp: ramp, rw_span: span, rw_cage: cage, rw_dome: dome, rw_pile: pile, rw_lance: lance, rw_sentry: sentry, rw_halo: halo };
}

// ------------------------------------------------------------------ aliens
const creature = () => {
  const m = new Mesh();
  m.material({ color: [255, 255, 255, 255], texture: "rw_grain" });
  return m;
};
const LAMP: V3 = [0.35, 0.5, 0.8]; // models face +Y, so this lights their fronts
const speck: Collision = { sphere: { center: [0, 0, 0], radius: 0.1 } };

/** Drift: a floating reef creature with a pleated bell and trailing fronds. */
export function drift(): Model {
  const m = creature();
  const bell = solid([214, 92, 70]);
  const rim = solid([255, 190, 128]);
  lathe(m, [[0.18, 0.15], [0.5, 0.1], [0.74, 0.32], [0.66, 0.72], [0.4, 1.02], [0, 1.16]], 12, (t, s) => mix(t < 0.3 ? rim : bell, solid([120, 34, 58]), s % 2 ? 0.4 : 0), 0, same, 0.25);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    const mid: V3 = [x * 0.52, y * 0.52, -0.35];
    lathe(m, [[0.085, 0], [0.05, 0.62]], 4, (t) => mix(rim, solid([48, 128, 126]), t), 0, aim([x * 0.4, y * 0.4, 0.22], [mid[0] - x * 0.4, mid[1] - y * 0.4, -0.57]));
    lathe(m, [[0.05, 0], [0, 0.75]], 4, solid([48, 128, 126]), 0, aim(mid, [x * -0.2, y * -0.2 + 0.1, -0.75]));
  }
  // three glowing eyespots on the front
  for (const [x, z, r] of [[0, 0.56, 0.12], [-0.27, 0.46, 0.08], [0.27, 0.46, 0.08]])
    lathe(m, [[0, -r], [r, 0], [0, r]], 6, glow([255, 244, 170]), 0, aim([x, Math.sqrt(Math.max(0, 0.7 * 0.7 - x * x)), z], [0, 1, 0]));
  bake(m, LAMP, 0.5);
  return { mesh: m, col: speck };
}

/** Splinter: a walking cluster of glass shards around a bright core. */
export function splinter(): Model {
  const m = creature();
  const ice = solid([160, 212, 255]);
  const dark = solid([66, 96, 200]);
  const r = rng(41);
  lathe(m, [[0, -0.05], [0.3, 0.28], [0.24, 0.6], [0, 0.95]], 5, (t) => mix(dark, ice, t));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.4;
    const up = i % 3 === 0 ? 0.9 : i % 3 === 1 ? 0.1 : -0.5;
    const len = 0.6 + r() * 0.55;
    lathe(m, [[0, 0], [0.12, len * 0.35], [0, len]], 4, (t) => mix(dark, ice, t), 0, aim([Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0.38], [Math.cos(a), Math.sin(a), up]));
  }
  for (const s of [-1, 1])
    lathe(m, [[0, 0], [0.13, 0.35], [0, 1.15]], 4, (t) => mix(ice, dark, t), 0, aim([s * 0.17, 0, 0.12], [s * 0.18, 0.05, -1]));
  lathe(m, [[0, -0.15], [0.17, 0], [0, 0.15]], 6, glow([255, 120, 214]), 0, aim([0, 0.3, 0.46], [0, 1, 0]));
  bake(m, LAMP, 0.55);
  return { mesh: m, col: speck };
}

/** Carapid: a low six-legged armoured digger with a split shell. */
export function carapid(): Model {
  const m = creature();
  const shell = solid([62, 60, 74]);
  const seam = glow([255, 132, 32]);
  const hump = (x: number): Xf => (p) => [p[0] * 0.5 + x, p[1] * 0.92 - 0.12, p[2]];
  for (const s of [-1, 1]) lathe(m, [[0.9, -0.42], [0.98, -0.2], [0.72, 0.28], [0, 0.56]], 8, (t) => mix(shell, solid([134, 122, 118]), t * 0.6), 0, hump(s * 0.4));
  box(m, [-0.05, -0.85, -0.3], [0.05, 0.7, 0.44], seam);
  lathe(m, [[0.2, 0], [0.36, 0.2], [0.24, 0.55], [0, 0.72]], 6, solid([96, 78, 72]), 0, aim([0, 0.62, -0.12], [0, 1, 0.05]));
  for (const s of [-1, 1]) {
    lathe(m, [[0.09, 0], [0.06, 0.4], [0, 0.72]], 4, solid([206, 188, 160]), 0, aim([s * 0.17, 1.12, -0.12], [s * 0.35, 1, 0.55]));
    lathe(m, [[0, -0.07], [0.08, 0], [0, 0.07]], 5, seam, 0, aim([s * 0.17, 1.16, 0.06], [0, 1, 0]));
    for (let i = 0; i < 3; i++) {
      const y = -0.6 + i * 0.5;
      const knee: V3 = [s * 1.18, y + (i - 1) * 0.22, 0.12];
      lathe(m, [[0.1, 0], [0.07, 0.62]], 4, shell, 0, aim([s * 0.62, y, -0.22], [knee[0] - s * 0.62, knee[1] - y, 0.34]));
      lathe(m, [[0.08, 0], [0, 1.12]], 4, solid([116, 88, 72]), 0, aim(knee, [s * 0.24, (i - 1) * 0.1, -1.05]));
    }
  }
  bake(m, LAMP, 0.5);
  return { mesh: m, col: speck };
}

/** The structure that drives an invasion. Destroying it frees the world. */
export function beacon(accent: number[], body: number[]): Model {
  const m = creature();
  const b = solid(body);
  const a = glow(accent);
  lathe(m, [[3.4, -1], [3, 0.5], [1.5, 1.2], [0.9, 4.5], [1.35, 7.6], [0.7, 9.2]], 6, (t) => mix(b, solid(body.map((v) => Math.min(255, v * 1.7))), t), 0, same, 0.12);
  lathe(m, [[0, 8.8], [0.95, 10.6], [0, 13.2]], 5, a);
  torus(m, 2.1, 0.16, 14, 4, a, 0, (p) => [p[0], p[1] * 0.94 - p[2] * 0.34, p[1] * 0.34 + p[2] * 0.94 + 6]);
  torus(m, 2.9, 0.12, 14, 4, a, 0, (p) => [p[0] * 0.92 + p[2] * 0.4, p[1], p[2] * 0.92 - p[0] * 0.4 + 10]);
  for (let i = 0; i < 3; i++) {
    const t = (i / 3) * Math.PI * 2;
    lathe(m, [[0.45, 0], [0.3, 1.6], [0, 4.2]], 4, b, 0, aim([Math.cos(t) * 2.6, Math.sin(t) * 2.6, -0.6], [Math.cos(t) * 0.5, Math.sin(t) * 0.5, 1]));
  }
  bake(m, LAMP, 0.45);
  return { mesh: m, col: { boxes: [{ min: [-1.6, -1.6, -1], max: [1.6, 1.6, 8.8] }, { min: [-2.7, -2.7, -1], max: [2.7, 2.7, 0.6] }] } };
}

// -------------------------------------------------------------- blueprints
export const GRID = 12;
export const tints = (ring: RingLight): RGBA[] => [
  solid(ring.base),
  solid(ring.hot),
  solid(ring.base.map((v) => v * 0.5)),
  solid([244, 246, 250]),
];

/** Merges filled cells into as few boxes as possible, for collision. */
export function mergeCells(cells: Blueprint["cells"]): { a: V3; b: V3 }[] {
  const left = new Set(cells.map((c) => `${c[0]},${c[1]},${c[2]}`));
  const has = (x: number, y: number, z: number) => left.has(`${x},${y},${z}`);
  const out: { a: V3; b: V3 }[] = [];
  for (let z = 0; z < GRID; z++)
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++) {
        if (!has(x, y, z)) continue;
        let [x1, y1, z1] = [x + 1, y + 1, z + 1];
        while (has(x1, y, z)) x1++;
        const row = (yy: number, zz: number) => {
          for (let i = x; i < x1; i++) if (!has(i, yy, zz)) return false;
          return true;
        };
        while (row(y1, z)) y1++;
        const slab = (zz: number) => {
          for (let j = y; j < y1; j++) if (!row(j, zz)) return false;
          return true;
        };
        while (slab(z1)) z1++;
        for (let k = z; k < z1; k++) for (let j = y; j < y1; j++) for (let i = x; i < x1; i++) left.delete(`${i},${j},${k}`);
        out.push({ a: [x, y, z], b: [x1, y1, z1] });
      }
  return out;
}

export function blueprintModel(bp: Blueprint, ring: RingLight): Model {
  if (!bp.cells.length) throw new Error(`"${bp.name}" is empty`);
  const mesh = newLight();
  const palette = tints(ring);
  const min = [0, 1, 2].map((k) => Math.min(...bp.cells.map((c) => c[k])));
  const max = [0, 1, 2].map((k) => Math.max(...bp.cells.map((c) => c[k] + 1)));
  const off: V3 = [-(min[0] + max[0]) / 2, -(min[1] + max[1]) / 2, -min[2]];
  const s = bp.size;
  const at = (x: number, y: number, z: number): V3 => [(x + off[0]) * s, (y + off[1]) * s, (z + off[2]) * s];
  const set = new Set(bp.cells.map((c) => `${c[0]},${c[1]},${c[2]}`));
  const open = (x: number, y: number, z: number) => !set.has(`${x},${y},${z}`);
  for (const [x, y, z, t] of bp.cells) {
    const c = palette[t] ?? palette[0];
    const p = (i: number, j: number, k: number) => at(x + i, y + j, z + k);
    if (open(x, y, z - 1)) mesh.quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), c);
    if (open(x, y, z + 1)) mesh.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), c);
    if (open(x, y - 1, z)) mesh.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), c);
    if (open(x, y + 1, z)) mesh.quad(p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), c);
    if (open(x - 1, y, z)) mesh.quad(p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), c);
    if (open(x + 1, y, z)) mesh.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), c);
  }
  return { mesh, col: { boxes: mergeCells(bp.cells).map((b) => ({ min: at(...b.a), max: at(...b.b) })) } };
}
