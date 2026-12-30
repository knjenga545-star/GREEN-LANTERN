/** Places to live: Highhold above San Andreas, and one shelter on each world. */
import { Mesh, type Box, type RGBA, type V3 } from "./rw";
import { bake, box, lathe, mix, torus, type Model } from "./shapes";
import { addStone, STONES } from "./suit";
import { height, POST, type World } from "./worlds";

type Xf = (p: V3) => V3;
const solid = (c: number[]): RGBA => [c[0], c[1], c[2], 255];
const glow = (c: number[]): RGBA => [c[0], c[1], c[2], 254];
const spin = (a: number, o: V3): Xf => (p) => [o[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), o[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a), o[2] + p[2]];
const grain = () => {
  const m = new Mesh();
  m.material({ color: [255, 255, 255, 255], texture: "rw_grain" });
  return m;
};
/** Welds a mesh into collision triangles. */
function weld(m: Mesh) {
  const verts: V3[] = [];
  const index = new Map<string, number>();
  const id = (n: number) => {
    const v = [0, 1, 2].map((k) => Math.round(m.pos[n * 3 + k] * 128) / 128) as V3;
    const key = v.join();
    if (!index.has(key)) {
      index.set(key, verts.length);
      verts.push(v);
    }
    return index.get(key)!;
  };
  const faces: [number, number, number][] = [];
  for (let i = 0; i < m.tri.length; i += 4) {
    const f = [id(m.tri[i]), id(m.tri[i + 1]), id(m.tri[i + 2])] as [number, number, number];
    if (f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]) faces.push(f);
  }
  return { verts, faces };
}

// --------------------------------------------------------------- Highhold
export const HOME = {
  id: 4 as const,
  name: "Highhold",
  at: [-400, -1400, 1700] as V3,
  hour: 7,
  sky: { zenith: [20, 40, 88, 255] as RGBA, mid: [84, 140, 188, 255] as RGBA, horizon: [220, 234, 236, 255] as RGBA, under: [34, 84, 124, 255] as RGBA },
};
export const HOME_LANDING: [number, number] = [0, -11.5];
export const HOME_BED: [number, number] = [0, 5.4];
export const HOME_RADIUS = 17;
/** Where each Weatherstone stands, five down each side. */
export const STANDS: [number, number][] = STONES.map((_, i) => {
  const a = ((-38 + (i % 5) * 23) * Math.PI) / 180;
  return [Math.cos(a) * 11.5 * (i < 5 ? -1 : 1), Math.sin(a) * 11.5];
});

function bed(m: Mesh, xf: Xf, cover: number[], light: number[]) {
  box(m, [-1.1, -0.65, 0], [1.1, 0.65, 0.32], solid([70, 74, 86]), 0, xf);
  box(m, [-1.04, -0.6, 0.32], [1.04, 0.6, 0.52], solid(cover), 0, xf);
  box(m, [-1, -0.42, 0.52], [-0.58, 0.42, 0.64], solid([236, 238, 240]), 0, xf);
  box(m, [-1.22, -0.65, 0], [-1.1, 0.65, 0.95], glow(light), 0, xf);
}

