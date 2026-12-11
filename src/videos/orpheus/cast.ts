// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing. Characters are yaw-only billboards shaded by cardShade()
// (scene tint, bright floor, side gradient toward the sun, painted crescent in the drawing); standing ones
// get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, Orpheus, Eurydice, Cerberus, Hades, Persephone, Maenad,
  TreeSpirit, RiverSpirit, Snake, FxOrpheus, FxEurydice, FxMusicNote, FxDissolve,
  FxLyre, FxSteam, FxHeadFloat, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, SHOTS, ORPHEUS_Y, EURYDICE_Y, TURN_TAU, VANISH_TAU, DOUBT, LIGHT_LEVEL,
  CERBERUS_SLEEP, HADES_GRANT, V3, tauAt, GREECE_FIELD, WEDDING_SPOT, CAVE_ENTRANCE,
  THRONE_ROOM_CENTER, CERBERUS_POS, SURFACE_MEADOW, TREES_POS,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows, casts its silhouette when world.ts says so.
 *  Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "greece" | "underworld" | "golden" | "surface" = "greece";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks ----------------
const LEAD = 2 / FPS;
const LID = [0.5, 1, 1, 0.5];
const lidAt = (t: number, i: number) => {
  const f = Math.round(t * FPS);
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13));
  }
  return 0;
};

// ---------------- character drawing helpers ----------------
type Who = { i: number; draw: (p: Pen, o: FrontOpts | SideOpts) => void; okey: string };
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror);
  const f2: FrontOpts = { ...fo, light }, s2: SideOpts = { ...so, light };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? who.draw(p, s2) : who.draw(p, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card */
const CONTACT: Record<"greece" | "underworld" | "golden" | "surface", [number, number, number]> = {
  greece: [0.2, 0.21, 0.33], underworld: [0.15, 0.12, 0.25], golden: [0.24, 0.2, 0.33], surface: [0.22, 0.22, 0.35]
};
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = Math.max(0, Math.min(1, v)); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME !== "golden") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => { p.ell(64, 190, 55, 150, tc, 0); }, x: x + ox * c, y: y + 0.018, z: z + oz * c, w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => { p.ell(64, 64, 45, 18, cc, 0); }, x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc, w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- stage by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

// Shot 1: Orpheus playing, nature responds (trees bend, river stops)
const shot1_nature = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const musicIntensity = Math.min(1, tau / 4); // builds over 4 seconds

  // Orpheus playing lyre - expression shifts from serene to joy
  const expr: Expr = tau < 2 ? "serene" : tau < 6 ? "joy" : "peaceful";
  const fo: FrontOpts = { mode: "play", expr, phase: (t * 0.5) % 1, blink: lidAt(t, 0), look: 0, lyre: true };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, GREECE_FIELD[0], GREECE_FIELD[1], GREECE_FIELD[2], { side: false, mirror: false }, fo, {}, 1));
  blob(out, GREECE_FIELD[0], GREECE_FIELD[1], GREECE_FIELD[2]);

  // Music notes floating up - more numerous and dynamic
  for (let n = 0; n < 12; n++) {
    const age = ((t - n * 0.25 + hh(n)) % 2.4) / 2.4;
    if (age < 0.02) continue;
    const pop = Math.min(1, age * 5) * (age > 0.8 ? (1 - age) / 0.2 : 1);
    const colorShift = tau < 4 ? 1 : 0.5; // brighter when music stronger
    out.fx.push({ key: `note${n}`, cw: 220, ch: 260, draw: (p) => FxMusicNote(p, age, false), x: GREECE_FIELD[0] + (hh(n) - 0.5) * 3, y: GREECE_FIELD[1] + 1.8 + age * 3, z: GREECE_FIELD[2] - 2, w: 0.2 * pop, h: 0.25 * pop, rot: 0.3 * Math.sin(age * 6 + n) });
  }

  // Trees bending toward him - more trees, more dramatic
  for (let i = 0; i < 6; i++) {
    const bend = musicIntensity * (0.25 + hh(i) * 0.3);
    const tx = TREES_POS[0] + (i - 2.5) * 3.5;
    out.fx.push({ key: `treebend${i}`, cw: 400, ch: 600, draw: (p) => FxOrpheus.treeBend(p, bend), x: tx, y: 2, z: TREES_POS[2], w: 3 * (1 + bend), h: 5 * (1 + bend), rot: bend * 0.2 });
  }

  // River stopping (surface goes still) - more visible
  const riverStill = musicIntensity;
  out.fx.push({ key: `riverstill`, cw: 800, ch: 200, draw: (p) => FxOrpheus.riverStill(p, riverStill), x: 0, y: 0.1, z: 30, w: 12, h: 4, flat: true });

  // Grass/flowers swaying
  if (musicIntensity > 0.2) {
    for (let i = 0; i < 8; i++) {
      out.fx.push({ key: `grassSway${i}`, cw: 200, ch: 200, draw: (p) => FxOrpheus.treeBend(p, musicIntensity * 0.5), x: GREECE_FIELD[0] + (hh(i) - 0.5) * 20, y: 0.2, z: GREECE_FIELD[2] + (hh(i, 2) - 0.5) * 15, w: 2, h: 1, flat: true, rot: Math.PI / 2 });
    }
  }
};

