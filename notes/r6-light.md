# r6 light (lane F): progressive startup light

## What changed

The pre-baked Colab volumes are off (`assets/lighting/manifest.json` `baked:false`; the files and
`loadBakedSpill` stay as the inactive path). Lamp light used to come from `bakeSpill()` at boot:
unoccluded spheres splatted into the RGBA8 volumes. That bled through walls, and the Undercity's
own lamps barely reached its floor. Now:

1. **Instant pass (boot).** `architecture()` gathers every lamp once at the end (`gatherLamps` for
   the halo lamps in the scene, `reachLamps` for the Undercity's `L.lamps` throw descriptors) and
   splats only `cityLight` (`INSTANT=['cityLight']`). The other grids start black (alpha 255). The
   player starts on the terrace, 325 m above the floor, so nothing near him needs those grids in
   the first seconds.
2. **Progressive occluded bake (after boot).** `main.js` calls `startLightBake` one frame after the
   first draw. A blob Web Worker (built from stringified self-contained functions, so file:// and
   the single-file build work) bakes 16³-voxel bricks, nearest the camera first. Below the player
   counts as nearer than above, since he glides down. The camera position is posted every 250 ms.
   Each finished brick fades in over 1 s (smoothstep). It is written into `image.data` and uploaded
   with `renderer.copyTextureToTexture` from a never-uploaded proxy texture that shares the data,
   so each brick uses one `texSubImage3D` and the volume is never re-uploaded whole. Fades step at
   up to 20 Hz within an 8 ms frame budget. Bricks that change nothing are skipped.
3. **Occlusion.** Each lamp-to-voxel pair is tested with shadow rays against the collision
   world's oriented boxes (18,685, plus the Undercity proxy boxes) and quads (49,424) through a
   12 m cell grid. Soft edges come from the lamp centre plus up to 8 jitter points (0.2 to 1.2 m).
   A lamp's own fixture box, and any face it sits on, cast nothing. "Slack": a surface less than
   0.65 voxel (≤3 m) in front of a voxel does not shadow it, so lit faces are not darkened by
   trilinear filtering with the voxel just behind them. Voxels inside solids take the mean of
   their open neighbours. There is no bounce light.
4. **New grid `underLight`** (320×32×150, 2 m, x −336..304, z −652..−352, floor band). It covers
   the Undercity floor that `laneLight` misses. In `spill()` and the street mirror (`paint.js`), it
   is cross-faded with `laneLight` by `laneXZ()`, so there is no seam.
5. **Throw lamps.** The Undercity's reach descriptors bake as wide pools (radius reach/step, ≤9
   cells, falloff 2, strength min(1, .32·k)) into grids with a step of 3 m or less. Halo lamps keep
   the old `lampFilter`/`lampShape` (falloff 6).

Without a Worker (or if it errors, or is silent for 10 s), the same core runs on the main thread:
init and bake are generators, stepped at ≤4 ms per frame.

Test hooks: `window.vesperLight` = `{mode, done, progress, bricks, total, ms, doneMs, ready, fading,
stats}`; `<html data-spill="occluded">` when done. `window.vesperLightMode` set before load:
`'off'` (instant pass only), `'unoccluded'` (same lamps, no shadow rays), `'main'` (forces the
fallback). `tools/shot.mjs`: `SHOT_LIGHT=1` waits for the bake, `SHOT_LIGHT_MODE=...`,
`SHOT_NORAIN=1` hides the rain for A/B diffs.

## Files and hooks

- `src/light-bake.js` (new): bake core (`lightCore`), worker loop, `lightOccluders`, `startLightBake`.
- `src/spill.js`: `underLight` volume, `lampPool`/`gatherLamps`/`reachLamps`/`splatLamps`
  (`bakeSpill` is kept as gather+splat), `laneXZ()` and the under/lane cross-fade in GLSL,
  `loadBakedSpill` skips optional volumes the manifest does not list.
- `src/architecture.js`: the old mid-function `bakeSpill` is gone (comment left); lamps are gathered
  at the end; returns `light:{lamps, occluders()}`.
- `src/collision.js`: `createWorld` also returns `occluders:{boxes,faces}` (the existing arrays).
- `src/undercity.js`: returns `lamps:L.lamps`.
- `src/main.js`: one import, one `light` destructure, one `startLightBake(...)` call at the end.
- `src/paint.js`: the street mirror samples `underLight` too.
- `test/map.mjs`: allows `blob:`/`data:` requests (the worker), as `check-browser.mjs` already does.
- `tools/shot.mjs`: the env hooks above, plus a fix where the first posed view could still show
  the previous frame.

## Timings (this Mac; heavy jobs one at a time)

| | before | after |
|---|---|---|
| `architecture()` in node | 1550–1845 ms | 1616–1912 ms (noise; same work) |
| light work inside boot | `bakeSpill` 22–34 ms | gather 2–3 ms + city splat 3–10 ms |
| Chrome boot long task | 1908–1924 ms | 1835–1978 ms (noise) |
| worker ready (grid + lamp lists) | – | 25–260 ms |
| worker bake, all 852 bricks | – | 1.3 s (1.55 s before the grid rewrite) |
| everything faded in, from bake start | – | 2.4–2.8 s |
| main-thread fallback, bake / faded in | – | 5.9 s / 7.0 s, no task over 50 ms after boot |

