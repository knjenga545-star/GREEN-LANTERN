/** The gameplay scripts, assembled to CLEO .cs files. */
import { keyName, RING_LIGHTS, type Config, type Use } from "./config";
import { F, Script, type Cond, type Var } from "./scm";
import { GUARDS, height, LANDING, tileOffset, WORLDS } from "./worlds";
import { HOME, HOME_BED, HOME_LANDING, POST_BED, postAt, STANDS } from "./homes";
import { MAX_BLUEPRINTS, modelId } from "./ids";
import { addMul, ALIENS, bar, beaconAt, BODY, burst, FRIENDS, get, getAt, INI, label, loadModel, look, PLACE_SIZE, POOL_SIZE, put, putAt, S, streak, whenNotPlaying } from "./script-lib";
import { stones, suit } from "./scripts-suit";
import { STONES } from "./suit";

// =========================================================== ring + flight
function core(cfg: Config) {
  const s = new Script("RWCORE");
  const { c, q } = s;
  const light = RING_LIGHTS.find((r) => r.id === cfg.ring) ?? RING_LIGHTS[0];
  const [ped, on, fly, kRing, kFly, lock] = ["ped", "on", "fly", "kRing", "kFly", "lock"].map((n) => s.int(n));
  const [en, vx, vy, vz, px, py, pz, dx, dy, dz, cx, cy, cz] = ["en", "vx", "vy", "vz", "px", "py", "pz", "dx", "dy", "dz", "cx", "cy", "cz"].map((n) => s.float(n));

  c.ADD_TEXT_LABEL("RWTAKE", "Takeover ~1~%");
  c.ADD_TEXT_LABEL("RWWAVE", "Wave ~1~");
  c.ADD_TEXT_LABEL("RWLEFT", "~1~ left");
  c.ADD_TEXT_LABEL("RWBEAC", "Beacon");
  for (const v of [on, fly, kRing, kFly]) s.set(v, 0);
  for (const v of [vx, vy, vz]) s.set(v, 0);
  put(s, S.ENERGY, F(100));

  const land = () => {
    s.if(s.gt(fly, 0), () => {
      s.set(fly, 0);
      put(s, S.FLY, 0);
      c.CLEAR_CHAR_TASKS_IMMEDIATELY(ped);
      c.REMOVE_ANIMATION("PARACHUTE");
    });
  };

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      s.set(fly, 0);
      put(s, S.FLY, 0);
      put(s, S.DOME, 0);
      c.WAIT(250);
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    get(s, S.LOCK, lock);
    get(s, S.ENERGY, en);

    s.if(s.eq(lock, 0), () => {
      s.onPress(cfg.keys.ring, kRing, () => {
        s.if(
          s.eq(on, 0),
          () => {
            s.set(on, 1);
            put(s, S.RING, 1);
            c.PRINT_FORMATTED_NOW("~w~The ring is lit.", 2000);
          },
          () => {
            land();
            s.set(on, 0);
            put(s, S.RING, 0);
            put(s, S.DOME, 0);
            c.SET_CHAR_PROOFS(ped, 0, 0, 0, 0, 0);
            c.PRINT_FORMATTED_NOW("~w~The ring goes dark.", 2000);
          },
        );
      });
      s.onPress(cfg.keys.fly, kFly, () => {
        s.if(
          s.gt(fly, 0),
          () => land(),
          () =>
            s.if([s.eq(on, 1), s.gt(en, 3), s.not(q.IS_CHAR_IN_ANY_CAR(ped))], () => {
              c.REQUEST_ANIMATION("PARACHUTE");
              s.while(s.not(q.HAS_ANIMATION_LOADED("PARACHUTE")), () => c.WAIT(0));
              s.if(q.IS_PLAYER_PLAYING(0), () => {
                c.GET_CHAR_VELOCITY(ped, vx, vy, vz);
                s.set(vz, 9);
                c.SET_CHAR_VELOCITY(ped, vx, vy, vz);
                s.set(fly, 3); // 1 hover, 2 forward, 3 just took off
                put(s, S.FLY, 1);
              });
            }),
        );
      });
    });
    whenNotPlaying(s, () => next());

    s.if(s.eq(on, 0), () => next());

    c.GET_CHAR_COORDINATES(ped, px, py, pz);
    look(s, cx, cy, cz, dx, dy, dz);
    c.DRAW_LIGHT_WITH_RANGE(px, py, pz, light.base[0], light.base[1], light.base[2], 6);

    // ---- flight
    s.if(s.gt(fly, 0), () => {
      s.if(q.IS_CHAR_IN_ANY_CAR(ped), () => {
        s.set(fly, 0);
        put(s, S.FLY, 0);
        next();
      });
      s.tmp("ffiiii", (fwd, side, lx, ly, rx, ry) => {
        c.GET_POSITION_OF_ANALOGUE_STICKS(0, lx, ly, rx, ry);
        s.toFloat(fwd, ly);
        s.mul(fwd, -28 / 128);
        s.toFloat(side, lx);
        s.mul(side, 20 / 128);
        s.if(q.IS_BUTTON_PRESSED(0, 16), () => s.mul(fwd, 2.9));
        // pose
        s.set(lx, 1);
        s.if(s.gt(fwd, 4), () => s.set(lx, 2));
        s.if(s.ne(lx, fly), () => {
          s.set(fly, lx);
          s.if(
            s.eq(fly, 2),
            () => c.TASK_PLAY_ANIM_NON_INTERRUPTABLE(ped, "FALL_SkyDive_Accel", "PARACHUTE", 4, 1, 0, 0, 0, -1),
            () => c.TASK_PLAY_ANIM_NON_INTERRUPTABLE(ped, "FALL_skyDive", "PARACHUTE", 4, 1, 0, 0, 0, -1),
          );
        });
        s.tmp("f", (t) => {
          const ease = (v: Var) => {
            s.sub(t, v);
            s.mul(t, 0.1);
            s.add(v, t);
          };
          s.set(t, 0);
          addMul(s, t, dx, fwd);
          addMul(s, t, dy, side);
          ease(vx);
          s.set(t, 0);
          addMul(s, t, dy, fwd);
          s.mul(side, -1);
          addMul(s, t, dx, side);
          ease(vy);
          s.set(t, 0);
          addMul(s, t, dz, fwd);
          s.if(q.IS_BUTTON_PRESSED(0, 14), () => s.add(t, 15));
          s.if(q.IS_BUTTON_PRESSED(0, 18), () => s.sub(t, 15));
          ease(vz);
          s.set(t, vz);
          s.add(t, 0.5); // cancels one frame of gravity
          c.SET_CHAR_VELOCITY(ped, vx, vy, t);
          c.GET_HEADING_FROM_VECTOR_2D(dx, dy, t);
          c.SET_CHAR_HEADING(ped, t);
        });
      });
    });

    // ---- beam
    s.if([q.IS_KEY_PRESSED(cfg.keys.beam), s.eq(lock, 0), s.gt(en, 2), s.not(q.IS_CHAR_IN_ANY_CAR(ped))], () => {
      s.tmp("iiii", (best, h, i, k) => {
        s.tmp("ffffff", (reach, tx, ty, tz, t, d) => {
          s.set(best, 0);
          s.set(reach, 110);
          // Projects (tx,ty,tz) onto the view ray and keeps it if it is closer than the current hit.
          const consider = (width: number, keep: () => void) => {
            s.sub(tx, cx);
            s.sub(ty, cy);
            s.sub(tz, cz);
            s.set(t, 0);
            addMul(s, t, tx, dx);
            addMul(s, t, ty, dy);
            addMul(s, t, tz, dz);
            s.if([s.gt(t, 1), s.lt(t, reach)], () => {
              s.set(d, 0);
              addMul(s, d, tx, tx);
              addMul(s, d, ty, ty);
              addMul(s, d, tz, tz);
              s.set(tx, t);
              s.mul(tx, t);
              s.sub(d, tx);
              s.if(s.lt(d, width * width), () => {
                keep();
                s.set(reach, t);
              });
            });
          };
          s.range(i, 0, 8, () => {
            getAt(s, S.ALIEN, i, k, h);
            s.if(s.ne(h, 0), () =>
              s.if(q.DOES_CHAR_EXIST(h), () => {
                c.GET_CHAR_COORDINATES(h, tx, ty, tz);
                consider(2, () => s.set(best, h));
              }),
            );
          });
          get(s, S.WORLD, k);
          get(s, S.BEACON, i);
          s.if([s.gt(k, 0), s.gt(i, 0)], () => {
            for (const w of WORLDS) {
              const b = beaconAt(w);
              s.if(s.eq(k, w.id), () => {
                s.set(tx, b[0]);
                s.set(ty, b[1]);
                s.set(tz, b[2] + 6);
                consider(4, () => s.set(best, -1));
              });
            }
          });
          s.if(s.eq(best, 0), () => s.set(reach, 60));
          s.set(tx, cx);
          s.set(ty, cy);
          s.set(tz, cz);
          addMul(s, tx, dx, reach);
          addMul(s, ty, dy, reach);
          addMul(s, tz, dz, reach);
          streak(s, [px, py, pz], [tx, ty, tz], 14, 0.5, light.base);
          c.DRAW_LIGHT_WITH_RANGE(tx, ty, tz, light.hot[0], light.hot[1], light.hot[2], 9);
        });
        s.if(s.gt(s.timerB, 120), () => {
          s.set(s.timerB, 0);
          s.sub(en, 0.9);
          s.if(s.gt(best, 0), () => s.if(q.DOES_CHAR_EXIST(best), () => c.DAMAGE_CHAR(best, 18, 1)));
          s.if(s.eq(best, -1), () => {
            get(s, S.BEACON, i);
            s.sub(i, 14);
            put(s, S.BEACON, i);
          });
        });
      });
    });

    // ---- charge, ten times a second
    s.if(s.gt(s.timerA, 100), () => {
      s.set(s.timerA, 0);
      s.tmp("i", (dome) => {
        get(s, S.DOME, dome);
        s.if(s.gt(fly, 0), () => s.sub(en, 0.1), () => s.add(en, 0.5));
        s.if(s.ne(dome, 0), () => s.sub(en, 0.8));
        s.if(
          s.ne(dome, 0),
          () => c.SET_CHAR_PROOFS(ped, 1, 1, 1, 1, 1),
          () => c.SET_CHAR_PROOFS(ped, 0, 1, 1, 1, 0),
        );
      });
      if (cfg.endless) s.set(en, 100);
      s.if(s.gt(en, 100), () => s.set(en, 100));
      s.if(s.lt(en, 0), () => {
        s.set(en, 0);
        put(s, S.DOME, 0);
        land();
      });
    });
    put(s, S.ENERGY, en);

    // ---- HUD
    c.USE_TEXT_COMMANDS(true);
    bar(s, en, 100, 432, light.base);
    s.tmp("iif", (attack, n, take) => {
      get(s, S.ATTACK, attack);
      get(s, S.TAKE, take);
      s.if(s.gt(attack, 0), () => {
        s.toInt(n, take);
        label(s, 320, 14, "RWTAKE", n);
        bar(s, take, 100, 36, [226, 60, 48]);
        get(s, S.WAVE, n);
        label(s, 262, 42, "RWWAVE", n, 0.26);
        get(s, S.LEFT, n);
        label(s, 376, 42, "RWLEFT", n, 0.26);
      });
      get(s, S.WORLD, attack);
      get(s, S.BEACON, n);
      s.if([s.gt(attack, 0), s.gt(n, 0)], () => {
        s.toFloat(take, n);
        label(s, 320, 14, "RWBEAC");
        bar(s, take, 1000, 36, [255, 190, 90]);
      });
    });
    c.USE_TEXT_COMMANDS(false);
  });
  return s;
}

