# Render foundation: lighting model, effects budget, rain, WebGPU

This is the decision document for how Vesper renders light. It diagnoses why the city looks
inconsistent, specifies one lighting model for every surface, costs the effects that would move
the look toward a high-end PC, designs rain that lives in the world, and sets the contract with the
baked-light track. Every number here was measured on the dev Mac (Apple M1 Max, 32 GPU cores,
Chrome 159 with ANGLE on Metal) with the tools listed at the end. Nothing in `src/` was changed;
the prototypes patch the game in memory.

## 1. Recommendation in short

1. Fix the light before adding any effect. The city's inconsistency is not a missing effect: it is
   two material conventions (near-black towers lit by painted-on light, realistic white civic stone)
   and a shader rule that treats bright paint as a light source. Accord Square's white stone is drawn
   82% unlit, at ten times the brightness of the towers around it.
2. Adopt one lighting model: radiance = calibrated albedo × irradiance + emission, in linear light,
   one exposure, one tone mapper. The painterly look moves into the albedo (the brush) and into a
   grade after the tone mapper. Prototype: the white stone falls from 10× to 3 to 4× the towers
   (1.5 to 1.8× the buildings beside it), and the rest of the city's look does not move.
3. Add a depth prepass first. The frame is 8.5 to 22.5 ms at 1080p and almost all of it is the paint
   shader running on overdrawn fragments; a lab prepass halves the frame (9 to 23 ms → 5 to 11 ms).
   That saving pays for everything below.
4. Per-pixel light from every lamp, by clustered lighting. It does not need WebGPU: the cluster
   assignment of all 4,445 lamps runs on the CPU in under 1 ms. With the prepass, per-pixel lamps
   cost 0.4 to 1.4 ms in the game.
5. Effects in this order: HDR frame (measured free) + mip-chain bloom (0.55 ms), prepass, clustered
   lamps, AO (0.4 to 1.1 ms), volumetric light in the air (0.3 to 0.5 ms), contact shadows, TAA
   (0.25 ms), SSR on walls. All of it fits inside today's frame time once the prepass is in.
6. Rain reads as a screen effect because every drop glows blue-white on its own, so rain lays an even
   veil over the whole frame. Light the drops only from lamps, the searchlight and the sky, and put
   rain into the volumetric air pass, so lamp halos and the searchlight's beam appear when it rains.
   The air pass's rain term costs nothing when it is dry.
7. Stay on WebGL2 for the refinement rounds; port to WebGPU (three.js WebGPURenderer + TSL, WebGL2
   backend as fallback) as one planned project once the light model settles, so the 4,500 lines of
   GLSL are ported once.
8. The bake track (Hermes) bakes what real time cannot afford: bounce light and lamp visibility
   (the shadows the per-pixel lamps lack), in the same light units.

## 2. How the frame is built today

- One forward geometry pass into an RGBA8 target (2× MSAA when the screen is below 1.4 device
  pixels per CSS pixel), then three small post passes: highlight (1/4 res), scatter (1/16 res) and
  the finish pass (wet-ground reflections, contact darkening, bloom, the tone curve, the grade).
- There are 38 custom `ShaderMaterial`s in 21 files and about 4,500 lines of GLSL. Built-in three.js
  materials are used only for three helper cases and the moon shadow capture.
- Every material lights itself in display values (0 to 1, what the screen shows), not in light units.
  `paint.js` → `lightScene()` (lighting.js) does moon, sky glow, shafts, ink and lamp spill.
  `bus.js` then relights (`busLight`), pulls the palette and compresses highlights per surface
  (`busGlue`), and lays the air (`busAir`).
- Lamp light comes from four 8-bit 3D textures (`cityLight` 7 m cells, `laneLight` 2 m,
  `roadLight` 3 m, `underLight` 2 m). Each value is clamped at 255 and then squashed by
  `light/(.82+light)`, so a lamp can never light anything brighter than about 0.55.
- The frame cannot hold a value above 1.0. Measured: zero clipped pixels in every view, because
  every shader compresses its own highlights before writing.

### Where the time goes (1080p, 2× MSAA, wall clock synced by a read-back)

| view | whole frame | geometry pass alone | post passes |
|---|---|---|---|
| Accord Square (stop) | 9.1 ms | 8.5 ms | ~0.5 ms |
| Opening (Terrace) | 18.8 ms | 18.5 ms | ~0.4 ms |
| Long Street (Undercity floor) | 18.6 ms | 18.1 ms | ~0.5 ms |
| Aerial | 22.6 ms | 22.4 ms | ~0.2 ms |

