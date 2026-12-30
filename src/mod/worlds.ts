/** The three worlds: terrain tiles, props and skies, all generated from a seed. */
import { Mesh, type RGBA, type V3 } from "./rw";
import { aim, bake, lathe, mix, rng, torus, type Model } from "./shapes";

export const TILE = 80;
export const CELL = 5;
export const SKY_RADIUS = 330;

export type World = {
  id: 1 | 2 | 3;
  name: string;
  people: string; // plural
  blurb: string;
  fight: string;
  /** Where it sits in the San Andreas world: high above the map, clear of interiors. */
  at: V3;
  hour: number;
  health: number;
  weapon: { id: number; model: number; accuracy: number };
  accent: [number, number, number];
  rock: [number, number, number];
  sky: { zenith: RGBA; mid: RGBA; horizon: RGBA; under: RGBA };
};

const c = (r: number, g: number, b: number): RGBA => [r, g, b, 255];

export const WORLDS: World[] = [
  {
    id: 1,
    name: "Veyra",
    people: "Drifts",
    blurb: "A dry reef under an apricot sky. The coral still grows; it just learned to do it in air.",
    fight: "Float in and shoot from range. Fragile, but they arrive in numbers.",
    at: [-1000, 500, 1700],
    hour: 17,
    health: 140,
    weapon: { id: 22, model: 346, accuracy: 30 },
    accent: [140, 255, 232],
    rock: [126, 58, 62],
    sky: { zenith: c(52, 118, 128), mid: c(214, 166, 126), horizon: c(255, 206, 150), under: c(120, 62, 62) },
  },
  {
    id: 2,
    name: "Tolm",
    people: "Splinters",
    blurb: "Terraces of blue glass beneath a ringed moon. Nothing here ever thaws.",
    fight: "Automatic fire and good aim. Put a rampart between you and them.",
    at: [200, 1500, 1700],
    hour: 22,
    health: 210,
    weapon: { id: 30, model: 355, accuracy: 24 },
    accent: [255, 140, 220],
    rock: [58, 66, 128],
    sky: { zenith: c(14, 18, 52), mid: c(44, 58, 124), horizon: c(150, 168, 216), under: c(30, 36, 84) },
  },
  {
    id: 3,
    name: "Skarrow",
    people: "Carapids",
    blurb: "Black dunes split by live fire. The ground is a shell, and something underneath is awake.",
    fight: "They run straight at you with blades and take a lot of killing. Stay in the air.",
    at: [1200, -400, 1700],
    hour: 19,
    health: 420,
    weapon: { id: 8, model: 339, accuracy: 60 },
    accent: [255, 140, 40],
    rock: [58, 54, 62],
    sky: { zenith: c(58, 34, 48), mid: c(150, 74, 50), horizon: c(240, 176, 84), under: c(44, 26, 32) },
  },
];

// ------------------------------------------------------------------- noise
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const noise = (x: number, y: number, s: number) => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const a = hash(ix, iy, s) * (1 - u) + hash(ix + 1, iy, s) * u;
  const b = hash(ix, iy + 1, s) * (1 - u) + hash(ix + 1, iy + 1, s) * u;
  return a * (1 - v) + b * v;
};
const fbm = (x: number, y: number, s: number) => noise(x, y, s) * 0.6 + noise(x * 2.1, y * 2.1, s + 9) * 0.28 + noise(x * 4.3, y * 4.3, s + 17) * 0.12;
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Fixed places, in world-local metres. */
export const LANDING: [number, number] = [0, -58];
export const BEACON: [number, number] = [0, 52];
/** Where each world's shelter stands. */
export const POST: [number, number] = [-22, -32];
/** Where guards appear: a ring around the beacon and the middle ground. */
export const GUARDS: [number, number][] = [[-16, 44], [16, 44], [-24, 60], [24, 60], [-32, 18], [32, 18], [-12, 8], [12, 8]];

