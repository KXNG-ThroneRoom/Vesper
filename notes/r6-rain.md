# r6 rain (lane B)

## What changed

Rain used to be screen-space streaks that fell through roofs, bridges and awnings
and never touched anything. Now the rain knows where the city is.

1. **Rain map (one boot render).** `bakeRain` in `src/rain.js` draws the static
   city once, top-down and orthographic, with an override material that writes the
   highest surface at each spot as 16-bit height (RG8). Area x −460..460, z −860..80,
   heights −345..860; 1024² texels = 0.9 m on the ground, 1.8 cm in height.
   Moving things (train, glider, blimp, gondolas, traffic) are left out.
   The read-back is async: until it lands, shaders sample the render target; then
   the map becomes a 2 MB RG8 texture, the 8 MB target is disposed, and a
   Uint16Array copy stays on the CPU for queries.
2. **Shelter test (`rainReach`).** 7 taps up the wind slant
   (0, 1, 2.5, 5, 10, 20, 42 m). If any tap finds a surface above the slanted ray,
   the point is sheltered. That gives dry ground under bridges, decks, awnings and
   the chalice, leaning with the wind.
3. **Streaks (draw 1).** 18,500 drops on a lattice anchored to the world in three
   nested tiers (20 m, 54 m, 128 m boxes) around a point slightly ahead of the
   camera. `rainDrift` is the time integral of the wind lean, so a veering wind
   bends the rain without scrambling it. Each streak is the drop's motion relative
   to the camera over a short exposure (camera velocity is tracked in `updateRain`),
   with its brightness divided by its length so fast flight doesn't make rain
   brighter. Streaks are cut off by the map: the upper end must reach open sky, and
   fragments under the surface below are discarded, so drops end on the roof or the
   cobbles. Lamp light comes from the baked spill volumes (`cityLight`, `laneLight`,
   `roadLight`) with a forward-scatter term, so drops near lamps glow.
4. **Curtains (draw 2).** The old 84 distant rain sheets now end at the roofs
   they fall on (clipped per pixel against the map), take lamp colour per vertex,
   and fade with the wind gusts.
5. **Impacts (draw 3).** One instanced mesh holds both splashes and drips:
   - 900 near and 1,300 far splash spots, re-hashed each life (0.26–0.42 s), placed
     on the map surface, kept off rough spots (wall tops, edges) and sheltered
     spots. Each splash is a crown (sheet plus six thrown droplets) and a ring on
     the ground. Lamp-lit.
   - 1,024 drip candidates on a 1.5 m lattice around the camera. A candidate
     becomes a drip only if the map steps down 1.6–36 m next to it (an eave, deck
     edge, awning, cornice) and the roof above is exposed. Beads fall under gravity
     and stretch as they speed up; about one in five runs as a steady stream; each
     lands in a splat ring.

Counts follow the quality ladder (1, .86, .74, .63, .54) and drop a further ×0.72
on touch devices.

## Cost

| | before | after |
|---|---|---|
| Draw calls for rain | 2 | 3 |
| Persistent GPU memory | ~0 | 2 MB (RG8 1024² map) |
| Boot | — | one offscreen draw + async read-back: 16.6–20.9 ms main thread, 52 meshes (8 MB target freed after) |
| Per-frame offscreen passes | 0 | 0 |

Frame time A/B (`tools/rain-bench.mjs`, headless Chrome on the dev Mac, 1280×720,
median of 40 synced frames, median of 3 runs; old `weather.js` swapped in for A):

| view | old run 1 | new run 1 | new run 2 | old run 2 |
|---|---|---|---|---|
| street | 19.0 | 16.6 | 17.4 | 16.6 |
| quarter | 20.1 | 17.2 | 19.5 | 19.4 |
| chase | 19.1 | 17.7 | 19.7 | 17.6 |
| aerial | 24.6 | 22.7 | 23.5 | 24.0 |

The difference is inside run-to-run noise (about ±2 ms). No measurable cost.

## Seam for Hermes' bake (`src/rainWet.js`)

My runtime rain does not need the bake and does not declare `rainWet`, `rainRip`,
`rainOn`, `rainExposureAt` or `rainWetLook`. All my names start with `rain` plus a
capital that does not clash (`rainMap`, `rainLean`, `rainEye`, `rainDrift`,
`rainTime`, `rainTop`, `rainReach`, `rainReach3`, `rainLamp`, `rainLuma`, `rainFwd`).

The seam is `rainReach(p, lean, s0)` in `rainGLSL` (`src/rain.js`). It returns
0 (sheltered) or 1 (open). When `rainOn==1`, refine it in one place:

