/**
 * A small assembler for San Andreas SCM bytecode (CLEO .cs scripts).
 *
 * Every command is looked up in OPCODES, a table extracted from the Sanny
 * Builder Library, so argument counts and types are checked at build time.
 */
import { OPCODES } from "./opcodes";

export type Var = { kind: "local"; i: number; t: "i" | "f"; name: string };
export type Typed = { kind: "typed"; t: "i" | "f"; v: number };
export type Global = { kind: "global"; i: number };
export type Arg = number | string | boolean | Var | Typed | Global;
export type Cond = { op: number; name: string; args: Arg[]; types: string[]; neg: boolean };
type Label = { pos: number; id: number };

export const F = (v: number): Typed => ({ kind: "typed", t: "f", v });
export const I = (v: number): Typed => ({ kind: "typed", t: "i", v });

const isVar = (a: unknown): a is Var => typeof a === "object" && a !== null && (a as Var).kind === "local";
const isTyped = (a: unknown): a is Typed => typeof a === "object" && a !== null && (a as Typed).kind === "typed";
const isGlobal = (a: unknown): a is Global => typeof a === "object" && a !== null && (a as Global).kind === "global";

const f32 = new DataView(new ArrayBuffer(4));

type Commands = Record<string, (...args: Arg[]) => void>;
type Queries = Record<string, (...args: Arg[]) => Cond>;

export class Script {
  private out: number[] = [];
  private fixups: { at: number; label: Label }[] = [];
  private labels = 0;
  private used = new Set<number>();
  /** Human readable listing that ships next to the binary. */
  listing: string[] = [];
  peakLocals = 0;

  /** Emit a command: s.c.WAIT(0) */
  readonly c: Commands;
  /** Build a condition: s.q.IS_KEY_PRESSED(88) */
  readonly q: Queries;
  readonly timerA: Var = { kind: "local", i: 32, t: "i", name: "timerA" };
  readonly timerB: Var = { kind: "local", i: 33, t: "i", name: "timerB" };

  constructor(readonly name: string) {
    if (name.length > 7) throw new Error(`Script name too long: ${name}`);
    this.c = new Proxy({} as Commands, {
      get: (_t, cmd: string) => (...args: Arg[]) => this.command(cmd, args),
    });
    this.q = new Proxy({} as Queries, {
      get: (_t, cmd: string) => (...args: Arg[]) => {
        const def = this.def(cmd);
        this.check(cmd, def, args);
        return { op: def[0], name: cmd, args, types: def[1], neg: false };
      },
    });
    // A no-op first, so that no label can ever sit at offset 0 (offset 0 cannot
    // be expressed as a negative, script-relative jump).
    this.raw(0x0000, "NOP", [], []);
    this.c.SCRIPT_NAME(name);
  }

  // ---- variables -------------------------------------------------------
  private alloc(t: "i" | "f", name: string): Var {
    for (let i = 0; i < 32; i++) {
      if (!this.used.has(i)) {
        this.used.add(i);
        this.peakLocals = Math.max(this.peakLocals, this.used.size);
        return { kind: "local", i, t, name };
      }
    }
    throw new Error(`${this.name}: out of local variables at "${name}"`);
  }
  int(name: string) {
    return this.alloc("i", name);
  }
  float(name: string) {
    return this.alloc("f", name);
  }
  /** Temporaries that are released when the body has been emitted. */
  tmp(types: string, body: (...v: Var[]) => void) {
    const vars = [...types].map((t, n) => this.alloc(t as "i" | "f", `t${n}`));
    body(...vars);
    vars.forEach((v) => this.used.delete(v.i));
  }

  // ---- arithmetic ------------------------------------------------------
  private arith(v: Var, b: Arg, ops: [number, number, number, number], sym: string) {
    const isV = isVar(b);
    if (isV && b.t !== v.t) throw new Error(`${this.name}: type mismatch ${v.name} ${sym} ${b.name}`);
    const op = v.t === "i" ? (isV ? ops[2] : ops[0]) : isV ? ops[3] : ops[1];
    const ty = v.t === "i" ? "int" : "float";
    this.raw(op, sym, [v, b], [ty, ty]);
  }
  set(v: Var, b: Arg) {
    this.arith(v, b, [0x0006, 0x0007, 0x0085, 0x0087], "=");
  }
  add(v: Var, b: Arg) {
    this.arith(v, b, [0x000a, 0x000b, 0x005a, 0x005b], "+=");
  }
  sub(v: Var, b: Arg) {
    this.arith(v, b, [0x000e, 0x000f, 0x0062, 0x0063], "-=");
  }
  mul(v: Var, b: Arg) {
    this.arith(v, b, [0x0012, 0x0013, 0x006a, 0x006b], "*=");
  }
  div(v: Var, b: Arg) {
    this.arith(v, b, [0x0016, 0x0017, 0x0072, 0x0073], "/=");
  }
  toInt(dst: Var, src: Var) {
    this.raw(0x0092, "=int", [dst, src], ["int", "float"]);
  }
  toFloat(dst: Var, src: Var) {
    this.raw(0x0093, "=float", [dst, src], ["float", "int"]);
  }

