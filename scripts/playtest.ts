/** A small SCM virtual machine and a mock game, used to test the compiled scripts. */
import { buildFiles, buildModels } from "../src/mod/build";
import { DEFAULTS, type Config } from "../src/mod/config";
import { HOME, HOME_BED, POST_BED, postAt, STANDS } from "../src/mod/homes";
import { MODEL_NAMES, modelId } from "../src/mod/ids";
import { OPCODES } from "../src/mod/opcodes";
import { COL_LIMIT } from "../src/mod/rw";
import { S } from "../src/mod/script-lib";
import { items } from "../src/mod/scripts";
import { STONES, WORN } from "../src/mod/suit";
import { BEACON, height, WORLDS } from "../src/mod/worlds";

const DEF: Record<number, { name: string; inp: string[]; out: string[] }> = {};
for (const [name, [op, types, n]] of Object.entries(OPCODES)) DEF[op] = { name, inp: types.slice(0, types.length - n), out: types.slice(types.length - n) };
const problems = new Map<string, number>();
const P = (m: string) => problems.set(m, (problems.get(m) ?? 0) + 1);
let seed = 5;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const LAST_SLOT = 990;

type Ped = { x: number; y: number; z: number; h: number; model: number; hp: number; dead: boolean; type: number; frozen: boolean; car: boolean; group: boolean; visible: boolean; vel: number[]; weapon?: number; target?: number; wander?: boolean };
class World {
  now = 0; keys = new Set<number>(); buttons = new Set<number>(); stick = [0, 0]; cam = [0, 1, 0];
  shared = new Int32Array(1024); f = new Float32Array(this.shared.buffer); stag: Record<number, string> = {};
  globals: Record<number, number> = { 409: 0 };
  peds = new Map<number, Ped>(); objs = new Map<number, any>(); cars = new Map<number, number>(); blips = new Set<number>();
  attached = new Map<number, { ped: number; model: number; bone: number; visible: boolean }>();
  loaded = new Set<number>(); req = new Set<number>(); broken = new Set<number>(); nocol = new Set<number>([1111]);
  ini: Record<string, number> = {}; log: string[] = []; text: string[] = []; labels: Record<string, string> = {};
  playing = true; score = 0; explosions = 0; coronas = 0; area = 0; fade = 1; control = 1; weather = -1; time = [12, 0];
  anims = new Set<string>(); proofs = [0, 0, 0, 0, 0]; armour = 0; scale = 1; ignored = [0, 0]; wanted = 2;
  clothes: Record<number, [number, number]> = { 0: [-111, 222], 2: [333, -444], 3: [555, 666], 15: [0, 0], 16: [-777, 888], 17: [0, 0] };
  saves: { x: number; y: number; z: number; objs: number; clothes: string; hour: number }[] = []; saving = 0;
  nextH = 1; player = 0;
  constructor() { this.player = this.ped(0, 100, 200, 14, 0); }
  h() { return (this.nextH++ << 8) | 1; }
  ped(model: number, x: number, y: number, z: number, type = 4) {
    const h = this.h();
    this.peds.set(h, { x, y, z, h: 0, model, hp: 100, dead: false, type, frozen: false, car: false, group: false, visible: true, vel: [0, 0, 0] });
    return h;
  }
  /** CLEO+ frees attached models together with their owner. */
  removePed(h: number) { this.peds.delete(h); for (const [r, a] of this.attached) if (a.ped === h) this.attached.delete(r); }
}

type A = { k: string; v?: any; i?: number };
const ARITH: Record<number, [((a: number, b: number) => any) | null, string, string]> = {};
const def = (ids: number[], ty: string, fn: any, kind: string) => ids.forEach((x) => (ARITH[x] = [fn, ty, kind]));
def([0x06, 0x85], "int", null, "set"); def([0x07, 0x87], "float", null, "set");
def([0x0a, 0x5a], "int", (a: number, b: number) => a + b, "op"); def([0x0b, 0x5b], "float", (a: number, b: number) => a + b, "op");
def([0x0e, 0x62], "int", (a: number, b: number) => a - b, "op"); def([0x0f, 0x63], "float", (a: number, b: number) => a - b, "op");
def([0x12, 0x6a], "int", (a: number, b: number) => a * b, "op"); def([0x13, 0x6b], "float", (a: number, b: number) => a * b, "op");
def([0x16, 0x72], "int", (a: number, b: number) => a / b, "div"); def([0x17, 0x73], "float", (a: number, b: number) => a / b, "div");
def([0x92], "int", null, "conv"); def([0x93], "float", null, "conv");
def([0x19, 0x1d], "int", (a: number, b: number) => a > b, "cmp"); def([0x21, 0x25], "float", (a: number, b: number) => a > b, "cmp");
def([0x29, 0x2d], "int", (a: number, b: number) => a >= b, "cmp"); def([0x31, 0x35], "float", (a: number, b: number) => a >= b, "cmp");
def([0x39, 0x3b, 0x38], "int", (a: number, b: number) => a === b, "cmp"); def([0x43, 0x45], "float", (a: number, b: number) => a === b, "cmp");

