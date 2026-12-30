import { useEffect, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import { dispose, makeRenderer, toObject } from "@/lib/scene";
import type { Config, RingLight } from "@/mod/config";
import { Mesh } from "@/mod/rw";
import { addStone, boneFrame, mannequin, PLATES, SOCKET, stoneModels, STONES, suitModels, WORN } from "@/mod/suit";
import { cn } from "@/utils/cn";

/** A bone's frame as a matrix, so pieces sit exactly where the game hangs them. */
function boneMatrix(bone: number, at: readonly number[]) {
  const f = boneFrame(bone);
  const o = f([0, 0, 0]);
  const axis = (v: [number, number, number]) => new THREE.Vector3(...f(v).map((k, i) => k - o[i]));
  const m = new THREE.Matrix4().makeBasis(axis([1, 0, 0]), axis([0, 1, 0]), axis([0, 0, 1]));
  return m.setPosition(...f([at[0], at[1], at[2]]));
}

function dress(cfg: Config, ring: RingLight, stone: number) {
  const g = new THREE.Group();
  const add = (mesh: Mesh, bone: number, at: readonly number[]) => {
    const o = toObject(mesh);
    o.matrixAutoUpdate = false;
    o.matrix.copy(boneMatrix(bone, at));
    g.add(o);
  };
  const pieces = suitModels(ring, PLATES.find((p) => p.id === cfg.plate) ?? PLATES[0], cfg.mask, cfg.fit);
  WORN.forEach((w) => add(pieces[w.piece].mesh, w.bone, w.at));
  if (stone) add(stoneModels()[`rw_g${stone}`].mesh, 3, [SOCKET[0], SOCKET[1] * cfg.fit, SOCKET[2]]);
  return g;
}

export function SuitRoom({ cfg, set, ring }: { cfg: Config; set: (patch: Partial<Config>) => void; ring: RingLight }) {
  const [stone, setStone] = useState(1);
  const [broken, setBroken] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const turn = useRef(0.42);
  const drag = useRef<number | null>(null);
  const stage = useRef<{ figure: THREE.Group; float: THREE.Group; draw: () => void } | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    const renderer = makeRenderer(el);
    if (!renderer) {
      setBroken(true);
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#17343d");
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);
    camera.up.set(0, 0, 1);
    const figure = new THREE.Group();
    const float = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ color: "#10262e" }));
    scene.add(figure, float, floor, toObjectIn(figure, mannequin()));
    let raf = 0;
    let visible = false;
    const paint = (ms: number) => {
      const t = still ? 0 : ms / 1000;
      figure.rotation.z = turn.current + (drag.current === null && !still ? Math.sin(t * 0.35) * 0.32 : 0);
      float.rotation.z = Math.sin(t * 0.6) * 0.5;
      float.position.z = 1.42 + Math.sin(t * 1.1) * 0.02;
      renderer.render(scene, camera);
    };
    const loop = (ms: number) => {
      raf = visible && !still ? requestAnimationFrame(loop) : 0;
      paint(ms);
    };
    const draw = () => {
      if (!raf) requestAnimationFrame(paint);
    };
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(loop);
    });
    seen.observe(el);
    const size = new ResizeObserver(() => {
      const { width, height } = el.parentElement!.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const back = camera.aspect < 0.72 ? 5.4 * (0.72 / camera.aspect) ** 0.8 : 5.4;
      camera.position.set(0.12, back, 1.15);
      camera.lookAt(0.12, 0, 0.98);
      camera.updateProjectionMatrix();
      draw();
    });
    size.observe(el.parentElement!);
    stage.current = { figure, float, draw };
    return () => {
      visible = false;
      cancelAnimationFrame(raf);
      seen.disconnect();
      size.disconnect();
      dispose(scene);
      renderer.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const g = dress(cfg, ring, stone);
    s.figure.add(g);
    s.draw();
    return () => {
      s.figure.remove(g);
      dispose(g);
    };
  }, [cfg.plate, cfg.mask, cfg.fit, ring, stone]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = stage.current;
    if (!s || !stone) return;
    const m = new Mesh();
    m.material({ color: [255, 255, 255, 255], texture: "rw_grain" });
    addStone(m, stone, (p) => [-p[0] * 0.27, p[2] * 0.27, p[1] * 0.27]);
    const o = toObject(m);
    s.float.position.set(0.7, 0, 1.42);
    s.float.add(o);
    s.draw();
    return () => {
      s.float.remove(o);
      dispose(o);
    };
  }, [stone]);

  const move = (e: PointerEvent) => {
    if (drag.current === null) return;
    turn.current += (e.clientX - drag.current) * 0.01;
    drag.current = e.clientX;
    stage.current?.draw();
  };

  return (
    <section id="suit" aria-labelledby="suit-title" className="grid grid-cols-[minmax(0,1fr)] bg-ink text-mist lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="relative h-[78svh] min-h-[460px] bg-petrol lg:sticky lg:top-0 lg:h-svh">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`The suit in ${PLATES.find((p) => p.id === cfg.plate)?.name ?? "Night"}, wearing ${STONES[stone - 1].name}`}
          className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
          onPointerDown={(e) => {
            drag.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        {broken && <p className="absolute inset-0 grid place-items-center p-8 text-center">Your browser can't show 3D here.</p>}
      </div>
      <div className="px-6 py-14 lg:px-12 lg:py-20">
        <h2 id="suit-title" className="text-4xl leading-none font-black tracking-[-0.03em] text-balance lg:text-6xl">
          A suit with room for one stone
        </h2>
        <p className="mt-5 max-w-[56ch] text-lg text-mist/90">
          The suit appears with the ring and moves with CJ. Ten Weatherstones fit the socket on its chest. Each has a power of its own, on top of everything the ring already does.
        </p>

        <div className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-5">
          <fieldset>
            <legend className="font-bold">Armour</legend>
            <div className="mt-2 flex gap-2">
              {PLATES.map((p) => (
                <label
                  key={p.id}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-2 py-1 pr-3 pl-2 font-semibold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2",
                    p.id === cfg.plate ? "border-mist bg-petrol" : "border-mist/25 hover:border-mist/60",
                  )}
                >
                  <input type="radio" name="plate" className="sr-only" checked={p.id === cfg.plate} onChange={() => set({ plate: p.id })} />
                  <span className="size-6 rounded border border-mist/50" style={{ background: `rgb(${p.plate.join(" ")})` }} />
                  {p.name}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold">
            <input type="checkbox" checked={cfg.mask} onChange={(e) => set({ mask: e.target.checked })} className="size-6 cursor-pointer accent-mist" />
            Mask
          </label>
          <label className="block w-44 font-bold">
            <span className="flex justify-between">
              Fit <span className="font-normal tabular-nums">{Math.round(cfg.fit * 100)}%</span>
            </span>
            <input type="range" min={0.9} max={1.2} step={0.05} value={cfg.fit} onChange={(e) => set({ fit: Number(e.target.value) })} className="h-8 w-full cursor-pointer accent-mist" />
          </label>
        </div>
        <p className="mt-2 max-w-[56ch] text-mist/80">If clothes poke through the armour in the game, raise the fit and download again.</p>

        <ul className="mt-10 grid gap-x-10 border-t border-mist/20 xl:grid-cols-2" aria-label="Weatherstones">
          {STONES.map((s) => (
            <li key={s.n} className="border-b border-mist/20">
              <button aria-pressed={s.n === stone} onClick={() => setStone(s.n)} className={cn("flex h-full w-full cursor-pointer gap-4 px-2 py-4 text-left transition-colors", s.n === stone ? "bg-petrol" : "hover:bg-petrol/60")}>
                <span aria-hidden className={cn("mt-1 size-5 shrink-0 rotate-45 rounded-[3px] outline-offset-3", s.n === stone && "outline-2 outline-mist")} style={{ background: `rgb(${s.color.join(" ")})` }} />
                <span>
                  <span className="flex flex-wrap items-baseline gap-x-3">
                    <span className="text-xl font-extrabold">{s.name}</span>
                    <span className="text-mist/75">rests {s.cooldown} s</span>
                  </span>
                  <span className="mt-1 block text-mist/90">{s.power}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function toObjectIn(parent: THREE.Group, mesh: Mesh) {
  parent.add(toObject(mesh));
  return parent;
}
