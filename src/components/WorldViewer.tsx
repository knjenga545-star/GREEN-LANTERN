import { useEffect, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import { dispose, makeRenderer, toObject } from "@/lib/scene";
import { HOME, HOME_LANDING, highhold, postAt, shelter } from "@/mod/homes";
import { beacon, carapid, drift, splinter } from "@/mod/shapes";
import { BEACON, height, LANDING, sky, tile, tileOffset, WORLDS, type World } from "@/mod/worlds";
import { cn } from "@/utils/cn";

const ALIENS = { 1: drift, 2: splinter, 3: carapid };
type PlaceId = World["id"] | 4;
const HIGHHOLD = "Your home from the start, floating above San Andreas. A bed, a hearth and all ten stones on their stands.";

type Scene = { group: THREE.Group; dome: THREE.Mesh; crowd: { o: THREE.Mesh; z: number; k: number; yaw: number }[]; from: [number, number, number]; pitch: number };
function buildHome(): Scene {
  const group = new THREE.Group();
  const dome = toObject(sky(HOME).mesh);
  dome.renderOrder = -1;
  group.add(dome, toObject(highhold().mesh));
  return { group, dome, crowd: [], from: [HOME_LANDING[0] - 1.5, HOME_LANDING[1] - 5, 3.4], pitch: 0.06 };
}
function build(w: World): Scene {
  const group = new THREE.Group();
  const dome = toObject(sky(w).mesh);
  dome.renderOrder = -1;
  group.add(dome);
  for (let n = 0; n < 9; n++) {
    const t = toObject(tile(w, n).mesh);
    t.position.set(...tileOffset(n));
    group.add(t);
  }
  const b = toObject(beacon(w.accent, w.rock).mesh);
  b.position.set(BEACON[0], BEACON[1], height(w, ...BEACON));
  group.add(b);
  const house = toObject(shelter(w).mesh);
  house.position.set(...postAt(w));
  group.add(house);
  const crowd: Scene["crowd"] = [];
  const body = toObject(ALIENS[w.id]().mesh);
  // one close by, a few further out
  for (const [x, y, s] of [[1.9, 7.2, 1], [-7, 17, 1], [8.5, 21, 1], [-1.5, 30, 1], [15, 33, 1]] as const) {
    const o = s === 1 && !crowd.length ? body : new THREE.Mesh(body.geometry, body.material);
    const [px, py] = [LANDING[0] + x, LANDING[1] + y];
    const z = height(w, px, py) + (w.id === 1 ? 1.5 : 1.02);
    o.position.set(px, py, z);
    const yaw = Math.PI + Math.atan2(x, y) * -1;
    o.rotation.z = yaw;
    group.add(o);
    crowd.push({ o, z, k: crowd.length, yaw });
  }
  return { group, dome, crowd, from: [LANDING[0], LANDING[1] - 1, height(w, ...LANDING) + 2.1], pitch: 0.045 };
}

export function WorldViewer() {
  const [id, setId] = useState<PlaceId>(1);
  const [broken, setBroken] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const look = useRef({ yaw: 0, pitch: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const show = useRef<((id: PlaceId) => void) | null>(null);
  const world = WORLDS.find((w) => w.id === id);

  useEffect(() => {
    const el = canvas.current!;
    const renderer = makeRenderer(el);
    if (!renderer) {
      setBroken(true);
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 700);
    camera.up.set(0, 0, 1);
    const cache = new Map<number, Scene>();
    let current: Scene | null = null;
    let raf = 0;
    let visible = false;

    const frame = (ms: number) => {
      raf = visible ? requestAnimationFrame(frame) : 0;
      if (!current) return;
      const t = still ? 0 : ms / 1000;
      const yaw = look.current.yaw + (drag.current || still ? 0 : Math.sin(t * 0.12) * 0.05);
      const pitch = look.current.pitch + current.pitch;
      camera.position.set(...current.from);
      camera.lookAt(camera.position.x + Math.sin(yaw) * Math.cos(pitch), camera.position.y + Math.cos(yaw) * Math.cos(pitch), camera.position.z + Math.sin(pitch));
      current.dome.position.copy(camera.position);
      for (const c of current.crowd) {
        c.o.position.z = c.z + Math.sin(t * 2.1 + c.k * 1.7) * 0.07;
        c.o.rotation.z = c.yaw + Math.sin(t * 0.7 + c.k * 2) * 0.28;
      }
      renderer.render(scene, camera);
    };
    show.current = (n) => {
      if (current) scene.remove(current.group);
      if (!cache.has(n)) cache.set(n, n === 4 ? buildHome() : build(WORLDS[n - 1]));
      current = cache.get(n)!;
      scene.add(current.group);
      look.current = { yaw: 0, pitch: 0 };
      if (!raf) requestAnimationFrame((t) => !raf && frame(t));
    };
    const seen = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible && !raf) raf = requestAnimationFrame(frame);
      },
      { rootMargin: "120px" },
    );
    seen.observe(el);
    const size = new ResizeObserver(() => {
      const { width, height: h } = el.parentElement!.getBoundingClientRect();
      if (!width || !h) return;
      renderer.setSize(width, h, false);
      camera.aspect = width / h;
      // keep the near alien in frame on narrow screens
      camera.fov = camera.aspect < 1 ? 64 : 48;
      camera.updateProjectionMatrix();
      if (!raf) requestAnimationFrame((t) => !raf && frame(t));
    });
    size.observe(el.parentElement!);
    return () => {
      visible = false;
      cancelAnimationFrame(raf);
      seen.disconnect();
      size.disconnect();
      cache.forEach((c) => dispose(c.group));
      renderer.dispose();
      show.current = null;
    };
  }, []);

  useEffect(() => show.current?.(id), [id]);

  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    look.current.yaw -= (e.clientX - d.x) * 0.003;
    look.current.pitch = Math.max(-0.6, Math.min(1.1, look.current.pitch + (e.clientY - d.y) * 0.003));
    drag.current = { x: e.clientX, y: e.clientY };
  };

  return (
    <div>
      <div className="relative h-[62vh] min-h-[360px] bg-petrol">
        <canvas
          ref={canvas}
          aria-label={world ? `View of ${world.name} with its beacon in the distance and ${world.people} nearby` : "View across the deck of Highhold"}
          role="img"
          className="absolute inset-0 h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        />
        {broken && <p className="absolute inset-0 grid place-items-center p-8 text-center text-mist">Your browser can't show 3D here.</p>}
      </div>
      <div className="grid bg-ink text-mist md:grid-cols-2 xl:grid-cols-4" role="tablist" aria-label="Worlds">
        {[...WORLDS, HOME].map((w) => (
          <button
            key={w.id}
            role="tab"
            aria-selected={w.id === id}
            onClick={() => setId(w.id)}
            className={cn("cursor-pointer border-t-4 px-6 py-6 text-left align-top transition-colors xl:px-8", w.id === id ? "border-ring bg-petrol" : "border-transparent hover:bg-petrol/60")}
          >
            <span className="flex h-full flex-col justify-start">
              <span className="text-3xl font-black tracking-tight">{w.name}</span>
              <span className="mt-2 text-mist/85">{"blurb" in w ? w.blurb : HIGHHOLD}</span>
              {"people" in w && (
                <span className="mt-3 text-mist/85">
                  <strong className="font-bold text-white">{w.people}.</strong> {w.fight}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