class Thread {
  ip = 0; L = new Int32Array(34); F = new Float32Array(this.L.buffer); tag: string[] = Array(34).fill("?");
  wake = 0; cond = false; name = "?"; mode: any = 0; lt = "i"; search = 0; b: Uint8Array; w: World; dv: DataView;
  constructor(b: Uint8Array, w: World) { this.b = b; this.w = w; this.dv = new DataView(b.buffer, b.byteOffset, b.length); this.tag[32] = this.tag[33] = "i"; }
  err(m: string) { P(`${this.name}@${this.ip}: ${m}`); }
  arg(): A {
    const t = this.b[this.ip++], d = this.dv;
    const adv = (n: number, r: A) => ((this.ip += n), r);
    switch (t) {
      case 0: return { k: "end" };
      case 1: return adv(4, { k: "i", v: d.getInt32(this.ip, true) });
      case 2: return adv(2, { k: "g", i: d.getUint16(this.ip, true) });
      case 3: { const i = d.getUint16(this.ip, true); if (i > 33) throw Error("local " + i); return adv(2, { k: "l", i }); }
      case 4: return adv(1, { k: "i", v: d.getInt8(this.ip) });
      case 5: return adv(2, { k: "i", v: d.getInt16(this.ip, true) });
      case 6: return adv(4, { k: "f", v: d.getFloat32(this.ip, true) });
      case 9: return adv(8, { k: "s", v: String.fromCharCode(...this.b.slice(this.ip, this.ip + 8)).replace(/\0[\s\S]*$/, "") });
      case 14: { const n = this.b[this.ip++]; return adv(n, { k: "s", v: String.fromCharCode(...this.b.slice(this.ip, this.ip + n)) }); }
      default: throw Error(`${this.name}: bad type ${t} at ${this.ip}`);
    }
  }
  val(a: A, ty: string): any {
    this.lt = a.k === "f" || (a.k === "l" && this.tag[a.i!] === "f") ? "f" : "i";
    if (a.k === "i") { if (ty === "float") this.err("int literal for float"); return a.v; }
    if (a.k === "f") { if (ty === "int") this.err("float literal for int"); return a.v; }
    if (a.k === "s") return a.v;
    if (a.k === "g") return this.w.globals[a.i! / 4] ?? 0;
    const g = this.tag[a.i!];
    if (g === "?") this.err(`read of unset local ${a.i}`);
    if (ty === "float" && g === "i") this.err(`int local ${a.i} used as float`);
    if (ty !== "float" && ty !== "any" && g === "f") this.err(`float local ${a.i} used as ${ty}`);
    return g === "f" ? this.F[a.i!] : this.L[a.i!];
  }
  out(a: A, v: number, ty: string) {
    if (a.k !== "l") throw Error("output not local");
    if (ty === "float") { this.F[a.i!] = v; this.tag[a.i!] = "f"; } else { this.L[a.i!] = v | 0; this.tag[a.i!] = "i"; }
  }
  run() { if (this.w.now < this.wake) return; let budget = 90000; for (;;) { if (--budget < 0) { P(this.name + ": endless loop without WAIT near " + this.ip); this.wake = 1e12; return; } if (this.step()) return; } }
  step(): boolean {
    const at = this.ip, raw = this.dv.getUint16(this.ip, true);
    this.ip += 2;
    const neg = !!(raw & 0x8000), op = raw & 0x7fff, w = this.w;
    const setc = (v: boolean) => { const r = neg ? !v : v; this.cond = this.mode === 0 ? r : this.mode === "and" ? this.cond && r : this.cond || r; };
    if (op === 0) return false;
    if (op === 1) { this.wake = w.now + this.val(this.arg(), "int"); return true; }
    if (op === 2 || op === 0x4d) { const a = this.arg(); if (op === 2 || !this.cond) { if (a.v >= 0 || -a.v >= this.b.length) throw Error("bad jump"); this.ip = -a.v; } return false; }
    if (op === 0xd6) { const n = this.arg().v; this.mode = n === 0 ? 0 : n < 8 ? "and" : "or"; this.cond = this.mode === "and"; return false; }
    const ar = ARITH[op];
    if (ar) {
      const a = this.arg(), b = this.arg(), ty = ar[1];
      if (ar[2] === "cmp") { const x = this.val(a, ty), y = this.val(b, ty); setc(ar[0]!(x, y)); return false; }
      if (ar[2] === "set") { this.out(a, this.val(b, ty), ty); return false; }
      if (ar[2] === "conv") { this.out(a, this.val(b, ty === "float" ? "int" : "float"), ty); return false; }
      const y = this.val(b, ty), x = this.val(a, ty);
      if (ar[2] === "div" && y === 0) this.err("division by zero");
      const r = ar[0]!(x, y);
      if (ty === "float" && !Number.isFinite(r)) this.err("non-finite result");
      this.out(a, ty === "float" ? r : Math.trunc(r), ty);
      return false;
    }
    const d = DEF[op];
    if (!d) throw Error(`${this.name}: unknown opcode ${op.toString(16)} at ${at}`);
    const inp: any[] = [];
    for (const p of d.inp) { if (p === "arguments") { let a; while ((a = this.arg()).k !== "end") inp.push(this.val(a, "any")); } else inp.push(this.val(this.arg(), p)); }
    const srcTag = this.lt;
    const outs = d.out.map((p) => [this.arg(), p] as [A, string]);
    d.inp.forEach((p, i) => {
      if (p === "Char" && !w.peds.has(inp[i])) this.err(`${d.name} on missing char ${inp[i]}`);
      if (p === "Object" && !w.objs.has(inp[i])) this.err(`${d.name} on missing object ${inp[i]}`);
      if (p === "RenderObject" && inp[i] !== 0 && !w.attached.has(inp[i])) this.err(`${d.name} on a freed attached model: this crashes the game`);
      if (p === "float" && !Number.isFinite(inp[i])) this.err(d.name + " non-finite");
    });
    const O = (...v: number[]) => outs.forEach(([a, t], i) => this.out(a, v[i], t));
    const me = () => w.peds.get(w.player)!, ped = () => w.peds.get(inp[0])!;
    const need = (m: number) => { if (!w.loaded.has(m)) this.err(`${d.name} with unloaded model ${m}`); };
    const slot = () => { if (inp[0] < 600 || inp[0] >= LAST_SLOT) this.err("shared index " + inp[0]); };
    const clock = () => (w.now / 1000).toFixed(1) + "s ";
    const hurt = (p: Ped, n: number) => { p.hp -= n; if (p.hp <= 0) p.dead = true; };
    switch (d.name) {
      case "SCRIPT_NAME": this.name = inp[0]; break;
      case "IS_PLAYER_PLAYING": setc(w.playing); break;
      case "GET_PLAYER_CHAR": O(w.player); break;
      case "GET_CHAR_COORDINATES": O(ped()?.x ?? 0, ped()?.y ?? 0, ped()?.z ?? 0); break;
      case "SET_CHAR_COORDINATES": Object.assign(ped(), { x: inp[1], y: inp[2], z: inp[3] + 1 }); break;
      case "GET_ACTIVE_CAMERA_COORDINATES": { const p = me(), c = w.cam; O(p.x - c[0] * 3, p.y - c[1] * 3, p.z + 0.7 - c[2] * 3); break; }
      case "GET_ACTIVE_CAMERA_POINT_AT": { const p = me(), c = w.cam; O(p.x + c[0] * 2, p.y + c[1] * 2, p.z + 0.7 + c[2] * 2); break; }
      case "SQRT": if (inp[0] < 0) this.err("sqrt of negative"); O(Math.sqrt(inp[0])); break;
      case "SIN": O(Math.sin((inp[0] * Math.PI) / 180)); break;
      case "COS": O(Math.cos((inp[0] * Math.PI) / 180)); break;
      case "GET_HEADING_FROM_VECTOR_2D": { const a = (Math.atan2(-inp[0], inp[1]) * 180) / Math.PI; O(a < 0 ? a + 360 : a); break; }
      case "GET_CHAR_VELOCITY": O(...(me().vel as [number, number, number])); break;
      case "SET_CHAR_VELOCITY": ped().vel = inp.slice(1); break;
      case "SET_CHAR_HEADING": ped().h = inp[1]; break;
      case "GET_CHAR_HEADING": O(ped()?.h ?? 0); break;
      case "GET_POSITION_OF_ANALOGUE_STICKS": O(w.stick[0], w.stick[1], 0, 0); break;
      case "IS_BUTTON_PRESSED": setc(w.buttons.has(inp[1])); break;
      case "IS_KEY_PRESSED": setc(w.keys.has(inp[0])); break;
      case "DRAW_CORONA": w.coronas++; break;
      case "GET_CLEO_SHARED_VAR": { slot(); const a = outs[0][0]; this.L[a.i!] = w.shared[inp[0]]; this.tag[a.i!] = w.stag[inp[0]] ?? "i"; break; }
      case "SET_CLEO_SHARED_VAR": slot(); if (srcTag === "f") w.f[inp[0]] = inp[1]; else w.shared[inp[0]] = inp[1] | 0; w.stag[inp[0]] = srcTag; break;
      case "REQUEST_MODEL": w.req.add(inp[0]); break;
      case "LOAD_ALL_MODELS_NOW": for (const m of w.req) if (!w.broken.has(m)) w.loaded.add(m); w.req.clear(); break;
      case "HAS_MODEL_LOADED": setc(w.loaded.has(inp[0])); break;
      case "MARK_MODEL_AS_NO_LONGER_NEEDED": w.loaded.delete(inp[0]); break;
      case "IS_MODEL_AVAILABLE": setc(inp[0] !== 74 && inp[0] !== 17000); break;
      case "IS_MODEL_IN_CDIMAGE": setc(inp[0] !== 1000); break;
      case "READ_MEMORY": { const a = inp[0]; if (a >= 0xa9b0c8 && a < 0xa9b0c8 + 80000) O(((a - 0xa9b0c8) / 4) * 64 + 0x1000000); else { const m = (a - 0x14 - 0x1000000) / 64; if (!Number.isInteger(m)) this.err("bad pointer read"); O(w.nocol.has(m) ? 0 : 0x2000000); } break; }
      case "CREATE_OBJECT": case "CREATE_OBJECT_NO_OFFSET": { need(inp[0]); const h = w.h(); w.objs.set(h, { model: inp[0], x: inp[1], y: inp[2], z: inp[3] }); O(h); break; }
      case "DELETE_OBJECT": w.objs.delete(inp[0]); break;
      case "DOES_OBJECT_EXIST": setc(w.objs.has(inp[0])); break;
      case "SET_OBJECT_COORDINATES": { const o = w.objs.get(inp[0]); if (o) Object.assign(o, { x: inp[1], y: inp[2], z: inp[3] }); break; }
      case "CREATE_CHAR": need(inp[1]); O(w.ped(inp[1], inp[2], inp[3], inp[4] + 1, inp[0])); break;
      case "CREATE_CAR": { need(inp[0]); const h = w.h(); w.cars.set(h, inp[0]); O(h); break; }
      case "DELETE_CHAR": if (inp[0] === w.player) this.err("deleted player"); w.removePed(inp[0]); break;
      case "DOES_CHAR_EXIST": setc(w.peds.has(inp[0])); break;
      case "IS_CHAR_DEAD": setc(ped()?.dead ?? true); break;
      case "IS_CHAR_IN_ANY_CAR": setc(!!ped()?.car); break;
      case "GET_CHAR_MODEL": O(ped()?.model ?? 0); break;
      case "SET_CHAR_VISIBLE": ped().visible = !!inp[1]; break;
      case "SET_CHAR_HEALTH": ped().hp = inp[1]; break;
      case "GET_CHAR_HEALTH": O(ped().hp); break;
      case "GET_CHAR_MAX_HEALTH": O(176); break;
      case "ADD_ARMOUR_TO_CHAR": w.armour = inp[1]; break;
      case "GIVE_WEAPON_TO_CHAR": ped().weapon = inp[1]; break;
      case "DAMAGE_CHAR": hurt(ped(), inp[1]); break;
      case "TASK_KILL_CHAR_ON_FOOT": { const p = ped(); if (!p) this.err("task on missing char"); else { p.target = inp[1]; p.wander = false; } if (!w.peds.has(inp[1])) this.err("task target missing"); if (inp[0] === inp[1]) this.err("told to attack itself"); break; }
      case "TASK_WANDER_STANDARD": ped().wander = true; ped().target = 0; break;
      case "FREEZE_CHAR_POSITION": ped().frozen = !!inp[1]; break;
      case "SET_CHAR_PROOFS": if (inp[0] === w.player) w.proofs = inp.slice(1); break;
      case "GET_RANDOM_CHAR_IN_SPHERE_NO_SAVE_RECURSIVE": { const list = [...w.peds.keys()].sort((a, b) => a - b); let i = inp[4] ? this.search : 0, found = 0; for (; i < list.length; i++) { const p = w.peds.get(list[i])!; if (list[i] === w.player || (inp[5] && p.dead)) continue; if (Math.hypot(p.x - inp[0], p.y - inp[1], p.z - inp[2]) <= inp[3]) { found = list[i]; i++; break; } } this.search = i; O(found || -1); setc(!!found); break; }
      case "GET_PLAYER_GROUP": O(1); break;
      case "SET_GROUP_MEMBER": w.peds.get(inp[1])!.group = true; break;
      case "REMOVE_CHAR_FROM_GROUP": ped().group = false; break;
      case "ADD_EXPLOSION": w.explosions++; for (const [h, p] of w.peds) if (h !== w.player && Math.hypot(p.x - inp[0], p.y - inp[1], p.z - inp[2]) < 8) hurt(p, 250); break;
      case "GET_GAME_TIMER": O(w.now); break;
      case "GET_DISTANCE_BETWEEN_COORDS_3D": O(Math.hypot(inp[0] - inp[3], inp[1] - inp[4], inp[2] - inp[5])); break;
      case "GET_GROUND_Z_FOR_3D_COORD": O(w.shared[S.WORLD] ? 0 : 13); break;
      case "GENERATE_RANDOM_INT_IN_RANGE": O(inp[0] + Math.floor(rnd() * (inp[1] - inp[0]))); break;
      case "GENERATE_RANDOM_FLOAT_IN_RANGE": O(inp[0] + rnd() * (inp[1] - inp[0])); break;
      case "GET_CLOSEST_CHAR_NODE": { const ok = rnd() < 0.8; O(ok ? inp[0] + 2 : 0, ok ? inp[1] - 2 : 0, ok ? 13 : 0); setc(ok); break; }
      case "ADD_BLIP_FOR_CHAR": { const h = w.h(); w.blips.add(h); O(h); break; }
      case "REMOVE_BLIP": if (!w.blips.delete(inp[0])) this.err("remove missing blip"); break;
      // Windows .ini reads return 0 for negative numbers
      case "READ_INT_FROM_INI_FILE": { const v = w.ini[inp[1] + "." + inp[2]]; O(v === undefined ? -2147483648 : Math.max(0, v)); setc(v !== undefined); break; }
      case "WRITE_INT_TO_INI_FILE": w.ini[inp[2] + "." + inp[3]] = inp[0]; setc(true); break;
      case "PRINT_FORMATTED_NOW": { if (inp.length - 2 !== (inp[0].match(/%[ds]/g) || []).length || /%(?![ds%])/.test(inp[0])) this.err("format args: " + inp[0]); let k = 2; w.log.push(clock() + inp[0].replace(/~\w~/g, "").replace(/%d/g, () => inp[k++])); break; }
      case "PRINT_BIG_STRING": w.log.push(clock() + `** ${inp[0]} **`); break;
      case "ADD_TEXT_LABEL": w.labels[inp[0]] = inp[1]; break;
      case "DISPLAY_TEXT": case "DISPLAY_TEXT_WITH_NUMBER": { const l = w.labels[inp[2]]; if (l === undefined) this.err("text label " + inp[2]); w.text.push(d.name === "DISPLAY_TEXT" ? l : l.replace("~1~", inp[3])); break; }
      case "ADD_SCORE": w.score += inp[1]; break;
      case "CLEAR_WANTED_LEVEL": w.wanted = 0; break;
      case "GET_AREA_VISIBLE": O(w.area); break;
      case "GET_TIME_OF_DAY": O(w.time[0], w.time[1]); break;
      case "SET_TIME_OF_DAY": if (inp[0] < 0 || inp[0] > 23) this.err("hour " + inp[0]); w.time = [inp[0], inp[1]]; break;
      case "SET_TIME_SCALE": w.scale = inp[0]; break;
      case "SET_EVERYONE_IGNORE_PLAYER": w.ignored[0] = inp[1]; break;
      case "SET_POLICE_IGNORE_PLAYER": w.ignored[1] = inp[1]; break;
      case "DO_FADE": w.fade = inp[1]; break;
      case "SET_PLAYER_CONTROL": w.control = inp[1]; break;
      case "FORCE_WEATHER_NOW": w.weather = inp[0]; break;
      case "RELEASE_WEATHER": w.weather = -1; break;
      case "REQUEST_ANIMATION": w.anims.add(inp[0]); break;
      case "HAS_ANIMATION_LOADED": setc(w.anims.has(inp[0])); break;
      case "REMOVE_ANIMATION": w.anims.delete(inp[0]); break;
      case "TASK_PLAY_ANIM_NON_INTERRUPTABLE": if (!w.anims.has(inp[2])) this.err("anim not loaded"); break;
      case "CREATE_FX_SYSTEM": O(w.h()); break;
      case "CREATE_RENDER_OBJECT_TO_CHAR_BONE": { need(inp[1]); const h = w.h(); w.attached.set(h, { ped: inp[0], model: inp[1], bone: inp[2], visible: true }); O(h); break; }
      case "SET_RENDER_OBJECT_VISIBLE": if (w.attached.has(inp[0])) w.attached.get(inp[0])!.visible = !!inp[1]; break;
      case "GET_CLOTHES_ITEM": O(...w.clothes[inp[1]]); break;
      case "GIVE_PLAYER_CLOTHES": w.clothes[inp[3]] = [inp[1], inp[2]]; break;
      case "GIVE_PLAYER_CLOTHES_OUTSIDE_SHOP": w.clothes[inp[3]] = [9000 + inp[3], 9000]; break;
      case "ACTIVATE_SAVE_MENU": { const p = me(); w.saves.push({ x: p.x, y: p.y, z: p.z, objs: w.objs.size, clothes: JSON.stringify(w.clothes), hour: w.time[0] }); w.saving = w.now + 2000; break; }
      case "HAS_SAVE_GAME_FINISHED": setc(w.now > w.saving); break;
      default: if (outs.length || /^(IS|HAS|DOES)_/.test(d.name)) throw Error("unmocked " + d.name);
    }
    return false;
  }
}

