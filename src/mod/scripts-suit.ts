/** The suit and the ten Weatherstones. Both need CLEO+, which the Essentials Pack includes. */
import type { Config } from "./config";
import { modelId } from "./ids";
import { addMul, BODY, burst, FRIENDS, get, getAt, INI, label, loadModel, look, put, putAt, S, streak, whenNotPlaying } from "./script-lib";
import { F, Script, type Var } from "./scm";
import { SOCKET, STONES, WORN } from "./suit";

/** Clothing slots the undersuit replaces: torso, legs, shoes, glasses, hat. */
const SLOTS = [0, 2, 3, 15, 16];

export function suit(cfg: Config) {
  const s = new Script("RWSUIT");
  const { c, q } = s;
  const ints = ["ped", "owner", "want", "kSuit", "worn", "stone", "shown", "ready"].map((n) => s.int(n));
  const [ped, owner, want, kSuit, worn, stone, shown, ready] = ints;
  for (const v of ints) s.set(v, 0);
  s.set(want, 1);
  put(s, S.WORN, 0);
  put(s, S.STRIP, 0);
  const slots = cfg.mask ? SLOTS : SLOTS.slice(0, 3);
  const forgetPieces = () => {
    WORN.forEach((_, n) => put(s, S.PIECE + n, 0));
    STONES.forEach((_, n) => put(s, S.GEM + n, 0));
    s.set(shown, 0);
  };
  forgetPieces();

  // Clothing names are stored as signed hashes, but Windows .ini files only read
  // back positive numbers, so the sign is kept separately.
  const save = (key: string, v: Var) =>
    s.tmp("ii", (n, neg) => {
      s.set(n, v);
      s.set(neg, 0);
      s.if(s.lt(n, 0), () => {
        s.mul(n, -1);
        s.set(neg, 1);
      });
      c.WRITE_INT_TO_INI_FILE(n, INI, "SUIT", key);
      c.WRITE_INT_TO_INI_FILE(neg, INI, "SUIT", `${key}N`);
    });
  const load = (key: string, v: Var) =>
    s.tmp("i", (neg) => {
      s.if(q.READ_INT_FROM_INI_FILE(INI, "SUIT", key, v), () => {}, () => s.set(v, 0));
      s.if(q.READ_INT_FROM_INI_FILE(INI, "SUIT", `${key}N`, neg), () => s.if(s.eq(neg, 1), () => s.mul(v, -1)));
    });

  /** Puts CJ's own clothes back from the shared slots. */
  const restore = () => {
    s.tmp("ii", (t, m) =>
      slots.forEach((part, n) => {
        get(s, S.CLOTH + n * 2, t);
        get(s, S.CLOTH + n * 2 + 1, m);
        c.GIVE_PLAYER_CLOTHES(0, t, m, part);
      }),
    );
    c.BUILD_PLAYER_MODEL(0);
    c.WRITE_INT_TO_INI_FILE(0, INI, "SUIT", "ON");
  };
  const showPieces = (on: 0 | 1) =>
    s.tmp("i", (h) =>
      WORN.forEach((_, n) => {
        get(s, S.PIECE + n, h);
        s.if(s.ne(h, 0), () => c.SET_RENDER_OBJECT_VISIBLE(h, on));
      }),
    );
  const showStone = (on: 0 | 1) =>
    s.if(s.gt(shown, 0), () =>
      s.tmp("ii", (h, k) => {
        s.set(k, shown);
        s.add(k, S.GEM - 1);
        c.GET_CLEO_SHARED_VAR(k, h);
        s.if(s.ne(h, 0), () => c.SET_RENDER_OBJECT_VISIBLE(h, on));
      }),
    );

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      c.WAIT(250);
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    // Attached models die with their owner. If CJ was rebuilt, start over.
    s.if(s.ne(ped, owner), () => {
      forgetPieces();
      s.set(owner, ped);
      s.set(worn, 0);
      put(s, S.WORN, 0);
    });

    // ---- once per load: a save made in the suit still gets its own clothes back
    s.if(s.eq(ready, 0), () => {
      s.set(ready, 1);
      s.tmp("ii", (on, v) => {
        s.if(q.READ_INT_FROM_INI_FILE(INI, "SUIT", "ON", on), () =>
          s.if(s.eq(on, 1), () => {
            slots.forEach((part, n) => {
              load(`T${part}`, v);
              put(s, S.CLOTH + n * 2, v);
              load(`M${part}`, v);
              put(s, S.CLOTH + n * 2 + 1, v);
            });
            restore();
          }),
        );
      });
    });

    s.tmp("iii", (on, strip, area) => {
      get(s, S.LOCK, on);
      s.if(s.eq(on, 0), () =>
        s.onPress(cfg.keys.suit, kSuit, () => {
          s.mul(want, -1);
          s.add(want, 1);
        }),
      );
      // worn while the ring is lit, outdoors, unless hidden or about to save
      get(s, S.RING, on);
      get(s, S.STRIP, strip);
      c.GET_AREA_VISIBLE(area);
      s.if([s.eq(want, 1), s.eq(strip, 0), s.eq(area, 0)], () => {}, () => s.set(on, 0));

      s.if([s.eq(on, 1), s.eq(worn, 0)], () => {
        s.set(worn, 1);
        s.tmp("ii", (t, m) => {
          // slot 17 is a full outfit from a job or a mission: leave it alone
          c.GET_CLOTHES_ITEM(0, 17, t, m);
          s.if(s.eq(t, 0), () => {
            s.set(worn, 2);
            slots.forEach((part, n) => {
              c.GET_CLOTHES_ITEM(0, part, t, m);
              put(s, S.CLOTH + n * 2, t);
              put(s, S.CLOTH + n * 2 + 1, m);
              save(`T${part}`, t);
              save(`M${part}`, m);
            });
            c.WRITE_INT_TO_INI_FILE(1, INI, "SUIT", "ON");
            c.GIVE_PLAYER_CLOTHES_OUTSIDE_SHOP(0, "vestblack", "vest", 0);
            c.GIVE_PLAYER_CLOTHES_OUTSIDE_SHOP(0, "suit1trblk", "suit1tr", 2);
            c.GIVE_PLAYER_CLOTHES_OUTSIDE_SHOP(0, "sneakerbincblk", "sneaker", 3);
            if (cfg.mask) {
              c.GIVE_PLAYER_CLOTHES(0, 0, 0, 15);
              c.GIVE_PLAYER_CLOTHES(0, 0, 0, 16);
            }
            c.BUILD_PLAYER_MODEL(0);
          });
        });
        put(s, S.WORN, 1);
        // armour is made once and then only hidden or shown
        s.tmp("i", (h) => {
          get(s, S.PIECE, h);
          s.if(s.eq(h, 0), () => {
            const ids = [...new Set(WORN.map((w) => w.piece))].map((p) => modelId(cfg.baseId, p));
            ids.forEach((id) => c.REQUEST_MODEL(id));
            c.LOAD_ALL_MODELS_NOW();
            WORN.forEach((w, n) => {
              const id = modelId(cfg.baseId, w.piece);
              s.if(q.HAS_MODEL_LOADED(id), () => {
                c.CREATE_RENDER_OBJECT_TO_CHAR_BONE(ped, id, w.bone, w.at[0], w.at[1], w.at[2], 0, 0, 0, h);
                put(s, S.PIECE + n, h);
              });
            });
            ids.forEach((id) => c.MARK_MODEL_AS_NO_LONGER_NEEDED(id));
          });
        });
        showPieces(1);
        showStone(1);
      });

      s.if([s.eq(on, 0), s.gt(worn, 0)], () => {
        showPieces(0);
        showStone(0);
        s.if(s.eq(worn, 2), () => restore());
        s.set(worn, 0);
        put(s, S.WORN, 0);
      });
    });

    // ---- the stone in the chest socket
    get(s, S.STONE, stone);
    s.if(s.ne(stone, shown), () => {
      showStone(0);
      s.set(shown, stone);
      s.if(s.gt(shown, 0), () =>
        s.tmp("iii", (id, k, h) => {
          s.set(k, shown);
          s.add(k, S.GEM - 1);
          c.GET_CLEO_SHARED_VAR(k, h);
          s.if(s.eq(h, 0), () => {
            s.set(id, shown);
            s.add(id, modelId(cfg.baseId, "rw_g1") - 1);
            loadModel(s, id, () => {
              c.CREATE_RENDER_OBJECT_TO_CHAR_BONE(ped, id, 3, SOCKET[0], SOCKET[1] * cfg.fit, SOCKET[2], 0, 0, 0, h);
              c.SET_CLEO_SHARED_VAR(k, h);
              c.MARK_MODEL_AS_NO_LONGER_NEEDED(id);
            });
          });
        }),
      );
      s.if(s.eq(worn, 0), () => showStone(0), () => showStone(1));
    });
  });
  return s;
}