The geometry pass is everything. Post costs well under a millisecond. Two of four views already
miss 60 fps at 1080p on an M1 Max, and the quality ladder steps the resolution down to compensate.
Any new effect has to be paid for out of the geometry pass, which is the strongest argument for a
depth prepass (section 5): the paint shader is huge, and without a prepass it runs on every
overdrawn fragment.

Note on measuring: Chrome's GPU timer queries (`EXT_disjoint_timer_query_webgl2`) are available on
this Mac but report numbers 3 to 5 times too high and not additive (a 1/16-resolution pass "took" as
long as the full-resolution one). All timings here are wall clock over 24 to 40 back-to-back frames,
synchronised with a one-pixel read-back, median of 3 to 5 runs. The WebGPU timestamps (section 8)
are trustworthy.

## 3. Diagnosis: why it looks inconsistent

### 3.1 Two material conventions

The census renders each view twice more: once with every surface replaced by its family id, once
with every `paint()` surface writing its base colour. That gives, per family, the base colour
(albedo) and what the frame shows.

| Accord Square, stop view | base colour (linear) | shown (linear) | shown ÷ base |
|---|---|---|---|
| civic ivory (white stone) | 0.309 | 0.219 | 0.71 |
| civic stone (paving, trims) | 0.154 | 0.027 | 0.17 |
| old-city buildings | 0.054 | 0.028 | 0.53 |
| towers | 0.009 | 0.004 | 0.50 |

- The old city is painted with near-black base colours (towers about 1% reflectance, buildings
  about 5%; real soot-black is 3 to 4%) and gets its look from light that is *added* in the shader:
  ink, cool edges, the abyss breath, ember from the sky, window glow. Those terms do not depend on
  the base colour, so on a dark material they dominate.
- The civic quarter uses realistic base colours (white stone at 31%). The same added light is small
  next to that, so the stone shows its own colour.

### 3.2 Bright paint is treated as a light source

`lightScene()` decides how much lighting a surface takes from its base colour:
`dark = 1 - smoothstep(.19, .58, max(rgb))`. The civic ivory (`0xa29a8c`, max 0.64 before the
`.75` the IVORY path applies) gets `dark ≈ 0.18`: **82% of it skips lighting and is drawn at its own
colour**, as if it glowed. `busLight` and `busGlue` use the same kind of guess (`e = smoothstep(.5,
.95, max)`), sparing "emissive" surfaces from relighting and from the highlight knee. On top of that,
moonlight multiplies the base colour by 1.22 to 1.46, which is fine for a 1% tower and far too much
for 31% stone.

Result, in display brightness (0 to 1): at the Accord Square stop the white stone averages **0.445
(95th percentile 0.83)** while the towers around it average **0.043**: ten times brighter, with no
light in the scene to explain it. That is the stark contrast the owner sees.

### 3.3 Per-surface tone mapping

`busGlue` compresses every surface above 0.3 on its own ("so nothing outshines a lamp"), and the
lamp volumes are squashed before use. Each material is tone-mapped separately, so a lamp, a lit
window and a moonlit wall cannot be compared, and bloom has no real highlights to work from.

### 3.4 What the prototype changes (same views, same clock)

Variants are in `tools/render/variants.mjs`. Display brightness, Accord Square stop view:

| | frame | white stone | civic stone | buildings | towers |
|---|---|---|---|---|---|
| today | 0.278 | 0.445 | 0.117 | 0.109 | 0.043 |
| `lit` (only true emitters skip light) | 0.206 | 0.315 | 0.105 | 0.100 | 0.040 |
| `pbr` (one light budget, section 4) | 0.119 | 0.151 | 0.094 | 0.102 | 0.048 |
| `pbr`+`near` (per-pixel lamps) + 11 floodlights | 0.142 | 0.185 | 0.124 | 0.102 | 0.048 |

Elsewhere the city does not move: Opening 0.147 → 0.139, chase 0.126 → 0.120, aerial unchanged
within 0.01. The white stone goes from 10× the towers to 3 to 4×, and from 4× the old-city
buildings beside it to 1.5 to 1.8×. It now reads as pale stone at night, not as a lamp.

Renders (left today, right prototype):
- `after/render/cmp/accord-stop-base-lit-pbr.jpg`: today | `lit` | `pbr`.
- `after/render/cmp/accord-stop-base-flood.jpg` and `accord-plaza-base-flood.jpg`: today | `pbr` +
  per-pixel lamps + floodlights at the Reserve's portico. The contrast the owner likes comes back,
  but from light (uplights washing the stone behind the columns, pools under the lamp standards),
  not from paint that glows.
