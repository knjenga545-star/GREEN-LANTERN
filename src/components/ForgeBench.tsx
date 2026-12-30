import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import * as THREE from "three";
import { dispose, makeRenderer, toObject } from "@/lib/scene";
import type { Blueprint, Cell, RingLight, Use } from "@/mod/config";
import { MAX_BLUEPRINTS } from "@/mod/ids";
import { blueprintModel, GRID, tints } from "@/mod/shapes";
import { cn } from "@/utils/cn";

type Tool = "add" | "erase" | "paint";
const TOOLS: { id: Tool; label: string }[] = [
  { id: "add", label: "Add" },
  { id: "erase", label: "Erase" },
  { id: "paint", label: "Paint" },
];
const USES: { id: Use; label: string; note: string }[] = [
  { id: "stand", label: "Stand", note: "Stays where you put it. You can climb on it." },
  { id: "throw", label: "Throw", note: "Flies where you're looking and bursts on impact." },
  { id: "drop", label: "Drop", note: "Falls from the sky in front of you and bursts." },
];
const SIZES = [0.25, 0.5, 1, 2];
const TINT_NAMES = ["Light", "Core", "Shade", "White"];
const css = (c: number[]) => `rgb(${c.slice(0, 3).map(Math.round).join(" ")})`;
const inside = (c: number[]) => c.every((v) => v >= 0 && v < GRID);

type View = { theta: number; phi: number; dist: number };
type Gl = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  body: THREE.Mesh | null;
  floor: THREE.Mesh;
  ghost: THREE.LineSegments;
  draw: () => void;
};

