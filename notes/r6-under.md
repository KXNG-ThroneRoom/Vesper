# Round 6, lane C: the Undercity (city floor, y −325 … −150)

The brief: a hybrid of old industrial Birmingham and a favela/barrio on the floor of the canyon. Terraces, markets, washing,
smelters, refineries, wagons, people (working, queuing, asleep in doorways), a workers' station, and tall cage
lifts that carry shift workers up to the upper city. Plus the forge's hammer on iron. Everything is original and
procedural. Nothing from any show's sets, characters or signage was used.

## Site map (metres; +y up, −z north; floor G = −325)

| Site | Where | What |
|---|---|---|
| **The Courts** | x −328…−170, z −445…−385 (west yard) | 3 bands of back-to-back brick terraces (fronts at z −439.5 / −421.5 / −403.5, 11 m deep) in 4 blocks, with streets at z −442.5 / −424.5 / −406.5 / −388.5. Chimney pots, lit windows, shanties on the roofs, braziers in the cross-courts, washing lines. Shanty tiers climb tower A's south face (x −280, z −445) and tower 14's north face (x −250, z −385). |
| **Long Street** | z −445…−412, x −158…158 | Terrace rows on both sides (shops lit at the ground floor). Shanty tiers climb towers B, B2 and 15. |
| **Rag Fair** (market) | x −100…−10, z −410…−336, directly under the circuit's north leg | 5 rows of stalls (z −402 / −389 / −376 / −363 / −350) with striped awnings, lanterns, crates, braziers, festoons, and about 46 people (vendors, buyers, idlers). Shanty tiers climb the hotel's north face (z −332) and the Belfry tower's west face (x 4). |
| **Shift Halt** (station) | x −21…3, z −444…−414 | Two platforms under an arched iron rib roof with glass, a clock, a lit 3-car tram, and shift crowds queuing. |
| **Cage lifts** | hotel x −128, z −334 (floor to −40); Undercroft x −64, z −334 (floor to −226.5, a landing box at (−62, −226.7, −344.5) beside the Undercroft road); tower C x −36, z −443 (floor to −150) | Lattice shafts on tower faces. The cage moves in the vertex shader (dwell, ease up, dwell, ease down). Riders and a cage lamp go with it, and a red lamp sits on the head-frame. |
| **Crucible Works** | x 80…210, z −450…−355 (foundry field) | Smithy x 80…104, z −394…−372: 4 hearths, hammer pairs (animated), a steam hammer. Casting hall x 112…172, z −447…−421, with a glowing monitor roof. Casting yard x 114…170, z −416…−392: a gantry with a sliding crab, a tipping ladle, a pour stream, sparks and moulds. Blast furnace (196, −413) with 3 stoves. Chimneys (128, −362, 52 m) and (175, −452.5, 44 m). Slag heap (180, −372). A narrow-gauge line. |
| **The Retort** (refinery) | x 216…300, z −467…−395 | 5 columns, flare stacks (296, −410, 64 m) and (226, −404, 50 m), 3 tanks, pipe racks, steam. |
| **Back Lane** | rows on z −546 over x −205…215 (5 segments) | A north street of terraces and shanties. Tiers climb the north faces of towers B, C and D. |
| Unused | north yard x −38…92, z −645…−556 | Open. A candidate for a gasworks or gasometer next round. |

Anchors are exported as `UNDERCITY` from `src/undercity.js` (forge, foundry, furnace, market, station, refinery, and lifts filled at build).

## Decisions

- **Nothing existing is moved.** Placement came from a slice occupancy survey (`tools/under-survey.mjs`), which rasterises boxes and triangles in a height band. The first attempt cast spheres down from above, but a cast that starts inside a box doesn't hit it, so it reported a false empty basin.
- **Added after collision capture, the bake and shadows.** The details, smoke and banner surveys are unchanged. Undercity solids are **610 proxy boxes in a separate collision world**, wrapped into `world.cast` and `world.still` behind an AABB quick reject (`solidify()`), and exposed as `world.undercity`.
- **One batch plus four life meshes = 7 draw calls.** The batch is `assemble(…,'BUILDING')` (3 draws). The four life meshes are people (instanced figures with 10 behaviours: stand, walk, queue, hammer, shovel, slump, sleep, ride a lift, sit, vend), motion (washing in the wind, lift cages, ladle tilt, crab slide, steam-hammer piston, sheave spin), fire (glows, sparks, the pour, flames, cage lamps, beacons, embers) and fumes (coal smoke, steam, furnace fume). All motion runs in vertex shaders from `clock` and `wind`, with no per-frame CPU work. Every fragment shader ends in `bus()`, and additive light uses `busLamp` and is faded by `busAir`.
- **Reading from above.** The floor sits behind about 300 m of the shared floor gloom. Two things carry it. First, key lights (beacons, fire glows, flames) never shrink below about 3 px. Second, beacons and broad fire glows (r > 2 m, "light scattered in the smog") take `pow(air, .35)` instead of the full air fade. This is the only place I bend the bus, and it is local to the fire shader.
- **No re-bake.** New lamps glow and lay warm pools and decals on the street, but they don't light existing facades.

