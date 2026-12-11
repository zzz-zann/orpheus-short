// Light presets per time of day. The sun is CAMERA-RELATIVE and frozen per shot (world.ts update()):
// az = degrees from the shot camera's forward axis (0 = sun straight ahead = backlight, +90 = screen right,
// 180 = behind camera), el = elevation. lit/shade/lift are LINEAR RGB multipliers for shade.ts (may exceed 1).
// Field names follow lighting.md 9.1 exactly (the CHAR and POST agents read them); values are tuned on renders.
type C3 = [number, number, number];
export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;      // world two-tone (shade.ts)
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3; // character cards (cast.ts)
  blob: C3; actorShadow: boolean;                                                    // contact blobs / card shadows
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string; // depth.md 6.5
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;         // three lights (unpatched mats only)
  bias: number; normalBias: number;
};
export const LIGHTS: Record<"greece" | "underworld" | "golden" | "surface", LightPreset> = {
  greece: {
    az: 75, el: 48,
    lit: [1.58, 1.5, 1.33], shade: [0.3, 0.29, 0.36], lift: [0.05, 0.06, 0.11], lambert: 0.35, sideK: 0.84, term: 0.2,
    charTint: [1.0, 0.94, 0.92], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.2, sideTint: [0.92, 0.90, 0.96],
    blob: [0.62, 0.58, 0.58], actorShadow: false,
    top: "#3e7fd2", hor: "#b8d0ec", skyCurve: [0.0, 0.5, 0.6], fog: "#b8d0ec", fogNear: 25, fogFar: 300, sunDisc: "#000000",
    sunCol: "#fff3e0", sunI: 2.8, sky: "#dcecff", ground: "#b49a78", hemiI: 0.55,
    bias: -0.00025, normalBias: 0.015,
  },
  underworld: {
    az: 180, el: -10,  // dim light from below/behind - cavern glow
    lit: [1.2, 0.8, 0.5], shade: [0.12, 0.08, 0.18], lift: [0.03, 0.03, 0.08], lambert: 0.3, sideK: 0.7, term: 0.18,
    charTint: [0.95, 0.75, 0.55], charShade: 0.88, charGrad: 0.12, bodyGrad: 0.25, sideTint: [0.85, 0.75, 0.9],
    blob: [0.45, 0.4, 0.5], actorShadow: false,
    top: "#1a1020", hor: "#4a3a5a", skyCurve: [0.0, 0.3, 0.5], fog: "#1a1020", fogNear: 8, fogFar: 100, sunDisc: "#000000",
    sunCol: "#ff8844", sunI: 1.2, sky: "#2a1a3a", ground: "#2a1a2a", hemiI: 0.4,
    bias: -0.0001, normalBias: 0.01,
  },
  golden: {
    az: 6, el: 7,
    lit: [2.2, 0.9, 0.3], shade: [0.18, 0.12, 0.25], lift: [0.05, 0.04, 0.15], lambert: 0.4, sideK: 0.9, term: 0.05,
    charTint: [1.0, 0.85, 0.6], charShade: 0.85, charGrad: 0.08, bodyGrad: 0.2, sideTint: [0.9, 0.85, 0.98],
    blob: [0.85, 0.8, 1.0], actorShadow: true,
    top: "#8a5f9c", hor: "#ffdeaa", skyCurve: [0.05, 0.6, 1.0], fog: "#ffc89a", fogNear: 60, fogFar: 420, sunDisc: "#ffe8c0",
    sunCol: "#ffcc6e", sunI: 7.0, sky: "#e8c0c8", ground: "#9a7a6a", hemiI: 0.6,
    bias: -0.0008, normalBias: 0.04,
  },
  surface: {
    az: 75, el: 48,
    lit: [1.5, 1.4, 1.2], shade: [0.35, 0.33, 0.4], lift: [0.06, 0.07, 0.12], lambert: 0.35, sideK: 0.85, term: 0.18,
    charTint: [1.0, 0.96, 0.94], charShade: 0.85, charGrad: 0.06, bodyGrad: 0.18, sideTint: [0.93, 0.91, 0.97],
    blob: [0.65, 0.6, 0.6], actorShadow: false,
    top: "#4a8fd8", hor: "#cce0f5", skyCurve: [0.0, 0.5, 0.6], fog: "#cce0f5", fogNear: 30, fogFar: 400, sunDisc: "#000000",
    sunCol: "#fff5e8", sunI: 3.0, sky: "#e8f4ff", ground: "#c8b8a0", hemiI: 0.6,
    bias: -0.00025, normalBias: 0.015,
  },
};

/** world-only look per light (sky stops by elevation in degrees, river colours, cloud palette). All colours are
 *  ON-SCREEN targets under the current PBR-Neutral tone map; world.ts pre-inverts the tone map (shade.ts untone). */
export type WorldLook = {
  sky: { c: string[]; e: number[] };                         // 5 stops: c[i] at elevation e[i] (deg), smoothstep between
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;                                                 // shade.ts uBounce: albedo x bounce on shaded faces turned to the lens
  sat: number;                                                // shade.ts uSat: world albedo saturation (1 = as painted)
  cloud: { lit: string; mid: string; shade: string };
};
export const LOOK: Record<"greece" | "underworld" | "golden" | "surface", WorldLook> = {
  greece: {
    sky: { c: ["#b8d0ec", "#9cbfea", "#6a9fe0", "#4f8cdb", "#3373cc"], e: [0, 3, 8, 16, 40] },
    water: { near: "#22a7b6", mid: "#167fb2", far: "#1a5596", crest: "#7ddfe8", trough: "#0e4a80", glint: "#ffffff", shade: [0.5, 0.56, 0.72] },
    cloud: { lit: "#fbf8f1", mid: "#e1e5f3", shade: "#c3cbe9" },
    bounce: [0, 0, 0],
    sat: 1.08,
  },
  underworld: {
    sky: { c: ["#1a1020", "#2a1a3a", "#3d2a4a", "#2a1a3a", "#1a1020"], e: [0, 5, 15, 30, 45] },
    water: { near: "#0a0812", mid: "#1a142a", far: "#0a0812", crest: "#3a2a5a", trough: "#05030a", glint: "#4a3a6a", shade: [0.3, 0.25, 0.45] },
    cloud: { lit: "#3a2a5a", mid: "#2a1a3a", shade: "#1a1020" },
    bounce: [0.05, 0.03, 0.08],
    sat: 0.7,
  },
  golden: {
    sky: { c: ["#ffc47c", "#f7ae78", "#e8967c", "#c4848e", "#8a6f8a"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e3a6e", mid: "#355f96", far: "#d4a48e", crest: "#d9a088", trough: "#16294f", glint: "#ffe2b0", shade: [0.42, 0.46, 0.72] },
    cloud: { lit: "#ffd2a8", mid: "#f2a08f", shade: "#a98fc4" },
    bounce: [0.04, 0.02, 0.0],
    sat: 1.1,
  },
  surface: {
    sky: { c: ["#cce0f5", "#a8d0f0", "#7ab8e8", "#5a9dd8", "#3a85cc"], e: [0, 3, 8, 16, 40] },
    water: { near: "#2aa8c8", mid: "#1e8db8", far: "#1a6aa8", crest: "#8aefe8", trough: "#125a90", glint: "#ffffff", shade: [0.5, 0.56, 0.72] },
    cloud: { lit: "#fefefe", mid: "#e8f0f8", shade: "#c8d8e8" },
    bounce: [0, 0, 0],
    sat: 1.1,
  },
};