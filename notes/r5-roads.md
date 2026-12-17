# r5-roads — motor roads and traffic over the lower city (Claude, 2026-12-17)

## Files
- New `src/roads.js` (everything: road plan, decks, cars, lights).
- `src/architecture.js`, three marked lines (`// r5-roads`):
  - import of `roads, roadTraffic`
  - `add(roads).name='roads-deck'` right after `add(links)`, before `bakeSpill`, shadows and `createWorld` (decks, parapets, arches, portals are solid and cast static shadow)
  - `roadTraffic(scene,u)` right after `traffic(scene,u)` (after collision: cars and lamps are not solid)
- Tools (offline, not shipped): `tools/roads-survey.mjs` (plan slices of the solid city at chosen heights with circuit / auto nodes / auto legs / places / roads overlaid), `tools/roads-check.mjs` (per road: hits on existing solids, clearance to circuit, auto nodes, auto legs crossed, places), `tools/roads-sight.mjs` (which points at a height an eye can see), `tools/roads-probe.mjs` (ray to the nearest tower face), `tools/roads-nodes.mjs` (auto nodes near each road).
- `life.js`, `pilot.js`, `banners.js`, `bus.js`, `paint.js`: untouched.

## What it is
Four elevated roads, 757 m in all, at three heights, each tower to tower and ending in a lit stepped Deco portal in the tower face at both ends:

| Road | Height | Lanes | Length | Where |
|---|---|---|---|---|
| Meridian Way | −150 | 2 + 2 | 286 m | Hotel east face → across the well → the canyon under the Crescent (cantilever struts off the tower on its south side) → into E1's south face |
| Belfry Cut | −106 → −116 (ramp, ~8 %) | 1 + 1 | 129 m | North–south across the well, Belfry tower (T1) to the tower south of the well (T3), crossing over Meridian Way |
| Undercroft | −226 | 1 + 1 | 260 m | Along the hotel's north face, low across the well, under both, into T2's west face |
| Market Spur | −140 | 1 + 1 | 82 m | Out of T3's south face, past the Switchback Market railing, into T7's north face |

Deck kit (quads only, one painted batch): wet asphalt with darker wheel tracks, cream double centre line, dashed lane lines on Meridian, amber edge lines, kerbs, footways, parapets with bronze cap, a fascia with a bronze band and a thin warm lamp line (reads as a line of light from far), fluted pilasters every 9 m, stepped soffit with a central box girder, deck arches with spandrel posts on the open spans, raking struts where Meridian hangs off the tower face, paired arm lamps every 27 m with pools on the road, soffit lamps under the deck, lit enamel sign gantries (three on Meridian / one per short road), and stepped portals with a lit lintel, name board, bronze chevrons and flanking lamps.

Cars: 73 on 5 lane loops — streamline sedans (life.js body stations), chequered cabs with a roof lamp, motor coaches with a band of lit warm windows and a destination board, and delivery vans. Coaches and vans keep to the kerb lane; the inner lane on Meridian runs faster. Right-hand traffic, both directions, head lamps, red tail lamps, coach/van marker lamps, headlamp wash on the road.