export function highhold(): Model {
  const m = grain();
  const hull = grain();
  const boxes: Box[] = [];
  const stone = solid([196, 204, 210]);
  const dark = solid([58, 74, 94]);
  const warm = [255, 190, 112];
  const R = HOME_RADIUS;

  // the deck, and the hanging rock beneath it
  lathe(m, [[0, -11], [4.5, -7.4], [9, -5.6], [14.6, -1.9], [R, -0.7], [R, 0]], 16, (t, s) => mix(t < 0.7 ? solid([96, 100, 108]) : stone, dark, s % 2 ? 0.16 : 0.04));
  lathe(hull, [[14.6, -1.9], [R, -0.7], [R, 0]], 16, stone);
  // inlaid rings of light
  for (const [r, c] of [[4.2, warm], [9.2, [150, 190, 214]]] as [number, number[]][]) torus(m, r, 0.07, 32, 3, glow(c), 0, (p) => [p[0], p[1], p[2] + 0.02]);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const apothem = R * Math.cos(Math.PI / 16) - 0.25;
    const half = R * Math.sin(Math.PI / 16) - 0.35;
    const at = spin(a - Math.PI / 2, [Math.cos(a) * apothem, Math.sin(a) * apothem, 0]);
    box(m, [-half, -0.14, 0], [half, 0.14, 0.62], i % 2 ? stone : mix(stone, dark, 0.2), 0, at);
    box(m, [-half, -0.17, 0.62], [half, 0.17, 0.7], glow([150, 190, 214]), 0, at);
    box(hull, [-half, -0.14, 0], [half, 0.14, 0.7], stone, 0, at);
  }

  // hearth: a basin of warm light in the middle
  lathe(m, [[1.75, 0], [1.9, 0.5], [1.5, 0.55], [1.4, 0.34]], 12, dark);
  lathe(m, [[1.42, 0.3], [1.42, 0.38]], 12, glow(warm));
  lathe(m, [[0, 1.05], [0.34, 1.55], [0, 2.4]], 4, glow([255, 226, 176]));
  boxes.push({ min: [-1.6, -1.6, 0], max: [1.6, 1.6, 0.5] });
  for (const s of [-1, 1]) {
    box(m, [s * 4.4 - 0.45, -1.5, 0], [s * 4.4 + 0.45, 1.5, 0.45], stone);
    boxes.push({ min: [s * 4.4 - 0.45, -1.5, 0], max: [s * 4.4 + 0.45, 1.5, 0.45] });
  }

  // sleeping pavilion
  for (const x of [-3, 3])
    for (const y of [4.6, 9]) {
      box(m, [x - 0.16, y - 0.16, 0], [x + 0.16, y + 0.16, 3.1], dark);
      boxes.push({ min: [x - 0.16, y - 0.16, 0], max: [x + 0.16, y + 0.16, 3.1] });
    }
  box(m, [-3.5, 4.1, 3.1], [3.5, 9.5, 3.32], stone);
  box(m, [-3.55, 4.05, 3.32], [3.55, 9.55, 3.4], glow(warm));
  boxes.push({ min: [-3.5, 4.1, 3.1], max: [3.5, 9.5, 3.4] });
  box(m, [-3, 8.9, 0], [3, 9.1, 3.1], mix(stone, dark, 0.45));
  boxes.push({ min: [-3, 8.9, 0], max: [3, 9.1, 3.1] });
  bed(m, (p) => [p[0], p[1] + 7.4, p[2]], [64, 120, 142], warm);
  boxes.push({ min: [-1.2, 6.75, 0], max: [1.2, 8.05, 0.55] });
  for (const x of [-2.4, 2.4]) {
    box(m, [x - 0.4, 7.9, 0], [x + 0.4, 8.7, 0.8], dark);
    lathe(m, [[0, 0.8], [0.16, 0.98], [0, 1.3]], 5, glow(warm), 0, (p) => [p[0] + x, p[1] + 8.3, p[2]]);
    boxes.push({ min: [x - 0.4, 7.9, 0], max: [x + 0.4, 8.7, 0.8] });
  }

  // the great open ring behind it all
  torus(m, 6.6, 0.42, 40, 6, (t, i) => (i % 5 === 0 ? glow(warm) : mix(stone, dark, t > 0.4 && t < 0.9 ? 0.45 : 0.1)), 0, (p) => [p[0], 13 + p[2], p[1] + 5.9]);
  torus(m, 6.05, 0.07, 40, 3, glow([255, 226, 176]), 0, (p) => [p[0], 13 + p[2], p[1] + 5.9]);
  boxes.push({ min: [-1.6, 12.6, 0], max: [1.6, 13.4, 0.5] });

  // ten stones on their stands, each facing the hearth
  STANDS.forEach(([x, y], i) => {
    lathe(m, [[0.62, 0], [0.4, 0.14], [0.3, 0.9], [0.46, 1.05]], 8, (t) => mix(dark, stone, t), 0, (p) => [p[0] + x, p[1] + y, p[2]]);
    boxes.push({ min: [x - 0.4, y - 0.4, 0], max: [x + 0.4, y + 0.4, 1.05] });
    const face = Math.atan2(-y, -x);
    const [fx, fy] = [Math.cos(face), Math.sin(face)];
    // (u, v, d): u to the side, v up, d towards the hearth
    addStone(m, i + 1, (p) => [x + (fy * -1 * p[0] + fx * p[2]) * 0.85, y + (fx * p[0] + fy * p[2]) * 0.85, 1.72 + p[1] * 0.85]);
  });

  bake(m, [0.35, -0.5, 0.8], 0.52);
  return { mesh: m, col: { boxes, mesh: weld(hull) } };
}