// ================================================================== forge
type Item = { name: string; id: number; use: Use | "dome" | "cage" | "sentry"; dist: number };
export function items(cfg: Config): Item[] {
  const b = cfg.baseId;
  return [
    { name: "Rampart", id: modelId(b, "rw_wall"), use: "stand", dist: 5 },
    { name: "Ramp", id: modelId(b, "rw_ramp"), use: "stand", dist: 4 },
    { name: "Span", id: modelId(b, "rw_span"), use: "stand", dist: 1 },
    { name: "Piledriver", id: modelId(b, "rw_pile"), use: "drop", dist: 13 },
    { name: "Lance", id: modelId(b, "rw_lance"), use: "throw", dist: 2 },
    { name: "Dome", id: modelId(b, "rw_dome"), use: "dome", dist: 0 },
    { name: "Cage", id: modelId(b, "rw_cage"), use: "cage", dist: 9 },
    { name: "Sentry", id: modelId(b, "rw_sentry"), use: "sentry", dist: 4 },
    ...cfg.blueprints.slice(0, MAX_BLUEPRINTS).map((p, i): Item => ({ name: p.name, id: modelId(b, `rw_bp${i}`), use: p.use, dist: p.use === "drop" ? 13 : p.use === "throw" ? 3 : 4 + p.size * 5 })),
  ];
}
const USES = ["stand", "throw", "drop", "dome", "cage", "sentry"] as const;
const clean = (t: string) => t.replace(/[^A-Za-z0-9 .,!?'()-]/g, "").trim().slice(0, 24) || "Construct";


function forge(cfg: Config) {
  const s = new Script("RWFORGE");
  const { c, q } = s;
  const list = items(cfg);
  put(s, S.WIPE, 0);
  const light = RING_LIGHTS.find((r) => r.id === cfg.ring) ?? RING_LIGHTS[0];
  const ints = ["ped", "on", "sel", "edge", "slot", "num", "lastDigit", "shot", "life"].map((n) => s.int(n));
  const [ped, on, sel, edge, slot, num, lastDigit, shot, life] = ints;
  const [kPrev, kNext, kForge, kClear, kAny] = [0, 1, 2, 3, 4].map((n) => S.HELD + n);
  const [ox, oy, oz, vx, vy, vz] = ["ox", "oy", "oz", "vx", "vy", "vz"].map((n) => s.float(n));
  const typing = s.int("typing");

  list.forEach((it, i) => c.ADD_TEXT_LABEL(`RWC${i}`, clean(it.name)));
  c.ADD_TEXT_LABEL("RWTYPE", "Model ID: ~1~");
  c.ADD_TEXT_LABEL("RWHELP", "Enter forges, Backspace deletes");
  for (const v of [...ints, typing]) s.set(v, 0);
  for (const k of [kPrev, kNext, kForge, kClear, kAny]) put(s, k, 0);

  /** Stores an object in the ring buffer, dissolving the oldest when it is full. */
  const keep = (obj: Var) =>
    s.tmp("ii", (k, old) => {
      getAt(s, S.POOL, slot, k, old);
      s.if(s.ne(old, 0), () => s.if(q.DOES_OBJECT_EXIST(old), () => c.DELETE_OBJECT(old)));
      putAt(s, S.POOL, slot, k, obj);
      s.add(slot, 1);
      s.if(s.ge(slot, POOL_SIZE), () => s.set(slot, 0));
    });
  /** x, y, z: `dist` metres ahead, on the ground when walking on Earth. */
  const spot = (x: Var, y: Var, z: Var, dx: Var, dy: Var, dz: Var, dist: Var) => {
    c.GET_CHAR_COORDINATES(ped, x, y, z);
    s.tmp("ffi", (l, t, f) => {
      get(s, S.FLY, f);
      s.if(
        s.eq(f, 0),
        () => {
          // flatten the direction
          s.set(l, 0.0001);
          addMul(s, l, dx, dx);
          addMul(s, l, dy, dy);
          c.SQRT(l, l);
          s.div(dx, l);
          s.div(dy, l);
          s.set(dz, 0);
          addMul(s, x, dx, dist);
          addMul(s, y, dy, dist);
          get(s, S.WORLD, f);
          s.set(l, z);
          s.sub(z, 1);
          s.if(s.eq(f, 0), () => {
            s.add(l, 2);
            c.GET_GROUND_Z_FOR_3D_COORD(x, y, l, t);
            s.sub(l, 7);
            s.if(s.gt(t, l), () => s.set(z, t));
          });
        },
        () => {
          addMul(s, x, dx, dist);
          addMul(s, y, dy, dist);
          addMul(s, z, dz, dist);
          s.sub(z, 1);
        },
      );
    });
  };
  const dissolveShot = () =>
    s.if(s.ne(shot, 0), () => {
      s.if(q.DOES_OBJECT_EXIST(shot), () => c.DELETE_OBJECT(shot));
      s.set(shot, 0);
    });

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      s.if(s.ne(typing, 0), () => {
        s.set(typing, 0);
        put(s, S.LOCK, 0);
      });
      dissolveShot();
      c.WAIT(250);
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    get(s, S.RING, on);

    // ---- dissolving everything, by key or before a save
    s.tmp("iii", (i, k, h) => {
      get(s, S.WIPE, i);
      s.if(s.ne(i, 0), () => {
        put(s, S.WIPE, 0);
        s.range(i, 0, POOL_SIZE, () => {
          getAt(s, S.POOL, i, k, h);
          s.if(s.ne(h, 0), () => {
            s.if(q.DOES_OBJECT_EXIST(h), () => c.DELETE_OBJECT(h));
            c.SET_CLEO_SHARED_VAR(k, 0);
          });
        });
        put(s, S.ASK_CLEAR, 1);
      });
    });

    // ---- something in flight
    s.if(
      s.ne(shot, 0),
      () => {
        s.tmp("ffffii", (dt, ax, ay, az, i, h) => {
          s.sub(life, s.timerA);
          s.toFloat(dt, s.timerA);
          s.mul(dt, 0.001);
          s.set(s.timerA, 0);
          addMul(s, ox, vx, dt);
          addMul(s, oy, vy, dt);
          addMul(s, oz, vz, dt);
          s.if(q.DOES_OBJECT_EXIST(shot), () => c.SET_OBJECT_COORDINATES(shot, ox, oy, oz));
          c.DRAW_LIGHT_WITH_RANGE(ox, oy, oz, light.base[0], light.base[1], light.base[2], 10);
          s.range(i, 0, 8, () => {
            s.tmp("i", (k) => getAt(s, S.ALIEN, i, k, h));
            s.if(s.ne(h, 0), () =>
              s.if(q.DOES_CHAR_EXIST(h), () => {
                c.GET_CHAR_COORDINATES(h, ax, ay, az);
                c.GET_DISTANCE_BETWEEN_COORDS_3D(ox, oy, oz, ax, ay, az, dt);
                s.if(s.lt(dt, 3), () => s.set(life, 0));
              }),
            );
          });
          s.if(s.le(life, 0), () => {
            c.ADD_EXPLOSION(ox, oy, oz, 0);
            c.SHAKE_CAM(60);
            dissolveShot();
          });
        });
      },
      () => s.set(s.timerA, 0),
    );

    s.if(s.eq(on, 0), () => {
      s.if(s.ne(typing, 0), () => {
        s.set(typing, 0);
        put(s, S.LOCK, 0);
      });
      next();
    });

    // ---- typing a model ID
    s.if(s.ne(typing, 0), () => {
      s.tmp("i", (d) => {
        s.set(d, -1);
        for (let n = 0; n < 10; n++) s.any([q.IS_KEY_PRESSED(48 + n), q.IS_KEY_PRESSED(96 + n)], () => s.set(d, n));
        s.if(q.IS_KEY_PRESSED(8), () => s.set(d, 10));
        s.if(s.ne(d, lastDigit), () => {
          s.set(lastDigit, d);
          s.if(s.eq(d, 10), () => s.div(num, 10));
          s.if([s.ge(d, 0), s.lt(d, 10), s.lt(num, 2000)], () => {
            s.mul(num, 10);
            s.add(num, d);
          });
        });
      });
      c.USE_TEXT_COMMANDS(true);
      c.DRAW_RECT(320, 226, 210, 46, 10, 14, 22, 190);
      label(s, 320, 208, "RWTYPE", num, 0.42, light.hot);
      label(s, 320, 230, "RWHELP", undefined, 0.24);
      c.USE_TEXT_COMMANDS(false);

      const stopTyping = () => {
        s.set(typing, 0);
        put(s, S.LOCK, 0);
      };
      s.onPressAt(cfg.keys.any, kAny, edge, () => {
        // only a cancel when the key is not itself a digit being typed
        if (cfg.keys.any < 48 || cfg.keys.any > 57) stopTyping();
      });
      s.if(q.IS_KEY_PRESSED(13), () => {
        stopTyping();
        s.if(s.eq(num, 0), () => next());
        const refuse = () => c.PRINT_FORMATTED_NOW("~w~The ring can't forge number %d.", 2500, num);
        s.tmp("iifffffff", (kind, obj, x, y, z, dx, dy, dz, dist) => {
          s.set(kind, 0);
          s.if([s.ge(num, 9), s.lt(num, 289)], () => s.set(kind, 1));
          s.if([s.ge(num, 400), s.lt(num, 612)], () => s.set(kind, 2));
          s.if([s.ge(num, 615), s.lt(num, 20000)], () => s.set(kind, 3));
          // trains need rails under them and crash the game when spawned as cars
          for (const t of [449, 537, 538, 569, 570, 590]) s.if(s.eq(num, t), () => s.set(kind, 0));
          s.if(s.gt(kind, 0), () => s.if(s.not(q.IS_MODEL_AVAILABLE(num)), () => s.set(kind, 0)));
          s.if(s.gt(kind, 0), () => s.if(s.not(q.IS_MODEL_IN_CDIMAGE(num)), () => s.set(kind, 0)));
          // An object without collision data crashes the game, so look before spawning it:
          // CModelInfo::ms_modelInfoPtrs[num]->m_pColModel (1.0 US addresses).
          s.if(s.eq(kind, 3), () => {
            s.set(obj, num);
            s.mul(obj, 4);
            s.add(obj, 0xa9b0c8);
            c.READ_MEMORY(obj, 4, 0, obj);
            s.if(s.eq(obj, 0), () => s.set(kind, 0), () => {
              s.add(obj, 0x14);
              c.READ_MEMORY(obj, 4, 0, obj);
              s.if(s.eq(obj, 0), () => s.set(kind, 0));
            });
          });
          s.if(
            s.eq(kind, 0),
            () => refuse(),
            () =>
              loadModel(
                s,
                num,
                () => {
                  s.tmp("fff", (cx, cy, cz) => look(s, cx, cy, cz, dx, dy, dz));
                  s.set(dist, 7);
                  spot(x, y, z, dx, dy, dz, dist);
                  c.GET_HEADING_FROM_VECTOR_2D(dx, dy, dist);
                  s.if(s.eq(kind, 1), () => {
                    c.CREATE_CHAR(4, num, x, y, z, obj);
                    c.SET_CHAR_HEADING(obj, dist);
                    c.MARK_CHAR_AS_NO_LONGER_NEEDED(obj);
                  });
                  s.if(s.eq(kind, 2), () => {
                    c.CREATE_CAR(num, x, y, z, obj);
                    c.SET_CAR_HEADING(obj, dist);
                    c.MARK_CAR_AS_NO_LONGER_NEEDED(obj);
                  });
                  s.if(s.eq(kind, 3), () => {
                    c.CREATE_OBJECT(num, x, y, z, obj);
                    c.SET_OBJECT_HEADING(obj, dist);
                    keep(obj);
                  });
                  c.MARK_MODEL_AS_NO_LONGER_NEEDED(num);
                },
                refuse,
              ),
          );
        });
      });
      next();
    });

    // ---- selection
    s.tmp("i", (lock) => {
      get(s, S.LOCK, lock);
      s.if(s.ne(lock, 0), () => next());
    });
    s.onPressAt(cfg.keys.prev, kPrev, edge, () => {
      s.sub(sel, 1);
      s.if(s.lt(sel, 0), () => s.set(sel, list.length - 1));
    });
    s.onPressAt(cfg.keys.next, kNext, edge, () => {
      s.add(sel, 1);
      s.if(s.ge(sel, list.length), () => s.set(sel, 0));
    });
    s.onPressAt(cfg.keys.any, kAny, edge, () => {
      s.set(typing, 1);
      s.set(num, 0);
      // the key that opened this may be a digit; wait for its release
      s.set(lastDigit, cfg.keys.any >= 48 && cfg.keys.any <= 57 ? cfg.keys.any - 48 : -1);
      put(s, S.LOCK, 1);
    });
    s.onPressAt(cfg.keys.clear, kClear, edge, () => put(s, S.WIPE, 1));

    // ---- forging
    s.onPressAt(cfg.keys.forge, kForge, edge, () => {
      s.tmp("f", (en) => {
        get(s, S.ENERGY, en);
        s.if(s.lt(en, 5), () => {
          c.PRINT_FORMATTED_NOW("~w~Not enough charge.", 1500);
          next();
        });
        s.sub(en, 4);
        put(s, S.ENERGY, en);
      });
      s.if(q.IS_CHAR_IN_ANY_CAR(ped), () => next());
      s.tmp("iifff", (id, use, dx, dy, dz) => {
        s.tmp("fff", (cx, cy, cz) => look(s, cx, cy, cz, dx, dy, dz));
        s.tmp("f", (dist) => {
          list.forEach((it, i) =>
            s.if(s.eq(sel, i), () => {
              s.set(id, it.id);
              s.set(use, USES.indexOf(it.use));
              s.set(dist, it.dist);
            }),
          );
          s.if(s.eq(use, USES.indexOf("dome")), () =>
            s.tmp("i", (d) => {
              get(s, S.DOME, d);
              s.if(s.eq(d, 0), () => put(s, S.DOME, 1), () => put(s, S.DOME, 0));
            }),
          );
          s.if(s.eq(use, USES.indexOf("cage")), () => put(s, S.ASK_CAGE, 1));
          s.if(s.eq(use, USES.indexOf("sentry")), () => put(s, S.ASK_SENTRY, 1));
          s.if(s.eq(use, USES.indexOf("stand")), () =>
            loadModel(s, id, () =>
              s.tmp("fffi", (x, y, z, obj) => {
                spot(x, y, z, dx, dy, dz, dist);
                c.CREATE_OBJECT_NO_OFFSET(id, x, y, z, obj);
                c.GET_HEADING_FROM_VECTOR_2D(dx, dy, x);
                c.SET_OBJECT_HEADING(obj, x);
                c.FREEZE_OBJECT_POSITION(obj, 1);
                keep(obj);
                c.MARK_MODEL_AS_NO_LONGER_NEEDED(id);
              }),
            ),
          );
          s.any([s.eq(use, USES.indexOf("throw")), s.eq(use, USES.indexOf("drop"))], () => {
            dissolveShot();
            loadModel(s, id, () => {
              s.if(
                s.eq(use, USES.indexOf("throw")),
                () => {
                  c.GET_CHAR_COORDINATES(ped, ox, oy, oz);
                  addMul(s, ox, dx, dist);
                  addMul(s, oy, dy, dist);
                  addMul(s, oz, dz, dist);
                  s.set(vx, dx);
                  s.set(vy, dy);
                  s.set(vz, dz);
                  for (const v of [vx, vy, vz]) s.mul(v, 55);
                  s.set(life, 1400);
                },
                () => {
                  spot(ox, oy, oz, dx, dy, dz, dist);
                  s.add(oz, 18);
                  s.set(vx, 0);
                  s.set(vy, 0);
                  s.set(vz, -45);
                  s.set(life, 390);
                },
              );
              c.CREATE_OBJECT_NO_OFFSET(id, ox, oy, oz, shot);
              c.SET_OBJECT_COLLISION(shot, 0);
              s.tmp("ff", (yaw, pitch) => {
                c.GET_HEADING_FROM_VECTOR_2D(dx, dy, yaw);
                s.set(pitch, 0);
                s.if(s.eq(use, USES.indexOf("throw")), () => {
                  // atan2(dz, horizontal length), using the heading command as atan2(-x, y)
                  s.tmp("f", (l) => {
                    s.set(l, 0.0001);
                    addMul(s, l, dx, dx);
                    addMul(s, l, dy, dy);
                    c.SQRT(l, l);
                    s.mul(dz, -1);
                    c.GET_HEADING_FROM_VECTOR_2D(dz, l, pitch);
                  });
                });
                c.SET_OBJECT_ROTATION(shot, pitch, 0, yaw);
              });
              s.set(s.timerA, 0);
              c.MARK_MODEL_AS_NO_LONGER_NEEDED(id);
            });
          });
        });
      });
    });

    c.USE_TEXT_COMMANDS(true);
    list.forEach((_, i) => s.if(s.eq(sel, i), () => label(s, 320, 410, `RWC${i}`, undefined, 0.34, light.hot)));
    c.USE_TEXT_COMMANDS(false);
  });
  return s;
}

