// Timeline of the Orpheus short: shots timed to the voice words (words.json),
// story physics (path climb, doubt build, turn moment, vanish) and the camera grammar
// measured in the reference study: continuous slow push-ins; symmetric ease-in-out moves ~23 f;
// big reframes are cuts; impacts are 7-frame kicks that flip sign every frame; no hand-held float.
export const FPS = 30;
export const TOTAL = 2160; // 72 seconds at 30 fps
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const easeIn = (u: number) => clamp01(u) ** 4;
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// ---------------- story physics (tau = story time in seconds) ----------------
// Path climb: Orpheus walks up from Underworld (y = -50) to surface (y = 0)
// tau 0 = start of descent, tau ~50 = exit surface
export const ORPHEUS_Y = (tau: number) => lin([[0, -50], [12, -45], [25, -25], [38, -5], [48, 0], [50, 2]], tau);
export const EURYDICE_Y = (tau: number) => ORPHEUS_Y(tau) - 3; // she follows 3m behind
export const TURN_TAU = 47.2; // moment he turns (10 steps from surface = ~3m at 0.3m/step)
export const VANISH_TAU = 48.5; // she vanishes after the turn
export const DOUBT = (tau: number) => lin([[25, 0], [35, 0.3], [42, 0.6], [TURN_TAU, 1.0], [VANISH_TAU, 1.0]], tau); // 0-1 doubt level
export const LIGHT_LEVEL = (tau: number) => lin([[0, 0.05], [20, 0.15], [35, 0.4], [45, 0.8], [48, 1.0]], tau); // Underworld -> surface light

// Cerberus sleep phase
export const CERBERUS_SLEEP = (tau: number) => tau > 13.5 && tau < 17 ? (tau - 13.5) / 3.5 : (tau >= 17 ? 1 : 0);

// Hades/Persephone reaction
export const HADES_GRANT = 16.8; // tau when Hades nods yes

// ---------------- shots ----------------
export type Light = "greece" | "underworld" | "golden" | "surface";
export type Crowd = "nature" | "wedding" | "descent" | "cerberus" | "throne" | "path" | "turn" | "vanish" | "alone" | "maenads" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number };
export const SHOTS: ShotDef[] = [
  // Hook: Orpheus playing, nature responds (trees bend, river stops)
  { id: 1, a: 0, b: 120, light: "greece", crowd: "nature", tau: (t) => t * 0.3 },
  // Wedding day, snake bite
  { id: 2, a: 120, b: 240, light: "greece", crowd: "wedding", tau: (t) => 3.6 + (t - 120) * 0.25 },
  // Descent to Underworld
  { id: 3, a: 240, b: 420, light: "underworld", crowd: "descent", tau: (t) => 6.6 + (t - 240) * 0.15 },
  // Cerberus falls asleep
  { id: 4, a: 420, b: 510, light: "underworld", crowd: "cerberus", tau: (t) => 33.6 + (t - 420) * 0.1 },
  // Hades/Persephone throne room - the deal
  { id: 5, a: 510, b: 720, light: "underworld", crowd: "throne", tau: (t) => 42.6 + (t - 510) * 0.08 },
  // The walk up - wide establishing
  { id: 6, a: 720, b: 900, light: "underworld", crowd: "path", tau: (t) => 59.4 + (t - 720) * 0.12 },
  // Closer on Orpheus walking, doubt building
  { id: 7, a: 900, b: 1080, light: "underworld", crowd: "path", tau: (t) => 81.0 + (t - 900) * 0.1 },
  // Light growing, Eurydice behind him
  { id: 8, a: 1080, b: 1260, light: "underworld", crowd: "path", tau: (t) => 99.0 + (t - 1080) * 0.08 },
  // The turn - close up on Orpheus face
  { id: 9, a: 1260, b: 1350, light: "underworld", crowd: "turn", tau: (t) => 113.4 + (t - 1260) * 0.12 },
  // Eurydice vanishing - her POV / wide
  { id: 10, a: 1350, b: 1440, light: "underworld", crowd: "vanish", tau: (t) => 124.2 + (t - 1350) * 0.1 },
  // Luckily/Unluckily - lyre in hands
  { id: 11, a: 1440, b: 1530, light: "golden", crowd: "none", tau: (t) => 133.2 + (t - 1440) * 0.05 },
  // Explanation - water boiling analogy (surface world)
  { id: 12, a: 1530, b: 1680, light: "surface", crowd: "none", tau: (t) => 137.7 + (t - 1530) * 0.03 },
  // Orpheus alone singing to trees
  { id: 13, a: 1680, b: 1860, light: "greece", crowd: "alone", tau: (t) => 142.2 + (t - 1680) * 0.02 },
  // Maenads tear him apart, head floats downriver
  { id: 14, a: 1860, b: 2160, light: "greece", crowd: "maenads", tau: (t) => 145.8 + (t - 1860) * 0.01 },
];