## How the traffic moves (GPU only, no per-frame CPU)
- Each lane and its opposite lane form one loop: out along one side, a hidden turnaround 16 m inside the far tower, back along the other side, a hidden turnaround inside the first tower.
- Along each loop a speed profile (cruise; slow to 7.5 m/s at portals; bends held under ~2.4 m/s² lateral; smoothed) gives the time to reach every point. A float texture (2048 × 5, RGBA = position + visible) maps equal steps of time to position. Car = phase on its loop; `position = table(fract(phase + clock/period))`.
- Because every car on a loop follows the same time→place map, cars keep their order and time gaps forever: no overlap, and they bunch at portals and bends and string out on the straights like real traffic. Headways are set so that at the loop's slowest point the next car is still a car length plus 2.2–3.7 m behind; 20 % of gaps are long (platoons).
- Cars: one `InstancedBufferGeometry` holding all four models; a per-vertex model id drops the triangles of the other models (collapsed outside the clip volume). The paint material's vertex shader is patched (anchor `vec4 pos=modelMatrix*vec4(assetP,1.);`, guarded by `includes`) to place each car from the table; paint stays in car space so the brushwork moves with the car. Then `ink()` from life.js gives them the same lacquer look as the street cabs.
- Lights: one additive instanced quad for all 685 lamps (static road lamps, soffit, gantry and portal lamps; every car's head/tail/marker lamps). Billboards never shrink below ~3 px and stretch along the direction of travel more with distance (long-exposure trails from far away). Wet-road streaks: a quad on the deck from under the lamp toward the eye, longer at a grazing look, clamped so it never leaves the deck. Faded with `busAir`, hue through `busLamp`.

## Draw calls
**3 new**: deck batch (1), cars (1), lights (1). Deck: 33,956 triangles. Cars: 3,276 verts per instance × 73 (most collapsed; ~239k vertex invocations). Lights: 685 quads.

## Clearance (tools/roads-check.mjs, world rebuilt without the roads)
- No road runs into an existing solid.
- Guided circuit: ≥ 62 m from every road.
- Atlas places / stops: ≥ 84 m.
- Auto-fly nodes: none inside a deck envelope; closest is node [208,−164,−268], 12 m below Meridian's last bend (margin 2.9 m beyond half its clearance).
- Auto-fly legs within 4.5 m of a deck: 14 of 1,073 (Meridian 3, Belfry 4, Spur 7). Auto re-casts every leg before flying it, so these just close.
- Meridian was first drawn down the middle of the canyon and ran straight through the auto-fly's vertical lift columns at x 124/148/172, z −280; it was moved to the south side of the canyon (z −235…−250) to keep them open.

## Tests
`node build.mjs` ok. flight, district, route (60 routes, 0 failed), auto, courses (54, 0 failed), map, cloth, dive, walk, `check-browser.mjs` (desktop, mobile, file://: no errors) — all pass.

## Evidence (renders in `/Users/amirtbz/projects/Vesper/after/r5-roads/`)
- `before/*.jpg` vs `after/*.jpg`, same posed views: `shaft` (the main shaft view), `market` (market point), `market-rail` (from the market railing, the Spur and its portal), `drop` (dropping through the canyon: all three levels and their lights), `top-well` (straight down the well: the weave of Belfry over Meridian over Undercroft), `canyon-e`, `well-low`, `under`.
- Motion: `after/motion-a.jpg` (clock 40) and `after/motion-b.jpg` (clock 42), same camera on Meridian.
- Flight: `after/fly-along.jpg` (gliding along Meridian), `after/fly-under.jpg` / `after/fly-under-b.jpg` (approaching and passing under the Belfry Cut's arch).
- Close: `after/portal.jpg` (hotel portal), `after/undercroft.jpg` (a lit motor coach on the low road).

## Known problems
- From the exact main-shaft eye the roads are mostly hidden by the existing great arch, the footbridge and the near towers; only Belfry Cut's gantry and a slice of the well show. The traffic reads strongly once you drop below the arch (`drop`, `top-well`). A road placed for that one frame would have had to run through the auto-fly's canyon columns.
- From the market point itself the Spur is hidden by the market's own structures; it reads from the market railing (`market-rail`).
- Deck tops pick up the stone pass in paint.js (faint ashlar joints and a lighter blue-grey from above); asphalt would want its own flag in paint.js (other lane's file).
- Cars don't change lanes, there are no junctions or merges, and wheels don't turn. Cars pass into the wall at a portal (the dark mouth is a painted face, not a hole); that reads as entering a tunnel because the car is cut at the wall plane.
- Car and road lamps cast no light onto the towers (no new lights in `lighting.js`); the pools are painted washes.
- Vans' box bodies are flat boxes; coaches are blocky up close.

## Art critique
The best thing here is the weave in the well and the canyon seen from above: three tiers of lit roads crossing at different heights with traffic on all of them is the "city is alive" read. Close up on Meridian, the wet streaks under the lamps and headlamps, the warm fascia line and the lit gantry boards land the 1930s night-highway look; the coach with its band of lit windows is the single most charming object. Weak spots: deck tops are a touch too pale and stony from high up, the sign boards have fake lettering bars that read as signage only at distance, and the portals are good from the road but flat in silhouette. Next lever: an asphalt flag in paint.js and a little reflected sky in the wet road.