## Files and hook lines

- New: `src/undercity.js` (sites, batch, proxies, collision wrap), `src/undercity-life.js` (the four moving meshes, `liftAt` shared by JS and GLSL), `tools/under-survey.mjs`, `tools/under-probe.mjs`, `tools/under-clear.mjs`.
- `src/architecture.js`, hook lines only:
  - `import {undercity} from './undercity.js' // r6-under: the floor of the city`
  - `undercity(scene,u,world) // r6-under: terraces, shanties, market, halt, lifts, ironworks, refinery; own collision proxies wrapped into world.cast` (just before `return {world,south,track}`)
- `src/samples.js`: `forgeBuf` and `millBuf`, appended last so every earlier seeded bed is bit-identical.
- `src/score.js`: `forgeS` and `millS`, placed in `listen()`.
- `audio.mjs`: `forgeS` and `millS` in the S list, a `--r3 --only works` scenario, and 3 layer-share probes.

## Cost (node, architecture() three times)

| | Before (HEAD) | After |
|---|---|---|
| architecture() ms | 1611 / 1472 / 1447 | 1669 / 1490 / 1471 |
| undercity() own time | – | 48.8 ms (budget 150) |
| draw calls added | – | 7 (budget 8) |
| triangles added | – | about 222k (instanced boxes at 12 each) |
| instances | – | 769 people, 901 fire sprites, 137 fume emitters × 10 puffs, 5310 motion verts, 610 proxies |
| sample worker | 312 ms | 353 ms (off the main thread) |

## Audio

The **forge** is two smiths at two anvils, never in step. Each heat is a run of 4 to 9 blows. A blow is a dull knock and a low block thud, usually followed by a light bright bounce off the anvil face, sometimes two. Then there is a 1 to 3 s pause while the iron goes back in the fire. The anvils ring with inharmonic partials (1180/2930/4410/6120 Hz and 1410/3220/5060/6890 Hz), each a decaying phasor with no per-sample sin or exp. It is a mono loop of 13.1 s, and strikes wrap modulo the length, so the seam is clean (loop audit: wrap/maxstep 0.00).

The **works** (`millBuf`) is the furnace blast roar, a steam engine with 14 strokes per loop (each a thump and an exhaust chuff), a belt whine with whole cycles per loop, and sparse far clanks. Loop audit: wrap/maxstep 0.07, cross-fade 0.0 dB.

Placement: forge at (92, −322, −383), ref 9 m, level 0.5. Works at (160, −316, −408), ref 22 m, spread 30, level 0.3, 3 kHz ceiling. Both are gated by `smooth(-110, -250, y)`: full on the floor, fading up the lower canyon, gone in the city band.

Measured with `heavy.sh node audio.mjs --r3 --only works|climb|terrace`. Same seed. "Before" is HEAD's `src` through the same harness.

| Measure | Before | After |
|---|---|---|
| Climb band, depths < −200 | −20.3 LUFS | −20.2 |
| Climb band, market −200…−60 | −18.9 | −18.9 |
| Climb band, city −60…150 | −17.6 | −17.6 |
| Climb band, upper 150…400 | −17.8 | −17.8 |
| Climb band, clouds 400…600 | −20.7 | −20.7 |
| Climb band, ceiling 600…800 | −20.0 | −20.0 |
| Climb peak / samples over 0.75 | 0.768 / 2 | 0.768 / 2 (unchanged, not from this lane) |
| Terrace, 3 min | – | −18.1 LUFS, peak 0.696, 0 over the shoulder |
| Mix by the smithy (80, −321, −380) | −20.9 | −20.0 |
| Forge plus works alone by the smithy | (residue) | −26.7 (about 7 LU under the mix: clearly there, not dominant) |
| Alone on the floor −321…−250 / canyon −250…−150 / lower mid −150…−60 | | −31.2 / −41.1 / −45.7 (fades into the solo residue) |
| Alone at the Terrace | −38.3 (residue) | −38.3 (absent) |
| Alone at the Rag Fair, 150 m from the smithy | | faint: 2–4 kHz share rises from −35.7 to −23.3 dB, so the taps carry and the body doesn't |

