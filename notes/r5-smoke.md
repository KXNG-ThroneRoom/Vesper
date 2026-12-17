# r5-smoke — smoke and steam that part around the glider (Claude, 2026-12-17)

## Files
- New `src/smoke.js`: roof/wall survey, stacks, puffs, wake (`wake`, `wakeUniforms`, `wakeGLSL`, `carveGLSL`).
- `src/steam.js` (owned this round): the express's plume now takes the same wake (lines marked `// r5-smoke`: import, `wakeUniforms`, `wakeShift` in the vertex shader, `wakeCarve` in the fragment shader).
- `src/architecture.js`: 2 marked lines — import, and `smoke(scene,u,world)` right after `swing(scene,u)` (after collision capture, so none of it is solid).
- `src/main.js`: 2 marked lines — import, and `wake(u,bird.root.position,u.clock.value)` in `fly()` after `bird.animate` (only while flying and not paused).
- New `test/smoke.mjs` (node, no browser): every roof stack has a roof under it within 0.5 m, every wall pipe has its wall behind it, all inside `BOUNDS`, none within 30 m of the Terrace, ≤4 draw calls, wake ring buffer resets on a teleport.
- New `tools/smoke-wake.mjs`: flies a scripted straight line and shoots chase, look-back and fixed cameras at chosen steps (`node tools/smoke-wake.mjs <out> <script.json>`).

## What it does
- **Survey** (once, at build, ~75 ms in Chrome): candidates are every upright box top in the district (its centre and four corners: setbacks, low roofs) plus the first flat surface a sphere meets falling from the sky on a 10 m grid (crowns built of many pieces). A candidate is a roof only if a sphere cast from 40 m above lands on it facing up, the air above is open (20–50 m), four feet 1.2–3.5 m apart stand on the same level, and no street lamp stands on it (lamps mean a promenade). Excluded: Lyric, hotel, Belfry, club terrace, the Wick, the Terrace, the viaduct corridor.
- **Sites (43 now)**: 16 coal stacks on tenement roofs below y −60, 14 steam vents on mid/upper roofs (both nearest the guided circuit first, spread 24–32 m apart), 3 signature plumes (banded triple flues; two emitter slots each): the club roofs inside the circuit's high loop (110,126,−310), the north leg (70,95,−450), and the one the Terrace eye can actually see rising clear of the first rank (−10,−6,−310, centre of the Terrace view), plus 10 wall pipes found by casting sideways from the circuit to canyon walls 14–60 m off (none nearer the Terrace than z −80, so the opening view stays clean).
- **Puffs**: one instanced mesh, 46 emitter slots × 32 puffs (1,472 quads). Each puff's age, position and size are pure functions of `clock`, the emitter and the shared wind: jet from the mouth (up, or out of the wall for pipes), buoyant climb, wind take-over over ~1.4 s with shear by height (`windAt`/`windGust`), billow wander, growth with age. Per frame the CPU only sorts the 46 emitters back to front (and flips each plume's internal order when the eye is above it) into two uniform arrays (`emA/emB`, 96 vec4).
- **Look**: the express plume's painted puff (noise-eaten cauliflower rim, lumpy relief, three-tone ramp) with per kind colour: steam silver with peach light and amber underside from the lamps; coal smoke warm grey-brown, ember-lit at the mouth (plus an ember halo on each coal pot), greying as it thins. Bus contract for transparent things: `busLamp`, then `busAir` colour and a 30 % alpha thinning; no busLight/busGlue (their relight and highlight knee flattened the smoke into the walls). Puffs fade on the near plane and are culled behind the eye.
- **Wake**: `u.wakeP/u.wakeV` hold 24 samples (glider now + a stamp every 0.14 s, ~3.2 s of trail). For each puff the vertex shader takes the strongest nearby path segment, drifted with the plume's own lift and wind since the glider passed, and pushes the puff out of a tube (≈4–14 m, widening with age), rolls it round the path in two counter-rotating vortices with a little downwash, drags it along the flight direction (~6 m at 40 m/s) and smears it on screen along that drag. The fragment shader carves the tunnel through the puff's painted body. It comes on in ~0.06 s and heals over ~3 s. A launch/teleport starts a fresh trail. Walker and Terrace never call `wake()`, so old stamps age out (no flyer, no wake). The express plume shares it.

## Draw calls
+3 (puffs, stack boxes, ember halos). Terrace view 133 → 136, club view 84 → 87.

