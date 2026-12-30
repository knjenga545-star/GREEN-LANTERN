import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { ForgeBench } from "@/components/ForgeBench";
import { Keys, War } from "@/components/Setup";
import { SuitRoom } from "@/components/SuitRoom";
import { WorldViewer } from "@/components/WorldViewer";
import { buildZip, LIMITS } from "@/mod/build";
import { DEFAULTS, RING_LIGHTS, type Config } from "@/mod/config";
import { BASE_MAX, BASE_MIN } from "@/mod/ids";
import { cn } from "@/utils/cn";

const STORE = "ringwright-setup-1";
function load(): Config {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
    if (!saved || !Array.isArray(saved.blueprints) || !saved.blueprints.length) return DEFAULTS;
    const merged: Config = { ...DEFAULTS, ...saved, keys: { ...DEFAULTS.keys, ...saved.keys } };
    // setups saved before newer keys or models existed
    if (new Set(Object.values(merged.keys)).size !== Object.keys(merged.keys).length) merged.keys = DEFAULTS.keys;
    if (!(merged.baseId >= BASE_MIN && merged.baseId <= BASE_MAX)) merged.baseId = DEFAULTS.baseId;
    return merged;
  } catch {
    return DEFAULTS;
  }
}

type Status = { kind: "idle" | "busy" | "done" | "error"; text?: string; url?: string };
const FILE = "Ringwright-GTA-SA.zip";