The solo residue in this harness is about −37 LUFS (music voices the solo can't mute), so readings near that mean "not there". WAV: `after/audio-r6-works.wav` (hold by the smithy, then a rise to −60).

## Tests (all run through `heavy.sh`, one at a time)

The full set ran on the final art. A one-line fix came after it (`UNDERCITY.lifts` is now reset each build, and nothing else reads it). After that fix, build, district and route were re-run and passed.

- `node build.mjs`: exit 0
- `test/route.mjs`: 60 routes, 0 failed, 112 reachable, 0 unreachable. "Atlas routes are clear, bounded and deterministic."
- `test/auto.mjs`: "Auto fly: long flights stay in the district, keep exploring, cover every quarter and band, and hand over without jumps." (summary contactPct 0.07, escapes 13)
- `test/courses.mjs`: 54 tests, failed []
- `test/walk.mjs`: "walk browser checks passed"
- `test/district.mjs`: "District checks passed."
- `test/flight.mjs`: "Night flight clears the district and hands off to manual flight."
- `test/cloth.mjs`: "test/cloth.mjs passed: 144 pieces"
- `test/smoke.mjs`: "test/smoke.mjs passed" (43 sites, 3 draws)
- `test/music.mjs`: "music continuous", errors []
- `check-browser.mjs`: desktop [], mobile emulation [], file:// fallback []
- `tools/under-clear.mjs`: clear. The nearest auto node is 96.8 m away, no auto leg passes within 5 m of a proxy's bounds, the guided circuit is 115.7 m away, the nearest spiral column ring is 17.6 m outside its radius, and no walk area is involved.

## Renders (`after/r6-under-*.jpg`, not committed; `after/` is a working folder)

- Walking eye (y ≈ −323): `courts`, `long-street`, `rag-fair`, `shift-halt`, `smithy`, `casting-yard`, `retort`, `back-lane`, `hotel-lift-foot`, `sleepers`
- Flight: `from-circuit-north`, `from-circuit-belfry`, `market-from-150`, `works-from-250`, `courts-from-200`, `market-low-pass`, `hotel-lift-top`, `undercroft-landing`, `refinery-flare`

The strongest are `rag-fair`, `shift-halt`, `casting-yard`, `long-street`, `undercroft-landing` and `hotel-lift-top`.

## Known problems

- From the guided circuit (y −7…12, about 330 m up) the floor reads as a dim lit grid at the Rag Fair plus a scatter of pinpricks. It is subtle, not a glowing floor. The shared floor gloom wins, and pushing harder would mean bending the bus further. From −150 and below it reads well.
- Figures are peg dolls (box coat, head and cap). They read as people at 10 m and beyond, and look crude up close. `sleepers` shows it.
- Awnings are still quite saturated (red and ochre). The halt's roof glazing strips glow strongly.
- The courts and the far ends of the streets are dark, because lamps don't light facades (no re-bake). A bake pass that includes the Undercity lamps would transform it.
- The `works-from-250` and `courts-from-200` views are mostly tower walls. The floor gaps are narrow from those angles.
- The hotel lift shaft runs up the hotel's north face to −40. The proxy is a 4 × 289 × 4 m box. The audit is clear, but a player flying along that face will now meet it.
- `UNDERCITY.lifts` is reset on each build. Score positions are hard-coded copies of `UNDERCITY.forge` and `.foundry`, so score.js doesn't pull three.js into the audio harness.

## Art critique

The best of it is the ground-level street. The Rag Fair under its awnings, with lanterns and the crowd, the Shift Halt's iron rib roof over a lit tram, and the casting yard with its pour all feel like places, warm against the blue-black canyon, and they match the vision note's "floor = Birmingham plus favela". The shanty tiers climbing tower bases do the most for the Chongqing verticality: they are the bridge between the floor and the walls. The weakest part is the read from above. The brief asks for a floor that "glows with life" from the guided route, and today it only murmurs. The second weakness is that the people are blocky. Washing, smoke, the moving lifts and the forge hammer give the place motion and sound that earn their cost, but the brick terraces are still flat boxes with lit rectangles. Next round's best spend: include Undercity lamps in the light bake, then give the figures a silhouette pass.

## Pass 2: messier, more crowded, seen from above (after the review)

The review's direction: the mood was right, but the floor read too tidy for a favela or barrio. Changes:

1. **Rag Fair.** The grid is broken.
   - Stalls are built from oriented quads (`obox`) and vary in width (1.6–4.2 m), depth, height, yaw (±0.28 rad), lean and offset.
   - Covers are 1–3 sagging panels in faded mixed fabrics (`FAB`), with ragged valances, sewn patches and side sheets.
   - Goods are heaped. Cloth hangs and moves, and pans hang on strings. Crates and sacks spill into the aisles.
   - Ground sellers sit on blankets. Sleepers lie at the row ends.
2. **Shanties.**
   - Wall materials are corrugated sheet with ribs, plank with seams, tarp, or scrap, with 1–3 patches per wall. Roofs get second crooked sheets. Every shack has 1–3 tiny windows, about 70% of them lit. Window and patch placement on the shack front is also fixed: in pass 1 they sat inside the wall.
   - Climbs are 1 tier taller everywhere (6–7 storeys). Upper tiers jut out on raking struts. There are more ladders and washing on most rails. Roof shanties on the terraces stack 2–3 high.
   - Plank bridges with rope rails cross the courts streets and Long Street at roof level.
3. **The Heap**, in the north yard (x −32…86, z −638…−562). Six rubble steps 3.3 m high, every ledge crusted with shacks (some jutting on struts, some stacked two high). It also has stair cuts, ladders, washing along the ledges, braziers, lamp posts, sleepers, a summit lookout and a crowd at its foot.
4. **Washing.** Clothes now have shapes: shirts with splayed sleeves, trousers in two legs from a waistband, long sheets, and small vests and rags, all in a muted `CLOTH` palette. There are about 3× as many lines (every 2.5–5 m in the streets), and cloth no longer glows near lamps.
5. **Figures.** A tapered hexagonal coat (hem, waist, shoulders, collar) and a domed head. The garment set varies per figure: coat and trousers, shawl over the head with a skirt (about 36%), or a long coat. Hats are a flat cap, a bowler or none. The lamp facet is softened (1.5×, capped). More sleepers lie on blankets in every alley.
6. **From the guided route.** A new fire kind, 7 ("smog glow"), adds large additive halos 22–60 m across over the pour, furnace tap, flares, Rag Fair, courts, smithy, slag, halt, Back Lane and the Heap. They fade in only beyond about 1.2–4 radii from the camera, so the street isn't washed out. They take `pow(air, .12)` so they carry through the floor haze. From the circuit the Rag Fair and the works now show as warm patches. The light bake is still deferred.

**Cost (node, same scripts).**

| | Pass 1 | Pass 2 |
|---|---|---|
| `undercity()` own time, first build / warm | 48.8 | 89 / about 75 ms |
| Draw calls | 7 | 7 |
| Triangles | about 222k | about 460k: 114k instanced boxes, 93k batch quads, 238k figures (218 each), 14k cloth and motion |
| People | 769 | 1091 |
| Fire sprites | 901 | 1140 |
| Fume emitters | 137 | 341 |
| Motion verts | 5310 | 42336 |
| Proxies | 610 | 1266 |

The nearest-lamp lookup is now gridded (32 m cells). Before that it was the biggest boot cost.

**Clearance** (`tools/under-clear.mjs`): clear. Nearest auto node 96.8 m, no leg within 5 m, circuit 115.7 m, column ring 17.6 m.

**Tests (heavy.sh, one at a time, pass 2 tree).**
- build: exit 0
- route: reachability 126, unreachable [], "Atlas routes are clear, bounded and deterministic."
- auto: passed
- courses: 58 tests, failed []
- walk: "walk browser checks passed"
- district: "District checks passed."
- flight: passed
- cloth: "passed: 144 pieces"
- smoke: passed
- check-browser: desktop [], mobile [], file:// []

**Renders.** Pass-2 views are `after/r6-under-p2-*.jpg`. The pass-1 views are kept as they were. `after/r6-under-p2-compare.jpg` puts before and after side by side, left to right:
- Rag Fair
- Courts washing
- From the circuit
- Market from −150

**Still wrong.**
- Washing reads as shirts and sheets up close. From 30 m it is still rectangles on a line.
- The Heap from above is a stepped block with lights. Its silhouette is still too regular at the outer edge.
- Figures are better at 5–10 m (coats, shawls, bowlers) but still faceted up close.
- The smog halos are a cheat: firelight in haze, not light on surfaces. A bake that includes Undercity lamps remains the real fix.