// ============================================ dome, cage, sentry (upkeep)
function wards(cfg: Config) {
  const s = new Script("RWWARD");
  const { c, q } = s;
  const light = RING_LIGHTS.find((r) => r.id === cfg.ring) ?? RING_LIGHTS[0];
  const id = (n: string) => modelId(cfg.baseId, n);
  const [ped, ask, dome, cage, captive, cageMs, sentry, sentryMs, target, i, h] = ["ped", "ask", "dome", "cage", "captive", "cageMs", "sentry", "sentryMs", "target", "i", "h"].map((n) => s.int(n));
  const [px, py, pz, sx, sy, sz] = ["px", "py", "pz", "sx", "sy", "sz"].map((n) => s.float(n));
  for (const v of [dome, cage, captive, cageMs, sentry, sentryMs, target]) s.set(v, 0);

  const drop = (obj: Var) =>
    s.if(s.ne(obj, 0), () => {
      s.if(q.DOES_OBJECT_EXIST(obj), () => c.DELETE_OBJECT(obj));
      s.set(obj, 0);
    });
  const release = () => {
    s.if(s.ne(captive, 0), () => s.if(q.DOES_CHAR_EXIST(captive), () => c.FREEZE_CHAR_POSITION(captive, 0)));
    s.set(captive, 0);
    drop(cage);
  };
  const forAliens = (body: () => void) =>
    s.range(i, 0, 8, () => {
      s.tmp("i", (k) => getAt(s, S.ALIEN, i, k, h));
      s.if(s.ne(h, 0), () => s.if(q.DOES_CHAR_EXIST(h), body));
    });

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      release();
      drop(sentry);
      drop(dome);
      c.WAIT(250);
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    c.GET_CHAR_COORDINATES(ped, px, py, pz);
    get(s, S.ASK_CLEAR, ask);
    s.if(s.ne(ask, 0), () => {
      put(s, S.ASK_CLEAR, 0);
      put(s, S.DOME, 0);
      release();
      drop(sentry);
    });

    // ---- dome follows the player
    get(s, S.DOME, ask);
    s.if(
      s.ne(ask, 0),
      () => {
        s.if(s.eq(dome, 0), () =>
          loadModel(s, id("rw_dome"), () => {
            c.CREATE_OBJECT_NO_OFFSET(id("rw_dome"), px, py, pz, dome);
            c.SET_OBJECT_COLLISION(dome, 0);
            c.MARK_MODEL_AS_NO_LONGER_NEEDED(id("rw_dome"));
          }),
        );
        s.if(s.ne(dome, 0), () => s.if(q.DOES_OBJECT_EXIST(dome), () => c.SET_OBJECT_COORDINATES(dome, px, py, pz)));
      },
      () => drop(dome),
    );

    // ---- cage
    get(s, S.ASK_CAGE, ask);
    s.if(s.ne(ask, 0), () => {
      put(s, S.ASK_CAGE, 0);
      release();
      s.tmp("ffffff", (x, y, z, dx, dy, dz) => {
        look(s, x, y, z, dx, dy, dz);
        s.set(x, px);
        s.set(y, py);
        s.set(z, pz);
        addMul(s, x, dx, 9);
        addMul(s, y, dy, 9);
        addMul(s, z, dz, 9);
        s.tmp("ff", (best, d) => {
          s.set(best, 9);
          forAliens(() => {
            c.GET_CHAR_COORDINATES(h, dx, dy, dz);
            c.GET_DISTANCE_BETWEEN_COORDS_3D(x, y, z, dx, dy, dz, d);
            s.if(s.lt(d, best), () => {
              s.set(best, d);
              s.set(captive, h);
            });
          });
        });
        // nobody hostile there? hold whoever is
        s.if(s.eq(captive, 0), () => s.if(q.GET_RANDOM_CHAR_IN_SPHERE_NO_SAVE_RECURSIVE(x, y, z, 7, 0, 1, h), () => s.if(s.not(q.IS_CHAR_IN_ANY_CAR(h)), () => s.set(captive, h))));
        s.if(
          s.ne(captive, 0),
          () =>
            loadModel(s, id("rw_cage"), () => {
              c.GET_CHAR_COORDINATES(captive, x, y, z);
              s.sub(z, 1);
              c.FREEZE_CHAR_POSITION(captive, 1);
              c.CREATE_OBJECT_NO_OFFSET(id("rw_cage"), x, y, z, cage);
              c.SET_OBJECT_COLLISION(cage, 0); // walls of light: beams and bullets pass, the captive cannot
              c.MARK_MODEL_AS_NO_LONGER_NEEDED(id("rw_cage"));
              s.set(cageMs, 15000);
            }),
          () => c.PRINT_FORMATTED_NOW("~w~Nobody there to hold.", 1500),
        );
      });
    });

    // ---- sentry
    get(s, S.ASK_SENTRY, ask);
    s.if(s.ne(ask, 0), () => {
      put(s, S.ASK_SENTRY, 0);
      drop(sentry);
      s.tmp("ffffff", (x, y, z, dx, dy, dz) => {
        look(s, x, y, z, dx, dy, dz);
        s.set(sx, px);
        s.set(sy, py);
        s.set(sz, pz);
        addMul(s, sx, dx, 4);
        addMul(s, sy, dy, 4);
        s.add(sz, 2.2);
      });
      loadModel(s, id("rw_sentry"), () => {
        c.CREATE_OBJECT_NO_OFFSET(id("rw_sentry"), sx, sy, sz, sentry);
        c.SET_OBJECT_COLLISION(sentry, 0);
        c.MARK_MODEL_AS_NO_LONGER_NEEDED(id("rw_sentry"));
        s.set(sentryMs, 60000);
      });
    });
    s.if(s.ne(sentry, 0), () => {
      s.tmp("if", (t, a) => {
        c.GET_GAME_TIMER(t);
        s.toFloat(a, t);
        s.mul(a, 0.09);
        s.if(q.DOES_OBJECT_EXIST(sentry), () => c.SET_OBJECT_HEADING(sentry, a));
      });
      s.if([s.ne(target, 0), s.lt(s.timerB, 160)], () =>
        s.if(q.DOES_CHAR_EXIST(target), () =>
          s.tmp("fff", (x, y, z) => {
            c.GET_CHAR_COORDINATES(target, x, y, z);
            streak(s, [sx, sy, sz], [x, y, z], 6, 0.45, light.base);
          }),
        ),
      );
      s.if(s.gt(s.timerB, 650), () => {
        s.set(s.timerB, 0);
        s.set(target, 0);
        s.tmp("fffff", (best, d, x, y, z) => {
          s.set(best, 45);
          forAliens(() => {
            c.GET_CHAR_COORDINATES(h, x, y, z);
            c.GET_DISTANCE_BETWEEN_COORDS_3D(sx, sy, sz, x, y, z, d);
            s.if(s.lt(d, best), () => {
              s.set(best, d);
              s.set(target, h);
            });
          });
        });
        s.if(s.ne(target, 0), () => c.DAMAGE_CHAR(target, 30, 1));
      });
    });

    // ---- time limits
    s.if(s.gt(s.timerA, 250), () => {
      s.sub(cageMs, s.timerA);
      s.sub(sentryMs, s.timerA);
      s.set(s.timerA, 0);
      s.if([s.ne(cage, 0), s.lt(cageMs, 0)], () => release());
      s.if([s.ne(sentry, 0), s.lt(sentryMs, 0)], () => drop(sentry));
    });
  });
  return s;
}