// Shot 2: Wedding day, snake bite
const shot2_wedding = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const snakeStrike = tau > 6.5 && tau < 7.2; // strike around tau 6.8
  const eurydiceFalls = tau >= 7.2;

  // Orpheus and Eurydice at wedding - more nuanced expressions
  let exprO: Expr = "joy", exprE: Expr = "joy";
  if (snakeStrike) {
    exprO = "shock"; exprE = "pain";
  } else if (eurydiceFalls) {
    exprO = "horror"; exprE = "unconscious";
  } else if (tau > 5) {
    exprO = "gentle"; exprE = "peaceful";
  }
  const foO: FrontOpts = { mode: "stand", expr: exprO, blink: lidAt(t, 0), look: snakeStrike ? 1 : 0, headTilt: snakeStrike ? 0.3 : 0 };
  const foE: FrontOpts = { mode: "stand", expr: exprE, blink: lidAt(t, 1), look: 0, headTilt: eurydiceFalls ? -0.5 : 0 };

  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, WEDDING_SPOT[0] - 1, WEDDING_SPOT[1], WEDDING_SPOT[2], { side: false, mirror: false }, foO, {}, 1));
  out.places.push(person(cam, { i: 1, draw: Eurydice, okey: "eurydice" }, WEDDING_SPOT[0] + 1, WEDDING_SPOT[1], WEDDING_SPOT[2], { side: false, mirror: false }, foE, {}, 1));
  blob(out, WEDDING_SPOT[0] - 1, WEDDING_SPOT[1], WEDDING_SPOT[2]);
  blob(out, WEDDING_SPOT[0] + 1, WEDDING_SPOT[1], WEDDING_SPOT[2]);

  // Snake strike - more dramatic
  if (snakeStrike) {
    const strikeProgress = (tau - 6.5) / 0.7;
    out.fx.push({ key: `snake${q(strikeProgress, 20)}`, cw: 300, ch: 300, draw: (p) => FxEurydice.snakeStrike(p, strikeProgress), x: WEDDING_SPOT[0] + 1.5, y: 0.3, z: WEDDING_SPOT[2] - 0.5, w: 1.5, h: 1.5 });
  }

  // Eurydice falling - with Orpheus reaching
  if (eurydiceFalls && tau < 8) {
    const fallProgress = Math.min(1, (tau - 7.2) / 0.5);
    const y = WEDDING_SPOT[1] + 1.6 - fallProgress * 1.6;
    out.places.push(person(cam, { i: 1, draw: Eurydice, okey: "eurydice" }, WEDDING_SPOT[0] + 1, y, WEDDING_SPOT[2], { side: false, mirror: false }, { ...foE, mode: "fall" }, {}));
    // Orpheus reaching
    const foReach: FrontOpts = { mode: "stand", expr: "desperate", blink: lidAt(t, 0), look: 1, headTilt: 0.3 };
    out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, WEDDING_SPOT[0] - 1, WEDDING_SPOT[1], WEDDING_SPOT[2], { side: false, mirror: false }, foReach, {}, 1));
  }
};

// Shot 3: Descent to Underworld
const shot3_descent = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const oy = ORPHEUS_Y(tau);

  // Orpheus walking down - expression darkens as he descends
  const walkPhase = (tau * 1.5) % 1;
  let expr: Expr = "determined";
  if (tau > 8) expr = "focused";
  if (tau > 15) expr = "stern";
  const fo: FrontOpts = { mode: "walk", expr, phase: walkPhase, blink: lidAt(t, 0), look: 0, lyre: true };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, 0, { side: false, mirror: false }, fo, { phase: walkPhase, mode: "walk", expr, blink: lidAt(t, 0), stomp: 0.8, stride: 1 }, 1));

  // Cave entrance darkness behind
  if (tau < 15) {
    out.fx.push({ key: `caveMouth`, cw: 600, ch: 800, draw: (p) => FxOrpheus.caveMouth(p), x: 0, y: 2, z: -10, w: 8, h: 10 });
  }

  // Shadows, spirits along the path - more numerous
  for (let i = 0; i < 10; i++) {
    const sy = -20 + i * 5 + hh(i) * 2;
    const fade = Math.max(0, 1 - Math.abs(oy - sy) / 20);
    if (fade > 0.05) {
      out.fx.push({ key: `shade${i}`, cw: 200, ch: 400, draw: (p) => FxOrpheus.shade(p, fade), x: (hh(i) - 0.5) * 5, y: sy + 1.6, z: 2, w: 1.5 * fade, h: 2.5 * fade, soft: true });
    }
  }

  // Stalactite drips
  for (let i = 0; i < 5; i++) {
    const dripProg = (t * 0.5 + i) % 1;
    if (dripProg > 0.8) {
      out.fx.push({ key: `drip${i}`, cw: 100, ch: 100, draw: (p) => {
        const u = 100 / 100;
        const y = 50 + dripProg * 50;
        p.ell(50, y, 3 * u, 8 * u, `rgba(100,150,200,${(1 - dripProg) * 0.8})`, 0);
      }, x: (hh(i) - 0.5) * 10, y: 10, z: (hh(i, 2) - 0.5) * 10, w: 0.5, h: 0.5 });
    }
  }
};