  // ---- comparisons -----------------------------------------------------
  private cmp(v: Var, b: Arg, ops: [number, number, number, number], sym: string, neg: boolean): Cond {
    const isV = isVar(b);
    if (isV && b.t !== v.t) throw new Error(`${this.name}: type mismatch ${v.name} ${sym} ${b.name}`);
    const op = v.t === "i" ? (isV ? ops[2] : ops[0]) : isV ? ops[3] : ops[1];
    const ty = v.t === "i" ? "int" : "float";
    return { op, name: sym, args: [v, b], types: [ty, ty], neg };
  }
  gt = (v: Var, b: Arg) => this.cmp(v, b, [0x0019, 0x0021, 0x001d, 0x0025], ">", false);
  le = (v: Var, b: Arg) => this.cmp(v, b, [0x0019, 0x0021, 0x001d, 0x0025], ">", true);
  ge = (v: Var, b: Arg) => this.cmp(v, b, [0x0029, 0x0031, 0x002d, 0x0035], ">=", false);
  lt = (v: Var, b: Arg) => this.cmp(v, b, [0x0029, 0x0031, 0x002d, 0x0035], ">=", true);
  eq = (v: Var, b: Arg) => this.cmp(v, b, [0x0039, 0x0043, 0x003b, 0x0045], "==", false);
  ne = (v: Var, b: Arg) => this.cmp(v, b, [0x0039, 0x0043, 0x003b, 0x0045], "==", true);
  not = (c: Cond): Cond => ({ ...c, neg: !c.neg });
  /** Compares a main.scm global, e.g. $409, the "on a mission" flag. */
  globalIs = (index: number, v: number): Cond => ({ op: 0x0038, name: "$==", args: [{ kind: "global", i: index }, v], types: ["int", "int"], neg: false });

  // ---- control flow ----------------------------------------------------
  private label(): Label {
    return { pos: -1, id: ++this.labels };
  }
  private place(l: Label) {
    l.pos = this.out.length;
    this.listing.push(`:L${l.id}`);
  }
  private jump(op: number, l: Label) {
    this.u16(op);
    this.out.push(0x01);
    this.fixups.push({ at: this.out.length, label: l });
    this.out.push(0, 0, 0, 0);
    this.listing.push(`${hex(op)}: ${op === 0x0002 ? "GOTO" : "GOTO_IF_FALSE"} @L${l.id}`);
  }
  private test(conds: Cond[], or: boolean) {
    if (conds.length < 1 || conds.length > 8) throw new Error(`${this.name}: ${conds.length} conditions`);
    const n = conds.length === 1 ? 0 : or ? 19 + conds.length : conds.length - 1;
    this.raw(0x00d6, "IF", [n], ["int"]);
    for (const k of conds) this.raw(k.op | (k.neg ? 0x8000 : 0), (k.neg ? "NOT " : "") + k.name, k.args, k.types);
  }
  if(cond: Cond | Cond[], then: () => void, otherwise?: () => void, or = false) {
    this.test(Array.isArray(cond) ? cond : [cond], or);
    const skip = this.label();
    this.jump(0x004d, skip);
    then();
    if (otherwise) {
      const end = this.label();
      this.jump(0x0002, end);
      this.place(skip);
      otherwise();
      this.place(end);
    } else {
      this.place(skip);
    }
  }
  any(conds: Cond[], then: () => void, otherwise?: () => void) {
    this.if(conds, then, otherwise, true);
  }
  /** Endless loop. `next` jumps back to the top. */
  forever(body: (next: () => void) => void) {
    const top = this.label();
    this.place(top);
    body(() => this.jump(0x0002, top));
    this.jump(0x0002, top);
  }
  while(cond: Cond | Cond[], body: (stop: () => void) => void) {
    const top = this.label();
    const end = this.label();
    this.place(top);
    this.test(Array.isArray(cond) ? cond : [cond], false);
    this.jump(0x004d, end);
    body(() => this.jump(0x0002, end));
    this.jump(0x0002, top);
    this.place(end);
  }
  /** for (v = from; v < to; v++) */
  range(v: Var, from: number, to: number, body: (stop: () => void) => void) {
    this.set(v, from);
    this.while(this.lt(v, to), (stop) => {
      body(stop);
      this.add(v, 1);
    });
  }
  /** Runs `body` once per key press, not once per frame. */
  onPress(vk: number, held: Var, body: () => void, onRelease?: () => void) {
    this.if(
      this.q.IS_KEY_PRESSED(vk),
      () =>
        this.if(this.eq(held, 0), () => {
          this.set(held, 1);
          body();
        }),
      () =>
        onRelease
          ? this.if(this.ne(held, 0), () => {
              this.set(held, 0);
              onRelease();
            })
          : this.set(held, 0),
    );
  }

