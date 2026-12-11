// Static scenery for Orpheus: Greek field, Underworld cavern, throne room, upward path, surface meadow.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
// D0 not exported from story; remove import
import { ctex, rep, stoneHD, facadeHD, roofHD } from "./paint";
import { twoTone } from "./shade";

export type Kit = Record<string, THREE.Object3D>;
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------- materials (shared, cached) ----------------
const mats = new Map<string, THREE.Material>();
export const lam = (key: string, make: () => THREE.MeshLambertMaterialParameters) => {
  let m = mats.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = twoTone(new THREE.MeshLambertMaterial(make()));
    mats.set(key, m);
  }
  return m;
};
const lamOf = new Map<string, THREE.MeshLambertMaterial>();
const GREENS = ["#62ae4c", "#56a447", "#72b853"];
const RECOLOR: Record<string, string> = { grass: "#6aab4f", leafsDark: "#4a9142", woodBark: "#8a5a3c", woodInner: "#e8cfa4", wood: "#a8724a",
  woodDark: "#7a4f33", dirt: "#8a6a4a", stone: "#b7b4ad" };
const toLambert = (m: THREE.Material) => {
  let l = lamOf.get(m.uuid);
  if (!l) {
    const s = m as THREE.MeshStandardMaterial;
    const col = m.name === "leafsGreen" ? GREENS[lamOf.size % 3] : RECOLOR[m.name];
    l = twoTone(new THREE.MeshLambertMaterial({ color: col ? new THREE.Color(col) : s.color?.clone() ?? new THREE.Color("#ffffff"), map: s.map ?? null, side: s.side, alphaTest: s.alphaTest }));
    lamOf.set(m.uuid, l);
  }
  return l;
};

// ---------------- geometry pieces ----------------
const f32 = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  const out = new Float32Array(a.count * a.itemSize);
  if (a instanceof THREE.BufferAttribute) {
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  } else {
    // InterleavedBufferAttribute - use array access
    const arr = a.array;
    const stride = a.itemSize * (a instanceof THREE.InterleavedBufferAttribute ? a.data.stride : 1);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = arr[i * a.itemSize + k];
  }
  return new THREE.Float32BufferAttribute(out, a.itemSize);
};
export const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u1 = 1, v1 = 1, u0 = 0, v0 = 0) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2));
  return g;
};
export const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  return g;
};
export const boxGeo = (min: THREE.Vector3, max: THREE.Vector3, tile = 0, bottom = false) => {
  const [x0, y0, z0] = [min.x, min.y, min.z], [x1, y1, z1] = [max.x, max.y, max.z];
  const t = (a: number) => (tile ? a / tile : 1);
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const faces = [
    quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), t(w), t(h)),
    quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), t(w), t(h)),
    quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), t(d), t(h)),
    quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), t(d), t(h)),
    quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), t(w), t(d)),
  ];
  if (bottom) faces.push(quad(V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), t(w), t(d)));
  return mergeGeometries(faces, false);
};

// ---------------- Kit prop clone ----------------
export const kitClone = (kit: Kit, name: string, scale = 1): THREE.Object3D | null => {
  const src = kit[name];
  if (!src) return null;
  const o = src.clone(true);
  o.traverse((c) => { if (c instanceof THREE.Mesh) { c.material = toLambert(c.material); if (scale !== 1) c.scale.setScalar(scale); } });
  return o;
};

// ---------------- Ray for sight-line culling ----------------
export type Ray = { o: THREE.Vector3; d: THREE.Vector3; len: number; core?: boolean };