// Shot 4: Cerberus falls asleep
const shot4_cerberus = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const sleep = CERBERUS_SLEEP(tau);

  // Cerberus - three heads with staggered sleep
  const heads = ["left", "center", "right"] as const;
  heads.forEach((h, i) => {
    const headSleep = Math.max(0, sleep - i * 0.12);
    let expr: Expr = "alert";
    if (headSleep > 0.9) expr = "sleep";
    else if (headSleep > 0.6) expr = "drowsy";
    else if (headSleep > 0.2) expr = "calm";
    const fo: FrontOpts = { mode: "sit", expr, blink: headSleep > 0.8 ? 1 : (headSleep > 0.4 ? 0.5 : lidAt(t, 10 + i)), look: headSleep < 0.3 ? 1 : 0 };
    const hx = CERBERUS_POS[0] + (i - 1) * 1.5;
    out.places.push(person(cam, { i: 10 + i, draw: (p, o) => Cerberus(p, o, h), okey: `cerb_${h}` }, hx, CERBERUS_POS[1] + 1.5, CERBERUS_POS[2], { side: false, mirror: false }, fo, {}));
  });

  // Orpheus walking past - playing lyre
  const oy = ORPHEUS_Y(tau);
  const foO: FrontOpts = { mode: "walk", expr: "serene", phase: (tau * 1.5) % 1, blink: lidAt(t, 0), look: 0, lyre: true };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, -5, { side: false, mirror: false }, foO, { phase: (tau * 1.5) % 1, mode: "walk", expr: "serene", blink: lidAt(t, 0), stomp: 0.8, stride: 1 }));
  blob(out, 0, oy, -5);

  // Music notes putting heads to sleep - more visible
  if (sleep > 0 && sleep < 1) {
    for (let n = 0; n < 8; n++) {
      out.fx.push({ key: `sleepNote${n}`, cw: 220, ch: 260, draw: (p) => FxMusicNote(p, sleep), x: (hh(n) - 0.5) * 2, y: CERBERUS_POS[1] + 2.5, z: CERBERUS_POS[2] - 1, w: 0.35, h: 0.45, rot: 0.2 * Math.sin(t * 3 + n) });
    }
  }

  // Paw/heads drooping effect
  if (sleep > 0.3) {
    for (let i = 0; i < 3; i++) {
      const hx = CERBERUS_POS[0] + (i - 1) * 1.5;
      out.fx.push({ key: `headDrop${i}`, cw: 200, ch: 200, draw: (p) => {
        const u = 200 / 100;
        p.ell(100, 100, 80 * u, 60 * u, `rgba(100,50,50,${sleep * 0.4})`, 0);
      }, x: hx, y: CERBERUS_POS[1] + 0.5, z: CERBERUS_POS[2], w: 1.5, h: 1, soft: true });
    }
  }
};

// Shot 5: Throne room - Hades and Persephone, the deal
const shot5_throne = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const granted = tau >= HADES_GRANT;
  const grantProgress = granted ? Math.min(1, (tau - HADES_GRANT) / 3) : 0;

  // Hades on throne - more imposing
  let exprH: Expr = "stern";
  if (granted) exprH = grantProgress > 0.5 ? "nod" : "calm";
  const foH: FrontOpts = { mode: "sit", expr: exprH, blink: lidAt(t, 20), look: granted ? 1 : 0, headTilt: granted ? -0.1 : 0 };
  out.places.push(person(cam, { i: 20, draw: Hades, okey: "hades" }, THRONE_ROOM_CENTER[0] - 2, THRONE_ROOM_CENTER[1] + 2.5, THRONE_ROOM_CENTER[2], { side: false, mirror: false }, foH, {}));

  // Persephone
  let exprP: Expr = "pleading";
  if (granted) exprP = grantProgress > 0.5 ? "gentle" : "hopeful";
  const foP: FrontOpts = { mode: "sit", expr: exprP, blink: lidAt(t, 21), look: granted ? 1 : -1, headTilt: granted ? 0.1 : -0.1 };
  out.places.push(person(cam, { i: 21, draw: Persephone, okey: "persephone" }, THRONE_ROOM_CENTER[0] + 2, THRONE_ROOM_CENTER[1] + 2.5, THRONE_ROOM_CENTER[2], { side: false, mirror: false }, foP, {}));

  // Orpheus kneeling/playing - emotion shifts
  const oy = ORPHEUS_Y(tau);
  let exprO: Expr = "pleading";
  if (granted) exprO = grantProgress > 0.5 ? "relief" : "hopeful";
  const foO: FrontOpts = { mode: "play", expr: exprO, phase: (t * 0.5) % 1, blink: lidAt(t, 0), look: 0, lyre: true, headTilt: granted ? 0.1 : -0.1 };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, 5, { side: false, mirror: false }, foO, {}));
  blob(out, 0, oy, 5);

  // The condition text appearing: "DON'T LOOK BACK" - more dramatic
  if (granted && tau < HADES_GRANT + 4) {
    const appear = Math.min(1, (tau - HADES_GRANT) / 3);
    out.fx.push({ key: `condition${q(appear, 20)}`, cw: 800, ch: 200, draw: (p) => FxOrpheus.conditionText(p, appear), x: 0, y: THRONE_ROOM_CENTER[1] + 5, z: THRONE_ROOM_CENTER[2] - 2, w: 6 * appear, h: 1.5, soft: true });
  }

  // Glowing effect when granted
  if (granted) {
    out.fx.push({ key: `grantGlow`, cw: 400, ch: 400, draw: (p) => {
      const u = 400 / 100;
      const gr = p.g.createRadialGradient(200, 200, 0, 200, 200, 200);
      gr.addColorStop(0, `rgba(255,220,150,${grantProgress * 0.5})`);
      gr.addColorStop(1, `rgba(255,180,100,0)`);
      p.g.fillStyle = gr;
      p.g.fillRect(0, 0, 400, 400);
    }, x: 0, y: THRONE_ROOM_CENTER[1] + 2, z: THRONE_ROOM_CENTER[2] - 2, w: 10, h: 10, soft: true });
  }
};

