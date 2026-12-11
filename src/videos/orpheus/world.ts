// The Orpheus world: Greek field, Underworld cavern, throne room, upward path, surface meadow.
// update(id, f, camera) poses everything for shot `id` at frame f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, Kit, kitClone } from "./build";
import { beam, bed, ctex, grassHD, stoneHD, cobbleHD, waterNear, waterFar, cloudHD } from "./paint";
import { Pen, fxSign } from "./toon";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, CamInfo } from "./cast";
import { FPS, SHOTS, ORPHEUS_Y, EURYDICE_Y, TURN_TAU, VANISH_TAU, DOUBT, LIGHT_LEVEL,
  CERBERUS_SLEEP, HADES_GRANT, V3, tauAt, GREECE_FIELD, WEDDING_SPOT, CAVE_ENTRANCE,
  THRONE_ROOM_CENTER, PATH_START, PATH_END, CERBERUS_POS, SURFACE_MEADOW, TREES_POS } from "./story";

// ---------------- assets ----------------
const KENNEY = ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_cone", "tree-high-round", "tree", "plant_bushLarge", "plant_bushDetailed",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass", "lily_large", "lantern", "cart", "stall-red",
  "stall-green", "stall-bench", "banner-red", "banner-green", "windmill", "canoe"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

// ---------------- constants ----------------
const DISC_R = 1200; // sky sphere radius
const SIGHT_MARGIN = 8; // frames to look ahead/behind for culling

// sun disc and halo textures
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});

// per-shot sun override
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {
  1: { az: 60, el: 50 },  // Greece field - bright daylight
  2: { az: 60, el: 50 },  // Wedding
  3: { az: 180, el: -15 }, // Descent - cavern glow
  4: { az: 180, el: -10 }, // Cerberus
  5: { az: 0, el: 5 },    // Throne room - dramatic backlight
  6: { az: 180, el: -5 }, // Path - dim glow from above
  7: { az: 180, el: 0 },  // Doubt closeup
  8: { az: 170, el: 10 }, // Light growing
  9: { az: 180, el: 5 },  // The turn
  10: { az: 180, el: 0 }, // Vanish
  11: { az: 6, el: 7 },   // Golden lyre
  12: { az: 75, el: 48 }, // Surface kitchen
  13: { az: 60, el: 50 }, // Greece field again
  14: { az: 60, el: 45 }, // Maenads/river
};

const smokeTex = () => ctex("smoke", 256, 256, (g) => {
  const p = new Pen(g);
  for (const [x, y, r, c] of [[90, 150, 60, "#8f8d96"], [150, 120, 70, "#a3a1aa"], [170, 165, 55, "#8f8d96"], [120, 100, 50, "#b4b2ba"]] as const) p.ell(x, y, r, r * 0.85, c, 0);
});