  /** Same as onPress, but the held flag lives in a shared slot to save locals. */
  onPressAt(vk: number, slot: number, edge: Var, body: () => void) {
    this.c.GET_CLEO_SHARED_VAR(slot, edge);
    this.if(
      this.q.IS_KEY_PRESSED(vk),
      () =>
        this.if(this.eq(edge, 0), () => {
          this.c.SET_CLEO_SHARED_VAR(slot, 1);
          body();
        }),
      () => this.c.SET_CLEO_SHARED_VAR(slot, 0),
    );
  }

  // ---- encoding --------------------------------------------------------
  private def(cmd: string) {
    const d = OPCODES[cmd];
    if (!d) throw new Error(`${this.name}: unknown command ${cmd}`);
    return d;
  }
  private check(cmd: string, def: [number, string[], number], args: Arg[]) {
    const variadic = def[1].includes("arguments");
    if (variadic ? args.length < def[1].length - 1 : args.length !== def[1].length)
      throw new Error(`${this.name}: ${cmd} expects ${def[1].length} arguments (${def[1].join(", ")}), got ${args.length}`);
    // Trailing parameters are outputs and must be variables.
    for (let i = def[1].length - def[2]; i < def[1].length; i++)
      if (!isVar(args[i])) throw new Error(`${this.name}: ${cmd} output ${i} must be a variable`);
  }
  private command(cmd: string, args: Arg[]) {
    const def = this.def(cmd);
    this.check(cmd, def, args);
    this.raw(def[0], cmd, args, def[1]);
  }
  private raw(op: number, name: string, args: Arg[], types: string[]) {
    this.u16(op);
    const variadic = types.includes("arguments");
    const fixed = variadic ? types.length - 1 : types.length;
    args.forEach((a, i) => this.arg(a, i < fixed ? types[i] : "any", name));
    if (variadic) this.out.push(0x00);
    this.listing.push(`${hex(op)}: ${name} ${args.map(show).join(" ")}`.trimEnd());
  }
  private arg(a: Arg, type: string, cmd: string) {
    if (isVar(a)) {
      if ((type === "float" && a.t !== "f") || (type === "int" && a.t !== "i"))
        throw new Error(`${this.name}: ${cmd} wants ${type}, got variable ${a.name}`);
      this.out.push(0x03);
      this.u16(a.i);
    } else if (isGlobal(a)) {
      this.out.push(0x02);
      this.u16(a.i * 4);
    } else if (isTyped(a)) {
      if (a.t === "f") this.float32(a.v);
      else this.integer(a.v);
    } else if (typeof a === "string") {
      if (type === "gxt_key" || cmd === "SCRIPT_NAME") {
        if (a.length > 7) throw new Error(`${this.name}: label "${a}" is longer than 7`);
        this.out.push(0x09);
        for (let i = 0; i < 8; i++) this.out.push(i < a.length ? a.charCodeAt(i) : 0);
      } else {
        if (a.length > 250) throw new Error(`${this.name}: string too long`);
        this.out.push(0x0e, a.length);
        for (const ch of a) this.out.push(ch.charCodeAt(0) & 0xff);
      }
    } else if (type === "float") {
      this.float32(Number(a));
    } else {
      const n = Number(a);
      if (!Number.isInteger(n)) throw new Error(`${this.name}: ${cmd} got ${a} for a ${type} parameter`);
      this.integer(n);
    }
  }
  private integer(v: number) {
    if (v >= -128 && v <= 127) this.out.push(0x04, v & 0xff);
    else if (v >= -32768 && v <= 32767) {
      this.out.push(0x05);
      this.u16(v & 0xffff);
    } else {
      this.out.push(0x01, v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff);
    }
  }
  private float32(v: number) {
    f32.setFloat32(0, v, true);
    this.out.push(0x06, f32.getUint8(0), f32.getUint8(1), f32.getUint8(2), f32.getUint8(3));
  }
  private u16(v: number) {
    this.out.push(v & 0xff, (v >> 8) & 0xff);
  }

  build(): Uint8Array {
    const bytes = Uint8Array.from(this.out);
    const view = new DataView(bytes.buffer);
    for (const { at, label } of this.fixups) {
      if (label.pos <= 0) throw new Error(`${this.name}: label L${label.id} was never placed`);
      view.setInt32(at, -label.pos, true);
    }
    return bytes;
  }
}

const hex = (n: number) => n.toString(16).toUpperCase().padStart(4, "0");
const show = (a: Arg): string =>
  isVar(a) ? `${a.i}@` : isGlobal(a) ? `$${a.i}` : isTyped(a) ? (a.t === "f" ? a.v.toFixed(3) : String(a.v)) : typeof a === "string" ? JSON.stringify(a) : String(Number(a));