```glsl
float open = rainReach(p, lean, s0);                // my 0.9 m heightmap: sharp edges
#ifdef RAIN_WET_BAKED
open *= smoothstep(.15, .5, rainExposureAt(p));     // Hermes' 7 m cells: occlusion the map can't see (sideways cover)
#endif
```

The heightmap gives fine edges (awning lips, bridge decks); the baked exposure adds
cover the top-down map can't see. Surface wetness and ground ripples in `paint.js`
belong to Hermes' `rainWetLook`; my splashes already add rings where drops land,
so both can be on at once without double-wet looks.

For lane A: `rainShelter(x, y, z, t)` (CPU) says whether a point is under cover,
for things like a dry glider under a bridge.

## Hooks

- `src/main.js` line 56: `weather(scene,u,renderer,[express,bird.root],[south]) // r6-rain: ...`
  (was `weather(scene,u)`). The last list is groups hidden at boot but shown in flight; the
  bake shows them for its one draw.
- `src/lens.js`: an import, one `Object.assign(uniforms,rainU)`, `rainGLSL+` on the finish pass,
  `camera.updateMatrixWorld()` at the top of `render()`, and the `puddles()` function, which is now
  one block between `// ── r6-rain: wet ground` and `// ── end r6-rain`.
- `src/paint.js`: no edits. `weather.js` patches the built paint materials once at boot
  (`dryShelter`), keyed on one anchor line (`float wetLight=wash(world.xz*vec2(3.3,.76));`).
  If Hermes changes that line, the patch silently does nothing and
  `document.documentElement.dataset.rainDry` reads 0 (it reads 96 today).

## Tests

All run through `heavy.sh`, one at a time:

- `node build.mjs`: ok
- `node test/flight.mjs`: passed ("Night flight clears the district and hands off to manual flight.")
- `node test/district.mjs`: passed ("District checks passed.")
- `node test/walk.mjs`: passed (desktop and phone errors [])
- `node test/phone.mjs`: "phone: all checks passed" (iphone@1x fps 56.3, p95 33.3 ms; all other profiles 60 fps, p95 16.7 ms; gpu ~298 MB)
- `node check-browser.mjs`: no errors on desktop, mobile emulation or the file:// fallback

## Renders

- `after/r6-rain-before/`: before.
- `after/r6-rain-a3/`: after, all views (groundA, roofs, market, chase, washing, underBridge ...).
- `after/r6-rain-a5/`: drip views (eaves, bridgeEdge).
- `after/r6-rain-map.png`: the rain map (north up, bright = high).

## Bugs found on the way (for the next person)

- GLSL `vec3(xz, y)` puts y into z. Always write `vec3(xz.x, y, xz.y)`.
- `smoothstep(a, b, x)` with a > b is undefined in GLSL; it happened to work in the
  old code. Use `1. - smoothstep(b, a, x)`.
- Billboards built from a camera-facing basis can end up back-facing: the impacts
  material is `DoubleSide`.

## Known problems

- Drips are still subtle in stills (short beads along the wall, brightest near lamps).
  Awnings under balconies get none, correctly, so low eaves rarely drip in the Old Quarter.
- Drips are found from 0.9 m texels, so the start point can sit up to about half a
  metre off the true edge. They are pushed out a lip so they don't hide inside walls.
- The map is static. Anything built or moved after boot (the train, the glider,
  gondolas) neither shelters rain nor gets splashes.
- Things that overhang sideways without a roof above (deep arcades open to the wind
  side) are judged only by the 7 slanted taps; very long overhangs past 42 m count
  as open.
- The rain map includes the south city (shown for the bake), which is hidden while walking.
  Its roofs shelter rain and catch splashes even then; it is 70 m or more from the walk areas.
- Frame-time numbers are from headless Chrome on the dev Mac. Phone is not a target.

## Art critique (honest)

The ground now looks hit by rain: the street in `groundA` has scattered crowns and
rings that sit on the cobbles, stop at the kerb and don't appear under the bridge
deck in `underBridge`, which reads as real shelter. Splashes are now restrained;
the first pass (huge white rings) looked like a lake. The streaks themselves look
about the same as before in stills: thin, cool, a little sparse in close-ups. The
big wins show in motion and on the ground, not in the air. Curtains at distance are
still the weakest part: flat sheets that only work because the fog hides them.
Drips are physically right but too shy to notice; a next pass could add a brief
bright highlight to each bead where it crosses lamp light.