const K = DEFAULTS.keys;
class Sim {
  w = new World(); t: Thread[] = [];
  constructor(cfg: Config = DEFAULTS, ini: Record<string, number> = {}) { this.w.ini = ini; this.t = [...buildFiles(cfg)].filter(([p]) => p.endsWith(".cs")).map(([, b]) => new Thread(b, this.w)); }
  run(ms: number) {
    const end = this.w.now + ms;
    while (this.w.now < end) {
      this.w.now += 33; this.w.text = []; this.w.coronas = 0;
      for (const t of this.t) { t.L[32] += 33; t.L[33] += 33; t.run(); }
      const p = this.w.peds.get(this.w.player)!;
      if (this.w.shared[S.FLY] && !p.frozen) { p.x += p.vel[0] * 0.033; p.y += p.vel[1] * 0.033; p.z += p.vel[2] * 0.033; }
    }
  }
  tap(k: number, ms = 120) { this.w.keys.add(k); this.run(ms); this.w.keys.delete(k); this.run(100); }
  sh(i: number) { return this.w.shared[i]; }
  shf(i: number) { return this.w.f[i]; }
  get me() { return this.w.peds.get(this.w.player)!; }
  aliens() { return Array.from({ length: 8 }, (_, n) => this.sh(S.ALIEN + n)).filter(Boolean); }
  aim(h: number) { const p = this.me, q = this.w.peds.get(h)!; const d = [q.x - p.x, q.y - p.y, q.z - p.z - 0.7], l = Math.hypot(...d); this.w.cam = d.map((v) => v / l); }
  give(h: number) { this.aim(h); this.w.keys.add(K.give); this.run(300); this.w.keys.delete(K.give); this.run(250); }
  models(of = DEFAULTS.baseId) { return [...this.w.objs.values()].map((o) => MODEL_NAMES[o.model - of] ?? String(o.model)); }
  armour(ped = this.w.player) { return [...this.w.attached.values()].filter((a) => a.ped === ped && a.visible).map((a) => MODEL_NAMES[a.model - DEFAULTS.baseId]); }
  travel(n: number) { this.tap(K.travel); this.tap(48 + n); this.run(2600); }
}