- `accord-approach-base-flood.jpg`, `accord-high-base-lit-pbr.jpg`: the guided-circuit approach and
  the high view.

What the prototype also shows, honestly: `pbr` alone makes the stone dull and even, because the lamp
volumes are 7 m cells and cannot draw a lamp's pool. The per-pixel lamps fix that, and they also
expose the next problem: without shadows, a lamp lights the underside of a deck 20 m above it
(the orange ceiling in `accord-plaza-base-flood.jpg`). Street lamps are given a downward throw in
the prototype; the real fix is the baked visibility term in section 9.

## 4. The lighting model

### 4.1 Rules

1. **Linear light, one exposure, one tone mapper.** Shaders output scene radiance in linear units
   into a half-float frame. Nothing compresses its own highlights. The finish pass applies exposure,
   then the tone mapper, then the grade.
2. **Radiance = albedo × irradiance + emission.** Every term that lights a surface is multiplied by
   its albedo. Only emitters (lit windows, lamp globes, neon, signs, the sky) add light on their
   own, and they say so explicitly (a flag or an emissive colour), never by being bright.
3. **Calibrated albedo.** Authored colours map through one curve into the physical range: 3% (soot)
   to 85% (fresh plaster). The prototype curve is `t = .03 + .85·Y^0.7` on luminance, chroma kept.
4. **Every light in one unit.** The unit is "scene units": 1.0 lights a white card to display white
   at exposure 0. Moon, sky, bounce, lamps, searchlight, floodlights and emitters are all set in it.
5. **Bloom and glare come from the frame**, as a fixed small fraction of everything (energy
   conserving), not from a threshold. A lamp blooms because it is bright, a wall does not because it
   is not.

### 4.2 The energy budget (scene units, before exposure)

| source | value | notes |
|---|---|---|
| Moon, on a surface facing it | 0.42 × shadow × (0.3 + 0.7 × cloud pool) | the "massing" pools stay: broken cloud |
| Red sky ceiling (city-lit cloud), from above | 0.10 × sky occlusion | colour (.75,.24,.14) aloft, greyer low down |
| Abyss and floor bounce, from below | 0.07 | petrol high up, amber near the floor |
| Ember shafts from the cloud | 0.08 inside a shaft | the painted shafts become light, not paint |
| Street lamp at 3 m | 1.5 to 2 | inverse square with a smooth window at its range |
| Floodlight on a facade at 5 m | 1 to 2 | designed lights, placed like the civic lamp standards |
| Searchlight in the cone | 4 to 8 | the brightest thing that lights surfaces |
| Lit window (emission) | 0.6 to 1.5 | rooms stay below a lamp globe |
| Lamp globe, neon (emission) | 3 to 20 | blooms; the tone mapper keeps the colour |
| Sky dome (emission) | 0.02 to 0.3 | darker than any lit stone |

With exposure 0 and this table, the prototype frame lands at the same average brightness as today
outside Accord Square, which is why the rest of the city does not change.

### 4.3 Tone mapper and exposure

- Khronos PBR Neutral: linear through the mid-tones (the painted values survive), a hue-preserving
  shoulder above 0.76 (lamps keep their colour instead of going white). AgX is the alternative if the
  owner wants lamps to bleach toward white like film. ACES shifts hues (red sky toward orange) and is
  rejected for this palette.
- Exposure: one fixed value per height band (terrace, mid-city, floor), blended as the glider dives,
  with a slow eye adaptation (1 to 2 s) toward a target average. Measure: frame mean today is 0.08
  (canyon) to 0.28 (Accord); with auto-exposure a dark canyon would lift and a floodlit square would
  settle, which is how a camera and an eye behave.
- The grade stays: ink shadows, warm/cool split, palette pull. It moves after the tone mapper (display
  space), ideally baked into a 32³ LUT, so it costs one texture read.

### 4.4 Material families

| family | albedo (linear) | roughness | notes |
|---|---|---|---|
| painted towers (stone, render) | 0.05–0.15 | 0.7–0.9 dry, 0.15–0.3 wet | today 0.01: needs the curve |
| civic white stone (honed) | 0.40–0.55 | 0.6 | today 0.31 but unlit; lit it may come up |
| Undercity brick, soot | 0.04–0.12 | 0.85 | soot is the low end |
| asphalt | 0.05–0.10 | 0.9 dry, 0.05–0.2 wet | wet asphalt is a mirror: the reflections carry it |
| metal (brass, bronze, iron) | specular colour 0.5–0.9, no diffuse | 0.3–0.6 | brass "orange plastic" today is diffuse colour |
| glass | 0.04 reflectance | 0.02–0.1 | dark panes hold the sky |
| water (canal, fountain) | 0.02 reflectance | 0.02 | |
| cloth (washing, banners) | 0.1–0.5 | 0.9 | today gains 2 to 5× (cloth adds its own light) |
| figures (skin, coats) | 0.05–0.35 | 0.6–0.9 | |

