import { useEffect, useState } from "react";
import { ACTIONS, keyName, RESERVED, type Action, type Config } from "@/mod/config";
import { BASE_MAX, BASE_MIN, MODEL_NAMES } from "@/mod/ids";
import { cn } from "@/utils/cn";

type Props = { cfg: Config; set: (patch: Partial<Config>) => void };

export function Keys({ cfg, set }: Props) {
  const [waiting, setWaiting] = useState<Action | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!waiting) return;
    const press = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setWaiting(null);
        setNote("");
        return;
      }
      const vk = e.keyCode;
      if (RESERVED.has(vk)) {
        setNote("The game already uses that key. Try another.");
        return;
      }
      const other = (Object.keys(cfg.keys) as Action[]).find((a) => a !== waiting && cfg.keys[a] === vk);
      const keys = { ...cfg.keys, [waiting]: vk };
      if (other) {
        keys[other] = cfg.keys[waiting];
        setNote(`${ACTIONS[other].label} moved to ${keyName(keys[other])}.`);
      } else setNote("");
      set({ keys });
      setWaiting(null);
    };
    window.addEventListener("keydown", press, true);
    return () => window.removeEventListener("keydown", press, true);
  }, [waiting, cfg.keys, set]);

  return (
    <div>
      <ul className="border-t border-ink/20">
        {(Object.keys(ACTIONS) as Action[]).map((a) => (
          <li key={a} className="flex items-center gap-4 border-b border-ink/20 py-2.5">
            <button
              onClick={() => {
                setWaiting(waiting === a ? null : a);
                setNote("");
              }}
              aria-label={`${ACTIONS[a].label}: ${keyName(cfg.keys[a])}. Change key`}
              className={cn(
                "min-h-11 w-20 shrink-0 cursor-pointer rounded-md border-b-4 px-2 text-center font-bold transition-colors",
                waiting === a ? "border-ink/40 bg-ring text-ink" : "border-ink/70 bg-ink text-mist hover:bg-petrol",
              )}
            >
              {waiting === a ? "Press…" : keyName(cfg.keys[a])}
            </button>
            <div>
              <p className="font-bold">{ACTIONS[a].label}</p>
              {ACTIONS[a].note && <p className="text-ink/75">{ACTIONS[a].note}</p>}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 min-h-6 text-ink/75" aria-live="polite">
        {note || (waiting ? "Press the new key, or Esc to cancel." : "Click a key to change it.")}
      </p>
    </div>
  );
}

function Slider({ label, value, min, max, step = 1, show, onChange }: { label: string; value: number; min: number; max: number; step?: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="block border-b border-ink/20 py-4">
      <span className="flex items-baseline justify-between gap-4">
        <span className="font-bold">{label}</span>
        <span className="tabular-nums">{show}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-2 h-8 w-full cursor-pointer accent-ink" />
    </label>
  );
}

const TOUGH: Record<string, string> = { "0.5": "Easy", "1": "Normal", "1.5": "Hard", "2": "Brutal" };

export function War({ cfg, set }: Props) {
  const [base, setBase] = useState(String(cfg.baseId));
  const n = Number(base);
  const bad = !Number.isInteger(n) || n < BASE_MIN || n > BASE_MAX;
  return (
    <div className="border-t border-ink/20">
      <Slider label="Time between invasions" value={cfg.minutes} min={2} max={30} show={`${cfg.minutes} min`} onChange={(minutes) => set({ minutes })} />
      <Slider label="Waves per invasion" value={cfg.waves} min={1} max={6} show={String(cfg.waves)} onChange={(waves) => set({ waves })} />
      <Slider label="Aliens in the first wave" value={cfg.perWave} min={3} max={16} show={String(cfg.perWave)} onChange={(perWave) => set({ perWave })} />
      <Slider label="Alien toughness" value={cfg.toughness} min={0.5} max={2} step={0.5} show={TOUGH[String(cfg.toughness)]} onChange={(toughness) => set({ toughness })} />
      <Slider label="Rings you can give away" value={cfg.bearers} min={1} max={6} show={String(cfg.bearers)} onChange={(bearers) => set({ bearers })} />
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 border-b border-ink/20 py-4">
        <span className="font-bold">Endless ring charge</span>
        <input type="checkbox" checked={cfg.endless} onChange={(e) => set({ endless: e.target.checked })} className="size-6 cursor-pointer accent-ink" />
      </label>
      <label className="block py-4">
        <span className="flex items-center justify-between gap-4">
          <span className="font-bold">First model ID</span>
          <input
            inputMode="numeric"
            value={base}
            aria-invalid={bad}
            onChange={(e) => {
              setBase(e.target.value);
              const v = Number(e.target.value);
              if (Number.isInteger(v) && v >= BASE_MIN && v <= BASE_MAX) set({ baseId: v });
            }}
            onBlur={() => bad && setBase(String(cfg.baseId))}
            className={cn("min-h-11 w-24 rounded-md bg-mist px-3 text-right font-semibold tabular-nums", bad && "outline-2 outline-red-700")}
          />
        </span>
        <span className={cn("mt-1 block", bad ? "font-semibold text-red-800" : "text-ink/75")}>
          {bad ? `Use a number from ${BASE_MIN} to ${BASE_MAX}.` : `Uses ${n} to ${n + MODEL_NAMES.length - 1}. Change it only if another mod needs those numbers.`}
        </span>
      </label>
    </div>
  );
}