const crack = (x: number, y: number) => Math.abs(fbm(x / 26 + 5, y / 26, 77) - 0.5);

export function height(w: World, x: number, y: number): number {
  const r = Math.hypot(x, y);
  let h = 0;
  if (w.id === 1) h = fbm(x / 34, y / 34, 11) * 13 - 6;
  if (w.id === 2) {
    const n = fbm(x / 40, y / 40, 23) * 16 - 7;
    const step = 1.9;
    const k = Math.floor(n / step);
    h = (k + smooth(0.45, 1, n / step - k)) * step;
  }
  if (w.id === 3) h = (1 - Math.abs(noise(x / 30 + y / 70, y / 46, 31) * 2 - 1)) * 7 - 3 + (crack(x, y) < 0.022 ? -1.1 : 0);
  // level ground at the landing site and around the beacon
  const flat = Math.min(smooth(8, 24, Math.hypot(x - LANDING[0], y - LANDING[1])), smooth(9, 26, Math.hypot(x - BEACON[0], y - BEACON[1])), smooth(7, 20, Math.hypot(x - POST[0], y - POST[1])));
  // a shallow valley between the two keeps the beacon in sight from the landing site
  const lane = y > LANDING[1] && y < BEACON[1] ? 0.22 + 0.78 * smooth(9, 34, Math.abs(x)) : 1;
  h *= flat * lane;
  // the ground curves away, so the edge reads as a horizon
  return h - (r / 120) ** 2 * 7 - smooth(98, 122, r) * 34;
}

function ground(w: World, x: number, y: number, h: number, jitter: number): RGBA {
  const r = Math.hypot(x, y);
  const j = (jitter - 0.5) * 13;
  let col: RGBA;
  if (w.id === 1) col = mix(mix(c(196, 112, 84), c(238, 186, 134), smooth(-6, 2, h)), c(70, 142, 134), smooth(1.5, 5, h) * 0.8);
  else if (w.id === 2) col = mix(mix(c(66, 82, 158), c(134, 162, 218), smooth(-8, 1, h)), c(226, 236, 250), smooth(1, 6, h));
  else {
    if (crack(x, y) < 0.026 && r < 104) return [255, 120 + jitter * 60, 30, 254];
    col = mix(c(44, 40, 50), c(112, 94, 90), smooth(-4, 4, h));
  }
  return [col[0] + j, col[1] + j, col[2] + j, 255];
}

/** Reads triangles back out of a mesh so visuals and collision agree. */
const trisOf = (m: Mesh, from: number) => {
  const out: [V3, V3, V3][] = [];
  for (let i = from * 4; i < m.tri.length; i += 4) out.push([0, 1, 2].map((k) => m.pos.slice(m.tri[i + k] * 3, m.tri[i + k] * 3 + 3) as V3) as [V3, V3, V3]);
  return out;
};

type Prop = { x: number; y: number; z: number; s: number; a: number; k: number };
function props(w: World): Prop[] {
  const r = rng(w.id * 1013);
  const keep: [number, number, number][] = [[...LANDING, 13], [...BEACON, 14], [...POST, 11], ...GUARDS.map((g) => [...g, 5] as [number, number, number])];
  const out: Prop[] = [];
  for (let tries = 0; out.length < 84 && tries < 1600; tries++) {
    const [x, y] = [(r() - 0.5) * 204, (r() - 0.5) * 204];
    if (Math.hypot(x, y) > 100 || keep.some((k) => Math.hypot(x - k[0], y - k[1]) < k[2])) continue;
    // keep the lane to the beacon open
    if ((Math.abs(x) < 9 && y < BEACON[1]) || out.some((p) => Math.hypot(p.x - x, p.y - y) < 6.5)) continue;
    out.push({ x, y, z: height(w, x, y), s: 0.7 + r() * 0.9, a: r() * Math.PI * 2, k: r() });
  }
  return out;
}