## Pass 2 (after the round merge)

Merged `feat/undercity` (lanes A, C, D, E) first. Then:

1. **The rain map has the new city.** 65 meshes (was 52): the Undercity (terraces, shanties,
   market, halt, lifts), the civic tier and podium, the Belfry eye's structure (its hook only sets
   uniforms, so it is allowed in), and the south city (hidden at boot, shown for the bake). People
   (`folk`, `people`) and the swing are left out. `after/r6-rain-map.png` shows the result.
2. **Wet ground (lens.js `puddles()`).** A pixel is open when it is the top surface at its spot
   (the rain map, to a few cm) and slanted rain reaches it (two slants averaged, for a soft rain-shadow
   edge). Open ground gets analytic ring ripples (three staggered cell layers, no texture), puddle
   patches with a near-mirror, and wet stone. Sheltered ground keeps 12% of the mirror. Roofs,
   decks and courts within 60 m get the same treatment, not only the street floor.
   The painted street sheen (paint.js `wetLight`) is cut to 28% under shelter by the boot-time
   patch, so lamp streaks no longer shine under bridges.
3. **Found a real lens bug.** `lens.render()` copied `camera.matrixWorld` before three updated it,
   so the puddle pass worked from last frame's pose: about 1 m off per frame at 60 m/s, and a whole
   view off in posed shots. One line fixes it (`camera.updateMatrixWorld()`).
4. **Searchlight.** Streaks, curtains and splashes add `busSpotC.rgb*busSpotAt(p)` (src/bus.js).
   Streaks get a forward-scatter lobe (drops flare when the beam points toward the eye). The beam
   now reads as a shaft full of falling rain (`after/r6-rain-p2/beamSide.jpg`).
5. **Flight motion.** The pass-1 shots never showed motion blur: the shot tools reset the camera
   velocity between frames. `tools/rain-fly.mjs` glides a camera at a fixed speed and warms 16 frames
   before each shot. With real velocity the streaks turned radial (correct) but faded to nearly nothing
   at 60 m/s, because the energy rule divided the light by the smear length. Now: longer caps (3 / 4 /
   4.5 m per tier), a gentler energy rule (exponent .3, floor .1) and up to 2.3x weight at speed. At
   60 m/s the rain is a rush of radial lines from the heading; at 26 m/s it is slanted rain with a
   radial pull (`after/r6-rain-fly/v60-2.jpg`, `v26-2.jpg`).
6. **Curtains as moving sheets.** Bands of heavy rain in world space travel downwind across every
   veil at once (a front crossing the district), torn by noise, plus vertical shafts.
7. **Drips.** At least 1.5 px wide at any distance, cool and dim in the dark, bright only near lamps,
   beads every 0.16 to 0.7 s (streams faster) that thin out over the fall, no continuous rope
   except a short one on streams.

### Pass 2 cost

- Draw calls: still 3. GPU memory: unchanged (2 MB).
- Boot: the bake draw is now 34.6 to 35.7 ms (was 15 to 17) because it draws the south city
  (870k vertices). That is the south city's first GPU upload, moved from its first appearance in
  flight to boot, not new work. Dropping `[south]` from the hook brings it back to about 17 ms.
- Frame time, pass 1 (`src/{weather,lens,rain}.js` at the merge) vs pass 2, `tools/rain-bench.mjs`,
  headless Chrome on the dev Mac, median ms, two runs each:

| view | pass 1 | pass 2 |
|---|---|---|
| street | 11.5 / 11.5 | 12.0 / 11.7 |
| quarter | 12.3 / 12.4 | 13.0 / 12.9 |
| chase | 12.5 / 12.6 | 12.9 / 12.6 |
| aerial | 15.4 / 15.8 | 16.0 / 15.5 |
| washing | 10.2 / 10.4 | 10.7 / 10.4 |
| beam | 11.9 / 11.4 | 11.9 / 11.4 |

  About +0.3 ms on street views (the puddle pass now runs on more pixels), nothing measurable elsewhere.

### Pass 2 tests

`node build.mjs` ok; `test/flight.mjs` passed; `test/district.mjs` "District checks passed.";
`test/walk.mjs` "walk browser checks passed" (no errors); `check-browser.mjs` no errors on desktop, mobile
emulation or file://. `test/phone.mjs` skipped: phone is not a target (owner decision).

### Pass 2 renders

