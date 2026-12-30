export type RingLight = { id: string; name: string; base: [number, number, number]; hot: [number, number, number] };

export const RING_LIGHTS: RingLight[] = [
  { id: "coral", name: "Coral", base: [255, 84, 104], hot: [255, 216, 196] },
  { id: "glacier", name: "Glacier", base: [92, 186, 255], hot: [226, 244, 255] },
  { id: "saffron", name: "Saffron", base: [255, 172, 44], hot: [255, 238, 188] },
  { id: "orchid", name: "Orchid", base: [206, 112, 255], hot: [246, 222, 255] },
];

export type Use = "stand" | "throw" | "drop";
/** x, y, z, tint */
export type Cell = [number, number, number, number];
export type Blueprint = { name: string; size: number; use: Use; cells: Cell[] };

export const ACTIONS = {
  ring: { label: "Ring on / off", note: "Everything below needs the ring lit." },
  fly: { label: "Take off / land", note: "Steer with the camera. Sprint boosts, jump climbs, C sinks." },
  beam: { label: "Beam (hold)", note: "Locks on to the alien nearest your crosshair." },
  prev: { label: "Previous construct", note: "" },
  next: { label: "Next construct", note: "" },
  forge: { label: "Forge it", note: "Places, throws or drops the selected construct." },
  any: { label: "Forge by model ID", note: "Type any vehicle, person or object number, then Enter." },
  clear: { label: "Dissolve everything", note: "" },
  give: { label: "Give a ring (hold)", note: "Hold to light up the person you're looking at, release to choose them." },
  dismiss: { label: "Send bearers home", note: "" },
  stone: { label: "Next Weatherstone", note: "Goes through all ten, then none." },
  power: { label: "Use the Weatherstone", note: "Each one needs a rest between uses." },
  suit: { label: "Suit on / off", note: "It comes on with the ring. This hides it." },
  use: { label: "Use a bed or a stand", note: "Beds let you rest and save. Stands hand you a stone." },
  travel: { label: "Travel", note: "Then press 1, 2 or 3 for a world, 4 for Highhold, 0 for San Andreas." },
  alarm: { label: "Start an invasion now", note: "Skips the wait between attacks." },
} as const;
export type Action = keyof typeof ACTIONS;

export type Config = {
  ring: string;
  keys: Record<Action, number>;
  minutes: number; // between invasions
  waves: number;
  perWave: number;
  toughness: number; // 1 = normal
  bearers: number; // up to 6
  endless: boolean; // unlimited charge
  baseId: number;
  plate: string; // suit armour colour
  mask: boolean;
  fit: number; // suit width, 1 = regular
  blueprints: Blueprint[];
};

const wall = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t = 0): Cell[] => {
  const out: Cell[] = [];
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y, z, t]);
  return out;
};
const unique = (cells: Cell[]) => [...new Map(cells.map((c) => [`${c[0]},${c[1]},${c[2]}`, c])).values()];

/** Three starters, so the bench is never empty. */
export const STARTERS: Blueprint[] = [
  {
    name: "Watchtower",
    size: 1,
    use: "stand",
    cells: unique([
      ...wall(3, 8, 3, 8, 0, 0, 2),
      ...[3, 8].flatMap((x) => [3, 8].flatMap((y) => wall(x, x, y, y, 1, 6, 0))),
      ...wall(3, 8, 3, 8, 7, 7, 0),
      ...wall(3, 8, 3, 3, 8, 8, 1),
      ...wall(3, 8, 8, 8, 8, 8, 1),
      ...wall(3, 3, 3, 8, 8, 8, 1),
      ...wall(8, 8, 3, 8, 8, 8, 1),
      // a stair up one side
      ...Array.from({ length: 7 }, (_, i) => wall(9, 10, 2 + i, 2 + i, 0, i, 2)).flat(),
    ]),
  },
  {
    name: "Anvil",
    size: 0.5,
    use: "drop",
    cells: unique([...wall(3, 8, 4, 7, 0, 1, 2), ...wall(4, 7, 5, 6, 2, 4, 0), ...wall(2, 9, 4, 7, 5, 6, 0), ...wall(0, 1, 5, 6, 6, 6, 1), ...wall(3, 8, 4, 7, 7, 7, 1)]),
  },
  {
    name: "Comet",
    size: 0.25,
    use: "throw",
    cells: unique([...wall(4, 7, 6, 9, 2, 5, 1), ...wall(5, 6, 10, 10, 3, 4, 3), ...wall(3, 8, 7, 8, 3, 4, 0), ...wall(5, 6, 7, 8, 1, 6, 0), ...wall(5, 6, 2, 5, 3, 4, 0), ...wall(5, 5, 0, 1, 3, 3, 2)]),
  },
];

export const DEFAULTS: Config = {
  ring: "coral",
  keys: { ring: 88, fly: 66, beam: 84, prev: 49, next: 50, forge: 51, clear: 52, any: 53, give: 71, dismiss: 74, stone: 73, power: 82, suit: 79, use: 85, travel: 77, alarm: 75 },
  minutes: 6,
  waves: 3,
  perWave: 6,
  toughness: 1,
  bearers: 4,
  endless: false,
  baseId: 19400,
  plate: "night",
  mask: true,
  fit: 1,
  blueprints: STARTERS,
};

export const keyName = (vk: number): string => {
  if ((vk >= 48 && vk <= 57) || (vk >= 65 && vk <= 90)) return String.fromCharCode(vk);
  if (vk >= 96 && vk <= 105) return `Num ${vk - 96}`;
  if (vk >= 112 && vk <= 123) return `F${vk - 111}`;
  const names: Record<number, string> = { 9: "Tab", 16: "Shift", 17: "Ctrl", 18: "Alt", 20: "Caps", 33: "PgUp", 34: "PgDn", 35: "End", 36: "Home", 45: "Insert", 46: "Delete", 106: "Num *", 107: "Num +", 109: "Num -", 110: "Num .", 111: "Num /", 186: ";", 187: "=", 188: ",", 189: "-", 190: ".", 191: "/", 192: "`", 219: "[", 220: "\\", 221: "]", 222: "'" };
  return names[vk] ?? `Key ${vk}`;
};
/** Keys the game itself needs: Esc, Enter, Space, Backspace, arrows and W A S D C. */
export const RESERVED = new Set([27, 13, 32, 8, 37, 38, 39, 40, 87, 65, 83, 68, 67]);
