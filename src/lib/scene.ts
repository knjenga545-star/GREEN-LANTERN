/** Shows the exact meshes that go into the mod, using the game's raw colour maths. */
import * as THREE from "three";
import type { Mesh } from "@/mod/rw";
import { textures } from "@/mod/shapes";

THREE.ColorManagement.enabled = false;

let maps: Record<string, THREE.DataTexture> | null = null;
function textureFor(name: string) {
  if (!maps) {
    maps = {};
    for (const t of textures()) {
      const tex = new THREE.DataTexture(new Uint8Array(t.rgba), t.size, t.size, THREE.RGBAFormat);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      maps[t.name] = tex;
    }
  }
  return maps[name];
}

export function toObject(mesh: Mesh): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(mesh.pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(mesh.uv, 2));
  const rgb = new Float32Array((mesh.col.length / 4) * 3);
  for (let i = 0, j = 0; i < mesh.col.length; i += 4) for (let k = 0; k < 3; k++) rgb[j++] = Math.max(0, Math.min(255, mesh.col[i + k])) / 255;
  g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  const index: number[] = [];
  for (let i = 0; i < mesh.tri.length; i += 4) index.push(mesh.tri[i], mesh.tri[i + 1], mesh.tri[i + 2]);
  g.setIndex(index);
  const m = mesh.materials[0];
  const alpha = m.color[3] / 255;
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    map: m.texture ? textureFor(m.texture) : null,
    transparent: alpha < 1,
    opacity: alpha,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(g, material);
}

export function dispose(o: THREE.Object3D) {
  o.traverse((x) => {
    if (x instanceof THREE.Mesh || x instanceof THREE.LineSegments) {
      x.geometry.dispose();
      (Array.isArray(x.material) ? x.material : [x.material]).forEach((m: THREE.Material) => m.dispose());
    }
  });
}

/** Creates a renderer, or returns null when WebGL is unavailable. */
export function makeRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  try {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    return r;
  } catch {
    return null;
  }
}
