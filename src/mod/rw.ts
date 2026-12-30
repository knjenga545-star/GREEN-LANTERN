/**
 * Writers for the RenderWare files San Andreas reads: DFF (model), TXD
 * (textures) and COL (collision). Units are metres, Z is up.
 */
export type RGBA = [number, number, number, number];
export type V3 = [number, number, number];

export type Material = { color: RGBA; texture: string | null };

export class Mesh {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  tri: number[] = []; // a, b, c, material index
  materials: Material[] = [];

  material(m: Material) {
    this.materials.push(m);
    return this.materials.length - 1;
  }
  vertex(p: V3, uv: [number, number], c: RGBA) {
    this.pos.push(p[0], p[1], p[2]);
    this.uv.push(uv[0], uv[1]);
    this.col.push(c[0], c[1], c[2], c[3]);
    return this.pos.length / 3 - 1;
  }
  /** Counter-clockwise when seen from outside. */
  face(a: V3, b: V3, c: V3, colors: RGBA | [RGBA, RGBA, RGBA], mat = 0, uvs: [number, number][] = [[0, 0], [1, 0], [0.5, 1]]) {
    const cs = (Array.isArray(colors[0]) ? colors : [colors, colors, colors]) as RGBA[];
    const i = this.vertex(a, uvs[0], cs[0]);
    this.vertex(b, uvs[1], cs[1]);
    this.vertex(c, uvs[2], cs[2]);
    this.tri.push(i, i + 1, i + 2, mat);
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: RGBA | [RGBA, RGBA, RGBA, RGBA], mat = 0) {
    const cs = (Array.isArray(color[0]) ? color : [color, color, color, color]) as RGBA[];
    const i = this.vertex(a, [0, 0], cs[0]);
    this.vertex(b, [1, 0], cs[1]);
    this.vertex(c, [1, 1], cs[2]);
    this.vertex(d, [0, 1], cs[3]);
    this.tri.push(i, i + 1, i + 2, mat, i, i + 2, i + 3, mat);
  }
  get vertexCount() {
    return this.pos.length / 3;
  }
  get triCount() {
    return this.tri.length / 4;
  }
  bounds() {
    const min: V3 = [Infinity, Infinity, Infinity];
    const max: V3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.pos.length; i++) {
      const k = i % 3;
      min[k] = Math.min(min[k], this.pos[i]);
      max[k] = Math.max(max[k], this.pos[i]);
    }
    const center = min.map((v, k) => (v + max[k]) / 2) as V3;
    let radius = 0;
    for (let i = 0; i < this.pos.length; i += 3)
      radius = Math.max(radius, Math.hypot(this.pos[i] - center[0], this.pos[i + 1] - center[1], this.pos[i + 2] - center[2]));
    return { min, max, center, radius };
  }
}

class Bytes {
  private buf = new Uint8Array(1024);
  private view = new DataView(this.buf.buffer);
  length = 0;
  private need(n: number) {
    if (this.length + n <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.length + n));
    next.set(this.buf);
    this.buf = next;
    this.view = new DataView(next.buffer);
  }
  u8(...v: number[]) {
    this.need(v.length);
    for (const x of v) this.buf[this.length++] = x & 0xff;
    return this;
  }
  u16(...v: number[]) {
    this.need(v.length * 2);
    for (const x of v) {
      this.view.setUint16(this.length, x & 0xffff, true);
      this.length += 2;
    }
    return this;
  }
  u32(...v: number[]) {
    this.need(v.length * 4);
    for (const x of v) {
      this.view.setUint32(this.length, x >>> 0, true);
      this.length += 4;
    }
    return this;
  }
  f32(...v: number[]) {
    this.need(v.length * 4);
    for (const x of v) {
      this.view.setFloat32(this.length, x, true);
      this.length += 4;
    }
    return this;
  }
  /** Fixed-size, zero-padded text. */
  text(s: string, size: number) {
    if (s.length >= size) throw new Error(`"${s}" does not fit in ${size} bytes`);
    for (let i = 0; i < size; i++) this.u8(i < s.length ? s.charCodeAt(i) : 0);
    return this;
  }
  bytes(b: Uint8Array) {
    this.need(b.length);
    this.buf.set(b, this.length);
    this.length += b.length;
    return this;
  }
  done() {
    return this.buf.slice(0, this.length);
  }
}

const VERSION = 0x1803ffff; // RenderWare 3.6.0.3, San Andreas
const chunk = (id: number, ...parts: Uint8Array[]) => {
  const size = parts.reduce((n, p) => n + p.length, 0);
  const b = new Bytes().u32(id, size, VERSION);
  parts.forEach((p) => b.bytes(p));
  return b.done();
};
const struct = (b: Bytes) => chunk(0x01, b.done());
const NONE = new Uint8Array(0);
const extension = (...parts: Uint8Array[]) => chunk(0x03, ...(parts.length ? parts : [NONE]));
const rwString = (s: string) => {
  const size = (Math.floor(s.length / 4) + 1) * 4;
  return chunk(0x02, new Bytes().text(s, size).done());
};