Boot does not grow. The light part of boot shrank by about 20 ms, but that is below the noise of the
whole 1.6–1.9 s boot, so in Chrome it is not measurable. The bake finishes far inside the brief's
15–30 s budget. It is done before the player could reach the floor (the glide down takes much
longer than 3 s). Work per bake: 518k lamp-voxel pairs, 4.6 M rays, 110 M box/face tests.

Frame time (built `Vesper.html`, terrace, headless Chrome with GPU): with the worker baking, median
16.7 ms and p95 16.7 ms, the same as `vesperLightMode='off'`. Quality stays at level 0. In the
main-thread fallback, also 16.7 / 16.7. On runs where the machine was loaded, before and after
dropped quality equally.

## Memory

- `underLight`: +6.1 MB (320·32·150·4). The other grids are unchanged (city 8.8 MB, lane 5.5 MB,
  road 5.9 MB). The proxy textures share the same arrays and are never uploaded to the GPU.
- Main thread during the bake: the lamp list (4,445 × 9 floats) and the occluder arrays (2.9 MB)
  until the worker answers; then they are dropped. A pending brick holds two 16 KB copies.
- Worker: occluder arrays, a CSR cell grid and per-lamp candidate lists, a few MB. Freed when the
  worker is terminated at the end.

## Contracts kept

- `u.cityLight/laneLight/roadLight` (and now `u.underLight`) are the same RGBA8 `Data3DTexture`
  objects with the same grids and alpha 255. They are updated in place, and `image.data` is always
  current (glider-light reads it on the CPU; rain samples the textures).
- `loadBakedSpill` still works if the manifest is turned back on. The bake notices a swapped
  texture and leaves that grid alone.
- file:// works (blob worker; `check-browser.mjs` file:// pass is clean).
- Start position, sky, bus, weather, rain, glider and score code are untouched.

## Owners' one-line hooks (not done here)

- `src/glider-light.js` and the `lampGLSL` in `src/weather.js` read `laneLight` but not
  `underLight`. On the Undercity floor outside laneLight's box, they see only `cityLight`. Each
  needs the same `+ underLight * (1 - laneXZ)` term `spill()` uses.
- The offline exporter now lists `underLight` (it walks `volumes`); a future Colab bake would make
  one more file. The `optional` flag keeps older manifests loading.

## Renders

`after/r6-light-*.jpg`: before | after, rain hidden, same pose and clock:
terrace, long-street, rag-fair, courts, courts-back, heap, works, smithy, accord, under-bridge,
floor-from-150. `after/r6-light-occlusion-{long-street,courts-back}.jpg`: unoccluded | occluded,
with the difference ×6 below.

Mean luma (0–255), before → after: long-street 61.5 → 73.7, rag-fair 52.0 → 65.4, courts
47.2 → 56.2, courts-back 38.5 → 47.4, heap 52.1 → 54.7, works 50.1 → 51.5, terrace 35.0 → 35.0,
accord 52.0 → 51.9, under-bridge unchanged, floor-from-150 26.2 → 26.4.
Unoccluded at the same strength: long-street 74.8, courts-back 48.3, courts 56.3, rag-fair 65.4.

## Known problems

- Occlusion is real but subtle. Overall it removes 5–9% of the light. You can see it on walls lit
  through buildings in unoccluded mode (long-street's left wall, the courts' back walls), and in
  the colour of the floor reflections. Most lamps hang in open street, so most of their sphere is
  unblocked anyway.
- Road lamps sit above the decks, and the bake grids do not extend under the decks. The
  under-bridge view is identical before and after: no light leaks there, but no shadow is gained
  either.
- The instant pass leaves `laneLight`, `roadLight` and `underLight` black for the first ~2.5 s.
  This is invisible from the terrace start, but a debug pose straight onto the floor at t=0 sees
  an unlit Undercity until its bricks arrive (the nearest bricks come first, within a few hundred
  ms).
- The occluders are collision proxies. Shanties, washing and figures without collision cast
  nothing, and the Undercity proxies are axis-aligned boxes.
- The "terrace" shot view rendered with and without the deck across runs in both trees (a harness
  timing quirk, not this change). The pair used here is consistent.

## Art critique (honest)

The floor finally belongs to its own lamps. Long Street and Rag Fair read as lit streets with warm
pools and wet cobbles that mirror the shop light, instead of a dark trench with one blown-out
brazier halo. The brazier no longer flares white; its light is spread into the street. That is
the biggest win.

The cost is contrast. Walls in the courts and Long Street are now evenly washed in a flat
warm-grey. The noir of the old frames (black walls, a few hot spots) is softer, and some shots now
look more "lit set" than "night slum". The throw strength is already down from .7 to .32 for this
reason. If the owner wants more drama, the next knobs are a lower throw strength (.25) or a
steeper throw falloff (2 → 3), so pools stay bright and walls fall off faster. Occlusion is too
gentle to carry the mood by itself. The heap, works, accord and terrace barely change, which is
right for the terrace start but means the bake's effort is spent almost entirely on the floor.