// ================================================================ bearers
function bearers(cfg: Config) {
  const s = new Script("RWBEAR");
  const { c, q } = s;
  const max = Math.max(1, Math.min(6, cfg.bearers));
  const light = RING_LIGHTS.find((r) => r.id === cfg.ring) ?? RING_LIGHTS[0];
  const halo = modelId(cfg.baseId, "rw_halo");
  // ring at the waist, chest plate and both shoulders: [model, bone, offset along the bone]
  const KIT: [number, number, number][] = [
    [halo, 2, 0.02],
    [modelId(cfg.baseId, "rw_s_chest"), 3, 0],
    [modelId(cfg.baseId, "rw_s_uarm"), 22, 0],
    [modelId(cfg.baseId, "rw_s_uarm"), 32, 0],
  ];
  const [ped, on, kGive, kDismiss, best, count, group, i, k, h] = ["ped", "on", "kGive", "kDismiss", "best", "count", "group", "i", "k", "h"].map((n) => s.int(n));
  const [px, py, pz] = ["px", "py", "pz"].map((n) => s.float(n));
  for (const v of [kGive, kDismiss, best, count]) s.set(v, 0);

  /** Empties slot i. The person keeps living unless `gone`. */
  const vacate = (gone: boolean) =>
    s.tmp("i", (o) => {
      if (!gone)
        s.if(q.DOES_CHAR_EXIST(h), () => {
          c.REMOVE_CHAR_FROM_GROUP(h);
          c.SET_CHAR_PROOFS(h, 0, 0, 0, 0, 0);
          // CLEO+ frees attached models along with their owner, so these handles are
          // only touched while the person is known to exist, and never deleted here.
          KIT.forEach((_, n) => {
            s.set(k, i);
            s.mul(k, KIT.length);
            s.add(k, S.HELPER + n);
            c.GET_CLEO_SHARED_VAR(k, o);
            s.if(s.ne(o, 0), () => c.SET_RENDER_OBJECT_VISIBLE(o, 0));
          });
        });
      s.if(q.DOES_CHAR_EXIST(h), () => c.MARK_CHAR_AS_NO_LONGER_NEEDED(h));
      KIT.forEach((_, n) => {
        s.set(k, i);
        s.mul(k, KIT.length);
        s.add(k, S.HELPER + n);
        c.SET_CLEO_SHARED_VAR(k, 0);
      });
      putAt(s, S.ALLY, i, k, 0);
      putAt(s, S.TARGET, i, k, 0);
    });

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      s.set(kGive, 0);
      c.WAIT(250);
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    c.GET_CHAR_COORDINATES(ped, px, py, pz);
    get(s, S.RING, on);
    s.tmp("i", (lock) => {
      get(s, S.LOCK, lock);
      s.if(s.ne(lock, 0), () => s.set(on, 0));
    });

    // ---- looking after everyone who carries a ring
    s.set(count, 0);
    s.range(i, 0, max, () => {
      getAt(s, S.ALLY, i, k, h);
      s.if(s.ne(h, 0), () =>
        s.if(
          s.not(q.DOES_CHAR_EXIST(h)),
          () => vacate(true),
          () =>
            s.if(
              q.IS_CHAR_DEAD(h),
              () => {
                vacate(true);
                c.PRINT_FORMATTED_NOW("~w~A ring bearer has fallen.", 3000);
              },
              () => {
                s.add(count, 1);
                s.tmp("ffff", (x, y, z, a) => {
                  c.GET_CHAR_COORDINATES(h, x, y, z);
                  // keep up: bearers left behind are brought along once you land
                  c.GET_DISTANCE_BETWEEN_COORDS_3D(px, py, pz, x, y, z, a);
                  s.if(s.gt(a, 60), () => {
                    get(s, S.FLY, k);
                    s.if([s.eq(k, 0), s.not(q.IS_CHAR_IN_ANY_CAR(ped)), s.not(q.IS_CHAR_IN_ANY_CAR(h))], () => {
                      s.toFloat(a, i);
                      s.mul(a, 0.9);
                      s.set(x, px);
                      s.add(x, a);
                      s.set(y, py);
                      s.sub(y, 1.6);
                      s.set(z, pz);
                      s.sub(z, 0.9);
                      c.SET_CHAR_COORDINATES(h, x, y, z);
                    });
                  });
                });
              },
            ),
        ),
      );
    });
    put(s, S.BEARERS, count);

    // ---- their light
    s.if(s.lt(s.timerB, 170), () => {
      for (let n = 0; n < max; n++)
        s.tmp("i", (t) => {
          get(s, S.TARGET + n, t);
          get(s, S.ALLY + n, h);
          s.if([s.ne(t, 0), s.ne(h, 0)], () =>
            s.if([q.DOES_CHAR_EXIST(t), q.DOES_CHAR_EXIST(h)], () =>
              s.tmp("ffffff", (ax, ay, az, bx, by, bz) => {
                c.GET_CHAR_COORDINATES(h, ax, ay, az);
                c.GET_CHAR_COORDINATES(t, bx, by, bz);
                streak(s, [ax, ay, az], [bx, by, bz], 5, 0.4, light.base);
              }),
            ),
          );
        });
    });
    s.if(s.gt(s.timerB, 700), () => {
      s.set(s.timerB, 0);
      s.range(i, 0, max, () => {
        putAt(s, S.TARGET, i, k, 0);
        getAt(s, S.ALLY, i, k, h);
        s.if(s.ne(h, 0), () =>
          s.if(q.DOES_CHAR_EXIST(h), () =>
            s.tmp("iiiffffffff", (j, a, t, ax, ay, az, bx, by, bz, d, near) => {
              c.GET_CHAR_COORDINATES(h, ax, ay, az);
              s.set(near, 45);
              s.set(t, 0);
              s.range(j, 0, 8, () => {
                getAt(s, S.ALIEN, j, k, a);
                s.if(s.ne(a, 0), () =>
                  s.if(q.DOES_CHAR_EXIST(a), () => {
                    c.GET_CHAR_COORDINATES(a, bx, by, bz);
                    c.GET_DISTANCE_BETWEEN_COORDS_3D(ax, ay, az, bx, by, bz, d);
                    s.if(s.lt(d, near), () => {
                      s.set(near, d);
                      s.set(t, a);
                    });
                  }),
                );
              });
              s.if(s.ne(t, 0), () => {
                c.DAMAGE_CHAR(t, 22, 1);
                putAt(s, S.TARGET, i, k, t);
              });
            }),
          ),
        );
      });
    });

    // ---- sending them home (also happens when the ring goes dark for good)
    s.onPress(cfg.keys.dismiss, kDismiss, () =>
      s.if([s.eq(on, 1), s.gt(count, 0)], () => {
        s.range(i, 0, max, () => {
          getAt(s, S.ALLY, i, k, h);
          s.if(s.ne(h, 0), () => vacate(false));
        });
        c.PRINT_FORMATTED_NOW("~w~Your bearers head home.", 2500);
      }),
    );

    // ---- choosing someone
    s.if(s.eq(on, 0), () => {
      s.set(kGive, 0);
      next();
    });
    s.if(
      q.IS_KEY_PRESSED(cfg.keys.give),
      () => {
        s.set(kGive, 1);
        s.set(best, 0);
        s.tmp("ffffff", (cx, cy, cz, dx, dy, dz) => {
          look(s, cx, cy, cz, dx, dy, dz);
          s.tmp("fffffi", (x, y, z, dot, top, n) => {
            s.set(top, 0.94);
            s.set(n, 0);
            s.while(s.lt(n, 40), (stop) => {
              s.if(q.GET_RANDOM_CHAR_IN_SPHERE_NO_SAVE_RECURSIVE(px, py, pz, 25, n, 1, h), () => {}, () => stop());
              s.add(n, 1);
              c.GET_CHAR_MODEL(h, k);
              s.if([s.ge(k, 9), s.lt(k, 289), s.not(q.IS_CHAR_IN_ANY_CAR(h))], () => {
                // skip people who already have a ring
                s.set(i, 0);
                for (let a = 0; a < max; a++) {
                  get(s, S.ALLY + a, k);
                  s.if(s.eq(k, h), () => s.set(i, 1));
                }
                s.if(s.eq(i, 0), () => {
                  c.GET_CHAR_COORDINATES(h, x, y, z);
                  s.sub(x, cx);
                  s.sub(y, cy);
                  s.sub(z, cz);
                  s.set(dot, 0.0001);
                  addMul(s, dot, x, x);
                  addMul(s, dot, y, y);
                  addMul(s, dot, z, z);
                  c.SQRT(dot, dot);
                  s.div(x, dot);
                  s.div(y, dot);
                  s.div(z, dot);
                  s.set(dot, 0);
                  addMul(s, dot, x, dx);
                  addMul(s, dot, y, dy);
                  addMul(s, dot, z, dz);
                  s.if(s.gt(dot, top), () => {
                    s.set(top, dot);
                    s.set(best, h);
                  });
                });
              });
            });
            s.if(s.ne(best, 0), () => {
              c.GET_CHAR_COORDINATES(best, x, y, z);
              c.DRAW_LIGHT_WITH_RANGE(x, y, z, light.base[0], light.base[1], light.base[2], 5);
              s.add(z, 1.25);
              c.DRAW_CORONA(x, y, z, 0.9, 0, 0, light.base[0], light.base[1], light.base[2]);
            });
          });
        });
        next();
      },
    );
    s.if(s.ne(kGive, 0), () => {
      s.set(kGive, 0);
      s.if(s.eq(best, 0), () => {
        c.PRINT_FORMATTED_NOW("~w~Look at someone on foot nearby.", 2000);
        next();
      });
      s.if(s.ge(count, max), () => {
        c.PRINT_FORMATTED_NOW("~w~Every spare ring is already out.", 2000);
        next();
      });
      s.if(s.not(q.DOES_CHAR_EXIST(best)), () => next());
      s.if(q.IS_CHAR_DEAD(best), () => next());
      // Street peds belong to the game and can vanish at any moment, so the chosen
      // person is recreated in place as one this script owns.
      s.tmp("iffff", (model, x, y, z, a) => {
        c.GET_CHAR_MODEL(best, model);
        c.GET_CHAR_COORDINATES(best, x, y, z);
        c.GET_CHAR_HEADING(best, a);
        s.sub(z, 1);
        KIT.forEach((x) => c.REQUEST_MODEL(x[0]));
        loadModel(s, model, () =>
          s.if(KIT.slice(0, 3).map((x) => q.HAS_MODEL_LOADED(x[0])), () => {
            c.DELETE_CHAR(best);
            c.CREATE_CHAR(FRIENDS, model, x, y, z, h);
            c.SET_CHAR_HEADING(h, a);
            c.SET_CHAR_MAX_HEALTH(h, 600);
            c.SET_CHAR_HEALTH(h, 600);
            c.SET_CHAR_PROOFS(h, 0, 1, 1, 1, 0);
            c.SET_CHAR_SUFFERS_CRITICAL_HITS(h, 0);
            c.GET_PLAYER_GROUP(0, group);
            c.SET_GROUP_SEPARATION_RANGE(group, 100);
            c.SET_GROUP_MEMBER(group, h);
            c.SET_CHAR_NEVER_LEAVES_GROUP(h, 1);
            s.set(kDismiss, 0);
            s.range(i, 0, max, (stop) =>
              s.tmp("i", (old) => {
                getAt(s, S.ALLY, i, k, old);
                s.if(s.eq(old, 0), () => {
                  c.SET_CLEO_SHARED_VAR(k, h);
                  KIT.forEach(([m, bone, at], n) => {
                    c.CREATE_RENDER_OBJECT_TO_CHAR_BONE(h, m, bone, at, 0, 0, 0, m === halo ? 90 : 0, 0, best);
                    s.set(k, i);
                    s.mul(k, KIT.length);
                    s.add(k, S.HELPER + n);
                    c.SET_CLEO_SHARED_VAR(k, best);
                  });
                  stop();
                });
              }),
            );
            s.set(best, 0);
            c.MARK_MODEL_AS_NO_LONGER_NEEDED(model);
            KIT.forEach((x) => c.MARK_MODEL_AS_NO_LONGER_NEEDED(x[0]));
            c.PRINT_FORMATTED_NOW("~w~The ring has a new bearer.", 2500);
          }),
        );
      });
    });
  });
  return s;
}

