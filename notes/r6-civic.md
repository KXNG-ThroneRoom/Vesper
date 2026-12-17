# r6-civic: Accord Square, the civic tier and its skyways

The upper-mid band (y 40 to 220) gains a ground level in the air: a paved square on a podium deck at y 72, with white
civic buildings around it, an observatory, a college with a clock gate, and the Chongqing links that join it to the
towers (a bridge, escalator galleries, a high walk and a lift). Nothing existing was moved, resized or removed.

## Site map (world metres)

The site is the open shaft between the Ostrander, the Exchange and the stepped skyline tower. Before this round it was
empty from the floor to the sky, with no auto-fly nodes or legs in x 190..370, z -570..-385.

| Piece | Where |
|---|---|
| Podium deck (stone body 56..71.4, paving at Y=72) | x 214..358, z -553..-397; strip to the stepped tower's north face (z -391.4) |
| Podium piers | (257,-505) down to the roof at -97; (342,-488) to -43; (221,-420) and (221,-468) to the long block at 22 |
| Accord Square (paving, ring road r 22..30, sunburst court) | centre (287,-479), plaza x 250..324, z -518..-440 |
| Fountain and monument column, bronze figure with a lamp | (287,-479); basin r 10.4, column top Y+21, lamp at Y+30 |
| Sterling Reserve (bank): 8-column portico, steps, pediment, bronze doors, dome on a drum, flags | body x 251..323, z -553.4..-531, top Y+26; dome (287,-542) r 11.5 |
| Ministry of Accord: free colonnade at x 325.5, stepped central tower, flag row | body x 330..358, z -552..-452, top Y+24 |
| Collegium: north and south ranges, library with a verdigris dome, west arcade, quad lawn | x 298..358, z -446..-391.6; library dome at x 351 |
| Collegium clock gate (faces N and W, spire) | (302,-443), top Y+44 |
| The Vigil (observatory): hall, two-storey drum, gallery ring, slewing dome, telescope | hall x 214.5..256, z -446..-397.5; dome (233,-421), base Y+32, r 10.5 |
| West range and stoa against the Ostrander | x 214.5..236, stoa columns at x 240 |
| Lookout Bridge (bowstring arch, glazed) | (222,72,-321.2) at the Crown Lookout to (262,72,-397.6) |
| Escalator galleries (switchback on the Ostrander east face) | x 212.6, z -454..-509.5, y 91.6 to 123.4 to 150 |
| High Walk (truss gallery at 150) and its pavilion | (219.6,150,-451.5) to (289.4,150,-390.2); pavilion (290.2,-388.4) on the stepped tower's ledge |
| Reserve Lift (open steel shaft, two cages) | x 299.4..310.6, z -553.45..-549, y 98..304, up to the Exchange gondola station (keel 305.6) |
| Atlas stops | `accord-square` point (258,112,-489), look (292,86,-545); `vigil-observatory` point (203,114,-414), look (233,112,-421) |

## Decisions

- **The site.** The Ostrander/Exchange/stepped-tower shaft is the one place in the band that is empty, unused by the
  auto-fly graph, and seen head-on by the guided circuit. At t of about 26 to 32 s each loop, the circuit flies east
  from (20,24,-432) to (118,69,-424), straight at the square through the slot between the Ostrander and the stepped
  tower. The square now fills what was a red sky slot in that shot.
- **Stone treatment.** The white is IVORY (no paneId, honed, not glossy). Tops of buildings get dark lead roofs, so
  from above the quarter reads as white walls with dark roofs, not white slabs. Lit windows on the civic buildings are
  BUILDING quads so they get rooms.
