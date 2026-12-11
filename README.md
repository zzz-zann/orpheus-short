# Orpheus and Eurydice's One Rule

A ~72 second vertical cartoon story short in the "2D characters in a colourful 3D world" style (flat bean-head cartoon cards with ink outlines, painted 3D world with black ink lines, saturated sky, depth-of-field backgrounds, gliding cameras, voice narration, synthesized SFX + march-style music), rendered with three.js inside Remotion.

## Story

Based on the Greek myth of Orpheus and Eurydice (Ovid, Metamorphoses 10.1-85; Virgil, Georgics 4.453-527):

1. **Hook**: Orpheus charmed the Lord of the Dead with a song, but lost his wife because he looked back.
2. **Setting**: Wedding day, Eurydice dies from snakebite.
3. **Descent**: Orpheus walks to the Underworld, charms Cerberus, plays for Hades and Persephone.
4. **The Deal**: Hades grants Eurydice's return — one condition: don't look back until both see the sun.
5. **The Walk**: They climb the path. Light grows. Doubt builds in Orpheus.
6. **The Turn**: Ten steps from the surface, he cracks and turns.
7. **The Vanish**: Eurydice reaches for him, then is pulled back into shadow.
8. **Luckily/Unluckily**: He keeps the lyre / He only has the lyre.
9. **Explanation**: The rule wasn't a test of trust — it was a test of patience. Like waiting for water to boil — lift the lid and the steam escapes.
10. **Consequence**: Orpheus spends his life singing to trees that don't answer. The Maenads tear him apart. His head floats downriver, still singing.

## Project Structure

```
src/
├── index.ts              # Remotion entry point
├── videos/orpheus/
│   ├── Orpheus.tsx       # Main composition
│   ├── story.ts          # Shots, camera, DOF, timeline (72s = 2160 frames @ 30fps)
│   ├── world.ts          # 3D world (Greece, Underworld, Throne Room, Path, Surface)
│   ├── cast.ts           # Character placements and effects per shot
│   ├── toon.ts           # 2D drawing (Pen API, characters, effects)
│   ├── lights.ts         # Light presets (greece, underworld, golden, surface)
│   ├── paint.ts          # Hand-painted textures
│   ├── build.ts          # Static geometry, Kenney props
│   ├── shade.ts          # Two-tone shading
│   ├── cardshade.ts      # Character card lighting
│   ├── ink.ts            # World ink outlines
│   ├── lensblur.ts       # Thin-lens DOF
│   └── grade.ts          # Colour grade per light
scripts/
├── bridge-stills.mjs     # Render test stills
package.json              # Dependencies
SCRIPT.md                 # Script with facts and sources
```

## Light Presets

| Light | Use | Sky | Fog |
|-------|-----|-----|-----|
| `greece` | Shots 1, 2, 13 | Bright blue | 25-300m |
| `underworld` | Shots 3, 4, 5, 6, 7, 8, 9, 10 | Dark cavern | 5-80m |
| `golden` | Shot 11 | Sunset/peach | 50-380m |
| `surface` | Shots 12, 14 | Daylight | 30-400m |

## Shots (14 total)

| Shot | Frames | Light | Crowd | Content |
|------|--------|-------|-------|---------|
| 1 | 0-119 | greece | nature | Orpheus playing, trees bend, river stops |
| 2 | 120-239 | greece | wedding | Wedding, snake bite, Eurydice falls |
| 3 | 240-419 | underworld | descent | Descent into cavern |
| 4 | 420-509 | underworld | cerberus | Cerberus falls asleep |
| 5 | 510-719 | underworld | throne | Hades/Persephone, the deal |
| 6 | 720-899 | underworld | path | Wide path establishing |
| 7 | 900-1079 | underworld | path | Orpheus closeup, doubt builds |
| 8 | 1080-1259 | underworld | path | Light growing, Eurydice behind |
| 9 | 1260-1349 | underworld | turn | The turn - CU Orpheus face |
| 10 | 1350-1439 | underworld | vanish | Eurydice vanishes |
| 11 | 1440-1529 | golden | none | Luckily/Unluckily - lyre |
| 12 | 1530-1679 | surface | none | Water boiling analogy |
| 13 | 1680-1859 | greece | alone | Orpheus singing to trees |
| 14 | 1860-2159 | greece | maenads | Maenads, head floats downriver |

## Development

```bash
# Install dependencies
npm install

# Dev server (Remotion Studio)
npm run dev

# Render test stills
npm run stills

# Final render (2K vertical: 1440x2560)
npm run render
```

## Look Targets (from bridge reference)

- **Ink**: World lines ~3px at 1080, #0b0a0c; character ink plum #241726
- **Colour**: Day median luma ~0.57, sky top #5e93d9, horizon #b8d0ec
- **Depth**: DOF on ~1/3 shots, cInf 10-16px at 1080, fog = horizon color
- **Camera**: Hard cuts on big jumps, smootherstep glides 18-40f, creep on holds
- **Characters**: 3.5 head-heights, bean heads h/w 0.94, plum ink, 14 expressions
- **Post**: Ink → lens pre → lens main → bloom (thr 1.0, int 0.5) → NEUTRAL tone map → grade; MSAA 4

## Voice & Sound

- Script: ~3.7 words/sec, ~270 words total (~72s)
- Voice: One steady tone, English only
- Mix: music +3dB, SFX -6dB, voice unchanged
- Sound: synthesized SFX + original score ducked under voice

## Attribution

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
🤖 Generated with [Claude Code](https://claude.com/claude-code)