// Shot 6: The walk up - wide establishing
const shot6_path = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const oy = ORPHEUS_Y(tau);
  const ey = EURYDICE_Y(tau);
  const light = LIGHT_LEVEL(tau);

  // Orpheus ahead - determined but glancing back slightly as doubt creeps in
  const walkPhase = (tau * 1.2) % 1;
  const doubt = DOUBT(tau);
  const foO: FrontOpts = { mode: "walk", expr: doubt > 0.3 ? "worried" : "focused", phase: walkPhase, blink: lidAt(t, 0), look: doubt > 0.4 ? -0.5 : 0, lyre: true, headTilt: doubt > 0.4 ? 0.15 : 0 };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, 5, { side: true, mirror: false }, foO, { phase: walkPhase, mode: "walk", expr: doubt > 0.3 ? "worried" : "focused", blink: lidAt(t, 0), stomp: 0.7, stride: 1 }));
  blob(out, 0, oy, 5);

  // Eurydice following behind - silent, patient
  const foE: FrontOpts = { mode: "walk", expr: "shadow", phase: walkPhase + 0.5, blink: lidAt(t, 1), look: 0 };
  out.places.push(person(cam, { i: 1, draw: Eurydice, okey: "eurydice" }, 0, ey + 1.6, 5, { side: true, mirror: false }, foE, { phase: walkPhase + 0.5, mode: "walk", expr: "shadow", blink: lidAt(t, 1), stomp: 0.7, stride: 1 }));
  blob(out, 0, ey, 5);

  // Path rocks, cavern walls
  for (let i = 0; i < 12; i++) {
    const ry = -42 + i * 4;
    out.fx.push({ key: `rock${i}`, cw: 200, ch: 200, draw: (p) => FxOrpheus.caveRock(p), x: (hh(i) - 0.5) * 6, y: ry, z: (hh(i, 2) - 0.5) * 4, w: 2.5, h: 2.5, flat: true });
  }

  // Faint light growing above - more dramatic
  if (light > 0.05) {
    out.fx.push({ key: `exitLight`, cw: 400, ch: 400, draw: (p) => FxOrpheus.exitLight(p, light), x: 0, y: 5, z: 5, w: 12 * light, h: 12 * light, soft: true });
  }

  // Light beams breaking through cracks
  if (light > 0.2) {
    for (let i = 0; i < 3; i++) {
      out.fx.push({ key: `lightBeam${i}`, cw: 200, ch: 800, draw: (p) => FxOrpheus.lightBeam(p, light), x: (i - 1) * 2, y: 2, z: (oy+ey)/2, w: 1.5, h: 8, soft: true, rot: 0.15 * (i - 1) });
    }
  }
};

// Shot 7: Closer on Orpheus, doubt building
const shot7_doubt = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const oy = ORPHEUS_Y(tau);
  const doubt = DOUBT(tau);

  // Orpheus close up - doubt showing in face, intensifying
  let expr: Expr = "focused";
  if (doubt > 0.8) expr = "tormented";
  else if (doubt > 0.5) expr = "desperate";
  else if (doubt > 0.25) expr = "worried";
  const fo: FrontOpts = {
    mode: "stand",
    expr,
    blink: lidAt(t, 0),
    look: doubt > 0.4 ? -1 : 0,
    headTilt: doubt > 0.5 ? 0.2 : 0
  };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, 5, { side: false, mirror: false }, fo, {}));
  blob(out, 0, oy, 5);

  // Eurydice behind in shadow - peaceful but fading
  const ey = EURYDICE_Y(tau);
  const foE: FrontOpts = { mode: "stand", expr: "peaceful", blink: lidAt(t, 1), look: 0 };
  out.places.push(person(cam, { i: 1, draw: Eurydice, okey: "eurydice" }, 0, ey + 1.6, 2, { side: false, mirror: false }, foE, {}));

  // Doubt visualization - dark tendrils intensifying
  if (doubt > 0.15) {
    out.fx.push({ key: `doubtAura`, cw: 400, ch: 600, draw: (p) => FxOrpheus.doubtAura(p, doubt), x: 0, y: oy + 1.6, z: 5, w: 2.5 * doubt, h: 3.5 * doubt, soft: true });
  }

  // Heartbeat effect - visual pulse
  if (doubt > 0.4) {
    const pulse = Math.sin(t * 15) * 0.1 * doubt;
    out.fx.push({ key: `heartbeat`, cw: 200, ch: 200, draw: (p) => {
      const u = 200 / 100;
      p.ell(100, 100, 60 * u * (1 + pulse), 60 * u * (1 + pulse), `rgba(180,30,50,${doubt * 0.3})`, 0);
    }, x: 0, y: oy + 1.6, z: 4, w: 1.5, h: 1.5, soft: true });
  }
};