- **Registration order.** The module is added before `bakeSpill`, like the gondola stations, so its lamps light the CPU
  spill bake (which lights the shipped file:// build). It is added before `createWorld` so it is solid.
- **Surveys.** `civicVeil` hides the group before `details()` and the roof/smoke survey, and `civicLife` shows it
  again afterwards. Otherwise those surveys dress the new buildings with Gotham blind windows, rooftop clutter and
  chimneys. The AVENUE define was rejected because it also paints blind windows on box faces.
- **Moving parts.** The lift cages, the slewing observatory dome and telescope, the flags, the fountain jets, the
  orbiting walkers and the cabs are animated in one vertex-shader patch (`civicMove`) from `u.clock` and `wind`. They
  are added after collision, so they are never solid.
- **Escalators on the Ostrander.** The stepped tower's west face was rejected because the procession-style great banner
  hangs there (near z -349).
- **The Accord Square stop is high, on the west side.** A stop over the middle of the square (287,88,-497) failed
  `test/cloth.mjs`. Its terrace course leaves through (49,21,-87) and passes 2.0 m from the reach of the r5 procession
  banner at (44.76,29.5,-64), under the 3 m rule. Every square-centre point plans that same first leg. (258,112,-489)
  plans a direct elbow that clears it by 3.6 m, and it frames the Reserve portico better anyway.

## Files and hook lines

- `src/civic.js` (new): the quarter, its stops note, `civic`, `civicIvory`, `civicRig`, `civicVeil`, `civicLife`.
- `src/civic-kit.js` (new): the recorder (stone / ivory / anim / folk sinks) and classical parts (column with
  entasis, entablature, pediment, steps, lamp standard, planter, windows, folk kit).
- `src/skyways.js` (new): galleries, portals, the Lookout Bridge, the escalators, the High Walk and the lift.
- `src/architecture.js`, four lines, each marked `// r6-civic`:
  - line 36: `import {civic,civicRig,civicVeil,civicLife} from './civic.js'`
  - line 71: `civicRig(add(civic),u)` (after `roads-deck`, before the bake)
  - line 99: `civicVeil(scene)` (right before `add(details(scene))`)
  - line 113: `civicLife(scene,u)` (after `gondolas(scene,u)`)
- `src/stops.js`: two entries appended (`accord-square`, `vigil-observatory`), marked `// r6-civic`.
- Tools (new): `tools/civic-survey.mjs` (who and what is solid in a box or column), `tools/civic-band.mjs` (plan map
  of a height band with circuit, auto graph, places and ropes), `tools/civic-cost.mjs` (build ms, draws, triangles),
  `tools/civic-route-views.mjs` (shot.mjs views along the guided circuit).
- `atlas.js` is not touched. The stops reach the atlas through `mergePlaces(stops)`.

## Cost

Measured with `node tools/civic-cost.mjs` and fresh-process timings of `architecture()`.

| | |
|---|---|
| Draw calls | 7 (civic 5 = stone box/quad/glow + ivory; civic-anim 1; civic-folk 1). Budget 8. |
| Triangles | 61,470 (civic 30,048; anim 1,304; folk 30,118) |
| Civic build + assemble | 68 ms; `civicLife` 14 ms |
| Whole `architecture()` first call, fresh process (3 runs each) | HEAD 1662 / 1581 / 1557 ms (mean 1600); r6-civic 1665 / 1658 / 1695 ms (mean 1673): about **+73 ms** including the extra collision and spill-bake work (budget 150) |

## Test evidence

Each test was run once, in sequence, through the RAM gate, on the final code.

- `node build.mjs`: exit 0. It rewrote `Vesper.html` and `index.html`; those are not committed (see known problems).
- `test/route.mjs`: `{"routes":60,"failed":[],...,"cornerCutHits":2}`, `{"reachability":126,"unreachable":[]}`
  "Atlas routes are clear, bounded and deterministic."
- `test/auto.mjs`: exit 0, "Auto fly: long flights stay in the district, keep exploring, cover every quarter and band,
  and hand over without jumps."
- `test/courses.mjs`: `{ tests: 58, slow: 123, minArm: 3.16, failed: [] }`
- `test/district.mjs`: "District checks passed."
- `test/flight.mjs`: "Night flight clears the district and hands off to manual flight."
- `test/gondola.mjs`: "gondola checks passed". The lift is >= 0.5 m clear of every cabin probe.
- `test/blimp.mjs`: "blimp altitude 271-328 m; clear of all geometry by >30 m"
- `test/map.mjs`: "map test passed", errors []
- `test/cloth.mjs`: "test/cloth.mjs passed: 144 pieces", atlas courses clearance 3.6 m (Accord Square). It failed at
  2.0 m before the stop moved; see Decisions.
- `check-browser.mjs`: exit 0; desktop [], mobile emulation [], file:// fallback [] (no errors).

## Renders

The final renders are in `after/r6-civic/`. The pre-build baseline is in `after/r6-civic-before/`, and iterations are in
`after/r6-civic-v1..v3/`.

- Guided route: `route28.jpg`, `route30.jpg`, `route32.jpg`. The Vigil drum and dome, the clock gate and the Collegium
  rise in the slot between the Ostrander and the stepped tower, on the lit podium fascia. The Lookout Bridge runs
  beneath them, and the High Walk crosses at 150 by the banner.
- Close: `plaza-west.jpg` (best: fountain, monument, Ministry colonnade, Reserve steps, clock gate),
  `plaza-south.jpg` (the Reserve portico and dome over the fountain), `stop-accord.jpg`, `stop-vigil.jpg` (open slit
  and telescope), `from-east.jpg` (the Collegium roofs, the Vigil, the escalators and the lift),
  `collegium-gate.jpg`, `lookout-bridge.jpg`, `reserve-steps.jpg`, `site-high.jpg`.

## Known problems

- **The Colab light bake does not know the quarter.** Over http with baked assets, the Colab bake replaces the CPU
  spill, and the civic lamps' spill is missing there. The quarter's own glows and lit windows still show. It needs one
  re-bake when the GPU queue runs again (the bake was out of scope this round).
- **Built files not committed.** `Vesper.html` and `index.html` were rebuilt locally but left uncommitted, so five
  parallel lanes do not conflict on generated output. Rebuild once after merging.
- **Flat lighting on the ivory.** The spill bake lights the ivory in vertical streaks (the facade brush plus warm spill).
  It reads as weathered marble close up, but from above the roofs of the Reserve and the Vigil hall look striped.
- **The Accord Square stop is not over the square's centre.** It is a high three-quarter view from the west, because of
  the cloth rule (see Decisions).
- **Simple walkers.** They orbit in circles around the fountain. There is no path following, and the two stride
  variants are a cheap swap.
- **Lift cages ride an open shaft.** There are no doors or landing gates, and they meet the bank roof and the station
  keel as plain boxes.
- **Steps reading as stripes.** The Reserve steps are many thin boxes; in the stills they read as stripes and may shimmer in motion (not checked in motion).
- **A stray scratch file was moved out of the repo.** `tools/_civic_t.tmp.mjs` was copied in by mistake during
  timing, then moved to the session scratchpad. Nothing was deleted.

## Art critique (honest)

- **What works.** The square at eye level (`plaza-west`) is the strongest image in the city's middle band: a real
  public room in the air, with lamp standards, a fountain, people, cabs, colonnades and a clock. From the guided route,
  the white block on the dark podium finally fills the red slot with something that says "the rich live up here."
  The observatory dome with the slit open and the telescope out has character.
- **What doesn't yet.**
  - The ivory is a little too uniform and too bright against the dark towers. It reads as a separate model pasted in
    rather than as the same city's best stone. A cooler, dirtier base course and less spill on the attics would help.
  - The Reserve portico is good, but its side walls are blank.
  - The Ministry's stepped tower is boxy.
  - The Collegium's north range is a plain box with windows.
  - The quarter needs more vertical layering inside it: a second terrace level, stair cascades between the square and
    the Collegium, and balconies on the towers above it. That would make it truly Chongqing rather than one deck.
  - The Lookout Bridge's arch is too thin to read at circuit distance.
- **Next steps.**
  - Re-bake the light with the quarter present.
  - Add a terrace stair from the square down to the Collegium quad (one level lower).
  - Give the bank's flanks rustication and windows.
  - Put a second, smaller square on a lower podium at about y 40, joined by the escalators.

## Existing buildings with awkward spacing (for the move pipeline)

- **Exchange-east tower (397,-576) vs the Exchange (276,-575).** The tier-0 faces are only 31 m apart (x 329.5 to
  360.5). The Ministry now fills the top of this slot at y 72..100, but below the podium the slot is a dark 31 m crack
  down to the floor.
- **Long block under the site.** It runs x 185..225, z -485..-290, top 22, hard under the Ostrander's east face. It is
  a low slab that makes the podium's west piers look stubby. It would read better 15 m further west or 30 m taller.
- **Low roofs below the shaft.** Roofs at -97 (257,-505) and -43/-35 (342,-488) sit at the bottom of a shaft about 170
  m deep. From the square's balustrade it is a void with two isolated boxes in it. Either more buildings or fewer would
  look intended.
- **Crown Lookout (222,72,-311) vs the stepped tower's west strip (x 286).** The lookout sits alone in the gap with its
  bridge now landing on the podium. The gap is fine for flight, but the lookout is under-scaled next to the stepped
  tower.
- **Stepped tower west-face banner near z -349.** It sits about 40 m from where escalators would naturally go. If that
  tower ever moves, put the galleries there and free the Ostrander face.
