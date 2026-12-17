# Round 7, train lane: the District Loop

The brief: "Make the train go around the entire district in a loop." The old straight viaduct is now one leg of a
closed elevated railway, 1963 m long, that rings the district. The express runs it on a timetable, slows for curves,
stands at two stations and passes through the West Tower.

## The line (metres; +y up, −z north; s = metres along the loop, 0 at the old track origin, increasing eastward)

| Stretch | s | Where | Notes |
|---|---|---|---|
| Old straight | 1723 … 1963 … 0 … 240 | unchanged, (−224, −214) to (224, −40), rail y −44 | Still drawn by `viaduct.js`. The opening Terrace crossing is unchanged: at clock 0 the nose is at s 39, as before. |
| South-east curve | 295 … 524 | R 118, turn −111°, round the drum tower east of the old east end | Full cant. Highest-speed curve (17.5 m/s). |
| East side | 524 … 770 | x 436, z −130 … −376 | **Ironside** station, platform on the east side, s 538 … 764, stop at s 760 (436, −44, −366). |
| North-east curve | 770 … 868 | R 62 | |
| North line | 868 … 1448 | z −438.5 → −433 (skewed past a mast at (200, −426)) | Rises from −44 to −36 over parabolic vertical curves (max grade 2.6%). The **Retort Bridge** (gilt through-truss, 10 panels) spans s 908 … 1030 over the refinery. **Long Street · Shift Halt** station, platform on the south side, s 1117 … 1343, stop at s 1339 (−97, −36, −434), directly over Long Street and the Shift Halt. |
| North-west curve | 1448 … 1545 | R 62, ending inside the West Tower | |
| **West Tower tunnel** | 1532 … 1587 | x −268, z −384.25 (north face) to −329.75 (south face) | Two lit Deco portals. No deck inside. |
| South-west curve | 1646 … 1715 | R 58, onto the old west end | Falls back to −44. |

All geometry is a pure function of `src/railway-path.js` (corners, fillets, cant table, profile, stations, tunnel).

## Files and hooks

- `src/railway-path.js`: the alignment. Its exports are corners (PI + radius), `LOOP.at(s)` (position, heading, smoothed and exact curvature, cant, grade), `STATIONS`, `TUNNEL` and `PROFILE`. The cant is 6.5° at full (R ≤ 150), eased over ±22 m.
- `src/railway-train.js`: the timetable and articulation, a pure function of the clock (frozen and replayed clocks agree).
  - **Speed:** 30 m/s top speed, a lateral limit of 2.6 m/s² over the whole train length, and accelerating and braking at 1 m/s².
  - **Stops:** 18 s dwells. One lap takes 196 s.
  - **Placement:** `placeUnits` places the loco, the tender and the ten cars, each on the chord between its two bogies, pitched to the grade and rolled with the cant.
  - **Plume:** `stackAt(t)` gives the chimney position for the plume.
- `src/railway.js`: the model, the old-deck retrofit, and the express hooks (`articulate`, `poseTrain`, `trainNear`). Pier sites, keep-outs, `PIERS` and `HALT_LIFT` are exported for the tools.
- `src/railway-piers.js`: the baked pier feet (the first solid under each pier site). Rebake with `node tools/rail-piers.mjs --write` after moving the line or building under it.
- `src/architecture.js`: one line, `railway(scene,u,track) // r7-train`, right after the old viaduct. It runs before the spill bake, the shadow capture and `createWorld`, so the loop is lit, casts static shadows, and is solid.
- `src/main.js` (`// r7-train`):
  - The express is added to the scene root and articulated.
  - `scene.onBeforeRender` poses it from `u.clock` on every render, live or posed. Harness lines that still set `express.position.x` are harmless.
  - `tick` calls `poseTrain`.
  - `listen()` sends the engine position, the nearest point on the body, s, the speed and the tunnel fraction.
