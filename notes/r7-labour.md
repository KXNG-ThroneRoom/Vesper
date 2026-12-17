# r7-labour — working transport on the Undercity floor

Files: `src/labour.js` (sites, traffic, vehicles), `src/labour-kit.js` (paths, time tables, GPU
posing, collector, figures, horse, meshes), `src/canal.js` (the Sump Cut, barges, water shader).
Hooks: one import and one call in `src/architecture.js` (`// r7-labour`, after `undercity()` and
before the lamps are gathered for the light bake; skipped when `globalThis.VESPER_NO_LABOUR` is
set), one block plus one call in `src/score.js` (`// r7-labour` … `// r7-labour end`).
Tools: `tools/labour-probe.mjs` (placement rays against the city with labour off),
`tools/labour-clear.mjs` (proxies and envelopes vs auto-fly, columns, circuit, walk areas),
`tools/labour-stats.mjs` (cost, draws, loops), `tools/labour-where.mjs` (vehicle positions at a clock).

## What is where (G = −325, the floor)

| Thing | Place |
|---|---|
| Paternoster "Cut" | tower X1 north face, x −70, z −600, floor to −215 |
| Paternoster "Yard" | tower B west face, x −149, z −495, floor to −205 |
| Paternoster "Halt" | tower C south face, x 12, z −444, floor to −235 |
| Heap funicular | x 43–46, z −559 → −595, G+6 → G+25, winding house on the top |
| Back Lane ascensor | x 30–32, z −531 → −518, rises 18 m to tower C's back |
| Wharf steam crane | (−40, −611), basin barge ↔ staithe heap |
| Halt derrick | (22, −428) |
| Works tall jib | (244, −385) on a 16 m lattice tower |
| Ledge jib | tower B west face, G+44, z −472, 46 m hoist to the Yard |
| Yard travelling crane | rails x −218/−192, z −520…−462, travels along z |
| Stockyard | ore heap (240,−356), coal heap (252,−375), ore belt to the skip (214,−404), coal belt to the bucket elevator (229,−382, 23 m), hooded gallery belt to the furnace throat (203.5, G+35.6, −409) |
| Lane loop "long" | Long Street (z −427.5 / −432.5), the Yard road (x −161…−182), Back Lane (z −538.4 / −541.6) to x 200; ~21 vehicles |
| Cut Lane | z −604.6 / −607.2, x −298…−88; ~8 vehicles |
| Porters' beats | Courts streets z −424.5 / −406.5, Rag Fair north edge z −411.8, Fair east edge x −7 |
| Canal | z −621…−613, x −462…−76; lock x −250…−222; bridges x −380, −150; outfall house x −500…−462; Heap Wharf basin x −76…−38, z −632…−613 |

## How it moves

Everything that moves is one merged mesh in the city paint (paint.js patched at its three vertex
anchors, as the r5 road cars) plus one instanced lights/smoke mesh. Each vertex carries an object
id; the object's motion (kind + 12 floats) sits in a float texture and `labPose()` poses it from
the scene clock: lane-loop time tables (r5-roads pattern, spacing proven at build with `minGap`
over the whole loop), chains (paternoster cars, buckets), counterbalanced inclines, slewing
cranes (the load lags the slew acceleration, then swings), the gantry, belts, spinning sheaves
and lock gates. Limbs (legs, arms, hooves in a four-beat walk, wheels, poles, a horse's nod) turn
about their own pivots from the distance travelled. No CPU work per frame.

Uniforms inherit from the city's `u` (`Object.create(u)`), not a copy: the light grids are added
to `u` after labour runs, and a copied object would leave paint's samplers unbound (the mesh
then silently fails to draw).

## The canal: raised, not sunk

The floor's collision is the flat ground at y −325. A sunk channel would show water a few metres
down while the glider still meets an invisible floor at −325. So the cut is embanked: brick walls
and towpaths stand 2.8 m (west of the lock) and 1.3 m (east) above the street, the water lies
inside at +2.2 / +0.7, and walls, towpaths, water surface, lock, bridges and the outfall house are
all collision proxies. Everything seen is at or above the collision ground.

Barges run one loop (south lane east, north lane west), turning in Heap Wharf basin and, hidden,
inside the outfall tunnel. The lock has its own cycle (period = loop time / 7). The hidden wait in
the tunnel is solved at build so eastbound and westbound barges take turns in the chamber; the
chamber water and every barge in it follow the same level curve, and the gates open only between
passages. Water is its own opaque shader: murky ripple normals, up to 32 canal lamps laid on the
surface as broken streaks, ending in `bus()`.

## Sound

Four positional voices, each at the nearest place of its kind (positions copied into score.js):
chain clank, winch whine and ratchet, street (hooves, iron tyres, a motorcycle coming and going)
and water lapping. Faded in below y −230, silent above.

## Cost

5 draw calls (static quads, static halos, movers, lights/smoke, water). ~104k triangles,
743 objects, 412 light sprites. labour() ≈ 115–130 ms in node at boot.

## Known problems

- Vehicles and cranes read dark at floor level; the cloth/lacquer ink keeps them close to the
  shanties' values. Brighter paint or lamp washes on loads would help them read.
- The crane hook and rope are thin and hard to see at distance.
- The Heap funicular's trestle bents stop on the first solid below (the Heap's core proxies), not
  always on a visible roof.
- Vehicle wheels and figures use a fixed stride; on tight bulbs a long dray's horse and cart
  follow the same line, so they do not cut the corner like a real team.