// Shot 8: Light growing, Eurydice behind him
const shot8_light = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const oy = ORPHEUS_Y(tau);
  const ey = EURYDICE_Y(tau);
  const light = LIGHT_LEVEL(tau);

  // Two-shot from side - Orpheus hopeful but still cautious
  const walkPhase = (tau * 1.2) % 1;
  const foO: FrontOpts = { mode: "walk", expr: light > 0.6 ? "hopeful" : "focused", phase: walkPhase, blink: lidAt(t, 0), look: 0, lyre: true, headTilt: light > 0.6 ? 0.1 : 0 };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, -1, oy + 1.6, (oy+ey)/2, { side: true, mirror: false }, foO, { phase: walkPhase, mode: "walk", expr: light > 0.6 ? "hopeful" : "focused", blink: lidAt(t, 0), stomp: 0.7, stride: 1 }));

  // Eurydice becoming more visible as light grows
  const foE: FrontOpts = { mode: "walk", expr: light > 0.6 ? "peaceful" : "silent", phase: walkPhase + 0.5, blink: lidAt(t, 1), look: 0, headTilt: light > 0.7 ? 0.05 : 0 };
  out.places.push(person(cam, { i: 1, draw: Eurydice, okey: "eurydice" }, 1, ey + 1.6, (oy+ey)/2, { side: true, mirror: false }, foE, { phase: walkPhase + 0.5, mode: "walk", expr: light > 0.6 ? "peaceful" : "silent", blink: lidAt(t, 1), stomp: 0.7, stride: 1 }));

  blob(out, -1, oy, (oy+ey)/2);
  blob(out, 1, ey, (oy+ey)/2);

  // Light beams breaking through - more beams
  if (light > 0.25) {
    for (let i = 0; i < 5; i++) {
      out.fx.push({ key: `lightBeam${i}`, cw: 200, ch: 800, draw: (p) => FxOrpheus.lightBeam(p, light), x: (i - 2) * 1.5, y: 2, z: (oy+ey)/2, w: 1.2, h: 8, soft: true, rot: 0.12 * (i - 2) });
    }
  }

  // Particles in light
  if (light > 0.4) {
    for (let i = 0; i < 10; i++) {
      out.fx.push({ key: `lightDust${i}`, cw: 100, ch: 100, draw: (p) => {
        const u = 100 / 100;
        const x = 50 + Math.sin(t * 2 + i) * 30;
        const y = 50 + Math.cos(t * 1.5 + i) * 30;
        p.ell(x, y, 2 * u, 2 * u, `rgba(255,240,200,${light * 0.6})`, 0);
      }, x: (i - 2) * 1.5, y: 3, z: (oy+ey)/2, w: 1, h: 5, soft: true });
    }
  }
};

// Shot 9: The turn - close up on Orpheus face, he turns
const shot9_turn = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const oy = ORPHEUS_Y(tau);
  const turning = tau >= TURN_TAU;
  const turnProgress = turning ? Math.min(1, (tau - TURN_TAU) / 0.5) : 0;

  // Orpheus CU - the turn - progressive expressions
  let expr: Expr = "tormented";
  if (turning) {
    if (turnProgress < 0.2) expr = "desperate";
    else if (turnProgress < 0.5) expr = "horror";
    else expr = "agony";
  }
  const fo: FrontOpts = {
    mode: "stand",
    expr,
    blink: lidAt(t, 0),
    look: turning ? Math.min(1, turnProgress * 2) : -1,
    headTurn: turnProgress * 0.8,
    headTilt: turning && turnProgress > 0.3 ? -0.1 : 0
  };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, 5, { side: false, mirror: false }, fo, {}));
  blob(out, 0, oy, 5);

  // Eurydice behind - reaching, then fading
  const ey = EURYDICE_Y(tau);
  const foE: FrontOpts = { mode: "stand", expr: turning ? "reaching" : "silent", blink: lidAt(t, 1), look: 0, fade: turning ? turnProgress * 0.2 : 0 };
  out.places.push(person(cam, { i: 1, draw: Eurydice, okey: "eurydice" }, 0, ey + 1.6, 2, { side: false, mirror: false }, foE, {}));

  // The moment of turn - flash
  if (turning && turnProgress < 0.3) {
    out.fx.push({ key: `turnFlash${q(turnProgress, 20)}`, cw: 800, ch: 800, draw: (p) => FxOrpheus.turnFlash(p, turnProgress), x: 0, y: oy + 1.6, z: 3.5, w: 4, h: 4, soft: true });
  }

  // Shockwave effect at the moment of turning
  if (turning && turnProgress < 0.5) {
    const sw = 1 - turnProgress * 2;
    out.fx.push({ key: `turnShock`, cw: 400, ch: 400, draw: (p) => {
      const u = 400 / 100;
      p.ell(200, 200, 100 * u * sw, 100 * u * sw, `rgba(255,200,150,${sw * 0.5})`, 0);
      p.ell(200, 200, 150 * u * sw, 150 * u * sw, `rgba(255,150,100,${sw * 0.3})`, 0);
    }, x: 0, y: oy + 1.6, z: 3.5, w: 6 * sw, h: 6 * sw, soft: true });
  }
};