export function run() {
  let failed = 0;
  const ok = (n: string, c: boolean, x: any = "") => { if (!c) failed++; console.log(c ? "  ok  " : "  FAIL", n, x); };
  const own = JSON.stringify(new World().clothes);

  console.log("FILES");
  { const f = buildFiles(DEFAULTS), m = buildModels(DEFAULTS); let worst = 0, n = 0;
    const col = f.get("modloader/Ringwright/data/maps/ringwright/ringwright.col")!, dv = new DataView(col.buffer, col.byteOffset);
    for (let p = 0; p < col.length; n++) { const s = dv.getUint32(p + 4, true); worst = Math.max(worst, s - 24); p += 8 + s; }
    ok("every model has a file, a definition and collision", n === Object.keys(m).length && Object.keys(m).every((k) => f.has(`modloader/Ringwright/models/${k}.dff`)), `${n} models`);
    ok("largest collision fits the game's buffer", worst <= COL_LIMIT, `${worst} of ${COL_LIMIT}`);
    const bad = Object.entries(m).filter(([, x]) => x.mesh.vertexCount > 65535 || x.mesh.pos.some((v) => !Number.isFinite(v)) || x.mesh.col.some((v) => !Number.isFinite(v))).map(([k]) => k);
    ok("no broken geometry", !bad.length, bad.join());
    const vol = (k: string) => { const { pos: P, tri: T } = m[k].mesh; let V = 0; for (let i = 0; i < T.length; i += 4) { const [a, b, c] = [0, 1, 2].map((q) => P.slice(T[i + q] * 3, T[i + q] * 3 + 3)); V += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return V; };
    const inside = Object.keys(m).filter((k) => /rw_(s_|g\d|home|post|echo|ice|al|bc|wall|bp)/.test(k) && vol(k) <= 0); ok("nothing is inside out", !inside.length, inside.join()); }

  console.log("RING, FLIGHT, SUIT");
  { const s = new Sim(); s.run(1000); ok("no suit without the ring", !s.armour().length); s.tap(K.fly); ok("no flight without the ring", !s.sh(S.FLY)); s.tap(K.ring); s.run(200);
    ok("suit appears", s.armour().length === WORN.length, s.armour().length + " pieces"); ok("black undersuit on, hat off", s.w.clothes[0][0] === 9000 && s.w.clothes[2][0] === 9002 && s.w.clothes[16][0] === 0);
    s.tap(K.fly); s.w.stick = [0, -128]; s.run(3000); ok("flies forward", Math.abs(s.me.vel[1] - 28) < 1.5, s.me.vel.map((v) => +v.toFixed(1)).join()); s.w.buttons.add(16); s.run(2000); ok("boosts", s.me.vel[1] > 75); s.w.buttons.clear(); s.w.stick = [0, 0]; s.tap(K.fly); ok("lands", !s.sh(S.FLY));
    s.tap(K.suit); s.run(200); ok("suit hidden by key, own clothes back", !s.armour().length && JSON.stringify(s.w.clothes) === own); s.tap(K.suit); s.run(200); ok("and shown again", s.armour().length === WORN.length); ok("armour is reused, not rebuilt", s.w.attached.size === WORN.length, s.w.attached.size);
    s.w.area = 5; s.run(200); ok("comes off indoors", !s.armour().length && JSON.stringify(s.w.clothes) === own); s.w.area = 0; s.run(200); ok("returns outdoors", s.armour().length === WORN.length);
    const s2 = new Sim(DEFAULTS, s.w.ini); s2.w.clothes = JSON.parse(JSON.stringify(s.w.clothes)); s2.run(500); ok("saved in the suit elsewhere: clothes still come back on load", JSON.stringify(s2.w.clothes) === own, JSON.stringify(s2.w.clothes[0]));
    const s3 = new Sim(); s3.w.clothes[17] = [4321, 1]; s3.run(300); s3.tap(K.ring); s3.run(200); ok("mission outfits are left alone", s3.w.clothes[0][0] === -111 && s3.armour().length === WORN.length);
    s.tap(K.ring); s.run(200); ok("suit goes with the ring", !s.armour().length && JSON.stringify(s.w.clothes) === own); }

  console.log("FORGE");
  { const s = new Sim(); s.w.globals[409] = 1; s.run(800); s.tap(K.ring); const L = items(DEFAULTS); let npc = 0; const seen: string[] = [];
    for (const it of L) { s.run(3000); if (it.use === "cage") npc = s.w.ped(30, 100, 209, 14); const before = new Set(s.w.objs.keys()), ex = s.w.explosions; s.tap(K.forge, 60); const nw = [...s.w.objs].some(([h]) => !before.has(h)); if (!s.w.text.includes(it.name) || !nw) ok(it.name, false); s.run(2200); seen.push(it.name + (s.w.explosions > ex ? "*" : "")); if (it.use === "cage") ok("cage holds someone", !!s.w.peds.get(npc)?.frozen); s.tap(K.next); }
    ok("all constructs forge", seen.length === L.length, seen.join(" ")); ok("dome protects", s.w.proofs.join() === "1,1,1,1,1"); s.tap(K.clear); s.run(300); ok("all dissolved", !s.w.objs.size && !s.w.peds.get(npc)?.frozen);
    const type = (d: string) => { s.tap(K.any); for (const ch of d) s.tap(48 + +ch, 70); s.tap(13); s.run(200); }; type("411"); ok("411 is a car", [...s.w.cars.values()].join() === "411"); type("1271"); ok("1271 is an object", s.w.objs.size === 1); for (const n of ["590", "74", "1000", "1111", "17000", "300"]) type(n); ok("dangerous numbers refused", s.w.objs.size === 1 && s.w.cars.size === 1); }

  console.log("BEARERS");
  { const s = new Sim(); s.run(500); s.tap(K.ring); const a = s.w.ped(30, 101, 208, 14), b = s.w.ped(105, 96, 207, 14); s.give(a); s.give(b); const crew = () => [...s.w.peds].filter(([, p]) => p.group); ok("two join, same people", crew().map(([, p]) => p.model).join() === "30,105"); ok("each wears a ring and light armour", crew().every(([h]) => s.armour(h).length === 4), s.armour(crew()[0][0]).join());
    s.me.x += 300; s.run(300); ok("they catch up", crew().every(([, p]) => Math.abs(p.x - s.me.x) < 10)); const [dead] = crew()[0]; s.w.peds.get(dead)!.dead = true; s.run(200); s.w.removePed(dead); s.run(400); ok("a fallen bearer frees the place", s.sh(S.BEARERS) === 1); const [left] = crew().find(([h]) => h !== dead)!; s.tap(K.dismiss); ok("sent home without armour", !s.sh(S.BEARERS) && !s.armour(left).length); s.w.removePed(left); s.run(500); ok("no objects left behind", !s.w.objs.size); }

  console.log("WEATHERSTONES");
  { const s = new Sim(); s.run(500); s.tap(K.ring); s.run(200); const wear = (n: number) => { while (s.sh(S.STONE) !== n) s.tap(K.stone, 60); s.run(100); };
    wear(1); ok("stone sits in the chest socket", s.armour().filter((x) => x.startsWith("rw_g")).join() === "rw_g1"); wear(2); ok("only one at a time", s.armour().filter((x) => x.startsWith("rw_g")).join() === "rw_g2"); wear(0); ok("none after the tenth", !s.armour().some((x) => x.startsWith("rw_g")));
    s.tap(K.alarm); let t = 0; while (s.aliens().length < 4 && t++ < 60) s.run(500); const hp = () => s.aliens().reduce((n, h) => n + (s.w.peds.get(h)?.hp ?? 0), 0); const fill = () => { s.w.f[S.ENERGY] = 100; };
    const near = () => s.aliens().forEach((h, i) => Object.assign(s.w.peds.get(h)!, { x: s.me.x + 6 + i, y: s.me.y + 5, z: s.me.z }));
    const use = (n: number) => { wear(n); fill(); near(); s.tap(K.power, 60); };
    use(3); ok("Hoarfrost freezes them in ice", s.aliens().filter((h) => s.w.peds.get(h)!.frozen).length >= 4 && s.models().includes("rw_ice")); s.run(9500); ok("then thaws", s.aliens().every((h) => !s.w.peds.get(h)!.frozen) && !s.models().includes("rw_ice"));
    use(2); ok("Mistveil hides you", !s.me.visible && s.w.ignored.join() === "1,1"); s.run(6000); ok("aliens lose you", s.aliens().every((h) => s.w.peds.get(h)!.target !== s.w.player)); s.run(7000); ok("and it ends", s.me.visible && s.w.ignored.join() === "0,0");
    use(8); s.run(200); ok("Mirage makes three copies", s.models().filter((m) => m === "rw_echo").length === 3); s.run(6000); const lures = [0, 1, 2].map((n) => s.sh(S.LURE + n)); ok("aliens go for the copies", s.aliens().filter((h) => lures.includes(s.w.peds.get(h)!.target!)).length >= s.aliens().length - 1); s.run(9000); ok("copies fade", !s.models().includes("rw_echo") && lures.every((h) => !s.w.peds.has(h)));
    use(7); ok("Longdusk slows time", Math.abs(s.w.scale - 0.35) < 0.01); s.run(3200); ok("time recovers", s.w.scale === 1);
    let h0 = hp(); use(4); ok("Galeknot throws you and them", s.me.vel[1] > 30 && hp() < h0); s.run(1000);
    h0 = hp(); use(1); ok("Stormglass strikes them all", hp() < h0 - 100 || s.aliens().length < 4, `${h0} to ${hp()}`); s.run(600); const r0 = s.w.log.length; s.tap(K.power, 60); ok("resting stones don't fire", s.w.log.length === r0 && s.w.text.some((x) => /Stormglass +\d+/.test(x)), s.w.text.find((x) => x.includes("Storm")));
    const e0 = s.w.explosions; use(5); s.run(1200); ok("Hailfall bursts six times", s.w.explosions - e0 === 6, s.w.explosions - e0);
    s.me.hp = 20; use(6); ok("Morningdew heals and refills", s.me.hp === 176 && s.w.armour === 100); s.run(9500); const at = [s.me.x, s.me.y]; s.run(1500); s.me.x += 70; s.me.hp = 40; s.run(3000); use(9); ok("Moonwake takes you back", Math.hypot(s.me.x - at[0], s.me.y - at[1]) < 2 && s.me.hp === 176, s.me.hp);
    const gifts = new Set<string>(); for (let n = 0; n < 24; n++) { s.run(61000); if (s.sh(S.ATTACK)) { s.aliens().forEach((h) => (s.w.peds.get(h)!.dead = true)); } const l = s.w.log.length; use(10); s.run(100); gifts.add(s.w.log.slice(l).find((x) => x.includes("The Aurora"))?.replace(/^\S+ /, "") ?? "none"); } ok("Aurora gives every gift", gifts.size === 6 && !gifts.has("none"), [...gifts].join(" / "));
    wear(2); fill(); s.tap(K.power); s.w.playing = false; s.run(800); s.w.playing = true; s.run(400); ok("dying ends a power cleanly", s.me.visible && !s.sh(S.HIDDEN)); }

  console.log("INVASIONS");
  { const s = new Sim(); s.run(500); s.tap(K.ring); s.give(s.w.ped(30, 101, 208, 14)); s.tap(K.alarm); s.run(6000); const n = s.aliens().length; ok("aliens land", n > 0 && s.aliens().every((h) => !s.w.peds.get(h)!.visible && !!s.w.peds.get(h)!.weapon), n); for (let t = 0; t < 900 && s.sh(S.ATTACK); t++) { const h = s.aliens()[0]; if (h && s.w.peds.has(h) && s.shf(S.ENERGY) > 10) { s.aim(h); s.w.keys.add(K.beam); } else s.w.keys.delete(K.beam); s.run(300); } s.w.keys.delete(K.beam); ok("repelled", s.w.log.some((l) => l.includes("repelled")), (s.w.now / 1000).toFixed(0) + "s"); s.run(400); ok("nothing left over", !s.w.blips.size && !s.aliens().length && !s.w.objs.size); s.run(DEFAULTS.minutes * 60000 + 3000); ok("the next one comes by itself", s.sh(S.ATTACK) === 1);
    const l = new Sim(); l.run(500); l.tap(K.alarm); for (let t = 0; t < 400 && l.sh(S.ATTACK); t++) l.run(1000); ok("ignored, the city falls", l.w.log.some((x) => x.includes("falls"))); l.w.globals[409] = 1; l.tap(K.alarm); l.run(3000); ok("quiet during missions", !l.sh(S.ATTACK)); }

  console.log("WORLDS, HOMES, BEDS");
  { const s = new Sim(); s.w.globals[409] = 0; s.run(500); s.tap(K.ring); s.run(200); const home = [s.me.x, s.me.y];
    s.tap(K.travel); ok("menu lists five places", ["Veyra", "Tolm", "Skarrow", "Highhold", "San Andreas"].every((n) => s.w.text.some((t) => t.includes(n)))); s.tap(52); s.run(2600);
    ok("arrive at Highhold", s.sh(S.WORLD) === 4 && s.models().sort().join() === "rw_home,rw_sky4" && s.me.z > 1690 && !s.me.frozen && s.w.control === 1, s.models().join()); s.run(20000); ok("nobody attacks it", !s.aliens().length);
    STANDS.forEach(([x, y], n) => { Object.assign(s.me, { x: HOME.at[0] + x * 0.9, y: HOME.at[1] + y * 0.9, z: HOME.at[2] + 1 }); s.run(100); if (!s.w.text.some((t) => t.includes(`Wear ${STONES[n].name}`))) ok("stand " + n, false); s.tap(K.use); if (s.sh(S.STONE) !== n + 1) ok("take stone " + n, false); }); ok("all ten stands hand over their stone", s.sh(S.STONE) === 10);
    s.tap(K.forge); s.run(200); ok("can build here", s.models().includes("rw_wall")); const rest = (where: number, x: number, y: number, z: number) => { Object.assign(s.me, { x, y, z }); s.me.hp = 30; const hour = s.w.time[0], n = s.w.saves.length; void hour; s.run(150); const prompt = s.w.text.some((t) => t.includes("Rest and save")); s.tap(K.use); s.run(9000); const v = s.w.saves[n]; ok(`rest at place ${where}`, prompt && s.w.saves.length === n + 1 && s.sh(S.WORLD) === where && s.me.hp === 176 && Math.hypot(s.me.x - x, s.me.y - y) < 1 && s.w.control === 1 && s.w.fade === 1 && !s.me.frozen, `saves ${s.w.saves.length}`); ok("  saved in San Andreas, own clothes, nothing of ours", !!v && Math.hypot(v.x - home[0], v.y - home[1]) < 1 && v.z < 100 && v.objs === 0 && v.clothes === own, v && `hour ${v.hour}, objects ${v.objs}`); ok("  suit back on", s.armour().filter((x) => !x.startsWith("rw_g")).length === WORN.length); };
    rest(4, HOME.at[0] + HOME_BED[0], HOME.at[1] + HOME_BED[1], HOME.at[2] + 1); s.me.z = HOME.at[2] - 40; s.run(100); ok("caught when falling off", s.me.z > HOME.at[2]);
    for (const w of WORLDS) { s.travel(w.id); const m = s.models(); ok("arrive at " + w.name, s.sh(S.WORLD) === w.id && m.length === 12 && m.includes(`rw_post${w.id}`) && !m.includes("rw_wall"), m.length + " objects"); rest(w.id, w.at[0] + POST_BED[0], w.at[1] + POST_BED[1], w.at[2] + postAt(w)[2] + 1.2); s.run(9000); ok("guards", s.aliens().length > 0); s.me.z = w.at[2] - 80; s.run(100); ok("caught after falling off", s.me.z > w.at[2] - 10);
      const b = [w.at[0] + BEACON[0], w.at[1] + BEACON[1], w.at[2] + height(w, ...BEACON) + 6]; for (let t = 0; t < 400 && s.sh(S.BEACON) > 0; t++) { s.me.y = b[1] - 10; s.me.x = b[0] + 60; const d = [b[0] - s.me.x, b[1] - s.me.y, b[2] - s.me.z - 0.7], l = Math.hypot(...d); s.w.cam = d.map((v) => v / l); s.w.f[S.ENERGY] = 100; s.w.keys.add(K.beam); s.run(300); } s.w.keys.delete(K.beam); s.run(6500); ok(w.name + " freed", s.w.ini["WORLDS." + w.name] === 1 && !s.aliens().length && !s.models().includes(`rw_bc${w.id}`)); }
    s.travel(0); ok("home again", s.sh(S.WORLD) === 0 && Math.hypot(s.me.x - home[0], s.me.y - home[1]) < 1 && !s.w.objs.size && s.w.weather === -1); s.tap(K.alarm); s.run(4000); ok("no more invasions", !s.sh(S.ATTACK));
    const d = new Sim(); d.run(300); d.tap(K.ring); d.travel(3); d.run(5000); d.w.playing = false; d.run(2000); d.w.playing = true; d.run(800); ok("dying out there brings you home", !d.sh(S.WORLD) && !d.w.objs.size && !d.aliens().length);
    const e = new Sim(); e.w.broken.add(modelId(DEFAULTS.baseId, "rw_home")); e.run(300); e.tap(K.ring); e.travel(4); ok("missing files keep you safely at home", !e.sh(S.WORLD) && !e.w.objs.size && e.me.z < 100 && e.w.control === 1, e.w.log.at(-1)); }

  console.log("\nengine rule violations:", problems.size);
  for (const [m, n] of [...problems].slice(0, 30)) console.log("  x" + n, m);
  console.log(failed || problems.size ? `${failed} TESTS FAILED` : "ALL TESTS PASS");
  return !failed && !problems.size;
}