/** crossfades (frames) at place/time changes */
export const XFADE: Record<number, number> = { 2: 8, 3: 8, 4: 6, 5: 8, 6: 6, 7: 6, 8: 6, 9: 4, 10: 6, 11: 8, 12: 8, 13: 8, 14: 8 };
/** white flash after hook? Not needed for this story - no absurd fact flash */
export const FLASH_AT = -1;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** layers to draw at frame f: base shot, plus the next shot fading in during a crossfade */
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// Key positions in the world
export const GREECE_FIELD: V3 = [0, 0, 50]; // Orpheus playing in field
export const WEDDING_SPOT: V3 = [20, 0, 40]; // wedding clearing
export const CAVE_ENTRANCE: V3 = [0, 0, -10]; // cave to Underworld
export const THRONE_ROOM_CENTER: V3 = [0, -40, 0]; // Hades throne
export const PATH_START: V3 = [0, -45, 5]; // start of upward path
export const PATH_END: V3 = [0, 2, 5]; // surface exit
export const CERBERUS_POS: V3 = [0, -42, -15];
export const RIVER_STYX: V3 = [0, -30, -20];
export const SURFACE_MEADOW: V3 = [0, 5, 30];
export const TREES_POS: V3 = [-15, 0, 40];

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });
const rolled = (s: (f: number) => Shot, roll: number) => (f: number): Shot => ({ ...s(f), roll });

// ---- framings (f -> camera); each pushes in from the frame its key starts ----
// Shot 1: Hook - Orpheus playing, nature responds
// Wide 3/4 of Orpheus -> trees bending CU -> river stopping CU
const S1a = (f: number) => { const tau = tauAt(1, f); return dolly([8, 2, 58], [0, 1.6, 50], pushK(f, 0, 0.002), { fov: 42 }); };
const S1b = (f: number) => { return dolly([-12, 3, 42], [-15, 4, 40], pushK(f, 40, 0.003), { fov: 36 }); }; // tree bending
const S1c = (f: number) => { return dolly([2, 1, 30], [0, 0.5, 25], pushK(f, 80, 0.0025), { fov: 38 }); }; // river surface

// Shot 2: Wedding day, snake bite
// Wide wedding clearing -> Eurydice CU -> snake strike -> her falling
const S2a = (f: number) => { return dolly([22, 3, 45], [20, 1.6, 40], pushK(f, 120, 0.002), { fov: 44 }); };
const S2b = (f: number) => { return dolly([20.5, 1.8, 39.5], [20, 1.6, 40], pushK(f, 160, 0.003), { fov: 34 }); };
const S2c = (f: number) => { return dolly([20.2, 0.3, 39.8], [20, 0.2, 40], pushK(f, 190, 0.004), { fov: 30, roll: 0.05 }); };

// Shot 3: Descent - Orpheus walking into cave, down path
// Cave entrance -> following him down -> spiral staircase view
const S3a = (f: number) => { const tau = tauAt(3, f); const y = ORPHEUS_Y(tau); return dolly([3, 2, -5], [0, y + 1.6, 0], pushK(f, 240, 0.0015), { fov: 40 }); };
const S3b = (f: number) => { const tau = tauAt(3, f); const y = ORPHEUS_Y(tau); return dolly([5, y + 3, 8], [0, y + 1.6, 5], pushK(f, 300, 0.002), { fov: 38, roll: -0.03 }); };
const S3c = (f: number) => { const tau = tauAt(3, f); const y = ORPHEUS_Y(tau); return dolly([-4, y + 2, 3], [0, y + 1.6, 2], pushK(f, 360, 0.002), { fov: 36 }); };

