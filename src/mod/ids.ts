/** Every custom model and its fixed offset from the base ID. */
export const MAX_BLUEPRINTS = 8;

export const MODEL_NAMES: string[] = [
  "rw_wall", "rw_ramp", "rw_span", "rw_cage", "rw_dome", "rw_pile", "rw_lance", "rw_sentry", "rw_halo",
  "rw_al1", "rw_al2", "rw_al3", "rw_bc1", "rw_bc2", "rw_bc3", "rw_sky1", "rw_sky2", "rw_sky3",
  ...[1, 2, 3].flatMap((w) => Array.from({ length: 9 }, (_, t) => `rw_w${w}t${t}`)),
  "rw_s_head", "rw_s_chest", "rw_s_belt", "rw_s_uarm", "rw_s_farm", "rw_s_thigh", "rw_s_calf",
  ...Array.from({ length: 10 }, (_, i) => `rw_g${i + 1}`),
  "rw_ice", "rw_echo", "rw_home", "rw_sky4", "rw_post1", "rw_post2", "rw_post3",
  ...Array.from({ length: MAX_BLUEPRINTS }, (_, i) => `rw_bp${i}`),
];

/** San Andreas stops at 20000 model IDs; the stock game ends at 18630. */
export const BASE_MIN = 18631;
export const BASE_MAX = 20000 - MODEL_NAMES.length;

export function modelId(base: number, name: string): number {
  const i = MODEL_NAMES.indexOf(name);
  if (i < 0) throw new Error(`Unknown model ${name}`);
  return base + i;
}
