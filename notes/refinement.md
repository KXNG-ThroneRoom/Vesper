# Refinement backlog

Round 7 is the last round of new content. After it, work is refinement only. Every known problem lives here so nothing gets lost. Lanes add items here, and an item comes off only when a render or test shows it fixed.

## 1. Flight traversal (top priority)
Flying is the main way to move, so it must be seamless.

Measure it with `node tools/airspace.mjs after/airspace 4` (about 25 s). It writes `summary.txt`, `report.json` and plan-view slices every 40 m of height.
- Slice colours: black solid, red choke (gap under 10 m), orange tight (under 20 m), blue comfortable, purple dead air (60 m or more from anything and enclosed), navy open sky, yellow the guided circuit.
- Each refinement change must shrink the chokes and dead air near the circuit without adding new tight air.
- Baseline (feat/undercity before round 7, 4 m cells):
  - Free air: 0.6% choke ridges, 2.3% tight ridges, 54% comfortable, 8% dead air, 35% open sky.
  - Choke and tight hotspots cluster west of centre (x −60…−145, z −220…−310, y −180…+20), 40–110 m from the circuit.
  - The largest dead-air columns are north of the market (x −140…−20, z ≈ −580, y −240…+73) and east (x 300…380, z −300…−340, y −160…+100).
- After round 7 (roads, train, sky, labour):
  - Free air: 0.7% choke ridges, 2.5% tight, 58% comfortable, 6.4% dead, 33% open sky. Comfortable air and dead air improved; chokes and tight air grew slightly.
  - New choke hotspot at the Foundry Spiral (256, −181, −382).
- 4 m cells cannot resolve gaps finer than about 7 m. Re-run at 2 m on a cropped box before fixing a specific passage.
- Narrow passages between buildings: gaps too tight to fly comfortably. Survey them all (gap width versus glider clearance) and fix them by widening lanes or opening a clear way. This needs the building-move pipeline.
- Spacing pass: civic notes list five buildings with awkward spacing. The tightest is the 31 m gap between the Exchange and the tower east of it (`notes/r6-civic.md`).
- Auto-fly paths that skim walls, and the abrupt recovery turn (TECH-NOTES "Auto fly").
- Tunnels (r7 roads): scripted flights pass straight through Hotel, E1, T3 upper and T2. Check camera clearance by hand.
- Road decks along Long Street must stay below y −50 or above −20, clear of the train loop at y −44…−36.
- The express is solid wherever it is (`src/movers.js`), so a train can now stop the glider anywhere on the loop. The guided Night flight keeps at least 10.4 m from it at any train position (`test/flight.mjs` checks this); any new guided route near the loop needs the same check. There is no clearance envelope over the rails any more.
- The monorail cars are not solid. Their swing and bank are computed only in the vertex shader (`src/monorail.js`), so a box placed on the CPU would sit up to about a metre off the drawn car. Making them solid means moving that pose to a shared function first.
- The train's collision boxes are a little coarser than its drawn shape: their top corners stand over the rounded roof edges, and they bridge the 1–2 m gaps between cars (about 4% of the frame shows as invisible solid in a view along the train).

## 2. Look of the city
- Undercity: blocky figures up close, washing reads as rectangles from 30 m, the Heap's outer edge is too regular, and it lacks grime and smog (soot brick, smoke from every chimney, haze), which the Birmingham reference depends on.
- The floor lit by its own lamps: progressive occluded light bake (r6 light lane).
- Civic: the white stone is too bright and flat against the painterly towers. The bank's side walls and the Collegium's north range are plain, and the bridge arch is thin at route distance.
- Chongqing depth: one deck so far. It needs stacked levels, streets along tower faces, and traffic at several heights at once.
- Eye: the brass looks orange and plastic up close, and the clock hands are lost behind the ball.
- Billboards: small ones are illegible at circuit distance, and shabby ones go dark during dead spells.
- Rain: drips read only in motion, the dry patch under a bridge ends in a straight line, and ripples are hidden by mirror reflections in stills.
- Glider: motion is subtle in calm air, and rain on it reads mostly as sheen at chase distance.
- Cabs and figures are faceted everywhere, not just in the Undercity.
- Train: corners and its 216 m length hold it to 17–21 m/s, so the opening Terrace crossing runs at 18 m/s against 32 m/s before. Check it still feels fast enough.
- Monorail: the top of the rail looks pale from above (it picks up the wet-roof shine) and reads as a faint thread in aerials. Neither the monorail nor the limousines are visible from the opening Terrace view.
- The map (`atlas.js`) still draws the viaduct as a straight line instead of the loop.
- Roads:
  - Tunnel ceilings read grey and flat.
  - The Spur meets Meridian at a square corner with no curved kerb.
  - The T3 link ramp is hidden; only its bays show.
  - There are no bus stops, so coaches only drive through.
  - Open roads lost their light pools (they showed as dark rectangles) and rely on the light bake.
  - Cars turn round only out of sight, at hidden far tunnel mouths.