## Evidence
- Tests: `node build.mjs` ok; flight, district, route (60/0 failed), auto, courses (54/0 failed), map, cloth, dive, walk, `check-browser.mjs` (desktop, mobile, file://: no errors), new `test/smoke.mjs`: all pass.
- Before/after: `/Users/amirtbz/projects/Vesper/after/r5-smoke/before/*.jpg` vs `after/*.jpg` (same views; `terrace`, `c1`–`c6` along the circuit, `high`); sheets `after/r5-smoke/before-after-sheet.jpg`, `before-sheet.jpg`, `after-sheet.jpg`.
- Wake (straight flight at y 156 through the club plume, 52→41 m/s): `after/r5-smoke/wake/v1-before.jpg`, `v2-during.jpg` (glider inside, puffs thrown aside), `v2-lookback.jpg`, `v3-behind.jpg` / `v4-after1.jpg` (0.5 s and 1 s after, fixed camera on the path) against `ctl-v3-behind.jpg` / `ctl-v4-after1.jpg` (same clock, no flight): the plume is split by a tunnel and pushed into two lobes. Sheet: `after/r5-smoke/wake-sheet.jpg` (row 2 with flight, row 3 controls).

## Known problems
- Soft particles: not done (the depth texture is the frame's own target; sampling it would be a feedback loop). Plumes that drift into a wall clip there as a soft-edged line; coal plumes on setbacks hug their towers.
- Some steam vents read as separate round puffs (cotton balls) rather than a stream at mid distance; wall pipes in particular.
- Signature plumes are bright peach-white on their lit side and flat grey-blue on their shadow side; the lit side can look like cotton wool from the chase camera.
- Only one Terrace-visible signature plume exists: most Terrace sightlines are blocked by the first rank of towers, and the high crowns that are visible fail the roof test (built of thin pieces).
- The survey reads the scene as built; geometry other lanes add before `smoke()` (roads, gondola stations) will be considered as roofs if it passes the tests (lamps on it exclude it).
- `Vesper.html`/`index.html` are rebuilt by `node build.mjs` and left unstaged.

## Critique
The city now visibly breathes from the Terrace and along the circuit, and the fly-through is the best part: at speed the plume tears open around the glider and you see the hole close behind you. Weakest: coal smoke in the depths is subtle (dark on dark even after lightening it), and the puffs are still billboards — close up a plume can look like stacked cotton. Next steps if wanted: a cheap depth prepass for soft edges, longer thinner "stream" puffs for vents, and a ground-level steam layer in the depths streets.

## Art pass 2 (same day, lead's follow-up: "cotton balls")
- **Value:** steam is now a mid warm grey (body .43/.39/.36, self-shadowed heart .2/.18/.19), with a rose rim from the red sky only on the billow crowns and amber from the lamps on the underside. Coal smoke is umber-grey (.2/.155/.13 → .07 heart). Everything is clamped at 0.62, well below lit windows. The puff relief normal (and its tile artefacts) is gone.
- **Structure:** each puff is a streak along its own motion on screen (velocity from the stream's centre-line path, sampled 0.2 s apart). It is long enough to overlap the next puff, so vents and wall pipes read as a continuous stream, and it stretches into streamers downwind as it ages (up to 4× its width). The column stays tight at the root: random spread fades in over the first 45 % of life, and radius grows as t^0.6. Fibre noise is stretched along the streak and domain-warped. Erosion rises with age, so high puffs are torn wisps. Edges are soft all round (no outline rings).
- **Opacity:** about 0.8 at the root, falling as age^0.45 to about 0.1, so towers show through the thin parts.
- **Depths:** coal smoke keeps its ember underglow near the mouth, and has a lighter warm rim that is stronger low down, where it passes in front of lit windows.
- **Kind tuning:** lives are coal 10 s, vent 4.8 s, signature 18 s, wall pipe 4.4 s (more puffs per second for vents, so the stream is continuous). Start radii are smaller.
- **Evidence:** all new renders are in `/Users/amirtbz/projects/Vesper/after/r5-smoke/v2/`.
  - Sheets: `wake-sheet.jpg` (same layout as before), `after-sheet.jpg` (same views as `after/`), `before-v1-v2-sheet.jpg` (before / first pass / now, for Terrace, Lyric and high), `depths-sheet.jpg` (coal stacks).
  - Frames: `views/`, `depths/`, `wake/`.
- **Tests:** build, smoke, flight, district and check-browser pass.
- **Critique:** it now reads as smoke and steam rather than cotton. Some costs:
  - The wake hole is less graphic because the plume is thinner. It is still clear in the 0.5 s and 1 s frames against the controls.
  - At mid distance, small vents are faint grey wisps.
  - Large plumes seen side-on can look like a uniform grey veil; there is internal light and shade, but it is modest.