The census tool reports every family's albedo and shown-÷-base ratio, so a new module can be checked
against this table before it ships (`node tools/render/lab.mjs ... --census`).

### 4.5 How the painterly look survives

- The brush lives in the **albedo**: gouache pulls, dry drag, ashlar, ink lines, gilt, all vary the
  base colour (and later roughness), and light then falls on them. That is how a painting works: the
  pigment is fixed, the light changes.
- The **shapes of light** stay designed: moon pools from the massing sweep, ember and abyss shafts,
  floodlit recesses, window runs. They become modulations of irradiance or placed lights.
- The **air** (`busAir`) is already a physically shaped model (banded extinction along the ray). It
  keeps working on radiance; its colours become in-scattered light in the same units.
- The **grade** (palette pull, ink, chroma knee) moves after the tone mapper, where it is a look, not
  a lighting rule.
- Edge catch-lights (`edgeTint`) are a stylisation and stay additive, but scaled into the budget.

## 5. Costed effect budget (1080p, M1 Max)

Isolated cost of each prototype pass on the game's own frame (`--fxwall`; the frame is drawn once,
then the pass alone 30 times; median of 5). Accord / Opening / Long Street / Aerial.

| effect | ms | what it buys toward "high-end PC" | order |
|---|---|---|---|
| HDR frame (RGBA16F instead of RGBA8, 2× MSAA) | **no measurable cost**: whole frame 9.1 / 18.8 / 18.6 / 22.7 with it, 9.1 / 18.8 / 18.6 / 22.6 without | real highlights, real bloom, a tone mapper; required by everything else | 1 |
| Bloom, 6-level mip chain | 0.56 / 0.56 / 0.54 / 0.55 | lamps glow like lenses see them, wide soft halos in rain | 1 |
| Depth prepass | **saves 4 to 12 ms**: whole frame 9.1 / 18.8 / 18.6 / 22.7 → 5.3 / 9.2 / 6.2 / 11.0 | the paint shader runs once per visible pixel instead of once per overdrawn fragment; pays for everything else on this list | 2 |
| Per-pixel lamps (32 most important, uniform loop) | +1.6 to +5.0 without a prepass; **+0.4 to +1.4 with it** | lamp pools, wet glints, light that matches its lamp; clustered lists remove the 32 cap (section 8) | 3 |
| Ambient occlusion (GTAO-style, half res, depth only) | 0.49 / 0.44 / 1.14 / 0.37 | grounding: every corner and ledge sits in the stone | 4 |
| Volumetric light in the air (1/4 res, 24 steps) | 0.25 / 0.27 / 0.31 / 0.28 | lamp cones, searchlight shafts, smog, rain in light | 5 |
| Contact shadows toward the moon (full res, 12 steps) | 0.28 / 0.21 / 0.29 / 0.19 | small things stop floating | 6 |
| Screen-space reflections (half res, every pixel, worst case) | 0.38 / 0.57 / 0.40 / 0.32 | wet walls and glass; today only the ground has them | 7 |
| TAA resolve (full res) | 0.24 / 0.25 / 0.24 / 0.26 | stable fine detail (window grids, rails); allows a lower internal resolution and dropping MSAA | 8 |
| Film grain, vignette, lens dirt | < 0.1 | finish | any time |

With the prepass, everything in this table together (HDR, bloom, per-pixel lamps, AO, air, contact
shadows, SSR, TAA: about 3.5 to 6 ms) still leaves the frame cheaper than today's 9 to 23 ms. Without
the prepass, the same list would push every view but Accord past 20 ms.

The prepass was measured with a lab-grade version (`prepass` variant: `MeshDepthMaterial` for the
depth pass). It ignores custom vertex motion, so a few posed or animated objects drop out of the
render (`after/render/cmp/prepass-opening.jpg`); the saving is an upper estimate. A real one uses each
material's own vertex shader for depth; expect most of the saving to hold, because the frame is
dominated by the paint fragment shader on overdrawn towers.
The ordering rule: light first (HDR, tone map, the model), then light shapes (per-pixel lamps, AO,
air), then stability (TAA), then reflections.