- `src/steam.js` (`// r7-train`): each puff slot reads its birth (chimney position, heading, speed, emission index) from a 72×2 float texture, refreshed from the timetable every frame. Puffs drift and shear from where they were born, not from the moving engine. An engine standing at a platform only simmers. Puffs born inside the tunnel are hidden.
- `src/score.js` (`// r7-train` block in the Train section): the wheel loop's rate scales with the real speed, and the gain fades toward a stop. The nearest body point now comes from main (curved body). Inside the bore the sound is quieter and low-passed. Old callers without the new fields keep the straight model.

## Rendering

- **Draw calls:** three in all (oriented boxes, painted quads, halos). There are about 12 000 boxes; deck bays are 4 m on curves and 8 m on straights.
- **Lamp pools on the deck:** the RAIL paint is patched in `onBeforeCompile`. The pools read a per-box/per-vertex `rail` attribute (s and rail height) instead of the straight's frame.
- **Headlight:** reads `u.railEngine`, the inverse of the engine's matrix, so the beam follows the train round every curve.
- **Old viaduct retrofit:** the old viaduct gets the same two materials (its own local x as s), so old and new decks share one program pair (no extra compile).
- **Articulated express:** every vertex of the train batch is tagged with its unit (by x in the straight layout). The vertex shaders swap `modelMatrix` for that unit's matrix (`railCars[12]` uniforms). It is still 3 draws.
- **Lamps:** 172 lamps (parapet lamps every 48 m, pier sconces, portal lanterns, station lamps, signals, the lift lamps) carry `centerRadius`/`radiance` and are in the CPU startup spill bake. **Not yet in the pre-baked volumes** (`assets/lighting/*.bin.gz`, generated by `scripts/baking/bake_vesper_lighting.ipynb`). Over http the game loads those, so the new lamps glow but do not light facades until the notebook is re-run.

## Collision

- **Solid:** the deck, parapet plinths, walkways, piers, pier caps, truss chords, portal pilasters and the station platform, wall and canopy. These go into the normal world through `createWorld`. Thin trim falls under collision's thresholds as usual.
- **Not solid:** the moving train. Its batch is never in the world.
- **Tunnel:** the West Tower is unchanged and solid. The bore exists only visually: the portals are painted on its faces and the train passes inside the tower's collision volume. **To make the tunnel flyable**, collision needs a void, an "un-solid" box x −274 … −262, y −42 … −26, z −384.5 … −329.5, subtracted from the tower. `collision.js` was not edited (out of lane).
- **Clearance:** `node tools/rail-clear.mjs` checks the rail volume (±7.5 m, 8 m under to 14 m over), the piers and the lift shaft against auto-fly legs, the guided circuit, atlas places and stops, and walk areas. Result: **clear**. Nearest approaches: the circuit 24.9 m, auto legs 39.6 m, places 76 m, walk areas 164 m.
- **Pier keep-outs:**
  - the Shift Halt's glass roof
  - the Belfry causeway walk
  - the open sky column at x −200 that `test/dive.mjs` dives through (the first bake put a pier right in it)

## Tools

- `rail-survey.mjs`: plan occupancy of a height band. `after/r7-train-plan.png` shows the closed loop.
- `rail-section.mjs`: vertical occupancy along a polyline.
- `rail-ray.mjs`: one-off casts.
- `rail-what.mjs`: what stands in a box.
- `rail-clear.mjs`: clearance against authored paths.
- `rail-piers.mjs`: the pier feet bake.
- `rail-stats.mjs`: model size and build time.

## Cost

- **Draw calls:** +3 (159 → 162, measured in Chrome).
- **Boot time:** about +55 ms to `data-ready` (warm median of four paired runs: +61, +51, −17, +73), within the +80 ms budget.
- **Node timings:** the model builds in about 17 ms, collision gains about 23 ms, and the spill bake gains under 10 ms.

## Known gaps

- `atlas.js` still draws the viaduct as a straight 600 m line. The loop should be drawn there; it is outside this lane.
- The roads lane: the north line runs at y −36 … −44 along Long Street's canyon (z ≈ −435). New road decks there must pass under −50 or over −20.
- The tunnel mouth is a dark painted quad, not a real bore; the headlight greys it a little when the train is close.