export function writeDff(name: string, mesh: Mesh): Uint8Array {
  const nv = mesh.vertexCount;
  const nt = mesh.triCount;
  if (nv > 65535) throw new Error(`${name}: ${nv} vertices`);
  const { center, radius } = mesh.bounds();

  // positions | textured | prelit | modulate material colour, one UV set
  const g = new Bytes().u32(0x0001_004e, nt, nv, 1);
  g.u8(...mesh.col.map((c) => Math.max(0, Math.min(255, Math.round(c)))));
  g.f32(...mesh.uv);
  for (let i = 0; i < mesh.tri.length; i += 4) {
    const [a, b, c, m] = mesh.tri.slice(i, i + 4);
    g.u16(b, a, m, c);
  }
  g.f32(center[0], center[1], center[2], radius).u32(1, 0);
  g.f32(...mesh.pos);

  const materials = mesh.materials.map((m) => {
    const s = struct(new Bytes().u32(0).u8(...m.color).u32(0, m.texture ? 1 : 0).f32(1, 0, 1));
    const tex = m.texture
      ? [chunk(0x06, struct(new Bytes().u32(0x1106)), rwString(m.texture), rwString(""), extension())]
      : [];
    return chunk(0x07, s, ...tex, extension());
  });
  const list = struct(new Bytes().u32(materials.length, ...materials.map(() => 0xffffffff)));

  // Bin mesh plugin: a triangle list per material.
  const bin = new Bytes();
  const groups = mesh.materials.map((_, m) => {
    const idx: number[] = [];
    for (let i = 0; i < mesh.tri.length; i += 4) if (mesh.tri[i + 3] === m) idx.push(mesh.tri[i], mesh.tri[i + 1], mesh.tri[i + 2]);
    return { m, idx };
  });
  const filled = groups.filter((x) => x.idx.length);
  bin.u32(0, filled.length, nt * 3);
  for (const { m, idx } of filled) bin.u32(idx.length, m, ...idx);

  const geometry = chunk(0x0f, struct(g), chunk(0x08, list, ...materials), extension(chunk(0x50e, bin.done())));
  const frames = chunk(
    0x0e,
    struct(new Bytes().u32(1).f32(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0).u32(0xffffffff, 0)),
    extension(chunk(0x0253f2fe, new Bytes().text(name, name.length + 1).done().slice(0, name.length))),
  );
  return chunk(
    0x10,
    struct(new Bytes().u32(1, 0, 0)),
    frames,
    chunk(0x1a, struct(new Bytes().u32(1)), geometry),
    chunk(0x14, struct(new Bytes().u32(0, 0, 5, 0)), extension()),
    extension(),
  );
}

export type Texture = { name: string; size: number; alpha: boolean; rgba: Uint8Array };

/** Halves an image, averaging each 2x2 block. */
function half(src: Uint8Array, size: number) {
  const n = size / 2;
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      for (let k = 0; k < 4; k++) {
        const at = (dx: number, dy: number) => src[((y * 2 + dy) * size + x * 2 + dx) * 4 + k];
        out[(y * n + x) * 4 + k] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1) + 2) >> 2;
      }
  return out;
}

export function writeTxd(textures: Texture[]): Uint8Array {
  const natives = textures.map((t) => {
    const levels = Math.log2(t.size) + 1; // full chain down to 1x1
    const b = new Bytes().u32(9, 0x1106).text(t.name, 32).text("", 32);
    b.u32(0x8000 | (t.alpha ? 0x0500 : 0x0600), t.alpha ? 21 : 22).u16(t.size, t.size).u8(32, levels, 4, t.alpha ? 1 : 0);
    let img = t.rgba;
    for (let size = t.size; size >= 1; size /= 2) {
      b.u32(size * size * 4);
      for (let i = 0; i < img.length; i += 4) b.u8(img[i + 2], img[i + 1], img[i], t.alpha ? img[i + 3] : 255);
      if (size > 1) img = half(img, size);
    }
    return chunk(0x15, struct(b), extension());
  });
  return chunk(0x16, struct(new Bytes().u16(textures.length, 2)), ...natives, extension());
}

export type Box = { min: V3; max: V3 };
export type Collision = {
  boxes?: Box[];
  mesh?: { verts: V3[]; faces: [number, number, number][] };
  sphere?: { center: V3; radius: number };
  /** Overrides the computed bounding box (used by the sky, which follows the camera). */
  box?: Box;
  bound?: { center: V3; radius: number };
};

/** The engine reads each entry through a 32 KB buffer. */
export const COL_LIMIT = 0x8000;

export function writeCol(name: string, id: number, c: Collision, visual: ReturnType<Mesh["bounds"]>): Uint8Array {
  const b = new Bytes();
  const bound = c.bound ?? visual;
  const box = c.box ?? visual;
  b.f32(bound.radius, ...bound.center, ...box.min, ...box.max);
  if (c.sphere) b.u32(1).f32(c.sphere.radius, ...c.sphere.center).u32(0);
  else b.u32(0);
  b.u32(0);
  const boxes = c.boxes ?? [];
  b.u32(boxes.length);
  for (const x of boxes) b.f32(...x.min, ...x.max).u32(0);
  const verts = c.mesh?.verts ?? [];
  const faces = c.mesh?.faces ?? [];
  b.u32(verts.length);
  for (const v of verts) b.f32(...v);
  b.u32(faces.length);
  // The engine computes normals as (C-A)x(B-A), so the winding is flipped here.
  for (const f of faces) b.u32(f[0], f[2], f[1], 0);
  const data = b.done();
  if (data.length > COL_LIMIT) throw new Error(`${name}: collision is ${data.length} bytes, limit ${COL_LIMIT}`);
  const head = new Bytes().u8(0x43, 0x4f, 0x4c, 0x4c).u32(data.length + 24).text(name, 22).u16(id);
  return head.bytes(data).done();
}