// ============================================================== invasions
function tide(cfg: Config) {
  const s = new Script("RWTIDE");
  const { c, q } = s;
  const wait = Math.max(1, Math.round(cfg.minutes)) * 60000;
  const ints = ["ped", "world", "last", "state", "wave", "left", "alive", "kind", "clock", "spawnIn", "turn", "i", "kAlarm", "dt"].map((n) => s.int(n));
  const [ped, world, last, state, wave, left, alive, kind, clock, spawnIn, turn, i, kAlarm, dt] = ints;
  const [px, py, pz] = ["px", "py", "pz"].map((n) => s.float(n));
  const IDLE = 0;
  const ATTACK = 1;
  const DEFEND = 2;

  for (const v of ints) s.set(v, 0);
  s.set(clock, Math.min(wait, 90000)); // the first one comes early
  put(s, S.TAKE, F(0));
  for (const w of WORLDS) {
    s.tmp("i", (v) => {
      s.if(q.READ_INT_FROM_INI_FILE(INI, "WORLDS", w.name, v), () => s.if(s.ne(v, 1), () => s.set(v, 0)), () => s.set(v, 0));
      put(s, S.FREED + w.id, v);
    });
    GUARDS.forEach((g, n) => {
      const at = S.GUARD + (w.id - 1) * 24 + n * 3;
      put(s, at, F(w.at[0] + g[0]));
      put(s, at + 1, F(w.at[1] + g[1]));
      put(s, at + 2, F(w.at[2] + height(w, ...g) + 0.3));
    });
  }

  /** Clears slot i after its alien is gone. */
  const vacate = () =>
    s.tmp("ii", (k, o) => {
      putAt(s, S.ALIEN, i, k, 0);
      getAt(s, S.SHELL, i, k, o);
      s.if(s.ne(o, 0), () => {
        s.if(q.DOES_OBJECT_EXIST(o), () => c.DELETE_OBJECT(o));
        c.SET_CLEO_SHARED_VAR(k, 0);
      });
      getAt(s, S.BLIP, i, k, o);
      s.if(s.ne(o, 0), () => {
        c.REMOVE_BLIP(o);
        c.SET_CLEO_SHARED_VAR(k, 0);
      });
    });
  const clearAll = (show: boolean) => {
    s.range(i, 0, 8, () =>
      s.tmp("ii", (k, h) => {
        getAt(s, S.ALIEN, i, k, h);
        s.if(s.ne(h, 0), () => {
          s.if(q.DOES_CHAR_EXIST(h), () => {
            if (show)
              s.tmp("fff", (x, y, z) => {
                c.GET_CHAR_COORDINATES(h, x, y, z);
                burst(s, x, y, z);
              });
            c.DELETE_CHAR(h);
          });
          vacate();
        });
      }),
    );
    s.set(alive, 0);
  };
  const stopAttack = () => {
    s.set(state, IDLE);
    s.set(clock, wait);
    put(s, S.ATTACK, 0);
    s.set(left, 0);
  };

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      s.if(s.ne(state, IDLE), () => {
        clearAll(false);
        stopAttack();
      });
      c.WAIT(500);
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    c.GET_CHAR_COORDINATES(ped, px, py, pz);
    get(s, S.WORLD, world);
    s.if(s.ne(world, last), () => {
      clearAll(false);
      stopAttack();
      s.set(last, world);
    });

    // ---- alien bodies: an invisible ped does the thinking, the shell is what you see
    s.set(alive, 0);
    s.range(i, 0, 8, () =>
      s.tmp("ii", (k, h) => {
        getAt(s, S.ALIEN, i, k, h);
        s.if(s.ne(h, 0), () =>
          s.if(
            q.DOES_CHAR_EXIST(h),
            () =>
              s.tmp("ffff", (x, y, z, a) => {
                c.GET_CHAR_COORDINATES(h, x, y, z);
                s.if(
                  q.IS_CHAR_DEAD(h),
                  () => {
                    burst(s, x, y, z);
                    c.DELETE_CHAR(h);
                    vacate();
                    c.ADD_SCORE(0, 100);
                    get(s, S.TAKE, a);
                    s.sub(a, 2.5);
                    s.if(s.lt(a, 0), () => s.set(a, 0));
                    put(s, S.TAKE, a);
                  },
                  () => {
                    s.add(alive, 1);
                    s.if(s.eq(kind, 1), () =>
                      s.tmp("fi", (b, t) => {
                        // Drifts bob, each a little out of step
                        c.GET_GAME_TIMER(t);
                        s.tmp("i", (o) => {
                          s.set(o, i);
                          s.mul(o, 330);
                          s.add(t, o);
                        });
                        s.toFloat(b, t);
                        s.mul(b, 0.15);
                        c.SIN(b, b);
                        s.mul(b, 0.16);
                        s.add(z, b);
                        s.add(z, 0.15);
                      }),
                    );
                    c.GET_CHAR_HEADING(h, a);
                    getAt(s, S.SHELL, i, k, h);
                    s.if(s.ne(h, 0), () =>
                      s.if(q.DOES_OBJECT_EXIST(h), () => {
                        c.SET_OBJECT_COORDINATES(h, x, y, z);
                        c.SET_OBJECT_HEADING(h, a);
                      }),
                    );
                  },
                );
              }),
            () => vacate(),
          ),
        );
      }),
    );

    s.onPress(cfg.keys.alarm, kAlarm, () => s.if(s.eq(state, IDLE), () => s.set(clock, 0)));

    // ---- everything below runs ten times a second
    s.if(s.lt(s.timerA, 100), () => next());
    s.set(dt, s.timerA);
    s.set(s.timerA, 0);
    s.sub(spawnIn, dt);

    // ---- peace on Earth
    s.if([s.eq(state, IDLE), s.eq(world, 0)], () => {
      s.sub(clock, dt);
      s.if(s.gt(clock, 0), () => next());
      s.set(clock, 0);
      // not during missions, cutscenes or indoors
      s.if(s.not(s.globalIs(409, 0)), () => next());
      s.tmp("i", (area) => {
        c.GET_AREA_VISIBLE(area);
        s.if(s.ne(area, 0), () => next());
      });
      // pick a world that is still occupied
      s.tmp("iii", (n, k, freed) => {
        c.GENERATE_RANDOM_INT_IN_RANGE(1, 4, kind);
        s.set(turn, 0);
        s.range(n, 0, 3, (stop) => {
          getAt(s, S.FREED, kind, k, freed);
          s.if(s.eq(freed, 0), () => {
            s.set(turn, 1);
            stop();
          });
          s.add(kind, 1);
          s.if(s.gt(kind, 3), () => s.set(kind, 1));
        });
        s.if(s.eq(turn, 0), () => {
          s.set(clock, wait);
          next();
        });
      });
      for (const w of WORLDS) s.if(s.eq(kind, w.id), () => c.PRINT_BIG_STRING(`${w.people} from ${w.name}`, 4000, 2));
      c.PRINT_FORMATTED_NOW("~w~They've come to take the city. Drive them out.", 5000);
      s.set(state, ATTACK);
      s.set(wave, 1);
      s.set(left, cfg.perWave);
      s.set(spawnIn, 2500);
      put(s, S.ATTACK, 1);
      next();
    });

    // ---- arriving on an occupied world
    s.if([s.eq(state, IDLE), s.gt(world, 0)], () => {
      s.tmp("ii", (k, freed) => {
        getAt(s, S.FREED, world, k, freed);
        s.if(s.ne(freed, 0), () => next());
      });
      s.set(kind, world);
      s.set(state, DEFEND);
      s.set(spawnIn, 3500);
      c.PRINT_FORMATTED_NOW("~w~Break the beacon to free this world.", 5000);
      next();
    });
    s.if(s.eq(state, IDLE), () => next());

    // ---- the beacon falls
    s.if(s.eq(state, DEFEND), () => {
      s.tmp("i", (hp) => {
        get(s, S.BEACON, hp);
        s.if(s.le(hp, 0), () => {
          clearAll(true);
          stopAttack();
          s.tmp("i", (k) => putAt(s, S.FREED, world, k, 1));
          for (const w of WORLDS)
            s.if(s.eq(world, w.id), () => {
              c.PRINT_BIG_STRING(`${w.name} is free`, 5000, 2);
              s.if(q.WRITE_INT_TO_INI_FILE(1, INI, "WORLDS", w.name), () => {});
            });
          c.ADD_SCORE(0, 25000);
          s.tmp("ii", (sum, v) => {
            s.set(sum, 0);
            for (const w of WORLDS) {
              get(s, S.FREED + w.id, v);
              s.add(sum, v);
            }
            s.if(
              s.ge(sum, 3),
              () => {
                c.WAIT(5200);
                c.PRINT_BIG_STRING("Earth is safe", 6000, 2);
                c.ADD_SCORE(0, 100000);
              },
              () => c.PRINT_FORMATTED_NOW("~w~Its people won't attack Earth again.", 5000),
            );
          });
          next();
        });
      });
    });

    // ---- waves and the takeover meter
    s.if(s.eq(state, ATTACK), () => {
      put(s, S.WAVE, wave);
      s.tmp("i", (n) => {
        s.set(n, left);
        s.add(n, alive);
        put(s, S.LEFT, n);
        s.if(s.eq(n, 0), () => {
          s.add(wave, 1);
          s.if(
            s.gt(wave, cfg.waves),
            () => {
              c.PRINT_BIG_STRING("Invasion repelled", 4000, 2);
              c.ADD_SCORE(0, 5000);
              s.tmp("f", (t) => {
                get(s, S.TAKE, t);
                s.sub(t, 25);
                s.if(s.lt(t, 0), () => s.set(t, 0));
                put(s, S.TAKE, t);
              });
              stopAttack();
            },
            () => {
              s.set(left, cfg.perWave);
              s.add(left, wave);
              s.set(spawnIn, 4000);
              c.PRINT_FORMATTED_NOW("~w~Wave %d is landing.", 3000, wave);
            },
          );
          next();
        });
      });
      s.tmp("ff", (t, n) => {
        get(s, S.TAKE, t);
        s.toFloat(n, alive);
        s.mul(n, 0.035);
        s.add(t, n);
        s.if(s.ge(t, 100), () => {
          clearAll(false);
          stopAttack();
          put(s, S.TAKE, F(40));
          c.ADD_SCORE(0, -5000);
          c.PRINT_BIG_STRING("The city falls", 5000, 2);
          c.PRINT_FORMATTED_NOW("~w~They took what they wanted. $5000 lost.", 5000);
          next();
        });
        put(s, S.TAKE, t);
      });
    });

    // ---- keep them focused: one alien gets fresh orders every half second
    s.if(s.gt(s.timerB, 550), () => {
      s.set(s.timerB, 0);
      s.add(turn, 1);
      s.if(s.ge(turn, 8), () => s.set(turn, 0));
      s.tmp("iiii", (k, h, victim, r) => {
        getAt(s, S.ALIEN, turn, k, h);
        // Hoarfrost: nobody moves
        get(s, S.STUN, k);
        s.if(s.ne(k, 0), () => s.set(h, 0));
        s.if(s.ne(h, 0), () =>
          s.if(q.DOES_CHAR_EXIST(h), () => {
            s.set(victim, ped);
            c.GENERATE_RANDOM_INT_IN_RANGE(0, 100, r);
            // some go for whoever is closest instead of you
            s.if(s.lt(r, 35), () =>
              s.tmp("fff", (x, y, z) => {
                c.GET_CHAR_COORDINATES(h, x, y, z);
                s.if(q.GET_RANDOM_CHAR_IN_SPHERE_NO_SAVE_RECURSIVE(x, y, z, 30, 0, 1, r), () => {
                  c.GET_CHAR_MODEL(r, k);
                  s.if(s.ne(k, BODY), () => s.set(victim, r));
                });
              }),
            );
            // Mistveil: they can't find you
            get(s, S.HIDDEN, k);
            s.if([s.ne(k, 0), s.eq(victim, ped)], () => s.set(victim, 0));
            // Mirage: a copy is always more tempting
            c.GENERATE_RANDOM_INT_IN_RANGE(0, 3, r);
            s.add(r, S.LURE);
            c.GET_CLEO_SHARED_VAR(r, k);
            s.if(s.ne(k, 0), () => s.if(q.DOES_CHAR_EXIST(k), () => s.set(victim, k)));
            s.if(s.eq(victim, 0), () => c.TASK_WANDER_STANDARD(h), () => c.TASK_KILL_CHAR_ON_FOOT(h, victim));
          }),
        );
      });
    });

    // ---- reinforcements
    s.if(s.gt(spawnIn, 0), () => next());
    s.if(s.eq(state, ATTACK), () => s.if(s.le(left, 0), () => next()));
    s.if(s.ge(alive, 8), () => next());
    s.if(s.eq(state, DEFEND), () => s.if(s.ge(alive, 6), () => next()));
    s.set(spawnIn, 1100);
    s.if(s.eq(state, DEFEND), () => s.set(spawnIn, 2600));

    s.tmp("iiiiiii", (slot, shell, weapon, weaponModel, aim, health, h) => {
      s.set(slot, -1);
      s.range(i, 0, 8, () =>
        s.tmp("i", (k) => {
          getAt(s, S.ALIEN, i, k, h);
          s.if(s.eq(h, 0), () => s.set(slot, i));
        }),
      );
      s.if(s.lt(slot, 0), () => next());
      s.set(i, slot);
      for (const w of WORLDS)
        s.if(s.eq(kind, w.id), () => {
          s.set(shell, modelId(cfg.baseId, `rw_al${w.id}`));
          s.set(weapon, w.weapon.id);
          s.set(weaponModel, w.weapon.model);
          s.set(aim, w.weapon.accuracy);
          s.set(health, Math.round(w.health * cfg.toughness));
        });
      s.tmp("fff", (x, y, z) => {
        s.if(
          s.eq(world, 0),
          () => {
            // land on a pavement 25 to 50 m away
            s.tmp("ffff", (a, r, t, u) => {
              c.GENERATE_RANDOM_FLOAT_IN_RANGE(0, 360, a);
              c.GENERATE_RANDOM_FLOAT_IN_RANGE(25, 50, r);
              c.SIN(a, t);
              s.mul(t, r);
              c.COS(a, u);
              s.mul(u, r);
              s.add(t, px);
              s.add(u, py);
              s.if(q.GET_CLOSEST_CHAR_NODE(t, u, pz, x, y, z), () => {}, () => {
                s.set(x, t);
                s.set(y, u);
                s.set(z, -200);
              });
              c.GET_DISTANCE_BETWEEN_COORDS_3D(px, py, pz, x, y, z, a);
              s.if(s.gt(a, 90), () => {
                // no path nearby: use the ground itself
                s.set(x, t);
                s.set(y, u);
                s.set(a, pz);
                s.add(a, 30);
                c.GET_GROUND_Z_FOR_3D_COORD(x, y, a, z);
              });
              s.add(z, 0.4);
            });
          },
          () =>
            s.tmp("ii", (k, n) => {
              s.set(k, world);
              s.sub(k, 1);
              s.mul(k, 24);
              s.set(n, slot);
              s.mul(n, 3);
              s.add(k, n);
              s.add(k, S.GUARD);
              c.GET_CLEO_SHARED_VAR(k, x);
              s.add(k, 1);
              c.GET_CLEO_SHARED_VAR(k, y);
              s.add(k, 1);
              c.GET_CLEO_SHARED_VAR(k, z);
            }),
        );
        c.REQUEST_MODEL(BODY);
        c.REQUEST_MODEL(weaponModel);
        c.REQUEST_MODEL(shell);
        c.LOAD_ALL_MODELS_NOW();
        s.if([q.HAS_MODEL_LOADED(BODY), q.HAS_MODEL_LOADED(weaponModel), q.HAS_MODEL_LOADED(shell)], () => {
          c.CREATE_CHAR(ALIENS, BODY, x, y, z, h);
          c.SET_CHAR_VISIBLE(h, 0);
          c.SET_CHAR_MAX_HEALTH(h, health);
          c.SET_CHAR_HEALTH(h, health);
          c.SET_CHAR_ACCURACY(h, aim);
          c.GIVE_WEAPON_TO_CHAR(h, weapon, 9999);
          c.SET_CURRENT_CHAR_WEAPON(h, weapon);
          c.SET_CHAR_SUFFERS_CRITICAL_HITS(h, 0);
          c.SET_CHAR_DROPS_WEAPONS_WHEN_DEAD(h, 0);
          c.SET_CHAR_RELATIONSHIP(h, 4, 0);
          c.SET_CHAR_RELATIONSHIP(h, 4, FRIENDS);
          c.TASK_KILL_CHAR_ON_FOOT(h, ped);
          s.tmp("ii", (k, o) => {
            putAt(s, S.ALIEN, slot, k, h);
            c.CREATE_OBJECT_NO_OFFSET(shell, x, y, z, o);
            c.SET_OBJECT_COLLISION(o, 0);
            putAt(s, S.SHELL, slot, k, o);
            c.ADD_BLIP_FOR_CHAR(h, o);
            c.CHANGE_BLIP_COLOUR(o, 0);
            putAt(s, S.BLIP, slot, k, o);
          });
          burst(s, x, y, z);
          s.if(s.eq(state, ATTACK), () => s.sub(left, 1));
          c.MARK_MODEL_AS_NO_LONGER_NEEDED(BODY);
          c.MARK_MODEL_AS_NO_LONGER_NEEDED(weaponModel);
          c.MARK_MODEL_AS_NO_LONGER_NEEDED(shell);
        });
      });
    });
  });
  return s;
}

