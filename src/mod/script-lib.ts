/** Helpers shared by every gameplay script. */
import { Script, type Arg, type Var } from "./scm";
import { BEACON, height, WORLDS } from "./worlds";

/**
 * State shared between the scripts lives in CLEO shared variables 600-989.
 * Shared variables take a runtime index, so they double as arrays.
 */
export const S = {
  RING: 600, ENERGY: 601, WORLD: 602, LOCK: 603, TAKE: 604, BEACON: 605, WAVE: 606, LEFT: 607, BEARERS: 608, FLY: 609,
  ATTACK: 610, FREED: 611 /* +1..3, and +4 for Highhold, always free */, DOME: 616, DOMEOBJ: 617, ASK_CAGE: 618, ASK_SENTRY: 619, ASK_CLEAR: 620, HELD: 621 /* 621-625, forge keys */,
  ALIEN: 630, SHELL: 640, BLIP: 650, ALLY: 670, HALO: 680, TARGET: 690, POOL: 700, PLACE: 730, GUARD: 750,
  STONE: 830, WORN: 831 /* suit is on */, STRIP: 832 /* please take it off */, WIPE: 833, HIDDEN: 834, STUN: 835, LURE: 836 /* 836-838 */,
  READY: 840 /* one per stone */, PAST: 860 /* 9 x 4 */, PIECE: 900, GEM: 912, CLOTH: 930 /* 5 x 2 */, HELPER: 945 /* 6 x 4 */, ICE: 970, ECHO: 980,
};
export const POOL_SIZE = 24;
export const PLACE_SIZE = 12; // nine tiles, sky, beacon, home
export const BODY = 7; // invisible ped that carries each alien; recruits must be >= 9, so it is never offered a ring
export const ALIENS = 31; // ped type MISSION8
export const FRIENDS = 24; // ped type MISSION1

export const get = (s: Script, i: number, v: Var) => s.c.GET_CLEO_SHARED_VAR(i, v);
export const put = (s: Script, i: number, v: Arg) => s.c.SET_CLEO_SHARED_VAR(i, v);
/** array[i] access; `k` is a scratch integer that ends up holding the slot number. */
export const getAt = (s: Script, base: number, i: Var, k: Var, v: Var) => {
  s.set(k, i);
  s.add(k, base);
  s.c.GET_CLEO_SHARED_VAR(k, v);
};
export const putAt = (s: Script, base: number, i: Var, k: Var, v: Arg) => {
  s.set(k, i);
  s.add(k, base);
  s.c.SET_CLEO_SHARED_VAR(k, v);
};

export const whenNotPlaying = (s: Script, body: () => void) => s.if(s.not(s.q.IS_PLAYER_PLAYING(0)), body);

/** Camera position and unit view direction. */
export function look(s: Script, cx: Var, cy: Var, cz: Var, dx: Var, dy: Var, dz: Var) {
  s.c.GET_ACTIVE_CAMERA_COORDINATES(cx, cy, cz);
  s.c.GET_ACTIVE_CAMERA_POINT_AT(dx, dy, dz);
  s.sub(dx, cx);
  s.sub(dy, cy);
  s.sub(dz, cz);
  s.tmp("ff", (l, t) => {
    s.set(l, 0.0001);
    for (const v of [dx, dy, dz]) {
      s.set(t, v);
      s.mul(t, v);
      s.add(l, t);
    }
    s.c.SQRT(l, l);
    for (const v of [dx, dy, dz]) s.div(v, l);
  });
}
/** out += a * b */
export const addMul = (s: Script, out: Var, a: Var, b: Arg) =>
  s.tmp("f", (t) => {
    s.set(t, a);
    s.mul(t, b);
    s.add(out, t);
  });

/** Dots of light between two points. Each corona needs its own call site, so the loop is unrolled. */
export function streak(s: Script, a: [Var, Var, Var], b: [Var, Var, Var], n: number, size: number, rgb: number[]) {
  s.tmp("fff", (x, y, z) => {
    const p = [x, y, z];
    for (let i = 1; i <= n; i++) {
      p.forEach((v, k) => {
        s.set(v, b[k]);
        s.sub(v, a[k]);
        s.mul(v, i / n);
        s.add(v, a[k]);
      });
      s.c.DRAW_CORONA(x, y, z, size, 0, 0, rgb[0], rgb[1], rgb[2]);
    }
  });
}

export function label(s: Script, x: Arg, y: number, key: string, num?: Var, scale = 0.32, rgb = [255, 255, 255]) {
  s.c.SET_TEXT_SCALE(scale, scale * 4);
  s.c.SET_TEXT_COLOUR(rgb[0], rgb[1], rgb[2], 230);
  s.c.SET_TEXT_FONT(1);
  s.c.SET_TEXT_CENTRE(true);
  s.c.SET_TEXT_DROPSHADOW(1, 0, 0, 0, 200);
  if (num) s.c.DISPLAY_TEXT_WITH_NUMBER(x, y, key, num);
  else s.c.DISPLAY_TEXT(x, y, key);
}
export function bar(s: Script, value: Var, max: number, y: number, rgb: number[]) {
  const W = 160;
  s.c.DRAW_RECT(320, y, W + 4, 9, 10, 14, 22, 170);
  s.tmp("ff", (w, x) => {
    s.set(w, value);
    s.mul(w, W / max);
    s.if(s.gt(w, W), () => s.set(w, W));
    s.if(s.gt(w, 1), () => {
      s.set(x, w);
      s.mul(x, 0.5);
      s.add(x, 320 - W / 2);
      s.c.DRAW_RECT(x, y, w, 5, rgb[0], rgb[1], rgb[2], 235);
    });
  });
}

export const beaconAt = (w: (typeof WORLDS)[number]) => [w.at[0] + BEACON[0], w.at[1] + BEACON[1], w.at[2] + height(w, ...BEACON)] as const;

export function loadModel(s: Script, id: Arg, ok: () => void, fail?: () => void) {
  s.c.REQUEST_MODEL(id);
  s.c.LOAD_ALL_MODELS_NOW();
  s.if(s.q.HAS_MODEL_LOADED(id), ok, fail);
}

/** Settings and progress, in the game's own cleo folder. */
export const INI = "cleo\\ringwright.ini";

export const burst = (s: Script, x: Var, y: Var, z: Var) =>
  s.tmp("i", (fx) => {
    s.c.CREATE_FX_SYSTEM("explosion_small", x, y, z, 1, fx);
    s.c.PLAY_AND_KILL_FX_SYSTEM(fx);
  });
