# r7-sky: the Overhead (suspended monorail) and the sky limousines

Two transit systems in the air east of the guided circuit. The **Overhead** is a suspended monorail at y 120 to 131:
two-car trains hang under a single girder that threads between the eastern towers, slow into three halts, wait and
go on, swinging out on the curves. Above it, at y 330 to 410, **coachbuilt flying limousines** (an invented marque,
Aurèle & Vance, coachwork by Halloran) drift between landing stages on the rich needles and the Cordon masts.
Nothing existing was moved, resized or removed.

## Files

| File | What |
|---|---|
| `src/monorail-route.js` | Overhead plan (corners and fillets), height keys, halts, `buildLoop` (speed profile, stops, time tables), `swing` (damped pendulum for roll and pitch). No three.js. |
| `src/monorail-anchors.js` | Generated supports (arms off tower faces, masts on roofs). Re-bake with `node tools/sky-anchors.mjs`. |
| `src/monorail-kit.js` | Palette and box, beam and figure helpers for the static draw. |
| `src/monorail.js` | `skyrail(draw)` static girder, trusses, supports, halts, limo stages; `skyTransit(scene,u)` moving cars and lamps; `skyVehicles(t)`, `skyNear(x,y,z)` for tests and sound. |
| `src/skycar-route.js` | Limo stages and lanes, `limoRoutes()`, `limoPositions(t)`. No three.js. |
| `src/skycar.js` | Landing stage drawing, limo model, lamps, liveries. |
| `src/architecture.js` | 3 lines marked `r7-sky`: import, `add(skyrail)` before the bake and collision, `skyTransit(scene,u)` after the eye. |
| `src/score.js` | One block marked `r7-sky` (plus the import and one call in `listen`): rail hum and joint clack, limo turbine purr. |
| `tools/sky-check.mjs` | Clearance sweep of girder, swinging cars, supports and limo lanes against circuit, places, auto-fly nodes, legs and helix columns, gondola ropes, blimp, roads and solids. |
| `tools/sky-anchors.mjs` | Bakes the supports. |
| `tools/sky-band.mjs` | Plan maps per height band with every route overlaid (used for siting). |

## The Overhead

- **Line.** One clockwise loop, 1645 m. Corners: Accord (191,-522.5), north-west (191,-615), north-east
  (430,-615), south-east (430,-28), Solace (289,-28), the slot (289,-168), (228,-168), (228,-262), (266,-300),
  (266,-522.5). Rail y 119.8 to 131, steepest grade 5.7 %.
- **Halts.** Accord: platform x 200..242 on the Ostrander's south face at deck 123.4, next to the r6 escalator
  landing. Pinnacle: z -252..-200 on the Pinnacle's east face, deck 115. Solace: x 308..356 on the Solace south
  face, deck 118. Trains stop with the train centred on the platform and wait 16 s.
- **Running.** 5 trains of 2 cars, lap 292 s, cruise 16 m/s, curves held to 1.7 m/s² lateral; brakes at 1.1 m/s².
  Cars hang on a 3.4 m pendulum (damping 0.32): roll up to 0.23 rad on curves, pitch back on braking.
- **Structure.** Girder (iron top, bronze cap, lamp strips along both lower edges); bowstring trusses where nothing
  can carry it (east leg z -468..-419, the south-east corner, and the span past Accord Square); 58 arms off tower
  faces; 5 lattice masts (tallest 105 m). Keep-outs: the Accord ring disc (r 33) and 15 m round the `accord-square`
  atlas stop point.
- **Halts' dress.** Ivory deck, gilt fascia, stepped corbels, a dark lead canopy carrying the girder on hanger
  frames, lit soffit, fluted columns, lit doors, a lit clock, an enamel board, three pendant lamps and two moon lamps
  (registered for the light bake), six waiting figures.

## The limousines

- **Stages** (deck top y): Solace south terrace 338, Cordon mast south-east (x 467, z -110) 360, Pinnacle east
  terrace 400.25, Exchange east roof 405.25, Cordon mast north-east (x 467, z -570) 385. Each has a porte-cochère
  with a dark roof and lit soffit, a red carpet to a lit door with a gilt sunburst, two moon lamps (in the bake), a
  doorman and two guests. They are solid.
- **Lanes.** Ballroom: Solace, Cordon south-east, Pinnacle; 944 m, lap 184 s, 3 craft. Exchange: Exchange,
  Cordon north-east; 535 m, lap 115 s, 2 craft. Cruise 12.5 m/s, they sink onto each deck, settle on their wheels
  (the hover bob stops), wait 14 s, lift and go on. Bank up to 0.2 rad.
- **The car.** Long bonnet, upright chrome radiator with a small winged-star mascot (no real badge), drum head lamps on
  a bar, swept wings with running boards, a spare wheel in each front wing, white-wall tyres, two-tone lacquer with a
  chrome belt and coachline, blind rear quarter with landau irons, chauffeur in a cap and passengers against warm
  reading lamps. A brass turbine pod glows under each running board. Five liveries.

## Clearances (tools/sky-check.mjs)

| | Overhead | Supports | Ballroom lane | Exchange lane |
|---|---|---|---|---|
| Guided circuit | 77.2 m | 79.1 m | 363 m | 348 m |
| Atlas places | 18.1 m | 18.0 m | 63 m | 290 m |
| Auto-fly nodes margin | 72.8 m | 73.9 m | 115 m | 126 m |
| Auto-fly legs | 76.7 m | 77.7 m | 122 m | 133 m |
| Helix columns | 20.6 m | 20.9 m | 70 m | 136 m |
| Gondola ropes | 177 m | 173 m | 36 m | 54 m |
| Blimp path | 195 m | 188 m | 303 m | 205 m |
| Roads | 280 m | 282 m | 539 m | 591 m |
| Solid hits | none | none | none | none |

Lane hits are tested with a 4.2 m sphere in flight and the body (1.3 m) within 32 m of a stage.

## Cost

- Draw calls: 4 (rail quads, rail halos, transit mesh, lamps). Rail and stages are static (about 221k vertices).
  The transit is one mesh of 87k vertices posed on the GPU from a float table (rows per loop: time to arc, arc to
  position and roll). 427 lamp sprites.
- Boot (node, `architecture()` first call, 3 runs each): +64 to +115 ms, plus about 23 ms for the module tables.
  Distinct car models are built once and copied per vehicle.

## Sound

Near a rail car: a low traction hum that rises with its speed and the joint clack (one knock per 6 m), placed at the
nearest car. Near a limo: a soft sawtooth purr with a breath of turbine noise. Both fall silent beyond 400 m and
260 m. `skyNear` reads the clock that `skyTransit` was given.

## Known limits

- The girder top picks up the city's wet-roof sheen and reads pale from above at close range.
- The opening Terrace view does not see either system; both lie east of it.
- `tools/shot.mjs` renders its first view before the pose takes; put a throwaway view first.