function addProp(m: Mesh, w: World, p: Prop, o: V3) {
  const at: V3 = [p.x - o[0], p.y - o[1], p.z - o[2] - 0.6];
  const s = p.s;
  const lean: V3 = [Math.cos(p.a) * 0.18, Math.sin(p.a) * 0.18, 1];
  if (w.id === 1) {
    if (p.k < 0.45) {
      // shelf coral: stacked discs on a stem
      lathe(m, [[0.5 * s, 0], [0.32 * s, 4.6 * s]], 5, c(150, 66, 70), 0, aim(at, lean));
      for (let i = 0; i < 3; i++) {
        const z = (2.2 + i * 1.3) * s;
        const R = (2.6 - i * 0.6) * s;
        lathe(m, [[0.3 * s, 0], [R, 0.45 * s]], 7, i % 2 ? c(86, 158, 146) : c(236, 130, 96), 0, aim([at[0] + lean[0] * z, at[1] + lean[1] * z, at[2] + z], lean));
      }
    } else {
      // tube cluster
      for (let i = 0; i < 3; i++) {
        const t = p.a + i * 2.1;
        const h = (2.4 + ((i * 7 + p.k * 10) % 3)) * s;
        lathe(m, [[0.42 * s, 0], [0.66 * s, h], [0.4 * s, h - 0.25 * s]], 6, (q) => (q > 0.6 ? c(255, 214, 150) : c(204, 92, 90)), 0, aim([at[0] + Math.cos(t) * 0.8 * s, at[1] + Math.sin(t) * 0.8 * s, at[2]], [Math.cos(t) * 0.3, Math.sin(t) * 0.3, 1]));
      }
    }
  } else if (w.id === 2) {
    const n = p.k < 0.3 ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const t = p.a + i * 2.2;
      const h = (n === 1 ? 9 : 3 + i * 1.7) * s;
      const R = (n === 1 ? 1.3 : 0.7) * s;
      lathe(m, [[R * 0.7, 0], [R, h * 0.66], [0, h]], 5, (q, side) => mix(c(66, 112, 226), c(196, 232, 255), q * 0.8 + (side % 2) * 0.15), 0, aim([at[0] + Math.cos(t) * i * 0.6 * s, at[1] + Math.sin(t) * i * 0.6 * s, at[2]], [Math.cos(t) * 0.34 * Math.sign(i), Math.sin(t) * 0.34 * Math.sign(i), 1]));
    }
  } else if (p.k < 0.6) {
    // basalt columns
    for (let i = 0; i < 4; i++) {
      const t = p.a + i * 1.57;
      const h = (1.6 + ((i * 5 + p.k * 20) % 4)) * s;
      lathe(m, [[0.85 * s, 0], [0.8 * s, h]], 6, (q) => mix(c(48, 44, 54), c(104, 92, 92), q), 0, (v) => [v[0] + at[0] + Math.cos(t) * 0.95 * s, v[1] + at[1] + Math.sin(t) * 0.95 * s, v[2] + at[2]]);
    }
  } else {
    // a pair of curved ribs that never quite meet
    const h = 7 * s;
    for (const side of [-1, 1])
      lathe(m, [[0.7 * s, 0], [0.62 * s, h * 0.35], [0.46 * s, h * 0.7], [0, h]], 5, (q) => mix(c(84, 72, 72), c(206, 178, 146), q), 0, (v) => {
        const out = side * (2.6 - 2.1 * (v[2] / h) ** 2) * s;
        return [v[0] + at[0] + Math.cos(p.a) * out, v[1] + at[1] + Math.sin(p.a) * out, v[2] + at[2]];
      });
  }
}