// Shot 10: Eurydice vanishing
const shot10_vanish = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const vanished = tau >= VANISH_TAU;
  const vanishProgress = vanished ? Math.min(1, (tau - VANISH_TAU) / 1.0) : 0;
  const oy = ORPHEUS_Y(tau);
  const ey = EURYDICE_Y(tau);

  if (!vanished) {
    // Eurydice reaching, starting to fade - progressive
    const fadeAmt = Math.min(0.4, Math.max(0, (tau - TURN_TAU) / 1.5));
    const foE: FrontOpts = { mode: "stand", expr: "reaching", blink: lidAt(t, 1), look: 1, fade: fadeAmt };
    out.places.push(person(cam, { i: 1, draw: Eurydice, okey: "eurydice" }, 0, ey + 1.6, 2, { side: false, mirror: false }, foE, {}));

    // Orpheus horror - intensifying
    const foO: FrontOpts = { mode: "stand", expr: "horror", blink: lidAt(t, 0), look: 1, headTilt: -0.2 };
    out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, 5, { side: false, mirror: false }, foO, {}));
  } else {
    // Eurydice dissolving - multiple stages
    out.fx.push({ key: `dissolve${q(vanishProgress, 30)}`, cw: 400, ch: 800, draw: (p) => FxDissolve(p, vanishProgress), x: 0, y: ey + 1.6, z: 2, w: 2, h: 3, soft: true });

    // Additional particle burst at start of vanish
    if (vanishProgress < 0.3) {
      for (let i = 0; i < 15; i++) {
        const angle = (i / 15) * Math.PI * 2;
        out.fx.push({ key: `vanishBurst${i}`, cw: 100, ch: 100, draw: (p) => {
          const u = 100 / 100;
          const r = vanishProgress * 100;
          const x = 50 + Math.cos(angle) * r;
          const y = 50 + Math.sin(angle) * r * 0.5;
          p.ell(x, y, 5 * u, 3 * u, `rgba(180,140,120,${(1 - vanishProgress) * 0.8})`, 0);
        }, x: 0, y: ey + 1.6, z: 2, w: 1, h: 1, soft: true });
      }
    }

    // Orpheus alone, devastated - deepening grief
    let exprO: Expr = "grief";
    if (vanishProgress > 0.5) exprO = "desperate";
    if (vanishProgress > 0.8) exprO = "agony";
    const foO: FrontOpts = { mode: "stand", expr: exprO, blink: lidAt(t, 0), look: 0, headTilt: vanishProgress > 0.6 ? 0.1 : 0 };
    out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, oy + 1.6, 5, { side: false, mirror: false }, foO, {}));
    blob(out, 0, oy, 5);
  }

  // Shadows pulling her back - more dramatic
  if (vanishProgress > 0.15 && vanishProgress < 1) {
    for (let i = 0; i < 5; i++) {
      out.fx.push({ key: `shadowPull${i}`, cw: 200, ch: 400, draw: (p) => FxOrpheus.shadowPull(p, vanishProgress), x: (hh(i) - 0.5) * 1.5, y: ey + 1, z: 2 - vanishProgress * 3, w: 1.2, h: 2.5, soft: true });
    }
  }
};

// Shot 11: Luckily/Unluckily - lyre in hands (golden light)
const shot11_lyre = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);

  // Orpheus holding lyre, golden light - shifting between sad and bitter
  const expr: Expr = tau < 135 ? "sad" : "melancholy";
  const fo: FrontOpts = { mode: "stand", expr, blink: lidAt(t, 0), look: 0, lyre: true, headTilt: tau > 135 ? -0.1 : 0 };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, 1.6, 0, { side: false, mirror: false }, fo, {}));
  blob(out, 0, 0, 0);

  // Lyre close up - glowing in golden light
  out.fx.push({ key: `lyreCU`, cw: 600, ch: 600, draw: (p) => FxLyre(p), x: 0.5, y: 1.4, z: -0.5, w: 1, h: 1 });

  // Golden glow around lyre
  out.fx.push({ key: `lyreGlow`, cw: 400, ch: 400, draw: (p) => {
    const u = 400 / 100;
    const gr = p.g.createRadialGradient(200, 200, 0, 200, 200, 200);
    gr.addColorStop(0, `rgba(255,220,150,0.6)`);
    gr.addColorStop(1, `rgba(255,180,50,0)`);
    p.g.fillStyle = gr;
    p.g.fillRect(0, 0, 400, 400);
  }, x: 0.5, y: 1.4, z: -0.5, w: 2, h: 2, soft: true });

  // Music notes from lyre - sad, falling
  for (let n = 0; n < 5; n++) {
    const age = ((t - n * 0.4 + hh(n)) % 2.5) / 2.5;
    out.fx.push({ key: `sadNote${n}`, cw: 220, ch: 260, draw: (p) => FxMusicNote(p, age, true), x: (hh(n) - 0.5) * 1.5, y: 1.6 + age * 2, z: -1, w: 0.2, h: 0.25, rot: 0.4 * Math.sin(age * 4 + n) });
  }
};