- Old Quarter avenue vault (`src/vault.js`): the lining (soffit, mouth ribs, side walls) is one plain stone, lighter than the tower stone around it. Narrow towers over the avenue now stand on the arch with no pier showing below the springing line. Both want an art pass.
- Courts back alley (r8): the shanties now climb tower A's pilasters with a narrow alley in front of them. The walks in front of each shanty tier are planks 0.12 m thick, under collision's 0.14 m minimum, so the glider passes through them; the same holds on tower 14's side. Check the alley at street level for crowding (figures, lamps, ladders) in an art pass.
- Lattice shafts (paternosters, lift shafts, conveyor legs) collide as one solid hull, so the glider stops at an open lattice it can see through. Honest for the moving cars inside, but it reads as an invisible wall in the ghost survey. Decide per shaft: members only, or hull.
- The Crown's lower deck now shows through a glazed storey where the jewel tower's base tier stops at y 62. Check it at circuit distance.
- Labour: floor vehicles and crane loads are too dark against the shanties, so Long Street traffic is hard to see. Crane ropes and hooks are thin at distance. Funicular trestle legs land on the Heap's collision boxes, not always on a visible roof. Drays take tight turnarounds as one rigid line.

## 3. Systems and tech
- Moving objects (cars, trains, glider) neither shelter rain nor cast shadows.
- The searchlight has no occlusion inside its cone.
- Billboard sites must be re-run after every geometry change (`tools/eye-sites2.mjs`).
- Rain patches paint materials at a fixed anchor line in `paint.js`. If that line changes, wet ground silently turns off (`dataset.rainDry` reads 0).
- The Colab light bake is off (`baked:false`) until geometry locks.
- Boot time: one long synchronous build task. Measure it after round 7 (light −20 ms, sky about +90…140 ms, train about +55 ms, labour about +120 ms, roads about +300 ms, over its 250 ms budget). Roads also adds about 2 ms per frame in the spiral and inside the Hotel tunnel.
- Lamp shadows come only from collision boxes, so shanties, washing and figures cast none.
- Two passes run after the first frame (`refine()` from `architecture()`, called by `main.js`): drop drawn boxes sealed inside other boxes (`src/hidden.js`) and stand coplanar paint and trims just proud of what they lie on (`src/zfight.js`). Tests and tools that call `architecture()` directly get both before it returns. Anything that reads box instance counts or positions must run before them.
- Coplanar faces are parted by 2 cm (paint) and 1 cm steps (box trims). That holds to about 200 m; beyond that the depth buffer is coarser than the offset, and very distant coplanar faces can still shimmer.
- Undercity figures standing above the street with nothing drawn under their feet are left out at build (`grounded` in `src/undercity.js`). New ledge or roof figures: check with `tools/audit/floating.mjs`.
- The south skyline collides only while it is drawn: a second collision world layered on the city's (`layered` in `src/collision.js`), switched by `main.js` binding `world.southSolid.follow` to the south group. Anything that shows or hides the south skyline while a body is inside its footprint must keep the launch and walk starts clear of it (`test/district.mjs`). On the terrace, with it hidden, the floor plane at y −325 is still solid though its drawn floor (the south slab) is hidden; nothing flies or walks there in that state.
- Re-run the full ghost survey (`tools/audit/ghosts.mjs`, both `SOUTH` states) after the r8 second pass; its after-numbers in `notes/audit-r8.md` are estimates.
- Some audit evidence views put the eye inside a solid (jewel j5, Shift Halt inside the Belfry box). Move those eyes before using their ghost numbers.
- Never copy the shared uniforms with `{...u}` in code that runs inside `architecture()`. The light grids are added to `u` at its end, so a copy leaves them unbound. Use `Object.create(u)` and set extra keys on it.

## 4. Drawn versus solid on foot
`node tools/eye-sweep.mjs` (about 8 min) stands at eye height on every standable surface of a 16 m grid, looks four ways, and lists collision that is nearer than anything drawn along the same ray (invisible walls and floors). `test/sweep.mjs` looks straight down, so it cannot see these under roofs.
- Fixed: the tram avenue's tower bases (`src/avenue.js`, one arch for the paint cut, the collision void and the stone lining) and the floor north of z −740 (now drawn to z −1500). The express's clearance envelope is gone; the train is solid car by car (`src/movers.js`). The Courts stand clear of the tower.
- Still open, largest first:
  - Undercity and labour proxy boxes coarser than what is drawn: open steel frames walled solid (−192…−218, −320, −460…−522), the halt roof proxy (−9, −311, −427), the smithy's open front (x 82, z −394…−372), the casting hall's open gable, lift lattices. Fit each proxy to its drawn walls, or build the proxy world from the drawn boxes.
  - The airship's hull is collision at its rest pose (116, 329, −649).