// Shot 4: Cerberus - three heads, falling asleep
// Wide three heads -> each head closing eyes -> Orpheus walks past
const S4a = (f: number) => { return dolly([0, -40, -10], [0, -42, -15], pushK(f, 420, 0.002), { fov: 46 }); };
const S4b = (f: number) => { return dolly([1.5, -41, -13], [0, -42, -15], pushK(f, 450, 0.003), { fov: 38 }); };
const S4c = (f: number) => { const tau = tauAt(4, f); const y = ORPHEUS_Y(tau); return dolly([2, y + 1.5, -8], [0, y + 1.6, -5], pushK(f, 480, 0.002), { fov: 40 }); };

// Shot 5: Throne room - Hades and Persephone, the deal
// Wide throne room -> Hades CU nodding -> Persephone -> the condition "don't look back"
const S5a = (f: number) => { return dolly([0, -38, 10], [0, -40, 0], pushK(f, 510, 0.0015), { fov: 44 }); };
const S5b = (f: number) => { return dolly([1, -39, 2], [0, -40, 0], pushK(f, 570, 0.0025), { fov: 34, roll: 0.02 }); };
const S5c = (f: number) => { return dolly([-1, -39, 2], [0, -40, 0], pushK(f, 620, 0.002), { fov: 36 }); };
const S5d = (f: number) => { return dolly([0, -38.5, 3], [0, -40, 0], pushK(f, 660, 0.003), { fov: 32 }); };

// Shot 6: The walk up - wide establishing, path climbing
// Wide side view of path -> following behind them
const S6a = (f: number) => { const tau = tauAt(6, f); const oy = ORPHEUS_Y(tau), ey = EURYDICE_Y(tau);
  return dolly([10, oy + 5, 15], [0, (oy+ey)/2 + 1, 5], pushK(f, 720, 0.001), { fov: 48 }); };
const S6b = (f: number) => { const tau = tauAt(6, f); const oy = ORPHEUS_Y(tau);
  return dolly([6, oy + 3, 10], [0, oy + 1.6, 5], pushK(f, 780, 0.0015), { fov: 42 }); };

// Shot 7: Closer on Orpheus, doubt building
// MS Orpheus face -> CU eyes -> his perspective looking up
const S7a = (f: number) => { const tau = tauAt(7, f); const oy = ORPHEUS_Y(tau);
  return dolly([1.5, oy + 1.8, oy - 3], [0, oy + 1.6, oy], pushK(f, 900, 0.002), { fov: 36 }); };
const S7b = (f: number) => { const tau = tauAt(7, f); const oy = ORPHEUS_Y(tau);
  return dolly([0.5, oy + 1.7, oy - 1.5], [0, oy + 1.65, oy], pushK(f, 960, 0.003), { fov: 28, roll: 0.03 }); };
const S7c = (f: number) => { const tau = tauAt(7, f); const oy = ORPHEUS_Y(tau);
  return dolly([0, oy + 1.7, oy - 1], [0, oy + 1.6, oy + 2], pushK(f, 1020, 0.002), { fov: 30 }); };

// Shot 8: Light growing, Eurydice behind him
// Two-shot from side -> her face in shadow -> light on her face
const S8a = (f: number) => { const tau = tauAt(8, f); const oy = ORPHEUS_Y(tau), ey = EURYDICE_Y(tau);
  return dolly([4, (oy+ey)/2 + 1.5, (oy+ey)/2 - 2], [0, (oy+ey)/2 + 1.6, (oy+ey)/2 + 1], pushK(f, 1080, 0.0015), { fov: 40 }); };
const S8b = (f: number) => { const tau = tauAt(8, f); const ey = EURYDICE_Y(tau);
  return dolly([0.8, ey + 1.8, ey - 1.5], [0, ey + 1.6, ey], pushK(f, 1140, 0.002), { fov: 32 }); };
const S8c = (f: number) => { const tau = tauAt(8, f); const ey = EURYDICE_Y(tau);
  return dolly([-0.5, ey + 1.7, ey - 1], [0, ey + 1.6, ey + 1], pushK(f, 1200, 0.0025), { fov: 30, roll: -0.02 }); };