/** Plain four-sided stand-ins: the engine reads each collision entry through a 32 KB buffer. */
function addPropCollision(m: Mesh, w: World, p: Prop, o: V3) {
  const at: V3 = [p.x - o[0], p.y - o[1], p.z - o[2] - 0.6];
  const s = p.s;
  const white = c(255, 255, 255);
  const post = (dx: number, dy: number, r0: number, r1: number, h: number, dir: V3 = [0, 0, 1]) =>
    lathe(m, [[r0 * s, 0], [r1 * s, h * s]], 4, white, 0, aim([at[0] + dx * s, at[1] + dy * s, at[2]], dir));
  if (w.id === 1) {
    if (p.k < 0.45) post(0, 0, 0.6, 0.45, 4.6, [Math.cos(p.a) * 0.18, Math.sin(p.a) * 0.18, 1]);
    else post(0, 0, 1.4, 1.9, 2.8);
  } else if (w.id === 2) {
    if (p.k < 0.3) post(0, 0, 1.1, 0.8, 7.5);
    else
      for (let i = 1; i < 3; i++) {
        const t = p.a + i * 2.2;
        post(Math.cos(t) * i * 0.6, Math.sin(t) * i * 0.6, 0.6, 0.5, 3 + i, [Math.cos(t) * 0.34, Math.sin(t) * 0.34, 1]);
      }
  } else if (p.k < 0.6) post(0, 0, 1.7, 1.7, 2.6);
  else for (const side of [-1, 1]) post(Math.cos(p.a) * side * 2.2, Math.sin(p.a) * side * 2.2, 0.75, 0.4, 5, [-Math.cos(p.a) * side * 0.42, -Math.sin(p.a) * side * 0.42, 1]);
}

/** Tile n = 0..8. Vertices are relative to the tile's centre. */
export function tile(w: World, n: number): Model {
  const o = tileOffset(n);
  const m = new Mesh();
  m.material({ color: [255, 255, 255, 255], texture: "rw_grain" });
  const N = TILE / CELL;
  const p = (i: number, j: number): V3 => {
    const [x, y] = [o[0] - TILE / 2 + i * CELL, o[1] - TILE / 2 + j * CELL];
    return [x - o[0], y - o[1], Math.round(height(w, x, y) * 64) / 64];
  };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const [a, b, d, e] = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)];
      const put = (q: [V3, V3, V3], salt: number) => {
        const [cx, cy, cz] = [0, 1, 2].map((k) => (q[0][k] + q[1][k] + q[2][k]) / 3);
        const col = ground(w, cx + o[0], cy + o[1], cz, hash(i + n * 97, j, w.id * 3 + salt));
        m.face(q[0], q[1], q[2], col, 0, q.map((v) => [v[0] / 4, v[1] / 4]) as [number, number][]);
      };
      if ((i + j) % 2) {
        put([a, b, d], 0);
        put([a, d, e], 1);
      } else {
        put([a, b, e], 0);
        put([b, d, e], 1);
      }
    }
  const hull = new Mesh();
  const groundTris = trisOf(m, 0);
  for (const q of props(w))
    if (Math.abs(q.x - o[0]) <= TILE / 2 && Math.abs(q.y - o[1]) <= TILE / 2) {
      addProp(m, w, q, [o[0], o[1], 0]);
      addPropCollision(hull, w, q, [o[0], o[1], 0]);
    }
  bake(m, w.id === 2 ? [-0.5, -0.4, 0.8] : [0.5, -0.45, 0.7], w.id === 3 ? 0.42 : 0.5);

  // weld vertices for collision
  const verts: V3[] = [];
  const index = new Map<string, number>();
  const id = (v: V3) => {
    const q = v.map((k) => Math.round(k * 128) / 128) as V3;
    const key = q.join();
    if (!index.has(key)) {
      index.set(key, verts.length);
      verts.push(q);
    }
    return index.get(key)!;
  };
  const faces = [...groundTris, ...trisOf(hull, 0)]
    .map((t) => t.map(id) as [number, number, number])
    .filter((f) => f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]);
  return { mesh: m, col: { mesh: { verts, faces } } };
}

export const tileOffset = (n: number): V3 => [((n % 3) - 1) * TILE, (Math.floor(n / 3) - 1) * TILE, 0];

