/** Turns a Config into the finished mod: a map of file path to contents. */
import JSZip from "jszip";
import { ACTIONS, keyName, RING_LIGHTS, type Action, type Config } from "./config";
import { MAX_BLUEPRINTS, modelId, MODEL_NAMES } from "./ids";
import { writeCol, writeDff, writeTxd } from "./rw";
import { buildScripts, items } from "./scripts";
import { beacon, blueprintModel, carapid, constructs, drift, splinter, textures, type Model } from "./shapes";
import { highhold, HOME, shelter } from "./homes";
import { echo, ice, PLATES, stoneModels, STONES, suitModels } from "./suit";
import { sky, tile, WORLDS } from "./worlds";

export type Files = Map<string, Uint8Array>;
const ROOT = "modloader/Ringwright";
const text = (s: string) => new TextEncoder().encode(s.replace(/\r?\n/g, "\r\n"));

const SOLID = 2097152; // no backface culling
const LIGHT = SOLID + 4; // plus sorted translucency

let worldCache: Record<string, Model> | null = null;
/** World geometry never depends on settings, so it is generated once. */
function worldModels() {
  if (worldCache) return worldCache;
  const out: Record<string, Model> = { rw_al1: drift(), rw_al2: splinter(), rw_al3: carapid(), rw_home: highhold(), rw_sky4: sky(HOME), rw_ice: ice(), ...stoneModels() };
  for (const w of WORLDS) {
    out[`rw_bc${w.id}`] = beacon(w.accent, w.rock);
    out[`rw_sky${w.id}`] = sky(w);
    out[`rw_post${w.id}`] = shelter(w);
    for (let t = 0; t < 9; t++) out[`rw_w${w.id}t${t}`] = tile(w, t);
  }
  return (worldCache = out);
}

export function buildModels(cfg: Config): Record<string, Model> {
  const ring = RING_LIGHTS.find((r) => r.id === cfg.ring) ?? RING_LIGHTS[0];
  const out: Record<string, Model> = { ...constructs(ring), ...suitModels(ring, PLATES.find((p) => p.id === cfg.plate) ?? PLATES[0], cfg.mask, cfg.fit), rw_echo: echo(ring), ...worldModels() };
  cfg.blueprints.slice(0, MAX_BLUEPRINTS).forEach((b, i) => (out[`rw_bp${i}`] = blueprintModel(b, ring)));
  return out;
}

export function buildFiles(cfg: Config): Files {
  const files: Files = new Map();
  const models = buildModels(cfg);
  const ide: string[] = ["# Ringwright models", "objs"];
  const cols: Uint8Array[] = [];

  for (const name of MODEL_NAMES) {
    const m = models[name];
    if (!m) continue; // unused blueprint slots
    const id = modelId(cfg.baseId, name);
    const translucent = m.mesh.materials.some((x) => x.color[3] < 255);
    files.set(`${ROOT}/models/${name}.dff`, writeDff(name, m.mesh));
    cols.push(writeCol(name, id, m.col, m.mesh.bounds()));
    ide.push(`${id}, ${name}, ringwright, 299, ${translucent ? LIGHT : SOLID}`);
  }
  ide.push("end", "");
  files.set(`${ROOT}/models/ringwright.txd`, writeTxd(textures()));

  const col = new Uint8Array(cols.reduce((n, c) => n + c.length, 0));
  cols.reduce((at, c) => (col.set(c, at), at + c.length), 0);
  files.set(`${ROOT}/data/maps/ringwright/ringwright.col`, col);
  files.set(`${ROOT}/data/maps/ringwright/ringwright.ide`, text(ide.join("\n")));
  // Mod Loader merges these two lines into gta.dat, definitions before collision.
  files.set(`${ROOT}/ringwright.txt`, text("IDE DATA\\MAPS\\ringwright\\ringwright.ide\nCOLFILE 0 DATA\\MAPS\\ringwright\\ringwright.col\n"));

  for (const { file, script } of buildScripts(cfg)) files.set(`${ROOT}/cleo/${file}`, script.build());
  // Sits beside the folder: Mod Loader scans text files inside it for data lines.
  files.set("Ringwright README.txt", text(readme(cfg)));
  return files;
}