// Shot 9: The turn - close up on Orpheus face, he turns
// CU Orpheus eyes -> he rotates head -> his POV seeing her
const S9a = (f: number) => { const tau = tauAt(9, f); const oy = ORPHEUS_Y(tau);
  return dolly([0.3, oy + 1.75, oy - 0.8], [0, oy + 1.65, oy], pushK(f, 1260, 0.004, 0.01, 20), { fov: 26 }); };
const S9b = (f: number) => { const tau = tauAt(9, f); const oy = ORPHEUS_Y(tau);
  // head turn: look point shifts to Eurydice behind
  return dolly([0.3, oy + 1.75, oy - 0.8], [0, oy + 1.6, oy - 3], pushK(f, 1290, 0.005), { fov: 26, roll: 0.05 }); };

// Shot 10: Eurydice vanishing - her POV / wide
// Her face reaching -> dissolving -> empty path
const S10a = (f: number) => { const tau = tauAt(10, f); const ey = EURYDICE_Y(tau);
  return dolly([0.5, ey + 1.7, ey - 1], [0, ey + 1.6, ey], pushK(f, 1350, 0.003), { fov: 30 }); };
const S10b = (f: number) => { const tau = tauAt(10, f); const ey = EURYDICE_Y(tau);
  return dolly([2, ey + 2, ey - 2], [0, ey + 1.6, ey], pushK(f, 1380, 0.002), { fov: 36 }); };
const S10c = (f: number) => { const tau = tauAt(10, f); const oy = ORPHEUS_Y(tau);
  return dolly([4, oy + 3, oy - 5], [0, oy + 1.6, oy], pushK(f, 1410, 0.0015), { fov: 40 }); };

// Shot 11: Luckily/Unluckily - lyre in hands (golden light)
const S11a = (f: number) => { return dolly([0.5, 1.8, -1], [0, 1.6, 0], pushK(f, 1440, 0.002), { fov: 32 }); };
const S11b = (f: number) => { return dolly([-0.5, 1.7, -0.5], [0, 1.6, 0.5], pushK(f, 1480, 0.002), { fov: 28, roll: 0.04 }); };

// Shot 12: Explanation - water boiling analogy (surface kitchen)
const S12a = (f: number) => { return dolly([1, 1.5, 2], [0, 1.2, 0.5], pushK(f, 1530, 0.0015), { fov: 38 }); };
const S12b = (f: number) => { return dolly([0.5, 1.3, 1], [0, 1.1, 0.3], pushK(f, 1580, 0.002), { fov: 34 }); };

// Shot 13: Orpheus alone singing to trees
const S13a = (f: number) => { return dolly([-12, 3, 45], [-15, 4, 40], pushK(f, 1680, 0.001), { fov: 42 }); };
const S13b = (f: number) => { return dolly([-8, 2, 42], [-15, 4, 40], pushK(f, 1740, 0.0015), { fov: 38 }); };

// Shot 14: Maenads, head floating downriver
// Maenads attacking -> head in water -> floating away singing
const S14a = (f: number) => { return dolly([5, 2, 30], [0, 1.6, 25], pushK(f, 1860, 0.001), { fov: 44 }); };
const S14b = (f: number) => { return dolly([0.5, 0.8, 20], [0, 0.5, 15], pushK(f, 1950, 0.002), { fov: 34 }); };
const S14c = (f: number) => { return dolly([0, 0.3, 10], [0, 0.2, 0], pushK(f, 2040, 0.001), { fov: 38 }); };