Not recommended now: dynamic shadow maps for thousands of lamps (no browser budget for it; bake the
visibility instead), ray-traced anything (no browser API), screen-space GI (noisy, expensive, and
the bake does it better for a static city).

## 6. Rain that reads as real

### 6.1 Why it reads as an overlay

Measured with `--raindiff`: the frame with the rain's own draws (streaks, curtains, impacts) minus
the same frame without them, same pose and clock, 1280×720. "Added" is mean display brightness the
rain adds; "spread" is how unevenly it lands across a 16 × 9 grid of the screen (coefficient of
variation: low means an even veil, high means it gathers where the light is).

| view | added | spread | share landing on pixels that were dark |
|---|---|---|---|
| Long Street (floor) | 0.0005 | 2.6 | 7% |
| Courts (floor) | 0.0009 | 1.7 | 4% |
| Accord plaza | 0.0007 | 0.75 | 11% |
| Opening (Terrace) | 0.0042 | 1.7 | 4% |
| Chase (mid-city, in flight) | 0.0066 | 1.5 | 14% |
| Searchlight view (mid-city) | 0.0088 | 1.0 | 16% |

- Up in the city, where most flying happens, the rain adds 5 to 15 times more light than on the
  lamplit floor, and spreads it evenly over the frame. That is a veil on the glass.
- The cause is one line: each streak's colour starts from a fixed blue-white
  (`vec3(.5,.72,.95) × weight`, weather.js) before any lamp light is added, and the curtains do the
  same (`vec3(.5,.74,1.)`). Every drop glows by itself, whether or not light reaches it. Real rain is
  invisible in the dark and shows only where light passes through it.
- The streak tiers (20, 54, 128 m boxes around the eye) give about the same number of streaks per
  screen pixel at every distance, the same width on screen, and additive blending only (no dimming of
  what is behind). Uniform density, uniform width, pure addition: the signature of an overlay.
- Rain does not change the air: lamps do not grow halos, the searchlight beam does not thicken,
  distance does not grey out. And the wet look is limited to top surfaces within 95 m and the floor.

Side by side (dry | today's rain, top; lit-only drops | lit drops + air pass, bottom):
`after/render/cmp/rain-{street,courts,plaza,chase,beam,opening}-dry-base-lit-vol.jpg`.

### 6.2 Design

- **Drops are lit, never luminous.** A streak's colour is the light arriving at it: lamp volumes and
  per-pixel lamps, the searchlight, a faint sky term. Forward scattering makes drops between the eye
  and a lamp brightest. Drops in the dark are nearly invisible, which is what makes the lit ones read.
- **Rain is part of the air.** The volumetric pass adds droplet scattering where the rain map says the
  sky is open: lamp cones, a halo round every lamp, the searchlight beam turning solid, distant streets
  greying out. Forward-peaked phase (g 0.75 in rain, 0.35 dry). This is the single biggest change.
- **Layers by distance.** Near: a few big soft streaks (defocused). Mid: the streaks. Far: no streaks,
  only the air pass's extinction and in-scatter. Today the three streak tiers keep the same density per
  screen pixel at every distance, which is what reads as a texture on the glass.
- **Wet materials, not wet paint.** Rain lowers roughness (0.8 → 0.2 on stone, 0.9 → 0.05 on asphalt)
  and darkens porous albedo by about 30%. Reflections then come from the per-pixel lamps' glints and
  from SSR on the ground and walls. Today only top surfaces within 95 m (and the floor) get wet.
- **Splashes, drips, mist** stay (they are good), lit the same way; add ground mist as a thin height
  band in the air pass near wet ground.
- **Off costs nothing.** With rain off: streaks, curtains and impacts are not drawn (as today); the air
  pass loses its rain term (a uniform test); wet roughness is a uniform at zero.

### 6.3 What the prototype shows

- **Lit-only drops** (`rainlit` variant: the self-glow cut to a faint sky term, lamp light ×1.25 to
  ×1.5 with stronger forward scatter). The light the rain adds falls 85 to 97% in the mid-city views
  (chase 0.0066 → 0.0006, searchlight view 0.0088 → 0.0002, opening 0.0042 → 0.0004) and its spread
  rises (chase 1.5 → 5.1, opening 1.7 → 5.2, searchlight view 1.0 → 2.8, plaza 0.75 → 1.9): the rain
  now gathers where the lamps are instead of veiling the frame. On the floor, where lamps were already
  doing the work, it changes little.
- In stills that makes the rain nearly invisible away from lamps. That is physically right but is only
  half of the job: the other half is the air pass (halos and cones in rain) and per-pixel lamps for the
  streaks near the eye. The prototype air pass (`volume` effect) shows halos round the street lamps and
  the searchlight's beam through the rain (`after/render/rain/rain-street-probe.jpg`,
  `rain-beam-probe.jpg`), but its strength is untuned and it reads better in motion than in a still.
  Treat these renders as a direction, not a look.