export function ForgeBench({ list, onChange, ring }: { list: Blueprint[]; onChange: (next: Blueprint[]) => void; ring: RingLight }) {
  const [index, setIndex] = useState(0);
  const [tool, setTool] = useState<Tool>("add");
  const [tint, setTint] = useState(0);
  const [past, setPast] = useState<Blueprint[][]>([]);
  const [cursor, setCursor] = useState<[number, number, number] | null>(null);
  const [broken, setBroken] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const gl = useRef<Gl | null>(null);
  const view = useRef<View>({ theta: -0.95, phi: 1.12, dist: 24 });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const active = Math.min(index, list.length - 1);
  const bp = list[active];
  const palette = useMemo(() => tints(ring), [ring]);

  const commit = useCallback(
    (next: Blueprint[]) => {
      setPast((p) => [...p.slice(-40), list]);
      onChange(next);
    },
    [list, onChange],
  );
  const update = (patch: Partial<Blueprint>) => commit(list.map((b, i) => (i === active ? { ...b, ...patch } : b)));

  const apply = (c: [number, number, number], t: Tool) => {
    if (!inside(c)) return;
    const hit = bp.cells.findIndex((k) => k[0] === c[0] && k[1] === c[1] && k[2] === c[2]);
    if (t === "add" && hit < 0) update({ cells: [...bp.cells, [...c, tint] as Cell] });
    if (t === "erase" && hit >= 0) update({ cells: bp.cells.filter((_, i) => i !== hit) });
    if (t === "paint" && hit >= 0 && bp.cells[hit][3] !== tint) update({ cells: bp.cells.map((k, i) => (i === hit ? ([...c, tint] as Cell) : k)) });
  };

  // ---- scene
  useEffect(() => {
    const el = canvas.current!;
    const renderer = makeRenderer(el);
    if (!renderer) {
      setBroken(true);
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#17343d");
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    camera.up.set(0, 0, 1);
    const grid = new THREE.GridHelper(GRID, GRID, "#4d7580", "#2b515c");
    grid.rotation.x = Math.PI / 2;
    grid.position.set(GRID / 2, GRID / 2, 0);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(GRID, GRID), new THREE.MeshBasicMaterial({ visible: false }));
    floor.position.set(GRID / 2, GRID / 2, 0);
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), new THREE.LineBasicMaterial({ color: "#ffffff" }));
    ghost.visible = false;
    scene.add(grid, floor, ghost);

    let queued = 0;
    const draw = () => {
      if (queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        const { theta, phi, dist } = view.current;
        const mid = new THREE.Vector3(GRID / 2, GRID / 2, GRID * 0.36);
        const far = dist * Math.max(1, 0.95 / camera.aspect);
        camera.position.set(mid.x + Math.cos(theta) * Math.sin(phi) * far, mid.y + Math.sin(theta) * Math.sin(phi) * far, mid.z + Math.cos(phi) * far);
        camera.lookAt(mid);
        renderer.render(scene, camera);
      });
    };
    const size = new ResizeObserver(() => {
      const { width, height } = el.parentElement!.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw();
    });
    size.observe(el.parentElement!);
    gl.current = { renderer, scene, camera, body: null, floor, ghost, draw };
    return () => {
      cancelAnimationFrame(queued);
      size.disconnect();
      dispose(scene);
      renderer.dispose();
      gl.current = null;
    };
  }, []);

  useEffect(() => {
    const g = gl.current;
    if (!g) return;
    if (g.body) {
      g.scene.remove(g.body);
      dispose(g.body);
      g.body = null;
    }
    if (bp.cells.length) {
      g.body = toObject(blueprintModel({ ...bp, size: 1 }, ring).mesh);
      const lo = [0, 1, 2].map((k) => Math.min(...bp.cells.map((c) => c[k])));
      const hi = [0, 1].map((k) => Math.max(...bp.cells.map((c) => c[k] + 1)));
      g.body.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]);
      g.scene.add(g.body);
    }
    g.draw();
  }, [bp, ring]);

  useEffect(() => {
    const g = gl.current;
    if (!g) return;
    g.ghost.visible = !!cursor;
    if (cursor) g.ghost.position.set(cursor[0] + 0.5, cursor[1] + 0.5, cursor[2] + 0.5);
    g.draw();
  }, [cursor]);

  // ---- pointing at blocks
  const pick = (e: PointerEvent): [number, number, number] | null => {
    const g = gl.current;
    if (!g) return null;
    const r = canvas.current!.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), g.camera);
    g.scene.updateMatrixWorld();
    const hit = ray.intersectObjects(g.body ? [g.body, g.floor] : [g.floor], false)[0];
    if (!hit?.face) return null;
    const onFloor = hit.object === g.floor;
    if (onFloor && tool !== "add") return null;
    const n = hit.face.normal.clone();
    if (n.dot(ray.ray.direction) > 0) n.negate();
    const p = hit.point.clone().addScaledVector(n, tool === "add" ? 0.5 : -0.5);
    const c: [number, number, number] = [Math.floor(p.x), Math.floor(p.y), onFloor ? 0 : Math.floor(p.z)];
    return inside(c) ? c : null;
  };

  const down = (e: PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (d) {
      const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
      if (!d.moved && Math.hypot(dx, dy) < 6) return;
      d.moved = true;
      d.x = e.clientX;
      d.y = e.clientY;
      view.current.theta -= dx * 0.008;
      view.current.phi = Math.max(0.15, Math.min(1.62, view.current.phi - dy * 0.008));
      setCursor(null);
      gl.current?.draw();
    } else if (e.pointerType === "mouse") {
      const c = pick(e);
      setCursor((old) => (old?.join() === c?.join() ? old : c));
    }
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const c = pick(e);
    if (c) apply(c, tool);
  };
  const zoom = (k: number) => {
    view.current.dist = Math.max(12, Math.min(38, view.current.dist * k));
    gl.current?.draw();
  };
  const keys = (e: KeyboardEvent) => {
    const c = cursor ?? [GRID / 2, GRID / 2, 0];
    const step: Record<string, number[]> = { ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], PageUp: [0, 0, 1], PageDown: [0, 0, -1] };
    if (step[e.key]) {
      e.preventDefault();
      setCursor(c.map((v, i) => Math.max(0, Math.min(GRID - 1, v + step[e.key][i]))) as [number, number, number]);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setCursor([c[0], c[1], c[2]]);
      apply([c[0], c[1], c[2]], tool);
    }
  };

  const span = (k: number) => (bp.cells.length ? Math.max(...bp.cells.map((c) => c[k])) - Math.min(...bp.cells.map((c) => c[k])) + 1 : 0);
  const metres = [0, 1, 2].map((k) => +(span(k) * bp.size).toFixed(2));

  const add = () => {
    let n = list.length + 1;
    while (list.some((b) => b.name === `Construct ${n}`)) n++;
    commit([...list, { name: `Construct ${n}`, size: 0.5, use: "stand", cells: [[5, 5, 0, 0], [6, 5, 0, 0], [5, 6, 0, 0], [6, 6, 0, 0]] }]);
    setIndex(list.length);
  };
  const remove = () => {
    commit(list.filter((_, i) => i !== active));
    setIndex(Math.max(0, active - 1));
  };

  return (
    <div className="flex h-full flex-col bg-petrol text-mist">
      <div className="flex items-stretch overflow-x-auto border-b border-white/10" role="tablist" aria-label="Your constructs">
        {list.map((b, i) => (
          <button
            key={i}
            role="tab"
            aria-selected={i === active}
            onClick={() => setIndex(i)}
            className={cn("min-h-12 max-w-48 shrink-0 cursor-pointer truncate px-4 font-semibold transition-colors", i === active ? "bg-ring text-ink" : "text-mist/75 hover:bg-white/8 hover:text-white")}
          >
            {b.name || "Unnamed"}
          </button>
        ))}
        {list.length < MAX_BLUEPRINTS && (
          <button onClick={add} className="min-h-12 shrink-0 cursor-pointer px-4 font-semibold text-mist/75 transition-colors hover:bg-white/8 hover:text-white">
            + New construct
          </button>
        )}
      </div>

      <div className="relative min-h-[320px] flex-1">
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label={`${bp.name}, ${bp.cells.length} blocks. Arrow keys and Page Up or Down move the marker, Space uses the selected tool.`}
          className="absolute inset-0 h-full w-full cursor-crosshair touch-none -outline-offset-4"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => !drag.current && setCursor(null)}
          onKeyDown={keys}
        />
        {broken && <p className="absolute inset-0 grid place-items-center p-8 text-center">Your browser can't show 3D here. You can still set everything else up and download the mod.</p>}
        <div className="absolute top-3 right-3 flex flex-col gap-1">
          {[
            ["+", "Zoom in", 0.87],
            ["\u2212", "Zoom out", 1.15],
          ].map(([t, l, k]) => (
            <button key={t} aria-label={l as string} onClick={() => zoom(k as number)} className="size-11 cursor-pointer rounded-md bg-ink/60 text-xl font-bold hover:bg-ink">
              {t}
            </button>
          ))}
        </div>
        <p className="pointer-events-none absolute top-4 left-4 text-sm text-mist/80">Click to use the tool, drag to turn</p>
      </div>

      <div className="flex flex-col gap-3 border-t border-white/10 p-4 lg:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <Segments label="Tool" options={TOOLS} value={tool} onChange={setTool} />
          <div className="flex gap-1.5" role="radiogroup" aria-label="Tint">
            {palette.map((c, i) => (
              <button
                key={i}
                role="radio"
                aria-checked={tint === i}
                aria-label={TINT_NAMES[i]}
                title={TINT_NAMES[i]}
                onClick={() => setTint(i)}
                className={cn("size-11 cursor-pointer rounded-md border-2 transition-colors", tint === i ? "border-white" : "border-transparent hover:border-white/40")}
              >
                <span className="block size-full rounded-[3px] border border-ink/40" style={{ background: css(c) }} />
              </button>
            ))}
          </div>
          <button
            disabled={!past.length}
            onClick={() => {
              onChange(past[past.length - 1]);
              setPast(past.slice(0, -1));
            }}
            className="min-h-11 cursor-pointer rounded-md px-3 font-semibold hover:bg-white/8 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
          >
            Undo
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Construct name"
            value={bp.name}
            maxLength={24}
            onChange={(e) => onChange(list.map((b, i) => (i === active ? { ...b, name: e.target.value } : b)))}
            className="min-h-11 w-40 rounded-md bg-ink/50 px-3 font-semibold placeholder:text-mist/50"
          />
          <Segments label="What it does" options={USES} value={bp.use} onChange={(use) => update({ use })} />
          <label className="flex min-h-11 items-center gap-2">
            <span className="text-mist/80">Block</span>
            <select value={bp.size} onChange={(e) => update({ size: Number(e.target.value) })} className="min-h-11 cursor-pointer rounded-md bg-ink/50 px-2 font-semibold">
              {SIZES.map((s) => (
                <option key={s} value={s} className="bg-ink">
                  {s < 1 ? `${s * 100} cm` : `${s} m`}
                </option>
              ))}
            </select>
          </label>
          {list.length > 1 && (
            <button onClick={remove} className="min-h-11 cursor-pointer rounded-md px-3 font-semibold hover:bg-white/8">
              Delete
            </button>
          )}
        </div>
        <p className="text-sm text-mist/80" aria-live="polite">
          {bp.cells.length ? `${metres.join(" × ")} m in the game. ${USES.find((u) => u.id === bp.use)!.note}` : "Empty. Click the grid to place the first block."}
        </p>
      </div>
    </div>
  );
}

function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-md bg-ink/50 p-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn("min-h-9 cursor-pointer rounded px-3 font-semibold transition-colors", value === o.id ? "bg-mist text-ink" : "text-mist/80 hover:text-white")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
