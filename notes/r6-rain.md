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

- `src/main.js` line 54: `weather(scene,u,renderer,[express,bird.root]) // r6-rain: ...`
  (was `weather(scene,u)`).

No edits to `paint.js`, `lighting.js` or `lens.js`. I left wet ground to Hermes'
`rainWetLook` to keep the merge clean.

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

- Drips are faint. They are thin threads (under a pixel wide at 10 m) and mostly
  read in motion; in stills you have to look for them. Brighter drips looked like
  glowing wires.
- Drips are found from 0.9 m texels, so the start point can sit up to about half a
  metre off the true edge. They are pushed out a lip so they don't hide inside walls.
- The map is static. Anything built or moved after boot (the train, the glider,
  gondolas) neither shelters rain nor gets splashes.
- Things that overhang sideways without a roof above (deep arcades open to the wind
  side) are judged only by the 7 slanted taps; very long overhangs past 42 m count
  as open.
- No wet-ground ripple normals in the surface shader yet (left to `rainWetLook`).
- Frame-time numbers are from headless Chrome on the dev Mac. I did not profile a
  phone GPU.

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