- **Cost of the air pass**: 0.22 to 0.45 ms dry and 0.29 to 0.47 ms in rain (1280×720, quarter
  resolution, 24 steps); 0.25 to 0.31 ms dry at 1080p. The rain term (one shelter lookup per step)
  is 0.05 to 0.2 ms and is skipped by a uniform when the rain is off.
- **Compute rain** (WebGPU prototype): a million stateful particles update in 0.1 ms; drawing them is
  the cost (1.8 ms). The current stateless 14,000-streak lattice is already cheap; what rain needs is
  light, not more drops.

## 7. Compute rain and particles

WebGPU compute makes stateful particles cheap (section 8 numbers). For rain specifically the current
stateless lattice is already efficient, so compute rain is not the reason to move: the reason would
be particles that collide with moving things (the glider, the train), splashes that spawn where drops
actually land, and puddles that fill. Those wait for WebGPU.

## 8. WebGPU or WebGL2

### 8.1 What migrating costs

- three r180's `WebGPURenderer` draws only node materials (TSL). It does not run `ShaderMaterial`
  GLSL or `onBeforeCompile` patches, on its WebGPU backend or on its WebGL2 fallback backend. All
  38 Vesper materials (about 4,500 lines of GLSL: `paint`, `bus`, `lighting`, `stone`, rain, sky,
  clouds, cloth, figures, cars, the post passes) would have to be rewritten in TSL.
- Raw WGSL (`wgslFn`) would be quicker to translate but runs only on WebGPU, so it throws away the
  fallback. TSL is the only route that keeps one codebase for both backends.
- The custom tools that patch shader source by anchor strings (`dryShelter` in weather.js, the civic
  motion patch, `banners.js`, `life.js`) would need a different mechanism (TSL node hooks).
- Rough size: the shader library (bus, lighting, stone, paint) is the hard half; the rest are small
  materials. Weeks of agent work plus look-matching, not days. Compile time of very large TSL graphs
  is a known risk and must be measured on `paint()` before committing.

### 8.2 What it unlocks, measured

Prototype: `proto/webgpu-clustered/` (raw WebGPU, no three.js), with the game's real 4,445 lamps and
18,685 collision boxes, at the game's views, 1080p, timestamp queries. Depth prepass, cluster
assignment in a compute pass (32 × 18 × 32 froxels, exponential depth slices, up to 128 lamps each),
forward clustered shading with inverse-square falloff into RGBA16F, tone map.

| view | whole frame, lamps on | lamps off | lamps per occupied cluster (mean / max) | clusters at the 128 cap |
|---|---|---|---|---|
| Accord stop | 1.13 ms | 1.05 ms | 3.0 / 49 | 0 |
| Opening | 1.35 ms | 1.03 ms | 10.4 / 128 | 2 |
| Long Street | 1.41 ms | 1.07 ms | 11.3 / 128 | 48 |
| Aerial | 1.40 ms | 1.04 ms | 10.8 / 128 | 24 |

- Per-pixel light from every lamp in the city costs 0.1 to 0.4 ms of shading on box geometry. The
  assignment compute is inside the "off" column (it still runs), so all of it is under about 1 ms.
- Apple's GPU overlaps passes, so per-pass timestamps add up to more than the frame (the tone-map
  pass "takes" 0.8 to 1.2 ms because it waits on the shading). The span from the first to the last
  timestamp is the reliable number and is what the table shows.
- A coarser grid (16 × 9 × 24) is not faster in total and fills more clusters to the cap. Long Street
  and the aerial view overflow 128 in up to 48 clusters: use 256 or rank lamps by contribution.
- **The same assignment on the CPU in JavaScript** (`tools/render/cpu-cluster.mjs`, per lamp over the
  froxels its sphere touches): median 0.08 to 0.70 ms for 32 × 18 × 32, 0.24 to 0.30 ms for 16 × 9 × 24.
  So clustered lighting does **not** need WebGPU. On WebGL2 the lists go into a texture each frame
  (about 160k entries, 320 KB) and the shader loops exactly as in the prototype.