// --------------------------------------------------------------- shelters
const DOOR = 7; // of eight sides: the one that looks at the landing site
const SIDE = Math.PI / 4;
/** Where to stand to use the bed, relative to the world's centre. */
export const POST_BED: [number, number] = [POST[0] - 1.1, POST[1] + 1.1];

export function shelter(w: World): Model {
  const m = grain();
  const solidParts = grain();
  const rock = solid(w.rock.map((v) => Math.min(255, v * 1.25 + 14)));
  const pale = mix(rock, [255, 246, 232, 255], 0.42);
  const lit = glow(w.accent);
  const [A, half, top] = [4.4, 4.4 * Math.tan(SIDE / 2), 3];
  const R = A / Math.cos(SIDE / 2);
  const turn: Xf = spin(SIDE / 2, [0, 0, 0]);

  for (const t of [m, solidParts]) lathe(t, [[R + 0.7, -2.2], [R + 0.35, 0.16]], 8, mix(rock, pale, 0.25), 0, turn);
  for (let i = 0; i < 8; i++) {
    const a = i * SIDE;
    const at = spin(a - Math.PI / 2, [Math.cos(a) * A, Math.sin(a) * A, 0]);
    if (i === DOOR) {
      for (const s of [-1, 1]) box(m, [s * (half - 0.14) - 0.14, -0.2, 0.16], [s * (half - 0.14) + 0.14, 0.2, top], lit, 0, at);
      box(m, [-half, -0.2, top - 0.34], [half, 0.2, top], pale, 0, at);
      continue;
    }
    box(m, [-half, -0.16, 0.16], [half, 0.16, top], i % 2 ? pale : mix(rock, pale, 0.6), 0, at);
    box(m, [-half, -0.19, 2.1], [half, 0.19, 2.24], lit, 0, at);
    box(solidParts, [-half, -0.16, 0.16], [half, 0.16, top], pale, 0, at);
  }
  // each world roofs its shelter its own way
  if (w.id === 1) for (const [r, z] of [[R + 1.1, top], [R - 0.7, top + 0.75], [R - 2.4, top + 1.45]]) lathe(m, [[r - 0.5, z], [r, z + 0.22], [r - 1.2, z + 0.55]], 8, (_t, s) => (s % 2 ? solid([236, 130, 96]) : solid([86, 158, 146])), 0, turn);
  if (w.id === 2) {
    lathe(m, [[R + 0.25, top], [R * 0.55, top + 1.5], [0, top + 5.6]], 8, (t, s) => mix(solid([70, 116, 222]), solid([206, 236, 255]), t * 0.8 + (s % 2) * 0.15), 0, turn);
  }
  if (w.id === 3) {
    lathe(m, [[R + 0.5, top], [R * 0.8, top + 1], [R * 0.4, top + 1.7], [0, top + 1.95]], 8, (t) => mix(solid([54, 50, 60]), solid([150, 134, 124]), t), 0, turn);
    for (let i = 0; i < 4; i++) box(m, [-0.09, 0, top + 0.1], [0.09, R + 0.4, top + 0.24], lit, 0, spin(i * 2 * SIDE + SIDE / 2, [0, 0, 0]));
  }
  lathe(solidParts, [[R + 0.3, top], [R * 0.5, top + 1.5], [0, top + 1.9]], 8, pale, 0, turn);

  bed(m, spin((-3 * Math.PI) / 4, [-1.95, 1.95, 0.16]), w.accent.map((v) => v * 0.7), w.accent);
  // a table, a stool and a lamp
  box(m, [1.2, 1.7, 0.16], [2.4, 2.6, 0.95], mix(rock, pale, 0.2));
  box(m, [1.55, 0.9, 0.16], [2.05, 1.4, 0.6], rock);
  lathe(m, [[0, 2.15], [0.2, 2.45], [0, 2.9]], 5, lit);

  bake(m, [0.5, -0.5, 0.75], 0.62);
  return {
    mesh: m,
    col: { boxes: [{ min: [1.2, 1.7, 0], max: [2.4, 2.6, 0.95] }, { min: [-2.5, 1.4, 0], max: [-1.4, 2.5, 0.62] }], mesh: weld(solidParts) },
  };
}
export const postAt = (w: World): V3 => [POST[0], POST[1], height(w, POST[0], POST[1])];
