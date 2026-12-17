# r5-gondola: luxury sky gondolas

## Files
- `src/gondolas.js` (new): station geometry, cable loops, cabin motion, cabin/rope/light meshes and shaders.
- `src/architecture.js`: three hooks, each marked `// r5-gondola`:
  - line 32: import.
  - line 63: `add(gondolaStations)` after `rig(add(sky),u)`, before spill bake and collision capture (stations are solid).
  - line 85: `gondolas(scene,u)` after `blimp(...)`, after collision (ropes and cabins are not solid).
- `test/gondola.mjs` (new): stations solid; rope spans and every cabin over a full cycle clear of the city; sway range; cabins pause and move; blimp keeps 60 m from the ropes.
- `tools/gondola-probe.mjs`: corridor probe used to place the lines (casts segments, lists roofs below).

## What it does
Three bicable lines between the high towers, 290-400 m up:

| Line | Between | Horizontal span | Loop | Cycle | Cabins | Lacquer |
|---|---|---|---|---|---|---|
| Meridian | Halcyon (308 m) to Ostrander (289 m), carried by a Deco truss hanger off Tower 266 | 294 m (77 + 217) | 667 m | 204 s | 4 | ivory |
| Pinnacle | Solace east face (350 m) to Pinnacle south (400 m) | 135 m | 347 m | 133 s | 2 | oxblood |
| Exchange | Pinnacle north (400 m) to Exchange (312 m) | 295 m | 668 m | 205 s | 4 | ink black |

Ten cabins in total. No ground pylons: the roofs under the Meridian mid-span are 73/44/23 m, far below, so its support is a cantilevered hanger on Tower 266.

- Stations: Deco landing stages built onto tower setbacks. Deck with stepped corbels and keel, parapets with gilt coping, stepped portal with a lit sunburst, fluted columns, canopy with crown fin and a glowing soffit, bullwheel with spokes, lit door and windows, moon lamps and hanging lanterns, four guests in evening dress per station.
- Ropes: track rope and haul rope per side, catenary sag (2.8% of the span), drawn as screen-facing ribbons at least 0.9 px wide so they hold at range. Haul-rope glints run along with the cable.
- Cabins: brass frame, lacquer dado, etched curved glass, coffered lit ceiling, chandelier, curtains, 2-4 passengers (gowns and tailcoats), sunburst keel, end lanterns, number plates, C-shaped hanger arm with a knee lamp and grip.
- Motion: cabins ease to a near stop at the door, dwell 6 s on the bullwheel, then ramp out (12.5 m ramp, 4.5 m/s line speed, 1.3 m/s in the station). Pitch is a damped pendulum driven by the cabin's own acceleration and the along-track wind; roll follows the cross wind from `windAt` and gusts from `windGust` (both stronger with height). Sway is damped inside stations. Deterministic in time: max pitch 0.14 rad, max roll 0.12 rad over a full cycle.
- Lights: six per cabin (chandelier, body glow, two lanterns, belly, arm lamp), additive, faded by `1.-busAir(p,d).a`, with a minimum pixel size so cabins stay visible as warm specks far away. Every surface ends with `bus()`.

## Draw calls
4 in total: stations 2 (merged quads + halo, through `assemble`), cabins and ropes 1 (one mesh, 57k vertices, posed by `gondA`/`gondB` uniforms in the vertex shader), cabin lights 1 (instanced, 60 halos). Station quads: 36k vertices.

## Evidence (`/Users/amirtbz/projects/Vesper/after/r5-gondola/`)
- Before/after, same cameras, clock 20: `before/*.jpg` vs `after/*.jpg` (terrace, arrival-up, circuit-east, crescent-up, ballroom, orangery, gallery). Best: `after/ballroom.jpg` (from the rich towers: two cabins and the Pinnacle station against the red sky), `after/orangery.jpg` (looking up past the blimp at the Meridian ropes, hanger and cabin).
- Close pass in flight: `v5/pass3.jpg`, `v4/pass1.jpg`, `v4/pass2.jpg` (glider under the Meridian, cabin and hanger ahead).
- Station platform: `v2/platform.jpg` (from Ostrander: ropes run to the hanger, Halcyon station top left), `v3/cabinstation.jpg` (cabin parked in the lit pavilion).
- Close-ups: `v3/cabinclose.jpg`, `v3/cabinbelow.jpg`.
- Phone portrait (390x844): `phone/phone-ballroom.jpg`, `phone/phone-hanger.jpg`, `phone/phone-belly.jpg`.
- Motion, same camera 3 s apart: `v5/motionA.jpg` (clock 13.5) and `v5/motionB.jpg` (clock 16.5): the cabin moves about 13 m under the hanger and its tilt changes.

## Tests
`node build.mjs`, flight, district, route, auto, courses, blimp, map, cloth, dive, walk, check-browser and `test/gondola.mjs` all pass. Auto-fly wall contact is identical with and without the gondolas (same per-seed numbers). Blimp keeps at least 74 m from any rope.

## Known problems
- From the Terrace itself a near building blocks bearings above about 32 degrees, so the gondolas only show in the gap (the Ostrander and Exchange ends). They read well from the upper terraces, the rich towers and in flight.
- At 500 m and more the ropes fade into the sky; cabins remain as warm specks only.
- Station lamps are in the CPU spill bake (`bakeSpill`) but not in the Colab-baked lighting; if the Colab bake replaces the CPU one, these lamps need adding there.
- The `fov` field in posed shot views appeared to have no effect; not investigated.

## Art critique
Strongest up close and mid-range: the sunburst underside, the brass hanger truss and the lit pavilions look of a piece with the Deco towers, and the warm cabins against the red sky are the right note. Weaker: the cabins are small next to these towers, so from far off they are specks rather than objects; the ropes are thin and dark against the dark facades (they glint only against the sky); the station canopies are busy at mid range and could lose a step or two. The Exchange line has the longest free span and looks the most dramatic, but is the hardest to see from public spots.