- In the WebGL2 game, a simpler per-pixel loop (the 32 most important lamps for the whole frame, no
  clusters, no prepass) added 1.6 to 5.0 ms to the geometry pass at 1080p. The difference from the
  prototype's 0.1 to 0.4 ms is the paint shader running on overdrawn fragments and the loop not being
  culled per cluster: the prepass and the clusters are what make per-pixel lamps affordable.
- **Compute particles**: 262,144 stateful rain particles update in 0.03 ms, 1,048,576 in 0.08 to
  0.10 ms. Drawing 1M streaks costs about 1.8 to 1.9 ms (that is rasterisation, the same on WebGL2).

What WebGPU really buys later, beyond the prototype: GPU-driven culling and indirect draws (the
geometry pass is the bottleneck), the progressive light bake on the GPU instead of a worker (4.6M
shadow rays is milliseconds of compute), particles that collide with moving things, storage buffers
instead of packing data into textures, and an HDR canvas: on the owner's XDR display a WebGPU canvas
configured with extended tone mapping can show lamps and neon brighter than paper white, which no
WebGL page can. That last one is a genuine "new standard" lever for this Mac.

### 8.3 Browser support (not re-checked in this run: web access was unavailable)

As of mid-2026: Chrome and Edge on Windows, macOS and ChromeOS since 2023 (Android since early
2024); Safari 26 (macOS Tahoe, iOS 26) since autumn 2025; Firefox on Windows since 141 (mid-2025)
and on Apple-silicon macOS since late 2025; Linux still partial. Desktop coverage is most players,
not all (older Safari, Linux). Verify before the port.

### 8.4 Decision

Stay on WebGL2 for the refinement rounds. Everything in sections 4 to 6 (light model, HDR, bloom,
prepass, clustered lamps with CPU assignment, AO, the air pass, TAA) works on WebGL2 at the measured
costs. Port to `WebGPURenderer` + TSL as one planned project afterwards, when the shader library has
settled, keeping the WebGL2 backend as the fallback (TSL compiles to both). Before the port, write a
TSL version of `paint()` alone and measure compile time and frame cost; that is the go/no-go.

## 9. Baked light and real-time light: the contract with the bake track

The Colab bake (Hermes) is off until geometry locks. When it returns, split the work like this:

**Baked (offline, static geometry only)**
- Irradiance volumes: indirect light (bounce) from lamps, sky and moon, as L1 spherical harmonics
  (RGB × 4 coefficients) in half-float, on the existing grids (`cityLight` 7 m, `laneLight` /
  `underLight` 2 m, `roadLight` 3 m). Units: scene units of section 4.2.
- Lamp visibility: per voxel, the fraction of each nearby lamp's light that is unoccluded, packed as
  the visibility of the 4 strongest lamps per voxel (index + 8-bit visibility). The per-pixel lamps
  multiply their light by it. That is the shadow the clustered lamps lack.
- Sky visibility (ambient occlusion at the 2 to 7 m scale), replacing `cityLight.a`.
- Rain exposure (`rainExposureAt`, already specified in `notes/r6-rain.md`).

**Real-time**
- Direct light from every lamp (clustered, per pixel, specular included), the moon with its shadow
  map, the searchlight, floodlights, moving lights (cabs, the train, the glider's lamp).
- Small-scale occlusion (GTAO), contact shadows, reflections, the air, rain.

**Contract**
- `assets/lighting/manifest.json` lists each volume with grid, encoding (`sh1-rgb16f`,
  `vis4-rgba8`), units (`scene`), lamp-list hash and geometry hash. The runtime refuses a volume whose
  geometry hash does not match the build and falls back to the progressive worker bake.
- The lamp list (`gatherLamps`, `reachLamps`) is the shared source of truth: same positions, colours,
  power and range for the bake and for the clustered lights, exported by one script.
- The progressive in-browser bake (`light-bake.js`) stays as the fallback and for file:// builds. It
  bakes visibility, which it already computes (its shadow rays); it should stop baking direct light
  once the clustered lamps exist.

## 10. Migration plan

Each step ships on its own, keeps the game working, and has a before/after test with the lab
(`tools/render/lab.mjs`, census + renders + wall clock on the same views).

1. **Measure and lock the baseline.** Census of the 9 Accord/context views, wall clock on the four
   timing views at 1080p. Test: the numbers in this document reproduce within noise.
2. **Depth prepass** (look-neutral, buys the budget). Depth-only draw of opaque geometry using each
   material's own vertex shader (a `#define DEPTH_ONLY` that returns before the fragment work, so
   moving trains, cloth and civic motion match), then the normal pass with depth already in place.
   Test: renders identical to the baseline (pixel diff), wall clock down by at least a third.