const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: 40, dur: 28, s: S1b },
    { f: 80, dur: 28, s: S1c },
  ],
  2: [
    { f: 120, s: S2a },
    { f: 160, dur: 20, s: S2b },
    { f: 190, cut: true, s: S2c },
  ],
  3: [
    { f: 240, s: S3a },
    { f: 300, dur: 30, s: S3b },
    { f: 360, dur: 30, s: S3c },
  ],
  4: [
    { f: 420, s: S4a },
    { f: 450, dur: 20, s: S4b },
    { f: 480, cut: true, s: S4c },
  ],
  5: [
    { f: 510, s: S5a },
    { f: 570, dur: 30, s: S5b },
    { f: 620, dur: 30, s: S5c },
    { f: 660, dur: 30, s: S5d },
  ],
  6: [
    { f: 720, s: S6a },
    { f: 780, dur: 30, s: S6b },
  ],
  7: [
    { f: 900, s: S7a },
    { f: 960, dur: 28, s: S7b },
    { f: 1020, dur: 28, s: S7c },
  ],
  8: [
    { f: 1080, s: S8a },
    { f: 1140, dur: 28, s: S8b },
    { f: 1200, dur: 28, s: S8c },
  ],
  9: [
    { f: 1260, s: S9a },
    { f: 1290, cut: true, s: S9b },
  ],
  10: [
    { f: 1350, s: S10a },
    { f: 1380, cut: true, s: S10b },
    { f: 1410, cut: true, s: S10c },
  ],
  11: [
    { f: 1440, s: S11a },
    { f: 1480, dur: 20, s: S11b },
  ],
  12: [
    { f: 1530, s: S12a },
    { f: 1580, dur: 28, s: S12b },
  ],
  13: [
    { f: 1680, s: S13a },
    { f: 1740, dur: 30, s: S13b },
  ],
  14: [
    { f: 1860, s: S14a },
    { f: 1950, cut: true, s: S14b },
    { f: 2040, cut: true, s: S14c },
  ],
};

// impact kicks: the image offset flips sign every frame, decays to 0 in 7 f
const KICKS: [number, number][] = [
  [TURN_TAU, 1.2],      // the turn moment
  [VANISH_TAU, 1.0],    // she vanishes
  [HADES_GRANT, 0.5],   // Hades nods
];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

export const tauAt = (id: number, f: number) => SHOTS[id - 1].tau(f / FPS);

// ---------------- lens: depth of field + foreground framing ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const orpheusEyes = (id: number) => (f: number): V3 => {
  const tau = tauAt(id, f), oy = ORPHEUS_Y(tau);
  return [0, oy + 1.6, oy];
};
const eurydiceEyes = (id: number) => (f: number): V3 => {
  const tau = tauAt(id, f), ey = EURYDICE_Y(tau);
  return [0, ey + 1.6, ey];
};
const cerberusEyes = () => (f: number): V3 => [0, -42, -15];
const hadesEyes = () => (f: number): V3 => [0, -40, 0];
const lyreFocus = () => (f: number): V3 => [0, 1.6, 0];
const potFocus = () => (f: number): V3 => [0, 1.2, 0.5];
const treeFocus = () => (f: number): V3 => [-15, 4, 40];
const headFocus = () => (f: number): V3 => [0, 0.5, 15];

export const DOF: Dof[] = [
  { f: 0, cInf: 12, focus: orpheusEyes(1) },       // hook wide: Orpheus sharp
  { f: 40, dur: 28, cInf: 14, focus: treeFocus() }, // tree CU
  { f: 80, dur: 28, cInf: 14, focus: (f) => [0, 0.5, 25] }, // river CU
  { f: 120, cInf: 8 },                             // wedding wide
  { f: 160, dur: 20, cInf: 16, focus: eurydiceEyes(2) }, // Eurydice CU
  { f: 190, cInf: 18 },                            // snake strike
  { f: 240, cInf: 6 },                             // cave entrance
  { f: 300, dur: 30, cInf: 12, focus: orpheusEyes(3) }, // descent MS
  { f: 360, dur: 30, cInf: 10, focus: orpheusEyes(3) }, // descent CU
  { f: 420, cInf: 8 },                             // Cerberus wide
  { f: 450, dur: 20, cInf: 14, focus: cerberusEyes() }, // Cerberus heads
  { f: 480, cInf: 10, focus: orpheusEyes(4) },     // walking past
  { f: 510, cInf: 5 },                             // throne room wide
  { f: 570, dur: 30, cInf: 14, focus: hadesEyes() }, // Hades CU
  { f: 620, dur: 30, cInf: 12 },                   // Persephone
  { f: 660, dur: 30, cInf: 16, focus: orpheusEyes(5) }, // the condition
  { f: 720, cInf: 4 },                             // path wide
  { f: 780, dur: 30, cInf: 10, focus: orpheusEyes(6) }, // path following
  { f: 900, cInf: 12, focus: orpheusEyes(7) },     // Orpheus MS
  { f: 960, dur: 28, cInf: 16, focus: orpheusEyes(7) }, // Orpheus CU eyes
  { f: 1020, dur: 28, cInf: 14, focus: orpheusEyes(7) }, // his POV
  { f: 1080, cInf: 8, focus: eurydiceEyes(8) },    // two-shot
  { f: 1140, dur: 28, cInf: 16, focus: eurydiceEyes(8) }, // her face
  { f: 1200, dur: 28, cInf: 14, focus: eurydiceEyes(8) }, // light on her
  { f: 1260, cInf: 18, focus: orpheusEyes(9) },    // turn CU
  { f: 1290, cInf: 18, focus: eurydiceEyes(9) },   // his POV of her
  { f: 1350, cInf: 16, focus: eurydiceEyes(10) },  // her reaching
  { f: 1380, cInf: 12 },                           // dissolving wide
  { f: 1410, cInf: 8 },                            // empty path
  { f: 1440, cInf: 14, focus: lyreFocus() },       // lyre in hands
  { f: 1480, dur: 20, cInf: 16, focus: lyreFocus() }, // lyre CU
  { f: 1530, cInf: 10, focus: potFocus() },        // boiling water
  { f: 1580, dur: 28, cInf: 12, focus: potFocus() }, // pot CU
  { f: 1680, cInf: 6, focus: treeFocus() },        // trees wide
  { f: 1740, dur: 30, cInf: 10, focus: orpheusEyes(13) }, // Orpheus singing
  { f: 1860, cInf: 6 },                            // Maenads wide
  { f: 1950, cInf: 14, focus: headFocus() },       // head in water
  { f: 2040, cInf: 8 },                            // floating away
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};