- Before: `after/r6-rain-p2before/` (beam views), `after/r6-rain-a3/` (pass 1 ground views).
- After: `after/r6-rain-p2/` (groundA, underBridge, washing, eaves, bridgeEdge, beamSide, beamUp,
  beamFloor) and `after/r6-rain-fly/` (v26-0..2, v60-0..2).

### Pass 2 critique

The ground is the big change: `washing` and `groundA` now read as a wet night street, with
window light pooled in the puddles, and `underBridge` shows a dry run under the deck. The edge
of that dry run is still too straight across the road. The beam full of lit rain is the best
image here. The 60 m/s speed lines sell speed, though the radial lines near the heading are thin. Ripple rings
barely show in stills (the mirror hides them); they show in motion. Drips are better but still
the quietest part.

## r7 polish (owner: "too aggressive, way too much screen real estate"; "an option to turn it off")

### Less rain on screen
Measured with `tools/rain-cover.mjs`: the same frame drawn with and without the air rain (streaks and
curtains); coverage = share of pixels the rain lifts by more than 3/255, mean = average lift (0-255).
Splashes, drips and wet ground are in both frames, so only the falling rain is counted.

| view | coverage before | after | mean lift before | after |
|---|---|---|---|---|
| terrace (opening) | 29.1 % | 15.9 % | 3.41 | 1.81 |
| street (Old Quarter floor) | 1.08 % | 0.39 % | 0.23 | 0.08 |
| street 2 (washing lane) | 1.15 % | 0.60 % | 0.24 | 0.10 |
| chase, 26 m/s | 45.2 % | 18.1 % | 5.31 | 1.77 |
| flight, 60 m/s | 44.9 % | 17.9 % | 5.28 | 1.70 |

About half while standing, about 40 % of the old coverage in flight (the speed lines were the wall).
What changed (all in `src/weather.js`, each marked `r7-polish`):
- Streaks: 14,000 drops (was 18,500); width `.003+.0015z` (was `.0038+.0019z`); the nearest drops fade in
  from 1 to 3.5 m (was .5 to 2 m) and the near tier is at 72 %; shorter smears (2.4 / 3.2 / 3.8 m caps).
- Speed lines: the in-flight gain is ×1.55 at 50 m/s (was ×2.3), so 60 m/s is a light rush, not a wall.
- Curtains: start 80–180 m out (was 60–150), gust weight `.16+.6·g` (was `.16+.84·g`), and the
  moving bands and shafts are flatter (`(.026+.075s)(.4+.8 front)(.7+.45 shaft)`).
- Searchlight on the streaks: the forward flare is `1.8+5·fwd⁶` (was `2.2+14·fwd⁶`), and drops within
  a few metres of the eye barely catch the beam, so flying through the cone is a pale wash.
- Splashes: 700 near and 1,000 far (was 900 and 1,300). Puddles, ripples and drips are unchanged.

### The Rain switch
- Bar button **Rain** next to Music (`aria-pressed`, struck through and dimmed when off), key **K**,
  help line and canvas label updated. Remembered in `localStorage['vesper.rain']` (try/catch).
- `setRain(on, instant)` in `src/weather.js`. Off: `rainU.rainAir` (new uniform, `src/rain.js`) eases to 0
  in 0.7 s (streaks, curtains, splashes, the eye's lit rain, the glider's spray); `rainLean.z` (the ground)
  eases to 0 in 3 s (puddles, rings, drips, and the painted street sheen down to 40 %). Then the three
  rain meshes are hidden: no draws, no vertex work. On: back in 0.9 s (air) and 3 s (ground).
- `<html data-rain>` reads `on`, `drying` or `off` (tests use it).
- Sound: `main.js` passes `rain: rainLevel()` to `score.listen()`; `score.js` scales the rain loop and its
  reverb send by it (two marked lines).
- Glider: `src/glider-light.js` multiplies its rain weight by `rainAir` and dries the cloth in about a
  second when it is 0 (one marked line plus its import).
- Main loop: keeps drawing while the switch fades (`rainFading()`), so reduced-motion views settle too.
- Still running while off: the lens pass's wet-ground branch (`src/lens.js`, not this lane's file) keeps
  its cost; with `rainLean.z` 0 it draws only a faint damp sheen.

### Tests and renders
- `test/browser.mjs` gained a Rain-switch check: K turns it off (until `data-rain=off`), the choice
  survives a reload, the button turns it on, K twice leaves it on, and that survives a reload.
- `after/r7-polish-rain-before-*.jpg` and `after/r7-polish-rain-after-*.jpg` (terrace, street, street2,
  chase, v60), `after/r7-polish-rain-off-*.jpg` (the same views with the switch off).