// Shot 12: Explanation - water boiling analogy (surface kitchen)
const shot12_analogy = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);

  // Pot on stove, steam rising
  out.fx.push({ key: `pot`, cw: 400, ch: 400, draw: (p) => FxOrpheus.pot(p), x: 0, y: 1.2, z: 0.5, w: 1.5, h: 1.5 });

  // Steam rising - lifts lid
  const steamProgress = Math.min(1, (tau - 137.7) / 5);
  out.fx.push({ key: `steam${q(steamProgress, 30)}`, cw: 300, ch: 500, draw: (p) => FxSteam(p, steamProgress), x: 0, y: 1.8, z: 0.5, w: 1.2, h: 2 * steamProgress, soft: true });

  // Lid lifting
  if (steamProgress > 0.4) {
    const lidLift = Math.min(1, (steamProgress - 0.4) * 1.67);
    out.fx.push({ key: `lid${q(lidLift, 20)}`, cw: 300, ch: 200, draw: (p) => FxOrpheus.lidLift(p, lidLift), x: 0, y: 2.0, z: 0.5, w: 1.2, h: 0.4 });
  }

  // Steam escaping - more dramatic
  if (steamProgress > 0.6) {
    out.fx.push({ key: `steamEscape`, cw: 400, ch: 400, draw: (p) => FxSteam(p, steamProgress, true), x: 0, y: 2.2, z: 0.5, w: 2.5, h: 2.5, soft: true });
  }

  // Kitchen environment
  out.fx.push({ key: `stove`, cw: 300, ch: 200, draw: (p) => {
    const u = 300 / 100;
    // Stove top
    p.poly([[50, 160], [250, 160], [250, 180], [50, 180]], "#3a3a3a", 3 * u);
    // Burners
    for (let i = 0; i < 4; i++) {
      const x = 80 + i * 45;
      p.ell(x, 170, 20 * u, 20 * u, "#2a2a2a", 2 * u);
      p.ell(x, 170, 15 * u, 15 * u, "#4a4a4a", 0);
    }
  }, x: 0, y: 0.5, z: 0.5, w: 2, h: 1, flat: true });
};

// Shot 13: Orpheus alone singing to trees
const shot13_alone = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);

  // Orpheus singing to trees - increasingly desperate
  const expr: Expr = tau < 144 ? "melancholy" : "desperate";
  const fo: FrontOpts = { mode: "play", expr, phase: (t * 0.4) % 1, blink: lidAt(t, 0), look: 0, lyre: true, headTilt: tau > 144 ? 0.1 : 0 };
  out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, TREES_POS[0], TREES_POS[1], TREES_POS[2], { side: false, mirror: false }, fo, {}));
  blob(out, TREES_POS[0], TREES_POS[1], TREES_POS[2]);

  // Trees not responding (upright, still) - more trees
  for (let i = 0; i < 6; i++) {
    out.fx.push({ key: `treeStill${i}`, cw: 400, ch: 800, draw: (p) => FxOrpheus.treeStill(p), x: TREES_POS[0] + (i - 2.5) * 3.5, y: 2, z: TREES_POS[2], w: 3, h: 6 });
  }

  // Music notes falling flat - more numerous, showing futility
  for (let n = 0; n < 8; n++) {
    const age = ((t - n * 0.35 + hh(n)) % 2.5) / 2.5;
    out.fx.push({ key: `flatNote${n}`, cw: 220, ch: 260, draw: (p) => FxMusicNote(p, 0, true), x: TREES_POS[0] + (hh(n) - 0.5) * 4, y: 2 + age * 3, z: TREES_POS[2] - 2, w: 0.2, h: 0.25, rot: 0.5 * Math.sin(t * 2 + n) });
  }

  // Wind blowing - trees still don't respond
  if (tau > 144) {
    for (let i = 0; i < 4; i++) {
      out.fx.push({ key: `windLeaf${i}`, cw: 200, ch: 200, draw: (p) => {
        const u = 200 / 100;
        const x = 50 + Math.sin(t * 3 + i) * 40;
        const y = 100 + Math.cos(t * 2.5 + i) * 60;
        p.ell(x, y, 8 * u, 5 * u, `rgba(150,200,100,${0.4 + 0.3 * Math.sin(t * 4 + i)})`, 0);
      }, x: TREES_POS[0] + (i - 1.5) * 4, y: 5, z: TREES_POS[2], w: 2, h: 4, soft: true });
    }
  }
};