/** A dome that is kept centred on the camera, so it needs almost no footprint in the map grid. */
export function sky(w: { id: number; sky: World["sky"] }): Model {
  const m = new Mesh();
  m.material({ color: [255, 255, 255, 255], texture: null });
  const R = SKY_RADIUS;
  const at = (el: number, az: number, d = R): V3 => [Math.cos(el) * Math.cos(az) * d, Math.cos(el) * Math.sin(az) * d, Math.sin(el) * d];
  const shade = (el: number) => {
    const t = Math.sin(el);
    if (t < 0) return mix(w.sky.horizon, w.sky.under, smooth(0, 0.3, -t));
    return t < 0.35 ? mix(w.sky.horizon, w.sky.mid, smooth(0, 0.35, t)) : mix(w.sky.mid, w.sky.zenith, smooth(0.35, 0.95, t));
  };
  const rows = 14;
  const cols = 24;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const [e0, e1] = [-Math.PI / 2 + (i / rows) * Math.PI, -Math.PI / 2 + ((i + 1) / rows) * Math.PI];
      const [a0, a1] = [(j / cols) * Math.PI * 2, ((j + 1) / cols) * Math.PI * 2];
      const [s0, s1] = [shade(e0), shade(e1)];
      m.quad(at(e0, a1), at(e0, a0), at(e1, a0), at(e1, a1), [s0, s0, s1, s1]);
    }
  // moons face the centre
  const moon = (el: number, az: number, r: number, lit: RGBA, dark: RGBA, ring?: RGBA) => {
    const centre = at(el, az, R * 0.93);
    const xf = aim(centre, [-centre[0], -centre[1], -centre[2]]);
    const seg = 28;
    const point = (i: number) => {
      const a = (i / seg) * Math.PI * 2;
      return { p: xf([Math.cos(a) * r, Math.sin(a) * r, 0]), k: smooth(-0.3, 0.7, Math.cos(a - 0.8)) };
    };
    for (let i = 0; i < seg; i++) {
      const [a, b] = [point(i), point(i + 1)];
      m.face(xf([0, 0, 0]), a.p, b.p, [mix(dark, lit, 0.5), mix(dark, lit, a.k), mix(dark, lit, b.k)]);
    }
    if (ring) torus(m, r * 1.65, r * 0.17, 36, 3, ring, 0, (v) => xf([v[0], v[1] * 0.26 + v[0] * 0.3, v[2] * 0.02 + v[1] * 0.2 + 2]));
  };
  if (w.id === 1) {
    moon(0.42, 1.15, 34, c(255, 232, 196), c(204, 160, 136));
    moon(0.66, 2.1, 11, c(150, 196, 190), c(112, 152, 150));
  }
  if (w.id === 2) moon(0.5, 1.35, 46, c(236, 224, 255), c(72, 76, 148), c(214, 190, 240));
  if (w.id === 3) {
    moon(0.3, 1.85, 52, c(255, 196, 104), c(120, 58, 44));
    moon(0.62, 0.9, 9, c(255, 226, 170), c(196, 120, 80));
  }
  if (w.id === 4) moon(0.62, 1.1, 20, c(255, 250, 236), c(150, 176, 206));
  if (w.id === 2 || w.id === 3) {
    const r = rng(w.id * 77);
    for (let i = 0; i < 90; i++) {
      const q = at(0.35 + r() * 1.1, r() * Math.PI * 2, R * 0.97);
      const xf = aim(q, [-q[0], -q[1], -q[2]]);
      const s = 0.25 + r() * 0.55;
      m.face(xf([-s, -s, 0]), xf([s, -s, 0]), xf([0, s, 0]), mix(c(255, 255, 255), w.sky.horizon, r() * 0.6));
    }
  }
  return {
    mesh: m,
    col: { sphere: { center: [0, 0, 0], radius: 0.1 }, box: { min: [-1, -1, -1], max: [1, 1, 1] }, bound: { center: [0, 0, 0], radius: SKY_RADIUS } },
  };
}
