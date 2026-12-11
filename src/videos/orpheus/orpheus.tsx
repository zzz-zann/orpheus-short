// "Orpheus and Eurydice's One Rule": our original ~72 s short in the flat-characters-in-a-3D-toon-world style.
// One three.js world (world.ts) posed per frame from the story timeline (story.ts). Post chain (look-match pass):
//   InkPass (world ink lines, own pass) -> lens blur pre + main (thin-lens DOF per shot from dofAt) ->
//   [bloom (emissive only) + NEUTRAL tone mapping + colour grade] (one merged EffectPass), MSAA 4.
// Ink runs before the DOF so lines blur with what they belong to; bloom after the DOF so glows defocus with their
// source; the grade is display-referred, so it comes after tone mapping. Every pixel-sized parameter is specified at
// 1080x1920 and scaled with the output size, so stills at --scale 0.5 and the 1440x2560 final match.
// Place changes crossfade by stacking a second canvas for the fade frames.
import React, { useEffect, useMemo, useState, useRef } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, continueRender, delayRender, getInputProps, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World, loadKit } from "./world";
import { InkPass, noInkFallback } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Kit } from "./build";
import { TOTAL, FLASH_AT, SHOTS, layersAt, dofAt } from "./story";

export const ORPHEUS_FRAMES = TOTAL;

/** A/B switches for test stills only (Remotion inputProps `{ post: { ink: false, ... } }`); everything is on by default. */
type PostToggles = { ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({ ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false, ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}) });

/** Bloom for emissive sources only. Its MIP chain always starts at 540x960 (half of 1080x1920),
 *  whatever the output size, so the glow keeps the same size relative to the frame (e-fold ~30 px at 1080p,
 *  ~1.5 % of the frame height) at 540, 1080 and 1440 widths. ADD blend: HDR-safe (SCREEN darkens values > 1). */
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("orpheus kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

/** Subtitle word timing data */
interface WordTiming {
  word: string;
  start: number;
  end: number;
  duration: number;
}
interface TimingData {
  words: WordTiming[];
  total_duration_ms: number;
  fps: number;
}

let timingCache: TimingData | null = null;
const loadTiming = async (): Promise<TimingData> => {
  if (timingCache) return timingCache;
  const res = await fetch("/audio/orpheus_timing.json");
  timingCache = await res.json();
  return timingCache!;
};

/** Hook to get current word being spoken */
const useCurrentWord = (f: number): WordTiming | null => {
  const [timing, setTiming] = useState<TimingData | null>(null);
  const [, setFrame] = useState(f);

  useEffect(() => {
    loadTiming().then(setTiming);
  }, []);

  if (!timing) return null;

  const currentTimeMs = (f / timing.fps) * 1000;
  return timing.words.find(w => currentTimeMs >= w.start && currentTimeMs < w.end) ?? null;
};

/** Subtitle component - renders animated captions synced to narration */
const Subtitles: React.FC = () => {
  const f = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const word = useCurrentWord(f);

  if (!word) return null;

  // Calculate progress within the current word for animation
  const currentTimeMs = (f / fps) * 1000;
  const progress = (currentTimeMs - word.start) / (word.end - word.start);

  // Build the full sentence context for better readability
  const [timing] = useState(() => timingCache);
  let sentence = word.word;
  if (timing) {
    const idx = timing.words.indexOf(word);
    if (idx >= 0) {
      // Group words into lines (roughly 10-12 words per line)
      let lineStart = idx;
      while (lineStart > 0 && idx - lineStart < 12 && timing.words[lineStart - 1].end - timing.words[lineStart].start < 2000) lineStart--;
      let lineEnd = idx;
      while (lineEnd + 1 < timing.words.length && lineEnd - lineStart < 12 && timing.words[lineEnd + 1].start - timing.words[lineEnd].end < 2000) lineEnd++;
      sentence = timing.words.slice(lineStart, lineEnd + 1).map(w => w.word).join(" ");
    }
  }

  return (
    <AbsoluteFill>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-end",
          paddingBottom: height * 0.12,
          pointerEvents: "none",
          zIndex: 100,
        }}
      >
        <div
          style={{
            background: "rgba(0, 0, 0, 0.75)",
            padding: "16px 28px",
            borderRadius: "12px",
            border: "2px solid rgba(255, 255, 255, 0.2)",
            backdropFilter: "blur(4px)",
            maxWidth: width * 0.9,
            textAlign: "center",
            animation: "fadeIn 0.15s ease-out",
          }}
        >
          <span
            style={{
              fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              fontSize: "clamp(28px, 3.5vw, 42px)",
              fontWeight: 700,
              color: "#fff",
              textShadow: "0 2px 8px rgba(0,0,0,0.8), 0 0 1px rgba(0,0,0,1)",
              lineHeight: 1.3,
              letterSpacing: "0.02em",
              display: "block",
            }}
          >
            {sentence}
          </span>
        </div>
        <style jsx global>{`
          @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
          }
        `}</style>
      </div>
    </AbsoluteFill>
  );
};