/** every lens position of the film looking at its subject */
const sightLines = (): { o: THREE.Vector3; d: THREE.Vector3; len: number }[] => {
  const out: { o: THREE.Vector3; d: THREE.Vector3; len: number; core: boolean }[] = [];
  for (const s of SHOTS) for (let f = s.a - SIGHT_MARGIN; f < s.b + SIGHT_MARGIN; f += 2) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    const fw = look.clone().sub(o), len = fw.length();
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
    for (const [sx, sy] of [[0, 0], [-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.4]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
  }
  return out;
};

type Mats = Record<string, THREE.Material>;

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#1a1020", 5, 80);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"greece" | "underworld" | "golden" | "surface", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere(); private frustum = new THREE.Frustum();
  private greeceField: THREE.Group;
  private weddingClearing: THREE.Group;
  private underworld: THREE.Group;
  private throneRoom: THREE.Group;
  private path: THREE.Group;
  private surfaceMeadow: THREE.Group;
  private riverStyx: THREE.Mesh;
  private caveEntrance: THREE.Mesh;

  constructor(kit: Kit) {
    const R = this.root, M: Mats = {};
    // ---- sky + light ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(DISC_R, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = {
      greece: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.greece.cloud)),
      underworld: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.underworld.cloud)),
      golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)),
      surface: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.surface.cloud)),
    };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.greece[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m);
      R.add(m);
    }

    // ---- materials ----
    M.grass = lam("grassHD", () => ({ map: grassHD() }));
    M.cobble = lam("cobbleHD", () => ({ map: cobbleHD() }));
    M.stone = lam("stone", () => ({ map: stoneHD("stone", ["#8a7a6a", "#7a6a5a", "#9a8a7a", "#6a5a4a"], "#5a4a3a") }));
    M.cavern = lam("cavern", () => ({ map: stoneHD("cavern", ["#3a2a3a", "#2a1a2a", "#4a3a4a", "#1a101a"], "#1a101a") }));
    M.throne = lam("throne", () => ({ map: stoneHD("throne", ["#2a1a3a", "#1a0a2a", "#3a2a4a", "#1a0a1a"], "#0a0a0a") }));
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#3d414c", specular: "#8a8a8a", shininess: 60 }), 0.15);
    M.gold = twoTone(new THREE.MeshPhongMaterial({ color: "#b8860b", specular: "#ffd700", shininess: 80 }), 0.1);
    M.wood = lam("wood", () => ({ map: beam() }));
    M.bed = lam("bed", () => ({ map: bed() }));
    M.sand = lam("sand", () => ({ color: "#e2c992" }));
    M.marble = lam("marble", () => ({ map: stoneHD("marble", ["#f0e8d8", "#e8e0d0", "#f8f0e0", "#e0d8c8"], "#c8c0b8") }));

    // ---- GREECE FIELD (shots 1, 13) ----
    this.greeceField = new THREE.Group();
    const gf = new Batch();
    // Ground - large grass plane
    gf.add(quadUp(-500, 500, -500, 500, 250, 250, 0), M.grass);
    // Trees around - more natural distribution
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * Math.PI * 2 + Math.random() * 0.3, r = 35 + Math.random() * 25;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r + 40;
      gf.add(boxGeo(V(x - 1, -0.5, z - 1), V(x + 1, 10 + Math.random() * 5, z + 1)), M.wood);
      gf.add(boxGeo(V(x - 4, 8 + Math.random() * 4, z - 4), V(x + 4, 16 + Math.random() * 4, z + 4)), M.grass);
    }
    // Bushes and flowers
    for (let i = 0; i < 150; i++) {
      const angle = Math.random() * Math.PI * 2, r = 10 + Math.random() * 70;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r + 40;
      const h = 0.3 + Math.random() * 0.6;
      gf.add(boxGeo(V(x - 0.15, 0.05, z - 0.15), V(x + 0.15, h, z + 0.15)), M.grass);
    }
    // River in distance with more detail
    gf.add(quadUp(-500, 500, 80, 120, 250, 10, -0.5), M.bed);
    // Rocks near river
    for (let i = 0; i < 20; i++) {
      const x = (Math.random() - 0.5) * 900, z = 85 + Math.random() * 30;
      gf.add(boxGeo(V(x - 0.5, -0.3, z - 0.5), V(x + 0.5, 0.4, z + 0.5)), M.stone);
    }
    gf.build(this.greeceField);
    R.add(this.greeceField);

    // ---- WEDDING CLEARING (shot 2) ----
    this.weddingClearing = new THREE.Group();
    const wc = new Batch();
    wc.add(quadUp(-100, 100, -100, 100, 50, 50, 0), M.grass);
    // Wedding arch - more detailed
    wc.add(boxGeo(V(-5, 0, -3), V(-3, 7, 3)), M.wood);
    wc.add(boxGeo(V(3, 0, -3), V(5, 7, 3)), M.wood);
    wc.add(boxGeo(V(-5, 6.5, -3), V(5, 7, 3)), M.wood);
    // Arch decorations - flowers
    for (let i = 0; i < 20; i++) {
      const x = -5 + (i / 20) * 10, z = (Math.random() - 0.5) * 2;
      wc.add(boxGeo(V(x - 0.2, 6.5, z - 0.2), V(x + 0.2, 7.2, z + 0.2)), M.grass);
    }
    // Aisle flowers
    for (let i = 0; i < 30; i++) {
      const angle = (i / 30) * Math.PI * 2, r = 3 + Math.random() * 5;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      wc.add(boxGeo(V(x - 0.2, 0.1, z - 0.2), V(x + 0.2, 0.6, z + 0.2)), M.grass);
    }
    // More flowers around clearing
    for (let i = 0; i < 80; i++) {
      const angle = Math.random() * Math.PI * 2, r = 8 + Math.random() * 12;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      const h = 0.3 + Math.random() * 0.5;
      wc.add(boxGeo(V(x - 0.15, 0.1, z - 0.15), V(x + 0.15, h, z + 0.15)), M.grass);
    }
    wc.build(this.weddingClearing);
    R.add(this.weddingClearing);

    // ---- UNDERWORLD / CAVERN (shots 3, 4) ----
    this.underworld = new THREE.Group();
    const uw = new Batch();
    // Cavern floor - larger
    uw.add(quadUp(-500, 500, -500, 500, 250, 250, -2), M.cavern);
    // Stalactites - more natural
    for (let i = 0; i < 80; i++) {
      const x = (Math.random() - 0.5) * 800, z = (Math.random() - 0.5) * 800;
      const h = 3 + Math.random() * 20;
      const geo = new THREE.ConeGeometry(0.4 + Math.random() * 0.6, h, 8);
      uw.add(geo, M.cavern, new THREE.Matrix4().makeTranslation(x, 22, z));
    }
    // Stalagmites
    for (let i = 0; i < 60; i++) {
      const x = (Math.random() - 0.5) * 800, z = (Math.random() - 0.5) * 800;
      const h = 2 + Math.random() * 15;
      const geo = new THREE.ConeGeometry(0.5 + Math.random() * 0.5, h, 8);
      uw.add(geo, M.cavern, new THREE.Matrix4().makeTranslation(x, -2 + h, z));
    }
    // Path down - winding
    for (let i = 0; i < 50; i++) {
      const t = i / 50;
      const y = -2 + t * -20;
      const angle = t * Math.PI * 3;
      const r = 10 - t * 5;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r - 50;
      uw.add(boxGeo(V(x - 2.5, y - 0.5, z - 2.5), V(x + 2.5, y + 0.5, z + 2.5)), M.cobble);
    }
    // River Styx - wider and more atmospheric
    const styxGeo = quadUp(-15, 15, -400, -30, 7, 200, -1.8);
    const styxMat = new THREE.MeshLambertMaterial({ color: 0x0a0812, transparent: true, opacity: 0.6 });
    this.riverStyx = new THREE.Mesh(styxGeo, styxMat);
    this.riverStyx.receiveShadow = true;
    this.underworld.add(this.riverStyx);
    // Cave entrance - more detailed
    const caveGeo = new THREE.BufferGeometry();
    caveGeo.setAttribute("position", new THREE.Float32BufferAttribute([
      -15, -2, -15,  15, -2, -15,  15, 20, -15,  -15, -2, -15,  15, 20, -15,  -15, 20, -15,
      -15, -2, 15,  15, -2, 15,  15, 20, 15,  -15, -2, 15,  15, 20, 15,  -15, 20, 15
    ], 3));
    caveGeo.setAttribute("normal", new THREE.Float32BufferAttribute([
      0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
      0,0,1, 0,0,1, 0,0,1, 0,0,1, 0,0,1, 0,0,1
    ], 3));
    caveGeo.setAttribute("uv", new THREE.Float32BufferAttribute([0,0, 1,0, 1,1, 0,0, 1,1, 0,1, 0,0, 1,0, 1,1, 0,0, 1,1, 0,1], 2));
    this.caveEntrance = new THREE.Mesh(caveGeo, M.cavern);
    this.caveEntrance.position.set(0, 9, -15);
    this.underworld.add(this.caveEntrance);
    // Glowing crystals in cavern
    for (let i = 0; i < 30; i++) {
      const x = (Math.random() - 0.5) * 600, z = (Math.random() - 0.5) * 600;
      const y = -1.5 + Math.random() * 3;
      const geo = new THREE.ConeGeometry(0.3, 1.5, 6);
      const mat = new THREE.MeshBasicMaterial({ color: 0x8844aa, transparent: true, opacity: 0.6 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.layers.set(NOINK);
      this.underworld.add(m);
    }
    uw.build(this.underworld);
    R.add(this.underworld);

    // ---- THRONE ROOM (shot 5) ----
    this.throneRoom = new THREE.Group();
    const tr = new Batch();
    // Floor - larger
    tr.add(quadUp(-80, 80, -80, 80, 40, 40, -2), M.marble);
    // Pillars - more and taller
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const x = Math.cos(angle) * 60, z = Math.sin(angle) * 60;
      tr.add(boxGeo(V(x - 2, -2, z - 2), V(x + 2, 25, z + 2)), M.throne);
      // Capital
      tr.add(boxGeo(V(x - 3, 24, z - 3), V(x + 3, 25, z + 3)), M.gold);
      // Base
      tr.add(boxGeo(V(x - 2.5, -2, z - 2.5), V(x + 2.5, -1, z + 2.5)), M.gold);
    }
    // Thrones - more imposing
    tr.add(boxGeo(V(-12, -2, -8), V(-4, 8, 8)), M.throne);
    tr.add(boxGeo(V(4, -2, -8), V(12, 8, 8)), M.throne);
    // Throne backs
    tr.add(boxGeo(V(-13, 8, -8), V(-3, 15, -7)), M.throne);
    tr.add(boxGeo(V(3, 8, -8), V(13, 15, -7)), M.throne);
    // Back wall
    tr.add(boxGeo(V(-80, -2, -80), V(80, 30, -79)), M.throne);
    // Side walls
    tr.add(boxGeo(V(-80, -2, -80), V(-79, 30, 80)), M.throne);
    tr.add(boxGeo(V(79, -2, -80), V(80, 30, 80)), M.throne);
    // Steps up to thrones
    for (let i = 0; i < 5; i++) {
      tr.add(boxGeo(V(-15, -2 + i * 0.8, -10 + i * 1.5), V(15, -1.2 + i * 0.8, -8 + i * 1.5)), M.marble);
    }
    tr.build(this.throneRoom);
    R.add(this.throneRoom);

    // ---- UPWARD PATH (shots 6, 7, 8) ----
    this.path = new THREE.Group();
    const up = new Batch();
    // Spiraling path up - more detailed
    for (let i = 0; i < 200; i++) {
      const t = i / 200;
      const y = -45 + t * 50;
      const angle = t * Math.PI * 4; // two full spirals
      const r = 15 - t * 3; // narrowing toward top
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      up.add(boxGeo(V(x - 2, y - 0.5, z - 2), V(x + 2, y + 0.3, z + 2)), M.cavern);
      // Side walls - more frequent
      if (i % 3 === 0) {
        const wx = Math.cos(angle) * (r + 3), wz = Math.sin(angle) * (r + 3);
        up.add(boxGeo(V(wx - 0.5, y - 0.5, wz - 0.5), V(wx + 0.5, y + 8, wz + 0.5)), M.cavern);
        const wx2 = Math.cos(angle) * (r - 7), wz2 = Math.sin(angle) * (r - 7);
        up.add(boxGeo(V(wx2 - 0.5, y - 0.5, wz2 - 0.5), V(wx2 + 0.5, y + 8, wz2 + 0.5)), M.cavern);
      }
      // Steps
      if (i % 8 === 0) {
        up.add(boxGeo(V(x - 2.5, y + 0.3, z - 2.5), V(x + 2.5, y + 0.8, z + 2.5)), M.cobble);
      }
    }
    // Light at top - more dramatic
    const lightGeo = new THREE.SphereGeometry(8, 24, 24);
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff8e0, transparent: true, opacity: 0.4 });
    const lightMesh = new THREE.Mesh(lightGeo, lightMat);
    lightMesh.position.set(0, 8, 5);
    lightMesh.layers.set(NOINK);
    this.path.add(lightMesh);
    // Additional light rays
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const geo = new THREE.ConeGeometry(2, 30, 8);
      const mat = new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.08 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(angle) * 4, 8, Math.sin(angle) * 4 + 5);
      m.rotation.x = -Math.PI / 2;
      m.layers.set(NOINK);
      this.path.add(m);
    }
    up.build(this.path);
    R.add(this.path);

    // ---- SURFACE MEADOW (shots 11, 12, 14) ----
    this.surfaceMeadow = new THREE.Group();
    const sm = new Batch();
    sm.add(quadUp(-500, 500, -500, 500, 250, 250, 0), M.grass);
    // Trees - more natural
    for (let i = 0; i < 35; i++) {
      const angle = (i / 35) * Math.PI * 2 + Math.random() * 0.2, r = 45 + Math.random() * 40;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      const h = 12 + Math.random() * 6;
      sm.add(boxGeo(V(x - 1, -0.5, z - 1), V(x + 1, h, z + 1)), M.wood);
      sm.add(boxGeo(V(x - 5, h - 2, z - 5), V(x + 5, h + 4, z + 5)), M.grass);
    }
    // Bushes and flowers
    for (let i = 0; i < 200; i++) {
      const angle = Math.random() * Math.PI * 2, r = 10 + Math.random() * 100;
      const x = Math.cos(angle) * r, z = Math.sin(angle) * r;
      const h = 0.3 + Math.random() * 0.7;
      sm.add(boxGeo(V(x - 0.15, 0.05, z - 0.15), V(x + 0.15, h, z + 0.15)), M.grass);
    }
    // River - wider
    sm.add(quadUp(-500, 500, -50, 50, 250, 25, -0.5), M.bed);
    // River rocks
    for (let i = 0; i < 50; i++) {
      const x = (Math.random() - 0.5) * 900, z = -40 + Math.random() * 80;
      sm.add(boxGeo(V(x - 0.5, -0.3, z - 0.5), V(x + 0.5, 0.4, z + 0.5)), M.stone);
    }
    sm.build(this.surfaceMeadow);
    R.add(this.surfaceMeadow);

    // ---- kitchen for shot 12 ----
    const kitchen = new THREE.Group();
    const kitc = new Batch();
    kitc.add(quadUp(-5, 5, -5, 5, 5, 5, 0), M.stone);
    // Stove
    kitc.add(boxGeo(V(-2, 0, -1), V(2, 1.5, 1)), M.iron);
    // Pot on stove
    const potGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.6, 16);
    const potMesh = new THREE.Mesh(potGeo, M.iron);
    potMesh.position.set(0, 1.8, 0);
    kitchen.add(potMesh);
    kitc.build(kitchen);
    R.add(kitchen);
    this.surfaceMeadow.add(kitchen);

    // ---- FOREGROUND PROPS (from story.ts FOREGROUND) ----
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }

    // Chimney smoke
    const smokeT = smokeTex();
    for (const [top, n] of [[[-22, 30, -77], 7], [[-80, 24, 93], 6]] as const)
      for (let k = 0; k < n; k++) {
        const mat = new THREE.MeshLambertMaterial({ map: smokeT, transparent: true, depthWrite: false });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        m.layers.set(NOINK);
        this.fgs.push({ o: m, a: 0, b: TOTAL }); // always visible, animated in update
        m.position.set(top[0] - k * 2, top[1] + k * 2, top[2]); R.add(m);
      }
  }

  /** camera-relative sun, frozen per shot */
  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const ss = s as ShotDef & { sunAz?: number; sunEl?: number };
    const az = THREE.MathUtils.degToRad(ss.sunAz ?? SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(ss.sunEl ?? SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    // ---- camera ----
    const cc = camAt(id, f);
    cam.position.set(...cc.pos); cam.up.set(0, 1, 0); cam.lookAt(...cc.look); cam.rotateZ(cc.roll);
    cam.fov = cc.fov; cam.near = 0.2; cam.far = 2000; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...cc.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    // ---- sky, fog, sun disc + halo, clouds ----
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    // ---- visibility of location groups ----
    this.greeceField.visible = (s.crowd === "nature" || s.crowd === "alone") && id !== 2;
    this.weddingClearing.visible = s.crowd === "wedding";
    this.underworld.visible = (s.crowd === "descent" || s.crowd === "cerberus");
    this.throneRoom.visible = s.crowd === "throne";
    this.path.visible = s.crowd === "path";
    this.surfaceMeadow.visible = (s.light === "surface" || s.light === "golden") && (s.crowd === "none" || s.crowd === "maenads");
    this.riverStyx.visible = (s.crowd === "descent" || s.crowd === "cerberus");
    this.caveEntrance.visible = (s.crowd === "descent");
    // ---- foreground framing objects ----
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- smoke ----
    for (const sm of this.fgs) {
      const o = sm.o as THREE.Mesh | null;
      if (!o || !(o instanceof THREE.Mesh) || !o.geometry || o.geometry.type !== "PlaneGeometry") continue;
      if (!o.visible) continue;
      const u = (t * 0.11 + (sm.a % 1)) % 1, sz = 3 + u * 9;
      o.position.set(o.position.x - u * 18, o.position.y + u * 13 + u * u * 4, o.position.z + u * 3);
      o.scale.set(sz, sz, 1); o.quaternion.copy(cam.quaternion);
      const mat = o.material as THREE.MeshLambertMaterial | THREE.MeshLambertMaterial[];
      if (Array.isArray(mat)) {
        mat.forEach(m => m.opacity = 0.85 * (1 - u) ** 1.2);
      } else {
        mat.opacity = 0.85 * (1 - u) ** 1.2;
      }
    }
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const camInfo: CamInfo = { pos: cam.position, right, sun: sunDir };
    const st = stage(id, t, null, camInfo);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (p.geo !== "swing" && !this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = p.geo === "swing" ? true : L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e = this.fx(fi++);
      e.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e.use(!!p.soft);
      e.mesh.visible = true;
      e.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e.mesh.quaternion.copy(cam.quaternion); e.mesh.rotateZ(p.rot ?? 0); }
      e.mesh.scale.set(p.w, p.h, 1);
      fused.push(e);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e of fused) e.bind();
    return focus;
  }
}

// Helper imports from story.ts
import { camAt, ShotDef, FOREGROUND, TOTAL } from "./story";

// horizontal quad facing up
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}