3. **Explicit emission.** Replace the "bright means self-lit" guesses (`lightScene` `dark`,
   `busLight` and `busGlue` `e`) with an emissive flag in the vertex data (lamps, windows, neon).
   Test: census gain of civic ivory falls toward the buildings'; Opening/chase/aerial unchanged
   within 0.01.
4. **HDR frame and the finish.** RGBA16F frame, mip-chain bloom, exposure, Khronos Neutral, grade
   after it. Keep today's curve as a switch for A/B. Test: unlit areas unchanged in the census, lamps
   and windows above 1.0 before the tone map, no clipped pixels after.
5. **One light budget in `lightScene`.** The `pbr` variant made real: calibrated albedo curve,
   additive painted light converted to irradiance (moon, sky, bounce, ember shafts, lamps), the
   per-surface knee removed. Then the same for cloth, figures, greenery and cars (each has its own
   light terms; cloth today shows 2 to 5× its base colour). Test: per-family shown-÷-base ratios
   within 2× of each other in the same light.
6. **Clustered lamps.** CPU assignment (under 1 ms; a worker if it grows), index lists in a texture, a
   loop in `lightScene`; downward throw for street lamps; floodlights for the civic facades placed as
   lamps. Lamp volumes keep the far field and the fill. Test: lamp pools visible in the Accord and Long
   Street renders, cost under 1.5 ms on the timing views.
7. **Ambient occlusion and contact shadows**, replacing the finish pass's `contact()` darkening.
8. **The air pass and lit rain.** Volumetric light at 1/4 res, droplets when it rains, drops lit only
   by light, wet roughness. Test: the rain metrics of section 6 (added light in mid-city views down
   by an order of magnitude, spread up), cost under 0.5 ms, the rain term skipped when dry.
9. **TAA**, then a lower internal resolution on slow machines instead of the current stepping.
10. **Baked GI and lamp visibility** when geometry locks (section 9).
11. **WebGPU port** as its own project (section 8), starting with a TSL `paint()` go/no-go.

## 11. Risks

- **Look drift.** Moving light into units changes every module a little. Mitigation: the census and
  same-view renders for every step; keep the old finish curve as a switch until the owner signs off.
- **Light leaks** from per-pixel lamps without shadows (seen in the prototype: a deck lit from below).
  Mitigation: downward throw for street lamps, short ranges, then baked visibility.
- **Cost.** The geometry pass is already 8 to 22 ms at 1080p. Without the depth prepass, per-pixel
  lamps add up to 5 ms. The prepass is not optional.
- **HDR bandwidth** measured free on the M1 Max (the frame is fragment-bound, not bandwidth-bound).
  Weaker GPUs may differ; R11G11B10F is the fallback format.
- **Tone mapper choice** is an art call: Neutral keeps the palette, AgX looks more like film. Show both.
- **WebGPU port size**: 4,500 lines of GLSL to TSL. Doing it before the model settles means doing it twice.
- **Headless numbers** are from one Mac. Low-end machines (integrated Intel, older AMD) were not
  measured; the quality ladder remains the safety net.

## 12. What was measured, and how to reproduce

All runs through the shared memory gate (`heavy.sh`), one browser at a time.

- `node tools/render/lab.mjs <out> <views.json> [--variants a,b] [--census] [--wall N] [--fxwall
  bloom,gtao,ssr,contact,taa,volume] [--raindiff] [--rain on] [--extra lights.json] [--dump dir]`:
  builds the game from `src/` with in-memory patches (`tools/render/variants.mjs`; a patch that does
  not match fails the build), poses fixed views, measures and shoots.
- `node tools/render/census-table.mjs a.json b.json ...`: side-by-side census.
- `node tools/render/webgpu-bench.mjs`: the WebGPU prototype (`proto/webgpu-clustered/`) at the same
  views, with timestamp queries.
- `node tools/render/cpu-cluster.mjs`: CPU cluster assignment for the WebGL2 path.
- `node tools/render/gpu-probe.mjs`: what this browser exposes (WebGL2 extensions, WebGPU features).
- Views: `tools/render/views-accord.json` (Accord Square plus context), `views-time.json` (timing),
  `views-rain.json` (rain).
- Renders: `after/render/` (not committed): `base/`, `var/`, `cmp/` (side by sides), `rain/`, `webgpu/`.