/** Better subtitle component with karaoke-style word highlighting */
const KaraokeSubtitles: React.FC = () => {
  const f = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const [timing, setTiming] = useState<TimingData | null>(null);

  useEffect(() => {
    loadTiming().then(setTiming);
  }, []);

  if (!timing) return null;

  const currentTimeMs = (f / fps) * 1000;

  // Find words that should be visible (current + surrounding context)
  const visibleWords = timing.words.filter(w =>
    w.end > currentTimeMs - 1500 && w.start < currentTimeMs + 1500
  );

  if (visibleWords.length === 0) return null;

  // Group into lines (~11 words per line)
  const lines: WordTiming[][] = [];
  let currentLine: WordTiming[] = [];
  for (const w of visibleWords) {
    currentLine.push(w);
    if (currentLine.length >= 11 || (currentLine.length > 0 && w.word.match(/[.!?]$/))) {
      lines.push(currentLine);
      currentLine = [];
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);

  return (
    <AbsoluteFill>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          alignItems: "center",
          paddingBottom: height * 0.1,
          pointerEvents: "none",
          zIndex: 100,
        }}
      >
        {lines.slice(-2).map((line, lineIdx) => (
          <div
            key={lineIdx}
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "4px",
              marginBottom: "6px",
              animation: "slideUp 0.2s ease-out",
            }}
          >
            {line.map((w, wordIdx) => {
              const isCurrent = currentTimeMs >= w.start && currentTimeMs < w.end;
              const isPast = currentTimeMs >= w.end;
              const wordProgress = isCurrent ? (currentTimeMs - w.start) / (w.end - w.start) : (isPast ? 1 : 0);

              return (
                <span
                  key={wordIdx}
                  style={{
                    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
                    fontSize: "clamp(26px, 3.2vw, 38px)",
                    fontWeight: isCurrent ? 800 : 700,
                    color: isCurrent ? "#ffeb3b" : (isPast ? "#fff" : "rgba(255,255,255,0.5)"),
                    textShadow: "0 2px 8px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,1)",
                    lineHeight: 1.3,
                    letterSpacing: "0.01em",
                    textTransform: "uppercase",
                    transition: "color 0.05s linear, text-shadow 0.05s linear",
                    display: "inline-block",
                    minWidth: "auto",
                    // Karaoke highlight effect
                    background: isCurrent
                      ? `linear-gradient(90deg, #ffeb3b ${wordProgress * 100}%, transparent ${wordProgress * 100}%)`
                      : (isPast ? "rgba(255,255,255,0.1)" : "transparent"),
                    backgroundClip: "text",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: isCurrent ? "transparent" : (isPast ? "#fff" : "rgba(255,255,255,0.5)"),
                  }}
                >
                  {w.word}{" "}
                </span>
              );
            })}
          </div>
        ))}
        <style jsx global>{`
          @keyframes slideUp {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
          }
        `}</style>
      </div>
    </AbsoluteFill>
  );
};

const Inner: React.FC<{ id: number; kit: Kit }> = ({ id, kit }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new World(kit), [kit]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    grade: new GradeEffect(GRADES.greece, GRADE_STRENGTH.greece),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }),
  }), [camera, scene]);
  useEffect(() => () => fx.ink?.dispose?.(), [fx]);
  const post = useMemo(() => {
    const children: React.ReactElement[] = [];
    if (on.ink) children.push(<primitive object={fx.ink} dispose={null} key="ink" />);
    if (on.lens && on.pre) children.push(<primitive object={fx.lens.pre} dispose={null} key="lens-pre" />);
    if (on.lens) children.push(<primitive object={fx.lens.main} dispose={null} key="lens-main" />);
    if (on.bloom) children.push(<primitive object={fx.bloom} dispose={null} key="bloom" />);
    children.push(<primitive object={fx.tone} dispose={null} key="tone" />);
    if (on.grade) children.push(<primitive object={fx.grade} dispose={null} key="grade" />);
    if (on.grain) children.push(<primitive object={fx.grain} dispose={null} key="grain" />);
    return <EffectComposer multisampling={4}>{children}</EffectComposer>;
  }, [fx, on]);
  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  noInkFallback(world.root);
  // thin-lens focus: distance along the view axis to the shot's focus point (default: the camera's look target)
  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  gradeFor(fx.grade, SHOTS[id - 1].light);
  fx.grain.seed = f; // deterministic per frame
  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

/** test stills only: inputProps `{ post: { dpr: 0.5 } }` forces the WebGL buffer size (R3F clamps dpr to >= 1 by default) */
const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 2000 }}>
      <Inner id={id} kit={kit} />
    </ThreeCanvas>
  </AbsoluteFill>
);

export const OrpheusShort: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  if (!kit) return null;
  const flash = f >= FLASH_AT && f < FLASH_AT + 4 ? [1, 0.75, 0.45, 0.2][f - FLASH_AT] : 0;
  return (
    <AbsoluteFill style={{ background: "#1a1020" }}>
      {/* Narration audio */}
      <Audio src="/audio/orpheus_narration.mp3" />

      {/* 3D Visuals */}
      {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}

      {/* White flash (if any) */}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}

      {/* Subtitles */}
      <KaraokeSubtitles />
    </AbsoluteFill>
  );
};