// ---------------- Strand: box-section tube along a 3D path (chains, rails) ----------------
export class Strand {
  mesh: THREE.Mesh;
  private geo: THREE.BufferGeometry;
  private readonly pts: THREE.Vector3[]; private readonly n: number; private readonly w: number; private readonly h: number;
  constructor(nPts: number, w: number, h: number, mat: THREE.Material, segs = 3) {
    this.n = nPts; this.w = w; this.h = h; this.pts = Array.from({ length: nPts }, () => new THREE.Vector3());
    this.geo = new THREE.BufferGeometry();
    const pos = new Float32Array(nPts * segs * 24), norm = new Float32Array(nPts * segs * 24), uv = new Float32Array(nPts * segs * 16), idx: number[] = [];
    const halfW = w / 2, halfH = h / 2;
    for (let i = 0; i < nPts; i++) for (let s = 0; s < segs; s++) {
      const base = (i * segs + s) * 24, ubase = (i * segs + s) * 16;
      const u = (s + (i < nPts - 1 ? 0 : 1)) / (nPts * segs);
      // 4 corners of the box section
      const corners = [
        [-halfW, halfH, 0], [halfW, halfH, 0], [halfW, -halfH, 0], [-halfW, -halfH, 0], // front
        [-halfW, halfH, 1], [halfW, halfH, 1], [halfW, -halfH, 1], [-halfW, -halfH, 1], // back (z=1 local)
      ];
      // we'll transform these per vertex in set()
      for (let k = 0; k < 8; k++) {
        pos[base + k * 3] = corners[k][0];
        pos[base + k * 3 + 1] = corners[k][1];
        pos[base + k * 3 + 2] = corners[k][2];
      }
      // normals: simple box sides
      for (let k = 0; k < 8; k++) {
        norm[base + k * 3] = corners[k][0] === -halfW ? -1 : corners[k][0] === halfW ? 1 : 0;
        norm[base + k * 3 + 1] = corners[k][1] === halfH ? 1 : corners[k][1] === -halfH ? -1 : 0;
        norm[base + k * 3 + 2] = 0;
      }
      uv[ubase] = u; uv[ubase + 1] = 0; uv[ubase + 2] = u; uv[ubase + 3] = 1;
      uv[ubase + 4] = u; uv[ubase + 5] = 0; uv[ubase + 6] = u; uv[ubase + 7] = 1;
      uv[ubase + 8] = u; uv[ubase + 9] = 0; uv[ubase + 10] = u; uv[ubase + 11] = 1;
      uv[ubase + 12] = u; uv[ubase + 13] = 0; uv[ubase + 14] = u; uv[ubase + 15] = 1;
    }
    for (let i = 0; i < nPts - 1; i++) for (let s = 0; s < segs; s++) {
      const a = i * segs + s, b = (i + 1) * segs + s;
      // 4 quads connecting section a to b
      for (let f = 0; f < 4; f++) {
        const v0 = a * 8 + f, v1 = a * 8 + (f + 1) % 4, v2 = b * 8 + (f + 1) % 4, v3 = b * 8 + f;
        idx.push(v0, v2, v1, v0, v3, v2);
      }
      // back faces (inside of tube)
      for (let f = 4; f < 8; f++) {
        const v0 = a * 8 + f, v1 = a * 8 + (f === 7 ? 4 : f + 1), v2 = b * 8 + (f === 7 ? 4 : f + 1), v3 = b * 8 + f;
        idx.push(v0, v1, v2, v0, v2, v3);
      }
    }
    this.geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    this.geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.geo.computeBoundingSphere();
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }
  set(path: THREE.Vector3[]) {
    const pos = this.geo.attributes.position.array as Float32Array;
    const nrm = this.geo.attributes.normal.array as Float32Array;
    const segs = this.geo.attributes.position.count / (this.n * 8);
    for (let i = 0; i < this.n; i++) this.pts[i].copy(path[i]);
    for (let i = 0; i < this.n - 1; i++) {
      const a = this.pts[i], b = this.pts[i + 1];
      const dir = new THREE.Vector3().subVectors(b, a).normalize();
      const up = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(up, dir).normalize();
      const fwd = new THREE.Vector3().crossVectors(dir, right);
      const cornerLocal = [
        new THREE.Vector3(-this.w / 2, this.h / 2, 0), new THREE.Vector3(this.w / 2, this.h / 2, 0),
        new THREE.Vector3(this.w / 2, -this.h / 2, 0), new THREE.Vector3(-this.w / 2, -this.h / 2, 0),
        new THREE.Vector3(-this.w / 2, this.h / 2, 1), new THREE.Vector3(this.w / 2, this.h / 2, 1),
        new THREE.Vector3(this.w / 2, -this.h / 2, 1), new THREE.Vector3(-this.w / 2, -this.h / 2, 1),
      ];
      for (let s = 0; s < segs; s++) {
        const t = (i + s / segs) / (this.n - 1);
        const center = a.clone().lerp(b, t);
        const base = (i * segs + s) * 24;
        for (let k = 0; k < 8; k++) {
          const l = cornerLocal[k];
          const world = center.clone().addScaledVector(right, l.x).addScaledVector(up, l.y).addScaledVector(dir, l.z * (b.distanceTo(a) / (this.n - 1)));
          pos[base + k * 3] = world.x;
          pos[base + k * 3 + 1] = world.y;
          pos[base + k * 3 + 2] = world.z;
        }
      }
    }
    // last point
    const last = this.pts[this.n - 1];
    const prev = this.pts[this.n - 2];
    const dir = new THREE.Vector3().subVectors(last, prev).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();
    const fwd = new THREE.Vector3().crossVectors(dir, right);
    for (let s = 0; s < segs; s++) {
      const base = ((this.n - 1) * segs + s) * 24;
      const cornerLocal = [
        new THREE.Vector3(-this.w / 2, this.h / 2, 0), new THREE.Vector3(this.w / 2, this.h / 2, 0),
        new THREE.Vector3(this.w / 2, -this.h / 2, 0), new THREE.Vector3(-this.w / 2, -this.h / 2, 0),
        new THREE.Vector3(-this.w / 2, this.h / 2, 1), new THREE.Vector3(this.w / 2, this.h / 2, 1),
        new THREE.Vector3(this.w / 2, -this.h / 2, 1), new THREE.Vector3(-this.w / 2, -this.h / 2, 1),
      ];
      for (let k = 0; k < 8; k++) {
        const l = cornerLocal[k];
        const world = last.clone().addScaledVector(right, l.x).addScaledVector(up, l.y);
        pos[base + k * 3] = world.x;
        pos[base + k * 3 + 1] = world.y;
        pos[base + k * 3 + 2] = world.z;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeBoundingSphere();
  }
}

// ---------------- Batch: merges static geometry by material ----------------
export class Batch {
  private g = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m?: THREE.Matrix4) {
    const src = geo.index ? geo.toNonIndexed() : geo;
    const x = new THREE.BufferGeometry();
    x.setAttribute("position", f32(src.attributes.position));
    if (src.attributes.normal) x.setAttribute("normal", f32(src.attributes.normal)); else x.computeVertexNormals();
    x.setAttribute("uv", src.attributes.uv ? f32(src.attributes.uv) : new THREE.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
    if (m) x.applyMatrix4(m);
    const l = this.g.get(mat);
    if (l) l.push(x); else this.g.set(mat, [x]);
  }
  addObject(o: THREE.Object3D, m: THREE.Matrix4) {
    o.traverse((c) => { if (c instanceof THREE.Mesh) this.add(c.geometry, c.material, m); });
  }
  build(parent: THREE.Object3D) {
    for (const [mat, geos] of this.g) {
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
}

// ---------------- Build town / environment (simplified for Orpheus) ----------------
export const buildTown = (parent: THREE.Object3D, kit: Kit, sightLines: Ray[]) => {
  // For Orpheus, we don't need a complex town - the locations are built in world.ts
  // This is kept for compatibility with the pipeline
};