// Shot 14: Maenads tear him apart, head floats downriver
const shot14_end = (id: number, t: number, cam: CamInfo, out: Stage) => {
  const tau = tauAt(id, t);
  const phase = (tau - 145.8) * 100; // slowed down time

  if (phase < 30) {
    // Maenads attacking - more dynamic
    for (let i = 0; i < 6; i++) {
      const mx = (hh(i) - 0.5) * 5;
      const mz = 25 - phase * 0.5;
      // Staggered attack
      const attackDelay = i * 2;
      const attackPhase = Math.max(0, phase - attackDelay);
      let expr: Expr = "fury";
      if (attackPhase > 10) expr = "agony";
      else if (attackPhase > 5) expr = "fury";
      const foM: FrontOpts = { mode: "stand", expr, blink: lidAt(t, 30 + i), look: 0, headTilt: attackPhase > 5 ? 0.2 : 0 };
      out.places.push(person(cam, { i: 30 + i, draw: Maenad, okey: `maenad${i}` }, mx, 1.6, mz, { side: false, mirror: false }, foM, {}));
      blob(out, mx, 0, mz);
    }

    // Orpheus being torn - agony
    const foO: FrontOpts = { mode: "stand", expr: "agony", blink: lidAt(t, 0), look: 0, headTilt: 0.2 };
    out.places.push(person(cam, { i: 0, draw: Orpheus, okey: "orpheus" }, 0, 1.6, 25, { side: false, mirror: false }, foO, {}));

    // Blood/splash effects
    if (phase > 15) {
      out.fx.push({ key: `bloodSplash`, cw: 300, ch: 300, draw: (p) => {
        const u = 300 / 100;
        for (let i = 0; i < 20; i++) {
          const angle = (i / 20) * Math.PI * 2;
          const r = (phase - 15) * 20;
          const x = 150 + Math.cos(angle) * r;
          const y = 150 + Math.sin(angle) * r * 0.5;
          p.ell(x, y, 5 * u, 3 * u, `rgba(180,30,30,${1 - (phase - 15) * 0.05})`, 0);
        }
      }, x: 0, y: 1.6, z: 25, w: 4, h: 4, soft: true });
    }
  } else if (phase < 70) {
    // Head floating in river - more detailed
    const headX = (phase - 30) * 0.2;
    const floatProgress = (phase - 30) / 40;
    out.fx.push({ key: `headFloat${q(floatProgress, 30)}`, cw: 300, ch: 300, draw: (p) => FxHeadFloat(p, floatProgress), x: headX, y: 0.5, z: 20 - (phase - 30) * 0.15, w: 0.8, h: 0.8 });

    // Still singing - music notes from head
    for (let n = 0; n < 5; n++) {
      out.fx.push({ key: `headNote${n}`, cw: 220, ch: 260, draw: (p) => FxMusicNote(p, 1), x: headX + (hh(n) - 0.5) * 0.5, y: 0.8 + (t * 0.5 + n) % 1, z: 20 - (phase - 30) * 0.15, w: 0.15, h: 0.2, rot: 0.2 * Math.sin(t * 3 + n) });
    }

    // Water ripples around head
    for (let r = 0; r < 3; r++) {
      out.fx.push({ key: `headRipple${r}`, cw: 200, ch: 200, draw: (p) => {
        const u = 200 / 100;
        const prog = (t * 2 + r) % 1;
        p.ell(100, 100, 50 * u * prog, 15 * u * prog, `rgba(100,150,200,${(1 - prog) * 0.4})`, 0);
      }, x: headX, y: 0.4, z: 20 - (phase - 30) * 0.15, w: 2, h: 1, flat: true });
    }
  } else {
    // Head floating away, fading - peaceful end
    const headX = 8 + (phase - 70) * 0.15;
    const fade = 1 - Math.min(1, (phase - 70) / 60);
    out.fx.push({ key: `headFade${q(fade, 30)}`, cw: 300, ch: 300, draw: (p) => FxHeadFloat(p, 1, fade), x: headX, y: 0.4, z: 15 - (phase - 70) * 0.1, w: 0.7, h: 0.7, soft: true });

    // Final music notes fading
    if (fade > 0.3) {
      for (let n = 0; n < 3; n++) {
        out.fx.push({ key: `finalNote${n}`, cw: 220, ch: 260, draw: (p) => FxMusicNote(p, fade, false), x: headX + (hh(n) - 0.5) * 0.3, y: 0.6 + (t * 0.3 + n) % 1, z: 15 - (phase - 70) * 0.1, w: 0.1, h: 0.15, rot: 0.1 * Math.sin(t * 2 + n) });
      }
    }

    // Final ripple
    out.fx.push({ key: `finalRipple`, cw: 300, ch: 300, draw: (p) => {
      const u = 300 / 100;
      const prog = (t * 0.5) % 1;
      p.ell(150, 150, 80 * u * prog, 25 * u * prog, `rgba(100,150,200,${fade * (1 - prog) * 0.4})`, 0);
    }, x: headX, y: 0.3, z: 15 - (phase - 70) * 0.1, w: 3 * fade, h: 1.5 * fade, flat: true, soft: true });
  }
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, b: any, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light;
  findSun(cam, SUN);

  switch (s.crowd) {
    case "nature": shot1_nature(id, t, cam, out); break;
    case "wedding": shot2_wedding(id, t, cam, out); break;
    case "descent": shot3_descent(id, t, cam, out); break;
    case "cerberus": shot4_cerberus(id, t, cam, out); break;
    case "throne": shot5_throne(id, t, cam, out); break;
    case "path":
      if (id === 6) shot6_path(id, t, cam, out);
      else if (id === 7) shot7_doubt(id, t, cam, out);
      else if (id === 8) shot8_light(id, t, cam, out);
      break;
    case "turn": shot9_turn(id, t, cam, out); break;
    case "vanish": shot10_vanish(id, t, cam, out); break;
    case "none":
      if (id === 11) shot11_lyre(id, t, cam, out);
      else if (id === 12) shot12_analogy(id, t, cam, out);
      break;
    case "alone": shot13_alone(id, t, cam, out); break;
    case "maenads": shot14_end(id, t, cam, out); break;
  }
  return out;
};

export { FPS };