/** near framing objects */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [
  // Shot 1: tree branches framing Orpheus
  { a: 0, b: 120, kit: "tree_detailed", pos: [-5, 0, 55], s: 1.2, yaw: 0.3 },
  { a: 40, b: 80, kit: "tree_oak", pos: [5, 0, 52], s: 1.0, yaw: -0.2 },
  // Shot 2: wedding arch / flowers
  { a: 120, b: 190, kit: "plant_bushDetailed", pos: [18, 0, 42], s: 0.8, yaw: 0 },
  { a: 120, b: 190, kit: "plant_bushDetailed", pos: [22, 0, 42], s: 0.8, yaw: 0 },
  // Shot 3: cave rocks
  { a: 240, b: 300, kit: "tree_cone", pos: [-2, 0, -8], s: 0.5, yaw: 0 },
  { a: 300, b: 420, kit: "tree_cone", pos: [2, -5, 2], s: 0.4, yaw: 0.5 },
  // Shot 5: throne room pillars
  { a: 510, b: 570, kit: "tree_detailed", pos: [-4, -40, 3], s: 1.5, yaw: 0 },
  { a: 510, b: 570, kit: "tree_detailed", pos: [4, -40, 3], s: 1.5, yaw: 0 },
  // Shot 6-8: path rocks, roots
  { a: 720, b: 900, kit: "tree_cone", pos: [-3, -20, 8], s: 0.6, yaw: 0.2 },
  { a: 900, b: 1080, kit: "tree_cone", pos: [2, -10, 6], s: 0.5, yaw: -0.3 },
  { a: 1080, b: 1260, kit: "plant_bushDetailed", pos: [-2, -2, 4], s: 0.7, yaw: 0.1 },
  // Shot 11-12: lyre, pot
  { a: 1440, b: 1530, kit: "plant_bushDetailed", pos: [0.5, 1.2, -0.5], s: 0.3, yaw: 0 },
  { a: 1530, b: 1680, kit: "cart", pos: [0.8, 1.0, 0.5], s: 0.5, yaw: 0.3 },
  // Shot 13: tree trunks framing
  { a: 1680, b: 1860, kit: "tree_oak", pos: [-18, 0, 42], s: 1.3, yaw: 0.2 },
  { a: 1680, b: 1860, kit: "tree_oak", pos: [-12, 0, 38], s: 1.1, yaw: -0.1 },
  // Shot 14: river reeds
  { a: 1860, b: 2040, kit: "plant_bushDetailed", pos: [1, 0, 18], s: 0.6, yaw: 0 },
  { a: 1950, b: 2160, kit: "plant_bushDetailed", pos: [-1, 0, 12], s: 0.5, yaw: 0.2 },
];