// =================================================== travel, homes and beds
function voyage(cfg: Config) {
  const s = new Script("RWVOYA");
  const { c, q } = s;
  const id = (n: string) => modelId(cfg.baseId, n);
  const ints = ["ped", "world", "menu", "kTravel", "kUse", "goal", "rest", "back", "hour", "minute", "i", "k", "h"].map((n) => s.int(n));
  const [ped, world, menu, kTravel, kUse, goal, rest, back, hour, minute, i, k, h] = ints;
  const [hx, hy, hz, px, py, pz] = ["hx", "hy", "hz", "px", "py", "pz"].map((n) => s.float(n));
  const [SKY, TOWER, HOUSE] = [9, 10, 11]; // slots after the nine tiles
  for (const v of ints) s.set(v, 0);
  put(s, S.WORLD, 0);
  put(s, S.LOCK, 0);
  put(s, S.BEACON, 0);
  put(s, S.FREED + HOME.id, 1); // nobody fights at Highhold
  c.ADD_TEXT_LABEL("RWT0", "0  San Andreas");
  for (const w of [...WORLDS, HOME]) c.ADD_TEXT_LABEL(`RWT${w.id}`, `${w.id}  ${w.name}`);
  c.ADD_TEXT_LABEL("RWBED", `${keyName(cfg.keys.use)}  Rest and save`);
  STONES.forEach((x) => c.ADD_TEXT_LABEL(`RWP${x.n}`, `${keyName(cfg.keys.use)}  Wear ${x.name}`));

  type Spot = readonly [number, number, number];
  const landing = (w: (typeof WORLDS)[number]): Spot => [w.at[0] + LANDING[0], w.at[1] + LANDING[1], w.at[2] + height(w, ...LANDING) + 0.5];
  const homeAt = (p: readonly [number, number], z: number): Spot => [HOME.at[0] + p[0], HOME.at[1] + p[1], HOME.at[2] + z];
  const arrivals = [...WORLDS.map((w) => ({ id: w.id as number, spot: landing(w) })), { id: HOME.id as number, spot: homeAt(HOME_LANDING, 0.3) }];
  const beds = [
    ...WORLDS.map((w) => ({ id: w.id as number, spot: [w.at[0] + POST_BED[0], w.at[1] + POST_BED[1], w.at[2] + postAt(w)[2] + 0.3] as Spot })),
    { id: HOME.id as number, spot: homeAt(HOME_BED, 0.3) },
  ];

  const unload = () =>
    s.range(i, 0, PLACE_SIZE, () => {
      getAt(s, S.PLACE, i, k, h);
      s.if(s.ne(h, 0), () => {
        s.if(q.DOES_OBJECT_EXIST(h), () => c.DELETE_OBJECT(h));
        c.SET_CLEO_SHARED_VAR(k, 0);
      });
    });
  const closeMenu = () => {
    s.set(menu, 0);
    put(s, S.LOCK, 0);
  };
  const place = (model: number, x: number, y: number, z: number, slot: number) => {
    c.CREATE_OBJECT_NO_OFFSET(model, x, y, z, h);
    c.FREEZE_OBJECT_POSITION(h, 1);
    put(s, S.PLACE + slot, h);
  };
  /** Requests models and only runs `ok` when every one of them arrived; otherwise goal becomes -1. */
  const withModels = (models: number[], ok: () => void) => {
    models.forEach((m) => c.REQUEST_MODEL(m));
    c.LOAD_ALL_MODELS_NOW();
    models.map((m): Cond => q.HAS_MODEL_LOADED(m)).forEach((x) => s.if(s.not(x), () => s.set(goal, -1)));
    s.if(s.gt(goal, 0), ok);
    models.forEach((m) => c.MARK_MODEL_AS_NO_LONGER_NEEDED(m));
  };

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      s.if(s.ne(menu, 0), () => closeMenu());
      // Died out there: the game respawns you on Earth, so pack the world away.
      s.while(s.not(q.IS_PLAYER_PLAYING(0)), () => c.WAIT(100));
      s.if(s.ne(world, 0), () => {
        unload();
        s.set(world, 0);
        put(s, S.WORLD, 0);
        put(s, S.BEACON, 0);
        c.RELEASE_WEATHER();
      });
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    s.set(goal, -1);

    s.if(s.gt(world, 0), () => {
      c.GET_CHAR_COORDINATES(ped, px, py, pz);
      // the sky rides just in front of the camera
      s.tmp("ffffff", (cx, cy, cz, dx, dy, dz) => {
        look(s, cx, cy, cz, dx, dy, dz);
        addMul(s, cx, dx, 4);
        addMul(s, cy, dy, 4);
        get(s, S.PLACE + SKY, h);
        s.if(s.ne(h, 0), () => s.if(q.DOES_OBJECT_EXIST(h), () => c.SET_OBJECT_COORDINATES(h, cx, cy, cz)));
      });
      // over the edge, or too far out: back to the landing site
      for (const w of [...WORLDS, HOME])
        s.if(s.eq(world, w.id), () =>
          s.tmp("f", (d) => {
            c.GET_DISTANCE_BETWEEN_COORDS_3D(px, py, pz, w.at[0], w.at[1], w.at[2], d);
            s.any([s.lt(pz, w.at[2] - (w.id === HOME.id ? 25 : 62)), s.gt(d, w.id === HOME.id ? 140 : 235)], () => c.SET_CHAR_COORDINATES(ped, ...arrivals.find((a) => a.id === w.id)!.spot));
          }),
        );
      // a broken beacon collapses
      get(s, S.PLACE + TOWER, h);
      s.if(s.ne(h, 0), () => {
        get(s, S.BEACON, k);
        s.if(s.le(k, 0), () => {
          for (const w of WORLDS)
            s.if(s.eq(world, w.id), () => {
              const b = beaconAt(w);
              c.ADD_EXPLOSION(b[0], b[1], b[2] + 2, 2);
              c.ADD_EXPLOSION(b[0] + 1, b[1], b[2] + 8, 2);
            });
          c.SHAKE_CAM(120);
          s.if(q.DOES_OBJECT_EXIST(h), () => c.DELETE_OBJECT(h));
          put(s, S.PLACE + TOWER, 0);
        });
      });

      // ---- beds and stands. h: 0 nothing, 1-10 a stone, 99 a bed
      s.set(h, 0);
      s.tmp("f", (d) => {
        for (const b of beds)
          s.if(s.eq(world, b.id), () => {
            c.GET_DISTANCE_BETWEEN_COORDS_3D(px, py, pz, ...b.spot, d);
            s.if(s.lt(d, 2.4), () => s.set(h, 99));
          });
        s.if(s.eq(world, HOME.id), () =>
          STANDS.forEach((p, n) => {
            c.GET_DISTANCE_BETWEEN_COORDS_3D(px, py, pz, ...homeAt(p, 1), d);
            s.if(s.lt(d, 2.1), () => s.set(h, n + 1));
          }),
        );
      });
      s.if([s.gt(h, 0), s.eq(menu, 0)], () => {
        c.USE_TEXT_COMMANDS(true);
        s.if(s.eq(h, 99), () => label(s, 320, 300, "RWBED", undefined, 0.36));
        s.if(s.eq(world, HOME.id), () => STONES.forEach((x) => s.if(s.eq(h, x.n), () => label(s, 320, 300, `RWP${x.n}`, undefined, 0.36, x.color))));
        c.USE_TEXT_COMMANDS(false);
        s.onPress(cfg.keys.use, kUse, () =>
          s.if(
            s.eq(h, 99),
            () => {
              // Saving out here would load you into empty air, so you sleep here,
              // save standing in San Andreas, and wake up back in this bed.
              s.set(back, world);
              s.set(rest, 1);
              s.set(goal, 0);
            },
            () => put(s, S.STONE, h),
          ),
        );
      });
    });

    s.onPress(cfg.keys.travel, kTravel, () =>
      s.if(
        s.ne(menu, 0),
        () => closeMenu(),
        () =>
          s.tmp("iii", (on, lock, area) => {
            get(s, S.RING, on);
            get(s, S.LOCK, lock);
            s.if([s.eq(on, 1), s.eq(lock, 0)], () => {
              c.GET_AREA_VISIBLE(area);
              s.any(
                [q.IS_CHAR_IN_ANY_CAR(ped), s.not(s.globalIs(409, 0)), s.ne(area, 0)],
                () => c.PRINT_FORMATTED_NOW("~w~Travel on foot, outdoors, between missions.", 2500),
                () => {
                  s.set(menu, 1);
                  put(s, S.LOCK, 1);
                },
              );
            });
          }),
      ),
    );

    // ---- menu
    s.if(s.ne(menu, 0), () => {
      c.USE_TEXT_COMMANDS(true);
      c.DRAW_RECT(320, 226, 180, 128, 10, 14, 22, 190);
      [1, 2, 3, 4, 0].forEach((n, row) => label(s, 320, 168 + row * 23, `RWT${n}`, undefined, 0.36));
      c.USE_TEXT_COMMANDS(false);
      for (let n = 0; n < 5; n++) s.any([q.IS_KEY_PRESSED(48 + n), q.IS_KEY_PRESSED(96 + n)], () => s.set(goal, n));
      s.if(s.ge(goal, 0), () => {
        s.set(menu, 0);
        // These digits are also forge keys, so stay locked until they are let go.
        for (let n = 0; n < 5; n++) s.while(q.IS_KEY_PRESSED(48 + n), () => c.WAIT(0));
        s.if(s.eq(goal, world), () => {
          put(s, S.LOCK, 0);
          s.set(goal, -1);
        });
      });
    });
    s.if(s.lt(goal, 0), () => next());

    // ---- go
    put(s, S.LOCK, 1);
    c.SET_PLAYER_CONTROL(0, 0);
    c.DO_FADE(500, 0);
    c.WAIT(700);
    s.if(s.not(q.IS_PLAYER_PLAYING(0)), () => {
      s.set(rest, 0);
      put(s, S.LOCK, 0);
      c.SET_PLAYER_CONTROL(0, 1);
      c.DO_FADE(500, 1);
      next();
    });
    s.while(s.ge(goal, 0), () => {
      c.FREEZE_CHAR_POSITION(ped, 1);
      s.if(s.eq(world, 0), () => {
        s.if(s.eq(rest, 0), () => {
          c.GET_CHAR_COORDINATES(ped, hx, hy, hz);
          s.sub(hz, 1);
        });
        c.GET_TIME_OF_DAY(hour, minute);
      });
      unload();
      put(s, S.BEACON, 0);
      for (const w of WORLDS)
        s.if(s.eq(goal, w.id), () =>
          withModels([...Array.from({ length: 9 }, (_, n) => id(`rw_w${w.id}t${n}`)), id(`rw_sky${w.id}`), id(`rw_bc${w.id}`), id(`rw_post${w.id}`)], () => {
            for (let n = 0; n < 9; n++) {
              const o = tileOffset(n);
              place(id(`rw_w${w.id}t${n}`), w.at[0] + o[0], w.at[1] + o[1], w.at[2], n);
            }
            place(id(`rw_sky${w.id}`), ...landing(w), SKY);
            c.SET_OBJECT_COLLISION(h, 0);
            const p = postAt(w);
            place(id(`rw_post${w.id}`), w.at[0] + p[0], w.at[1] + p[1], w.at[2] + p[2], HOUSE);
            get(s, S.FREED + w.id, k);
            s.if(s.eq(k, 0), () => {
              place(id(`rw_bc${w.id}`), ...beaconAt(w), TOWER);
              put(s, S.BEACON, 1000);
            });
            c.FORCE_WEATHER_NOW(0);
            c.SET_TIME_OF_DAY(w.hour, 0);
          }),
        );
      s.if(s.eq(goal, HOME.id), () =>
        withModels([id("rw_home"), id("rw_sky4")], () => {
          place(id("rw_home"), ...HOME.at, HOUSE);
          place(id("rw_sky4"), ...homeAt(HOME_LANDING, 2), SKY);
          c.SET_OBJECT_COLLISION(h, 0);
          c.FORCE_WEATHER_NOW(0);
          c.SET_TIME_OF_DAY(HOME.hour, 0);
        }),
      );
      s.if(s.lt(goal, 0), () => {
        c.PRINT_FORMATTED_NOW("~r~That place didn't load. Check the install steps.", 5000);
        s.set(goal, 0);
        s.set(rest, 0);
      });
      for (const a of arrivals)
        s.if(s.eq(goal, a.id), () => {
          s.if(s.eq(rest, 2), () => c.SET_CHAR_COORDINATES(ped, ...beds.find((b) => b.id === a.id)!.spot), () => c.SET_CHAR_COORDINATES(ped, ...a.spot));
          c.SET_CHAR_HEADING(ped, 0);
        });
      s.if([s.eq(goal, 0), s.gt(world, 0)], () => {
        c.RELEASE_WEATHER();
        c.SET_TIME_OF_DAY(hour, minute);
        c.REQUEST_COLLISION(hx, hy);
        c.LOAD_SCENE(hx, hy, hz);
        c.SET_CHAR_COORDINATES(ped, hx, hy, hz);
      });
      s.set(world, goal);
      put(s, S.WORLD, world);
      c.WAIT(400);
      s.if(s.not(q.IS_PLAYER_PLAYING(0)), () => s.set(rest, 0), () => c.FREEZE_CHAR_POSITION(ped, 0));
      s.set(goal, -1);

      // ---- eight hours' sleep, and a save with nothing of ours left in it
      s.if(s.eq(rest, 1), () => {
        put(s, S.STRIP, 1);
        put(s, S.WIPE, 1);
        s.set(i, 0);
        s.while(s.lt(i, 90), (stop) => {
          c.WAIT(0);
          s.add(i, 1);
          get(s, S.WORN, k);
          s.if([s.eq(k, 0), s.gt(i, 4)], () => stop());
        });
        s.add(hour, 8);
        s.if(s.ge(hour, 24), () => s.sub(hour, 24));
        c.SET_TIME_OF_DAY(hour, minute);
        s.tmp("f", (f) => {
          c.GET_CHAR_MAX_HEALTH(ped, f);
          s.toInt(k, f);
          c.SET_CHAR_HEALTH(ped, k);
        });
        put(s, S.ENERGY, F(100));
        c.ACTIVATE_SAVE_MENU();
        c.WAIT(0);
        s.while(s.not(q.HAS_SAVE_GAME_FINISHED()), () => c.WAIT(0));
        put(s, S.STRIP, 0);
        s.set(rest, 2);
        s.set(goal, back);
      }, () => s.set(rest, 0));
    });
    c.SET_PLAYER_CONTROL(0, 1);
    put(s, S.LOCK, 0);
    c.DO_FADE(800, 1);
  });
  return s;
}

export function buildScripts(cfg: Config): { file: string; script: Script }[] {
  return [
    { file: "ringwright_core.cs", script: core(cfg) },
    { file: "ringwright_forge.cs", script: forge(cfg) },
    { file: "ringwright_wards.cs", script: wards(cfg) },
    { file: "ringwright_bearers.cs", script: bearers(cfg) },
    { file: "ringwright_invasion.cs", script: tide(cfg) },
    { file: "ringwright_travel.cs", script: voyage(cfg) },
    { file: "ringwright_suit.cs", script: suit(cfg) },
    { file: "ringwright_stones.cs", script: stones(cfg) },
  ];
}