export default function App() {
  const [cfg, setCfg] = useState(load);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const set = useCallback((patch: Partial<Config>) => {
    setCfg((c) => ({ ...c, ...patch }));
    setStatus({ kind: "idle" });
  }, []);
  const ring = useMemo(() => RING_LIGHTS.find((r) => r.id === cfg.ring) ?? RING_LIGHTS[0], [cfg.ring]);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(cfg));
    } catch {
      /* private browsing: the setup just isn't remembered */
    }
  }, [cfg]);

  const empty = cfg.blueprints.find((b) => !b.cells.length);
  const download = async () => {
    if (empty) {
      setStatus({ kind: "error", text: `"${empty.name}" has no blocks yet. Add one or delete it.` });
      return;
    }
    setStatus({ kind: "busy" });
    await new Promise((r) => setTimeout(r, 30)); // let the label paint
    try {
      const zip = await buildZip(cfg);
      const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = FILE;
      a.click();
      setStatus({ kind: "done", url, text: `${FILE} is ready, ${(zip.length / 1048576).toFixed(1)} MB. Extract it into the folder with gta_sa.exe.` });
    } catch (e) {
      setStatus({ kind: "error", text: `Couldn't build the mod: ${e instanceof Error ? e.message : "unknown error"}` });
    }
  };
  const button = (className: string) => (
    <button
      onClick={download}
      disabled={status.kind === "busy"}
      className={cn("min-h-12 cursor-pointer rounded-md bg-ring px-6 text-lg font-extrabold text-ink transition-[filter] hover:brightness-110 active:brightness-95 disabled:cursor-wait", className)}
    >
      {status.kind === "busy" ? "Building…" : "Download the game files"}
    </button>
  );
  const message = status.text && (
    <p role="status" className={cn("mt-3 font-semibold", status.kind === "error" ? "text-red-800" : "text-ink")}>
      {status.text}
      {status.url && (
        <a href={status.url} download={FILE} target="_blank" rel="noreferrer" className="mt-1 flex min-h-11 w-fit items-center underline underline-offset-4 hover:decoration-2">
          Didn't start? Save the file here
        </a>
      )}
    </p>
  );

  return (
    <div style={{ "--ring": `rgb(${ring.base.join(" ")})` } as CSSProperties} className="bg-haze text-ink">
      <main>
        <section id="forge" className="grid grid-cols-[minmax(0,1fr)] lg:min-h-svh lg:grid-cols-[minmax(360px,5fr)_9fr]">
          <div className="flex flex-col px-6 pt-8 pb-10 lg:px-10 lg:py-10">
            <nav aria-label="Page" className="flex flex-wrap gap-x-5 font-semibold">
              {[
                ["#suit", "Suit"],
                ["#worlds", "Worlds"],
                ["#setup", "Setup"],
                ["#install", "Install"],
              ].map(([h, t]) => (
                <a key={h} href={h} className="flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t}
                </a>
              ))}
            </nav>
            <div className="mt-10 lg:mt-auto">
              <h1 className="text-[clamp(3.25rem,6.2vw,6rem)] leading-[0.88] font-black tracking-[-0.045em]">Ringwright</h1>
              <p className="mt-5 max-w-[34ch] text-xl leading-snug">
                A San Andreas mod about a ring that makes solid light. Build a shape here and CJ can forge it in the street.
              </p>
              <fieldset className="mt-8">
                <legend className="font-bold">Ring light</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {RING_LIGHTS.map((r) => (
                    <label
                      key={r.id}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-2 py-1 pr-3 pl-2 font-semibold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
                        r.id === cfg.ring ? "border-ink bg-mist" : "border-ink/20 hover:border-ink/50",
                      )}
                    >
                      <input type="radio" name="ring" className="sr-only" checked={r.id === cfg.ring} onChange={() => set({ ring: r.id })} />
                      <span className="size-6 rounded-full border-[5px]" style={{ borderColor: `rgb(${r.base.join(" ")})`, background: `rgb(${r.hot.join(" ")})` }} />
                      {r.name}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="mt-8">
                {button("w-full sm:w-auto")}
                {message}
              </div>
            </div>
          </div>
          <div className="h-[86svh] min-h-[560px] lg:sticky lg:top-0 lg:h-svh">
            <ForgeBench list={cfg.blueprints} onChange={(blueprints) => set({ blueprints })} ring={ring} />
          </div>
        </section>

        <SuitRoom cfg={cfg} set={set} ring={ring} />

        <section id="worlds" aria-labelledby="worlds-title">
          <div className="grid gap-x-12 gap-y-4 px-6 py-14 lg:grid-cols-[5fr_6fr] lg:px-10 lg:py-20">
            <h2 id="worlds-title" className="text-4xl leading-none font-black tracking-[-0.03em] text-balance lg:text-6xl">
              Three worlds want Earth
            </h2>
            <p className="max-w-[60ch] text-lg">
              They land in waves and the takeover meter climbs while they live. Drive them out, then travel to where they came from and break the beacon. That world stops attacking for good. There's a shelter on each one, and Highhold is yours from the start. Any bed lets you rest, heal and save.
            </p>
          </div>
          <WorldViewer />
        </section>

        <section id="setup" aria-label="Setup" className="grid gap-x-16 gap-y-14 px-6 py-14 lg:grid-cols-[7fr_5fr] lg:px-10 lg:py-20">
          <div>
            <h2 className="mb-6 text-4xl font-black tracking-[-0.03em]">Keys</h2>
            <Keys cfg={cfg} set={set} />
          </div>
          <div>
            <h2 className="mb-6 text-4xl font-black tracking-[-0.03em]">The war</h2>
            <War cfg={cfg} set={set} />
          </div>
        </section>

        <section id="install" aria-labelledby="install-title" className="bg-mist px-6 py-14 lg:px-10 lg:py-20">
          <h2 id="install-title" className="text-4xl font-black tracking-[-0.03em] lg:text-6xl">
            Install
          </h2>
          <div className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-[7fr_5fr]">
            <ol className="space-y-8 text-lg">
              <Step n={1} title="Start from San Andreas 1.0 US">
                Add the{" "}
                <A href="https://www.mixmods.com.br/2019/06/sa-essentials-pack/">Essentials Pack</A> (the suit needs its CLEO+) and the{" "}
                <A href="https://github.com/ThirteenAG/III.VC.SA.LimitAdjuster/releases">III.VC.SA Limit Adjuster</A>. The pack doesn't include the limit adjuster, and this mod won't load without it. Don't run it next to fastman92's.
              </Step>
              <Step n={2} title="Extract the zip into your game folder">
                That's the folder with <Code>gta_sa.exe</Code> in it. If Windows asks to merge <Code>modloader</Code>, say yes. Your settings and constructs are already inside.
              </Step>
              <Step n={3} title="Check the limits">
                In <Code>III.VC.SA.LimitAdjuster.ini</Code>, under <Code>[SALIMITS]</Code>, set these to <Code>unlimited</Code>. Recent versions already are.
                <span className="mt-3 block columns-2 gap-6 text-base sm:columns-3">
                  {LIMITS.map(([k]) => (
                    <span key={k} className="block py-0.5 font-semibold">
                      {k}
                    </span>
                  ))}
                </span>
              </Step>
              <li className="pl-14">
                {button("w-full sm:w-auto")}
                {message}
              </li>
            </ol>
            <div className="space-y-8 text-lg lg:border-l lg:border-ink/20 lg:pl-10">
              <div>
                <h3 className="text-xl font-extrabold">Back up your saves</h3>
                <p className="mt-2 max-w-[52ch]">
                  The files were checked against the game's formats and the scripts ran start to finish in a simulated game. Nobody has played this in San Andreas itself yet, so expect some rough edges.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-extrabold">If the game crashes while loading</h3>
                <p className="mt-2 max-w-[52ch]">The limit adjuster is missing, or AtomicModels is still at its stock value.</p>
              </div>
              <div>
                <h3 className="text-xl font-extrabold">If a world won't load</h3>
                <p className="mt-2 max-w-[52ch]">
                  You stay in San Andreas and see a message. Check that <Code>modloader\Ringwright</Code> sits next to the game's exe.
                </p>
              </div>
              <div>
                <h3 className="text-xl font-extrabold">Saving</h3>
                <p className="mt-2 max-w-[52ch]">Use the beds in this mod. If you save anywhere else, dissolve your constructs first, or they'll be stuck in that save.</p>
              </div>
              <div>
                <h3 className="text-xl font-extrabold">Forging by number</h3>
                <p className="mt-2 max-w-[52ch]">
                  In the game you can type any model ID: 9 to 288 for people, 400 to 611 for vehicles, 615 and up for objects. The ring refuses numbers that would crash the game.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <footer className="px-6 py-8 text-ink/75 lg:px-10">Ringwright is an original fan mod. You need your own copy of the game.</footer>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[2.5rem_1fr] gap-x-4">
      <span aria-hidden className="grid size-10 place-items-center rounded-full bg-ink text-lg font-black text-mist">
        {n}
      </span>
      <div>
        <h3 className="pt-1.5 text-xl font-extrabold">{title}</h3>
        <div className="mt-2 max-w-[60ch]">{children}</div>
      </div>
    </li>
  );
}
const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-bold underline underline-offset-4 hover:decoration-2">
    {children}
  </a>
);
const Code = ({ children }: { children: React.ReactNode }) => <span className="font-bold break-words">{children}</span>;