/** Limits this mod leans on, for III.VC.SA.LimitAdjuster.ini. */
export const LIMITS: [string, string][] = [
  ["AtomicModels", "new model definitions"],
  ["ColModel", "their collision"],
  ["CollisionSize", "collision file size"],
  ["Objects", "forged constructs and world tiles"],
  ["PtrNodeDouble", "large tiles in the map grid"],
  ["EntryInfoNode", "same"],
  ["MatrixList", "positions of moving objects"],
  ["VisibleEntityPtrs", "long views on the worlds"],
  ["AlphaEntityList", "translucent constructs"],
  ["Coronas", "beams of light"],
  ["PointLights", "ring glow"],
  ["Peds", "invaders and bearers"],
  ["PedIntelligence", "same"],
];

function readme(cfg: Config) {
  const last = cfg.baseId + MODEL_NAMES.length - 1;
  const keys = (Object.keys(ACTIONS) as Action[]).map((a) => `  ${keyName(cfg.keys[a]).padEnd(8)} ${ACTIONS[a].label}${ACTIONS[a].note ? ` - ${ACTIONS[a].note}` : ""}`);
  return `RINGWRIGHT for Grand Theft Auto: San Andreas
============================================

YOU NEED
  - San Andreas 1.0 US (Steam and Rockstar versions must be downgraded first)
  - MixMods Essentials Pack (brings the ASI loader, CLEO and Mod Loader)
  - III.VC.SA.LimitAdjuster (not part of the Essentials Pack, install it separately)
    Do not run it alongside fastman92 limit adjuster.

INSTALL
  1. Extract this zip into your San Andreas folder, the one with gta_sa.exe.
     If Windows asks to merge the "modloader" folder, say yes. You should end up with:
       GTA San Andreas\\modloader\\Ringwright\\cleo
       GTA San Andreas\\modloader\\Ringwright\\data
       GTA San Andreas\\modloader\\Ringwright\\models
  2. Open III.VC.SA.LimitAdjuster.ini. Under [SALIMITS], make sure these are on:
${LIMITS.map(([k]) => `       ${k} = unlimited`).join("\n")}
  3. Start the game and load a save (or start a new game).

REMOVE
  Delete modloader\\Ringwright. Progress is kept in cleo\\ringwright.ini.

KEYS
${keys.join("\n")}

CONSTRUCTS
${items(cfg).map((i) => `  ${i.name}`).join("\n")}

THE SUIT
  It appears with the ring and hangs on CJ's skeleton, over plain black clothes.
  Your own clothes come back when it goes: indoors, when you hide it, or before a save.

WEATHERSTONES
${STONES.map((x) => `  ${x.name.padEnd(11)} ${x.power} Rests ${x.cooldown} s.`).join("\n")}

HOMES
  Highhold floats above San Andreas: a bed, a hearth and all ten stones on stands.
  Veyra, Tolm and Skarrow each have a shelter near the landing site.
  Rest in any bed to heal, refill the ring, pass eight hours and save.
  Before saving anywhere else, dissolve your constructs first (${keyName(cfg.keys.clear)}).

FORGE BY MODEL ID
  9-288      people
  400-611    vehicles (trains excluded, they need rails)
  615-19999  objects
  The ring refuses numbers that don't exist or that would crash the game.

THE WAR
  An invasion lands every ${cfg.minutes} minutes: ${cfg.waves} waves from a world that is still occupied.
  The takeover meter climbs while invaders are alive. At 100% you lose the city and $5000.
  Travel to a world and break its beacon to stop its people for good.

IF SOMETHING GOES WRONG
  - Crash while loading: the limit adjuster is missing or AtomicModels is not raised.
  - "That world didn't load": the modloader folder is in the wrong place.
  - Odd models appearing elsewhere: another mod uses IDs ${cfg.baseId}-${last}. Build again with a different base ID.

These files were checked against the game's file formats and script commands,
but have not been played through in the game. Back up your saves first.
`;
}

export async function buildZip(cfg: Config): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [path, data] of buildFiles(cfg)) zip.file(path, data, { date: new Date(Date.UTC(2004, 9, 26)) });
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}