export function stones(cfg: Config) {
  const s = new Script("RWSTONE");
  const { c, q } = s;
  const ints = ["ped", "on", "stone", "kStone", "kPower", "act", "until", "now", "snapAt", "snap", "place", "i", "k", "h"].map((n) => s.int(n));
  const [ped, on, stone, kStone, kPower, act, until, now, snapAt, snap, place, i, k, h] = ints;
  const [px, py, pz] = ["px", "py", "pz"].map((n) => s.float(n));
  const [iceId, echoId] = [modelId(cfg.baseId, "rw_ice"), modelId(cfg.baseId, "rw_echo")];
  const SNAPS = 9; // one a second

  for (const v of ints) s.set(v, 0);
  for (const slot of [S.STONE, S.HIDDEN, S.STUN, S.LURE, S.LURE + 1, S.LURE + 2]) put(s, slot, 0);
  for (let n = 0; n < 10; n++) put(s, S.READY + n, 0);
  for (let n = 0; n < 8; n++) put(s, S.ICE + n, 0);
  for (let n = 0; n < 3; n++) put(s, S.ECHO + n, 0);
  s.set(place, -1);
  STONES.forEach((x) => {
    c.ADD_TEXT_LABEL(`RWG${x.n}`, x.name);
    c.ADD_TEXT_LABEL(`RWH${x.n}`, `${x.name}  ~1~`);
  });

  /** Runs `body` for every living alien; h is its handle and i its slot. */
  const eachAlien = (body: () => void) =>
    s.range(i, 0, 8, () => {
      getAt(s, S.ALIEN, i, k, h);
      s.if(s.ne(h, 0), () => s.if(q.DOES_CHAR_EXIST(h), () => s.if(s.not(q.IS_CHAR_DEAD(h)), body)));
    });
  const within = (x: Var, y: Var, z: Var, metres: number, body: (d: Var) => void) => {
    c.GET_CHAR_COORDINATES(h, x, y, z);
    s.tmp("f", (d) => {
      c.GET_DISTANCE_BETWEEN_COORDS_3D(px, py, pz, x, y, z, d);
      s.if(s.lt(d, metres), () => body(d));
    });
  };
  const deleteObjects = (base: number, n: number) =>
    s.range(i, 0, n, () => {
      getAt(s, base, i, k, h);
      s.if(s.ne(h, 0), () => {
        s.if(q.DOES_OBJECT_EXIST(h), () => c.DELETE_OBJECT(h));
        c.SET_CLEO_SHARED_VAR(k, 0);
      });
    });

  /** Undoes whatever the current power changed. */
  const finish = () => {
    s.if(s.eq(act, 2), () => {
      put(s, S.HIDDEN, 0);
      s.if(q.DOES_CHAR_EXIST(ped), () => c.SET_CHAR_VISIBLE(ped, 1));
      c.SET_EVERYONE_IGNORE_PLAYER(0, 0);
      c.SET_POLICE_IGNORE_PLAYER(0, 0);
    });
    s.if(s.eq(act, 3), () => {
      put(s, S.STUN, 0);
      eachAlien(() => c.FREEZE_CHAR_POSITION(h, 0));
      deleteObjects(S.ICE, 8);
    });
    s.if(s.eq(act, 7), () => c.SET_TIME_SCALE(1));
    s.if(s.eq(act, 8), () => {
      s.range(i, 0, 3, () => {
        getAt(s, S.LURE, i, k, h);
        s.if(s.ne(h, 0), () => {
          s.if(q.DOES_CHAR_EXIST(h), () => c.DELETE_CHAR(h));
          c.SET_CLEO_SHARED_VAR(k, 0);
        });
      });
      deleteObjects(S.ECHO, 3);
    });
    s.set(act, 0);
  };
  const snapSlot = (row: Var, field: number) => {
    s.set(k, row);
    s.mul(k, 4);
    s.add(k, S.PAST + field);
  };
  const remember = () => {
    [px, py, pz].forEach((v, n) => {
      snapSlot(snap, n);
      c.SET_CLEO_SHARED_VAR(k, v);
    });
    c.GET_CHAR_HEALTH(ped, h);
    snapSlot(snap, 3);
    c.SET_CLEO_SHARED_VAR(k, h);
  };

  s.forever((next) => {
    c.WAIT(0);
    whenNotPlaying(s, () => {
      s.if(s.ne(act, 0), () => finish());
      c.WAIT(250);
      next();
    });
    c.GET_PLAYER_CHAR(0, ped);
    c.GET_CHAR_COORDINATES(ped, px, py, pz);
    c.GET_GAME_TIMER(now);
    get(s, S.RING, on);
    get(s, S.STONE, stone);

    // ---- Moonwake's memory: nine positions, one second apart, cleared by travel
    get(s, S.WORLD, k);
    s.if(s.ne(k, place), () => {
      s.set(place, k);
      s.if(s.ne(act, 0), () => finish());
      s.range(snap, 0, SNAPS, () => remember());
      s.set(snap, 0);
    });
    s.if(s.ge(now, snapAt), () => {
      s.set(snapAt, now);
      s.add(snapAt, 1000);
      s.add(snap, 1);
      s.if(s.ge(snap, SNAPS), () => s.set(snap, 0));
      remember();
    });

    // ---- a power in progress
    s.if(s.gt(act, 0), () => {
      s.if(s.eq(act, 1), () => {
        for (let n = 0; n < 8; n++) {
          get(s, S.ALIEN + n, h);
          s.if(s.ne(h, 0), () =>
            s.if(q.DOES_CHAR_EXIST(h), () =>
              s.tmp("ffffff", (x, y, z, tx, ty, tz) => {
                c.GET_CHAR_COORDINATES(h, x, y, z);
                s.set(tx, x);
                s.add(tx, 1.5);
                s.set(ty, y);
                s.set(tz, z);
                s.add(tz, 16);
                streak(s, [tx, ty, tz], [x, y, z], 5, 0.7, [255, 240, 160]);
              }),
            ),
          );
        }
      });
      s.if(s.eq(act, 4), () =>
        s.tmp("fff", (dx, dy, dz) => {
          s.tmp("fff", (cx, cy, cz) => look(s, cx, cy, cz, dx, dy, dz));
          for (const v of [dx, dy, dz]) s.mul(v, 42);
          s.add(dz, 9);
          c.SET_CHAR_VELOCITY(ped, dx, dy, dz);
        }),
      );
      s.if(s.eq(act, 5), () =>
        s.tmp("iffff", (left, x, y, z, up) => {
          s.set(left, until);
          s.sub(left, now);
          s.toFloat(up, left);
          s.mul(up, 0.022);
          s.add(up, pz);
          for (let n = 0; n < 6; n++) {
            s.set(x, px);
            s.add(x, Math.cos((n * Math.PI) / 3) * 9);
            s.set(y, py);
            s.add(y, Math.sin((n * Math.PI) / 3) * 9);
            s.set(z, up);
            c.DRAW_CORONA(x, y, z, 1.6, 0, 0, 170, 196, 255);
            s.if(s.ge(now, until), () => c.ADD_EXPLOSION(x, y, pz, 0));
          }
        }),
      );
      s.if(s.eq(act, 8), () =>
        s.range(i, 0, 3, () => {
          getAt(s, S.LURE, i, k, h);
          s.if(s.ne(h, 0), () =>
            s.if(q.DOES_CHAR_EXIST(h), () =>
              s.tmp("ffffi", (x, y, z, a, o) => {
                c.GET_CHAR_COORDINATES(h, x, y, z);
                c.GET_CHAR_HEADING(h, a);
                getAt(s, S.ECHO, i, k, o);
                s.if(s.ne(o, 0), () =>
                  s.if(q.DOES_OBJECT_EXIST(o), () => {
                    c.SET_OBJECT_COORDINATES(o, x, y, z);
                    c.SET_OBJECT_HEADING(o, a);
                  }),
                );
              }),
            ),
          );
        }),
      );
      s.if(s.ge(now, until), () => {
        s.if(s.eq(act, 5), () => c.SHAKE_CAM(150));
        finish();
      });
    });

    s.if(s.eq(on, 0), () => next());

    // ---- name and rest time, above the construct name
    s.if(s.gt(stone, 0), () => {
      s.set(k, stone);
      s.add(k, S.READY - 1);
      c.GET_CLEO_SHARED_VAR(k, h);
      s.sub(h, now);
      s.div(h, 1000);
      c.USE_TEXT_COMMANDS(true);
      STONES.forEach((x) =>
        s.if(s.eq(stone, x.n), () => s.if(s.gt(h, 0), () => label(s, 320, 391, `RWH${x.n}`, h, 0.27, [190, 196, 204]), () => label(s, 320, 391, `RWG${x.n}`, undefined, 0.27, x.color))),
      );
      c.USE_TEXT_COMMANDS(false);
    });

    get(s, S.LOCK, k);
    s.if(s.ne(k, 0), () => next());
    s.onPress(cfg.keys.stone, kStone, () => {
      s.add(stone, 1);
      s.if(s.gt(stone, STONES.length), () => s.set(stone, 0));
      put(s, S.STONE, stone);
      STONES.forEach((x) => s.if(s.eq(stone, x.n), () => c.PRINT_FORMATTED_NOW(`~w~${x.name}. ${x.power}`, 4500)));
      s.if(s.eq(stone, 0), () => c.PRINT_FORMATTED_NOW("~w~No stone worn.", 1500));
    });

    s.onPress(cfg.keys.power, kPower, () => {
      s.if(s.eq(stone, 0), () => {
        c.PRINT_FORMATTED_NOW("~w~Choose a Weatherstone first.", 2000);
        next();
      });
      s.set(k, stone);
      s.add(k, S.READY - 1);
      c.GET_CLEO_SHARED_VAR(k, h);
      s.if(s.gt(h, now), () => next());
      s.tmp("fif", (en, rest, cost) => {
        s.set(cost, 0);
        s.set(rest, 0);
        STONES.forEach((x) =>
          s.if(s.eq(stone, x.n), () => {
            s.set(cost, x.cost);
            s.set(rest, x.cooldown * 1000);
          }),
        );
        get(s, S.ENERGY, en);
        s.if(s.lt(en, cost), () => {
          c.PRINT_FORMATTED_NOW("~w~Not enough charge.", 1500);
          next();
        });
        s.sub(en, cost);
        put(s, S.ENERGY, en);
        s.add(rest, now);
        c.SET_CLEO_SHARED_VAR(k, rest);
      });
      s.if(s.ne(act, 0), () => finish());
      s.set(act, stone);
      s.set(until, now);

      // 1 Stormglass
      s.if(s.eq(stone, 1), () => {
        s.add(until, 350);
        s.tmp("ifff", (hits, x, y, z) => {
          s.set(hits, 0);
          eachAlien(() =>
            within(x, y, z, 45, () => {
              s.add(hits, 1);
              c.DAMAGE_CHAR(h, 160, 1);
              burst(s, x, y, z);
            }),
          );
          s.if(s.eq(hits, 0), () =>
            s.tmp("fff", (dx, dy, dz) => {
              look(s, x, y, z, dx, dy, dz);
              addMul(s, x, dx, 24);
              addMul(s, y, dy, 24);
              addMul(s, z, dz, 24);
              c.ADD_EXPLOSION(x, y, z, 2);
            }),
          );
        });
        c.SHAKE_CAM(80);
      });
      // 2 Mistveil
      s.if(s.eq(stone, 2), () => {
        s.add(until, 12000);
        put(s, S.HIDDEN, 1);
        c.SET_CHAR_VISIBLE(ped, 0);
        c.SET_EVERYONE_IGNORE_PLAYER(0, 1);
        c.SET_POLICE_IGNORE_PLAYER(0, 1);
        eachAlien(() => c.TASK_WANDER_STANDARD(h));
      });
      // 3 Hoarfrost
      s.if(s.eq(stone, 3), () => {
        s.add(until, 9000);
        put(s, S.STUN, 1);
        loadModel(s, iceId, () => {
          s.tmp("fffi", (x, y, z, o) =>
            eachAlien(() =>
              within(x, y, z, 40, () => {
                c.CLEAR_CHAR_TASKS_IMMEDIATELY(h);
                c.FREEZE_CHAR_POSITION(h, 1);
                c.TASK_STAND_STILL(h, 9000);
                c.CREATE_OBJECT_NO_OFFSET(iceId, x, y, z, o);
                c.SET_OBJECT_COLLISION(o, 0);
                putAt(s, S.ICE, i, k, o);
              }),
            ),
          );
          c.MARK_MODEL_AS_NO_LONGER_NEEDED(iceId);
        });
      });
      // 4 Galeknot
      s.if(s.eq(stone, 4), () => {
        s.add(until, 600);
        s.tmp("fff", (x, y, z) =>
          eachAlien(() =>
            within(x, y, z, 14, (d) => {
              s.add(d, 0.1);
              s.sub(x, px);
              s.sub(y, py);
              for (const v of [x, y]) {
                s.div(v, d);
                s.mul(v, 20);
              }
              c.SET_CHAR_VELOCITY(h, x, y, 8);
              c.DAMAGE_CHAR(h, 60, 1);
            }),
          ),
        );
      });
      // 5 Hailfall: the stones fall for a moment, then burst
      s.if(s.eq(stone, 5), () => s.add(until, 800));
      // 6 Morningdew
      s.if(s.eq(stone, 6), () => {
        s.tmp("f", (f) => {
          c.GET_CHAR_MAX_HEALTH(ped, f);
          s.toInt(k, f);
          c.SET_CHAR_HEALTH(ped, k);
          get(s, S.ENERGY, f);
          s.add(f, 50);
          s.if(s.gt(f, 100), () => s.set(f, 100));
          put(s, S.ENERGY, f);
        });
        c.ADD_ARMOUR_TO_CHAR(ped, 100);
        s.range(i, 0, 6, () => {
          getAt(s, S.ALLY, i, k, h);
          s.if(s.ne(h, 0), () => s.if(q.DOES_CHAR_EXIST(h), () => s.if(s.not(q.IS_CHAR_DEAD(h)), () => c.SET_CHAR_HEALTH(h, 600))));
        });
        c.PRINT_FORMATTED_NOW("~w~Good as new.", 1500);
      });
      // 7 Longdusk: the game clock slows too, so 2.8 of its seconds last 8
      s.if(s.eq(stone, 7), () => {
        s.add(until, 2800);
        c.SET_TIME_SCALE(0.35);
      });
      // 8 Mirage
      s.if(s.eq(stone, 8), () => {
        s.add(until, 14000);
        c.REQUEST_MODEL(BODY);
        loadModel(s, echoId, () => {
          s.if(q.HAS_MODEL_LOADED(BODY), () =>
            s.tmp("ffffi", (x, y, z, a, o) => {
              c.GET_CHAR_HEADING(ped, a);
              [[-3.2, 1], [3.2, 1], [0, 4]].forEach(([ox, oy], n) => {
                s.set(x, px);
                s.add(x, ox);
                s.set(y, py);
                s.add(y, oy);
                s.set(z, pz);
                s.sub(z, 1);
                c.CREATE_CHAR(FRIENDS, BODY, x, y, z, h);
                c.SET_CHAR_VISIBLE(h, 0);
                c.SET_CHAR_MAX_HEALTH(h, 900);
                c.SET_CHAR_HEALTH(h, 900);
                c.SET_CHAR_HEADING(h, a);
                c.FREEZE_CHAR_POSITION(h, 1);
                c.CREATE_OBJECT_NO_OFFSET(echoId, x, y, z, o);
                c.SET_OBJECT_COLLISION(o, 0);
                put(s, S.LURE + n, h);
                put(s, S.ECHO + n, o);
              });
            }),
          );
          c.MARK_MODEL_AS_NO_LONGER_NEEDED(echoId);
          c.MARK_MODEL_AS_NO_LONGER_NEEDED(BODY);
        });
      });
      // 9 Moonwake: the slot after the newest is the oldest
      s.if(s.eq(stone, 9), () => {
        s.set(i, snap);
        s.add(i, 1);
        s.if(s.ge(i, SNAPS), () => s.set(i, 0));
        s.tmp("fffi", (x, y, z, then) => {
          [x, y, z].forEach((v, n) => {
            snapSlot(i, n);
            c.GET_CLEO_SHARED_VAR(k, v);
          });
          snapSlot(i, 3);
          c.GET_CLEO_SHARED_VAR(k, then);
          s.sub(z, 1);
          c.SET_CHAR_COORDINATES(ped, x, y, z);
          c.GET_CHAR_HEALTH(ped, h);
          s.if(s.gt(then, h), () => c.SET_CHAR_HEALTH(ped, then));
        });
      });
      // 10 Aurora
      s.if(s.eq(stone, 10), () => {
        c.GENERATE_RANDOM_INT_IN_RANGE(0, 6, i);
        s.if(s.eq(i, 0), () => {
          s.tmp("f", (f) => {
            c.GET_CHAR_MAX_HEALTH(ped, f);
            s.toInt(k, f);
          });
          c.SET_CHAR_HEALTH(ped, k);
          c.ADD_ARMOUR_TO_CHAR(ped, 100);
          c.PRINT_FORMATTED_NOW("~w~The Aurora mends you.", 2500);
        });
        for (const [roll, weapon, model, ammo, text] of [[1, 38, 362, 500, "a minigun"], [2, 35, 359, 12, "a rocket launcher"]] as const)
          s.if(s.eq(i, roll), () =>
            loadModel(s, model, () => {
              c.GIVE_WEAPON_TO_CHAR(ped, weapon, ammo);
              c.MARK_MODEL_AS_NO_LONGER_NEEDED(model);
              c.PRINT_FORMATTED_NOW(`~w~The Aurora leaves you ${text}.`, 2500);
            }),
          );
        s.if(s.eq(i, 3), () =>
          loadModel(s, 541, () =>
            s.tmp("ffffff", (x, y, z, dx, dy, dz) => {
              look(s, x, y, z, dx, dy, dz);
              s.set(x, px);
              s.set(y, py);
              addMul(s, x, dx, 6);
              addMul(s, y, dy, 6);
              c.CREATE_CAR(541, x, y, pz, h);
              c.MARK_CAR_AS_NO_LONGER_NEEDED(h);
              c.MARK_MODEL_AS_NO_LONGER_NEEDED(541);
              c.PRINT_FORMATTED_NOW("~w~The Aurora leaves you a fast car.", 2500);
            }),
          ),
        );
        s.if(s.eq(i, 4), () => {
          c.ADD_SCORE(0, 10000);
          c.PRINT_FORMATTED_NOW("~w~The Aurora leaves you $10000.", 2500);
        });
        s.if(s.eq(i, 5), () => {
          c.CLEAR_WANTED_LEVEL(0);
          put(s, S.ENERGY, F(100));
          c.PRINT_FORMATTED_NOW("~w~The Aurora wipes your record and fills the ring.", 2500);
        });
      });
    });
  });
  return s;
}
