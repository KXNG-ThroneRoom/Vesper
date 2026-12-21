# Technical audit, round 8

A machine pass over the city: where collision and drawn geometry disagree, what is buried inside what, shader and WebGL health, frame cost per area, and how far each area's colour sits from the rest. Art notes come later; everything here was found by tools and has numbers behind it.

Tools are in `tools/audit/` (see the last section). Renders and raw data are in `after/audit/` (not committed; rerun the tools to regenerate them).

How to read the collision terms:
- **Ghost**: collision is nearer than anything drawn. The glider hits an invisible wall.
- **Phantom**: something is drawn nearer than any collision. The glider flies through it.

Survey size: 962 probe points in free air (the guided circuit and its midpoints, 101 auto-fly nodes, and an 80 m lattice at ten heights from y −305 to +110). From each point, six 90° views at 160×160 were rendered with every material's own vertex shader and discards. Each sampled ray's drawn distance was compared with `world.cast`: 36.9 M rays in all.

## Fixed since the audit
Numbers are before → after, from the same tools.

- **Old Quarter vault (item 1).** The avenue now runs through a real vault: `src/vault.js` holds its shape (16 m half-width, parabolic soffit springing at y −290, north mouth at z −175). The shader discard uses it, collision treats it as a void (contacts inside it are dropped, like the road bores), and every tower block it crosses gets a stone lining: soffit, mouth ribs and side walls (1,542 triangles). Evidence view 01: ghost 59.3% → 0.4% of pixels. Phantom rose 2.7% → 12% because shop canopies and edges that the ghost wall used to hide are now visible and too small to collide.
- **Undercity and labour collision (item 3).** Both are now built from what is drawn, the same way as the city above (`createWorld` over the district's own group). Lattices that are open but have moving cars inside (lift shafts, flare stacks, paternosters) keep a hull. The Yard crane's two 1 × 12 × 62 m walls became posts, braces and a runway. The proxies still feed the light bake. Crucible view: ghost 27.4% → 0.6%, phantom 11.3% → 7.6%. Courts back row: phantom 46.2% → 1.4% (ghost 1.4% → 14.5% there is the eye 0.2 m above a sloped roof). Labour Yard: ghost 26.6% → 6.5%. `tools/under-clear.mjs` and `tools/labour-clear.mjs` stay clear.
- **Jewel tower under the Crown (item 5).** The base tier stops at y 62 south of z −334, with a cornice. The corner piers and pinnacles still rise whole, so the silhouette is unchanged. The Crown's lower deck now shows as a glazed storey. Crown painted faces buried in the tower: 2,163 → 1,009.
- **Boxes sealed inside other boxes (items 6 and 11).** `src/hidden.js` drops a drawn box when all eight corners lie inside a larger opaque box that is itself kept. It never drops lit or glowing boxes, boxes that move, boxes cut by a road bore or the vault, or anything whose only cover is the south skyline (it hides). 2,828 of 84,344 box instances go, 33,936 triangles. The audit's 6,599 also counted boxes inside invisible collision proxies, so those stay.
- **Z-fighting (item 9).** `src/zfight.js`: a painted triangle that lies on a box face moves 2 cm out (the Accord Square paving is now at y 72.02), and where boxes of different colours share a face plane, each smaller face stands 1 cm in front of the largest face it overlaps, nested up to six steps. 9,737 box faces on 7,644 boxes and 1,842 triangles move. Painted area on box faces: 25,206 → 126 m². Coplanar box-face area with different colours: 3.28 M → 5,819 m² (what is left is the railway, whose boxes are not axis-aligned). 1–2 mm would not have done: with the camera's near plane at 0.24 m, a 24-bit depth buffer resolves about 0.6 mm at 50 m, 2.5 mm at 100 m and 1 cm at 200 m.
- **Both passes after the first frame.** Dropping sealed boxes and parting coplanar faces cost about 0.4 s and change nothing visible at a glance, so `main.js` runs them (`refine()`) after the first frame.
- **Long collision rays (item 13).** `world.cast` sweeps rays longer than 30 m in 30 m pieces, each from the ray's own origin, stopping at the first piece with a contact. On 200,000 random rays (79,505 hits) the result is identical to the whole sweep. A 300 m cast went from 70 µs to 18.5 µs; 20 m and 100 m casts are unchanged. `tools/audit/cast-pieces.mjs` repeats the check.
- **Mirrored link posts (item 14).** These were the Exchange Lift's 28 braces to the tower face, whose length came out negative. Mirrored instances: 28 → 0.
- **Floating figures and boxes (item 14).** The Shift Halt crowd is now spread over the two platforms, not the 4 m between them. Seven figures with nothing drawn under them (fire-side rings that stepped off a heap ledge) are left out at build. Lift lattices now reach the headframe. Floating figures: 17 → 0; unsupported boxes: 2 → 0.
- **`tools/shot.mjs` first pose (item 15).** It now awaits `window.__freeze()` (two frames) before the first view and poses each view once.

**Measured after all fixes** (same views, same machine):
- Triangles per view: down 30–40 k (about 1%). Draw calls: unchanged, or +1 where the vault lining is in view.
- Frame times: within run-to-run noise (terrace 17.9 → 18.7 ms median, aerial 21.8 → 22.3, civic square 11.7 → 10.3, old quarter 16.8 → 17.3).
- Boot to first frame: 3,836 → 3,628 ms. `architecture()`: 1,923 → 1,968 ms (the vault lining and the drawn Undercity collision cost about what the deferred passes save).
- Airspace (`tools/airspace.mjs`, 4 m cells): free air 611.7 → 611.6 M m³; choke tiles 2,036 → 2,051 (the Undercity now collides as drawn, so its lanes are a little narrower); the ranked hotspots are unchanged.
- Ghost survey (same 962 probes, 36.9 M rays): invisible-solid rays 0.59% → 0.49%, fly-through rays 1.92% → 1.83%. Invisible surface by source: skyline 80,534 → 64,674 m² (the vault), Undercity collision 24,000 → 12,305 m² (what is left is mostly lattice hulls), labour 7,630 → 7,776 m² (paternoster and conveyor hulls; the Yard walls are gone but rays now reach the hulls behind them). The rail envelope rose 54,473 → 61,842 m² because rays that used to stop at the vault ghost now reach it.
- Buried content (`tools/audit/solids.mjs`): Crown painted faces 2,163 → 1,009; street life inside the avenue towers 9,189 → 4,773. Its box-centre rows are not comparable after the z-fighting pass: it recognises a box's own collision box by an exact centre match, and parted boxes moved by a centimetre.

**Second pass (owner-approved items 2, 4 and 8).** Numbers are before → after.

- **Rail clearance envelope removed; the train is solid (item 2).** The 480 m box over the old straight is gone. `src/movers.js` makes the express solid where it is: 14 oriented boxes (the engine as body, nose and chimney; the tender; ten cars), measured from the train model at boot and placed every clock value by the same `placeUnits` the renderer's car matrices use. They join `world.cast` after every build-time survey, so no cloth, smoke or lamp mounts on a train. A cast tests the train only when its bounds reach it. The glider gets the normal sliding contact. Rail evidence view 05 (clock 40, train elsewhere): ghost 19.8% → 0.2% of pixels. Same view at clock 0 with the train in it: 19.8% → 3.9% (what is left is the box corners over the train's rounded roof edges and the gaps between cars). Wherever the train is on its loop, the guided Night flight keeps at least 10.4 m from every car (`test/flight.mjs`; closest where the arrival passes over it at the start). Auto-fly cost per frame is unchanged (0.03–0.05 ms).
- **Courts moved clear of tower A (item 4).** Tower A's wall is at z −441.4 with pilasters to −440.2; the Courts were laid out as if it stood at −445. The shanties now climb from the pilaster fronts, a back alley at least 2.8 m wide runs between them and the first row, and the three rows moved 5.5 m south and are 9.5 m deep instead of 11, so the inner streets keep 7 m and the south street keeps its width. Lamps, puddles, people and sleepers of the back alley keep their draws but are squeezed into its width; cross courts and the labour handcart beats moved with the rows. Every random draw is unchanged, so nothing else in the district moved. Detail points buried inside tower A: 1,866 → 0. Buried points in the whole Courts box: 2,136 → 322 (what is left sits inside the climbing shanties' light-bake hulls, as on tower 14's side). Courts evidence view 09: ghost 14.5% → 1.5%. `tools/under-clear.mjs` and `tools/labour-clear.mjs` stay clear.
- **South skyline collides only while drawn (item 8).** It is its own collision world, layered on the city's (`layered` in `collision.js`); `main.js` binds the layer to `south.visible`. Until that binding (the whole build, every test and tool) it stays solid, so build-time surveys and flight tests see it as the flight does. It is shown before the glider launches and before a walk starts, and `test/district.mjs` checks that the launch point and every walk start and takeoff are clear of it, so it never switches on around a body. In the terrace-state survey (south hidden, before), ghosts were 5.68% of rays, and the south skyline accounted for 1.59 M of the 2.10 M ghost rays (1.09 M m² of invisible surface). Without it, about 1.2% would remain, mostly the floor plane at y −325, whose drawn floor is the hidden south slab.
- **Not re-run:** the full ghost survey after these changes (`tools/audit/ghosts.mjs`, flight and terrace states). Estimates from the before survey's ray attribution: flight 0.49% → about 0.32% ghost rays; terrace 5.68% → about 1.2%.
- Airspace (`tools/airspace.mjs`, 4 m cells): free air 611.6 → 611.6 M m³ (the envelope was 0.045 M m³); choke tiles 2,051 → 2,041; tight 2,886 → 2,886; the ranked hotspots are unchanged.

**Not changed (owner decides):** civic brightness (item 10) and splitting batches for culling (item 11). Moving `details`, `banners` and `smoke` after the first frame (item 12) was not done: the details carry lamps the light bake reads at its start, the road carve patches their materials, and the terrace view would see them appear.

## Ranked defects

### 1. Tower bases on the Old Quarter avenue are cut away in the shader but stay solid
- **What:** `src/paint.js:474` discards every AVENUE fragment where `y < −290 − 0.05·x²`, `|x| < 16` and `z > −175`: "the railway runs through the vaulted bases". Collision still uses the full tower boxes. Flying or walking low along the avenue, the tower bases are empty space but solid. This is the owner's "bases don't render, but it's still a boundary".
- **Where:** x −16…16, y −325…−290, z −175…+120. It affects both the north skyline (`#0`) and the mirrored south skyline (`#26`, same AVENUE define). The nearest wall face is at z −50.5: skyline box 18700 (4.9 × 406 × 0.34 m pier) and box 18688 (26 × 407 × 23 m), right in front of the atlas's Old Quarter place (4, −310, −49).
- **How bad:** In the Old Quarter view, **59% of the frame is invisible solid**. Ghost surface measured is 3,660 m² (north) plus 1,540 m² (south) below y −270.
- **Render:** `after/audit/evidence/01-old-quarter-vault-ghost-overlay.png` (red is ghost).
- **Fix:** Quick, after one check. The trains now run at y −44 (the District Loop); if nothing still needs a clear path through the bases at the floor, deleting the discard line draws them again. If the vault should stay open, add a collision void with the same parabola instead. Check one render after either change.

### 2. The rail clearance envelope is a 480 m invisible wall
- **What:** `collision.js` adds `TRACK`, a solid 480 × 13 × 7.2 m box over the old straight (centre (0, −38.5, −127), turned −0.37, y −45…−32). It is solid whether or not a train is there. The loop's curves have no envelope, so the straight behaves differently from the rest of the line.
- **How bad:** **54,500 m² of ghost surface**, the largest single source in flight. Its nearest tile is 28 m from the guided circuit, and it covers 19.8% of the frame in the evidence view.
- **Render:** `after/audit/evidence/05-rail-envelope-ghost-overlay.png`.
- **Fix:** Design decision. Options: make the envelope follow the train (`trainNear`/`trainState` already give its cars), shrink it to the rails, or show a cue.

### 3. Undercity and labour collision boxes do not match the drawn shanties, roofs and works
- **What:** The Undercity and labour layers collide against their own proxy boxes (`undercity.js` and `labour.js` `solidify`). Their drawn geometry is separate, and the two disagree both ways.
  - **Ghost** (box bigger than the drawn shape): 24,000 m² from Undercity boxes and 7,600 m² from labour boxes. The worst is the Crucible Works: the box at (196, −307, −413), 14 × 36 × 14 m, around a slimmer furnace. Ghost covers 27% of the evidence view there. Other tiles: (160…240, −320…−280, −440…−480), Heap Wharf (40, −320, −600), and the labour incline at (−160…−80, −280…−240, −520…−640).
  - **Phantom** (drawn with no box): 38,400 rays on Undercity painted faces (sloped roofs, lean-tos) and 19,100 rays on Undercity boxes. In the Courts roof view, **46% of the frame is drawn but not solid**: you clip through the big sloped roofs.
- **Renders:** `after/audit/evidence/06-crucible-proxies-overlay.png`, `09-courts-back-row-overlay.png`.
- **Fix:** Fairly quick and automatic. Build the Undercity and labour collision from their drawn boxes and painted faces with `createWorld` (the main city already does this), instead of hand-placed proxies. Re-run `tools/audit/ghosts.mjs` and `tools/airspace.mjs` afterwards.

### 4. The Courts' south row is built inside a skyline tower ("a strip of streets inside a building")
- **What:** Skyline tower box `#0` instance 2400 has its centre at (−278, −357.7, −487.4) and measures 110.7 × 344.6 × 92 m. Its south face is at z −441.4 and its top at y −185. The Courts' back row runs along z −446…−441, so it is 1–3 m inside the tower. The Courts' floor quad also runs into it.
- **How bad:** **2,369 detail points buried**: 2,006 painted faces, 339 shanty boxes, lamps and figures. The cluster spans x −326…−183, y −325…−302. Collision there is the tower, so the back of the row is a wall.
- **Fix:** Needs a design decision. Either move the row about 5 m south or trim the tower's base tier. The tower move is blocked for now (no building moves).

### 5. The Crown's lower decks are sealed inside the jewel tower's top tier
- **What:** The jewel tower (skyline instance 14604) has its centre at (117, −224.9, −323), measures 79 × 610 × 62 m and tops out at y 80.1. The Crown's lower level (y ≈ 62–80, slabs 45 m long) and the street life on it sit inside the tower box.
- **How bad:** **9,198 detail points buried**: 6,360 street-life faces (figures and props from `life.js`), 2,163 Crown faces, 202 Crown boxes and 452 causeway faces. A whole lit room with windows is enclosed. It is 60 m from the circuit, and collision there is the tower.
- **Renders:** `after/audit/evidence/08-jewel-tower-inside.jpg` (from inside the box) and `07-jewel-tower-roof.jpg`.
- **Fix:** Quick if the tier can drop: cap the jewel tower's top tier at y 62 under the Crown (`city.js` `tower()` with `jewel`). Otherwise raise the Crown.

### 6. Other buried content worth a look
Counts are points at least 0.6 m inside a box that is not their own, from `tools/audit/solids.mjs`.
- **Causeways inside Heights towers:** 6,815 of 16,348 causeway faces (42%). Tiles at (315…387, 185…209, −229…−160) and (232…322, 74…144, −172…−105).
- **Strata inside skyline towers:** 5,294 faces (12%).
- **Facade dressing inside Heights boxes:** `details.js` puts 5,131 faces inside Heights boxes, around the Back Lane (x −237…208, z −639…−516). This is wasted work, not visible.
- **Gondola-station faces inside Heights:** 1,107 faces, plus 2,009 m² lying exactly on a Heights face (see item 9).
- **Road decks inside towers:** 20,827 faces. All checked clusters are 100% inside road bores (carved on purpose), except the hidden mouths behind the terrace (66% in bore).
- **Hidden boxes:** 6,599 drawn boxes (7.8% of 84,340) are wholly inside another box and can never be seen. Most are in the south skyline (2,558), strata (836), skyline (626), hotel (611) and Undercity (550). Quick fix: drop them at build time, the way `createWorld` already drops buried boxes for collision.
- **Not real:** moving or GPU-placed meshes (gondola cabins `#65`, sky transit `#71`, life traffic cabs) show as "buried" only because their build-time vertices sit near the origin. Ignore them.

### 7. Smaller ghost sources (cause not yet pinned)
In flight, with the south skyline shown, ghosts are 0.59% of rays and phantoms 1.92%. After items 1–3, these remain:
- **Road deck painted faces (7,700 m²):** narrow vertical faces kept as tunnel lining but not drawn. Tiles at (0, −160, −280…−320), (200, −160, −280), the Spiral (240, −240, −400) and (0, −120, −200), 57–110 m from the circuit. Likely the lining faces that are kept solid (`collision.js` `kept`) on parts that the deck mesh doesn't draw.
- **Heights (29,700 m²):** spread out. Biggest tiles are (40, 40…120, −480…−520), 37–92 m from the circuit, small boxes such as 0.8 × 4.4 × 1.6 m.
- **Strata painted faces at floor level, west (12,400 m²):** x −320…−200, y −317…−303, z −200…−80.
- **Arcade (`#15`) slabs near the circuit:** 18 × 0.6 × 6 m slabs at (−48, −110.7, −185.5), 25 m from the circuit, about 1,500 m². Probably the bore carve near (29, −114, −210) and (22, −145, −210).
- **Belfry (1,650 m²) and causeways (4,700 m²)**, 20–50 m from the circuit.
- **Render:** `after/audit/evidence/03-arcade-ghost-near-circuit-overlay.png`, `04-…`, `11-…`.
- **Fix:** Run `node tools/audit/faces.mjs` and `tools/audit/whatis.mjs` at a tile to see each case, then fix case by case.

### 8. The south skyline is solid while it is hidden (terrace view and on foot)
- **What:** `south` is hidden on the terrace, in walk mode and on reset (`main.js:154, 349`), but it was gathered into `world` (`architecture.js:106–111`). With it hidden, ghosts jump from **0.59% to 5.77% of rays**, which is 1.14 M m² of solid that nothing draws.
- **Where:** The near parts are:
  - the terrace foundation, (0, −166, 4.4), 36 × 329 × 16 m;
  - the ground slab, (0, −329, −340), 3,000 × 7 × 2,600 m, just under the floor;
  - the south towers behind the terrace (z > 20).
- **How bad:** Low in flight, because the south skyline is shown then. It matters for walking (`walk.js` uses `world.cast`) and for any future mode that hides it.
- **Fix:** Design decision. Either keep it visible wherever its collision counts, or give walk mode a world without it.

### 9. Coplanar faces (z-fighting)
- **What:** Two kinds of overlap.
  - **Accord Square paving:** two painted triangles (214…358 × −553…−397, y 72.00, 22,464 m²) lie exactly on a civic box's top face. Same plane, same facing, so they can shimmer at distance and grazing angles. It did not show in the still at `after/audit/evidence/10-civic-paving-grazing.jpg`.
  - **Gondola stations:** 2,009 m² of painted faces lie exactly on Heights box faces.
  - **Box faces:** 13,887 pairs of differently coloured box faces share a plane with more than 0.25 m² of overlap. By area: skyline 1.59 M m², south skyline 1.06 M m², outskirts 0.31 M m², Heights 0.22 M m², hotel 23 k m², civic 23 k m², belfry 21 k m². Most are far from the circuit.
- **Fix:** Quick and automatic. Lift the square's paving by 2 cm, or drop the box top. For box pairs, nudge one of each pair by 1–2 mm at build time.

### 10. Accord Square is a brightness outlier
Measured on the finished frame (post lens), split by material family with the object-ID pass, at 22 views:
- **Whole view:** the square is **3.05× the district median luminance (+1.6 stops)**. Mean is 0.083 against a median of 0.027. Only the above-clouds view is close (2.75×), and that is mostly sky.
- **Civic stone against the towers:**

  | Family | Mean luminance | Saturation | Contrast |
  |---|---|---|---|
  | Civic stone | 0.148 | 0.18 | 1.10 |
  | Towers | 0.023 | 0.42 | 1.89 |

  Civic stone is **6.5× brighter (+2.7 stops)** and **57% less saturated** than the towers. Colour temperature is close (4,520 K against 5,000 K), so the clash is value and chroma, not hue.
- **Also bright:** cloth (banners, washing) is the other outlier at 0.14 luminance, 6× the towers.
- **Darkest areas:** Undercity Courts 0.43× and the Old Quarter 0.46× the median (−1.2 stops). The Great Arch is 0.25× (−2.0 stops; its eye is in deep shade).
- **Consistency in numbers:** view means span 0.25×…3.05× the median, which is 3.6 stops. Excluding the civic and sky views, the district sits within ±1.2 stops.
- **Renders and data:** `after/audit/perf2/civic-square.jpg`; per-view, per-family numbers in `after/audit/perf2/perf.json`.
- **Fix:** Design decision for the look. Mechanically it is the IVORY branch of `paint.js` (`layPigment` mixed at 0.4) plus civic lamp washes. A first pass would bring civic stone to about 2–3× the towers (−1.2 stops) and raise its saturation to about 0.3.

### 11. The whole city is drawn every frame
- **What:** Every view draws **2.64–3.16 M triangles in 114–185 draw calls**, including the view above the clouds (2.89 M). Batches are city-wide, so frustum culling removes almost nothing.
- **Frame time:** median 12.6 ms across views (headless Chrome on this Mac, 1280×720, each frame ends with a 1-pixel read).
  - Worst: aerial 21.5 ms median and 25.8 ms p95; terrace 18.0 / 21.9 ms; belfry 16.8 / 21.3 ms; market 16.1 ms; Old Quarter 15.5 ms.
  - Cheapest: above the clouds 8.0 ms; Undercity Courts 8.4 ms; monorail at Accord 8.7 ms.
- **Memory:**
  - Geometry buffers: 214.5 MB in 207 geometries.
  - Textures: 97 MB in 17 textures. The largest is "Wr", 3,072² at 36 MB; then the cloud study, 3,072 × 768 at 12 MB, and the light-grid volumes at about 26 MB together.
  - JS heap: about 450–500 MB.
  - Programs: 66–67.
- **Fix:**
  - Not quick: split the big batches by district tile so frustum and distance culling work.
  - Cheap wins: drop the 6,599 hidden boxes, and draw only one LOD of the distant outskirts. The outskirts group (`#77`) alone is 1,676 boxes and gives 207 k phantom rays.

### 12. Boot is one 2.5 s task
- **Time to first frame:** 3.6 s (file://, headless).
- **`architecture()`:** 1.83 s in Chrome, and 2.1–2.5 s in node (three runs). Its biggest steps:

  | Step | ms |
  |---|---|
  | `createWorld` (collision) | 530 |
  | `details` (facade dressing) | 204 |
  | `banners` | 140 |
  | `smoke` | 105 |
  | `labour` | 92 |
  | south skyline | 80 |
  | `undercity` | 70 |
  | skyline | 66 |
  | moon shadow capture | 62 |
  | roads | 47 |
  | road traffic | 43 |
  | `carveTowers` | 39 |

- **Long tasks:** 2,454 ms, then 1,054 ms.
- **Light bake:** all 910 bricks finish 1.66 s (worker time) after the first frame, with no errors.
- **Fix:**
  - Moderate: cache `createWorld`'s output (it is deterministic) as a precomputed binary; that saves about 0.5 s.
  - Run `details`, `banners` and `smoke` after the first frame, since none of them is solid.

### 13. Long `world.cast` rays are 20× slower than short ones
- **What:** A cast's bounding box grows with its length, so the tree query visits far more boxes.
  - Measured cost: 10 µs at 5–25 m, 35 µs at 100 m, 200 µs at 300 m.
  - `course.js` (`blocked`, every frame while guiding) casts from the glider to route corners.
  - `auto-fly.js` casts to far nodes (lines 341–361 and 455–519).
  - The audit's own probes ran 13× faster after marching rays in 24 m segments.
- **Fix:** Quick. Inside `cast`, split rays longer than about 30 m into segments and stop at the first hit.

### 14. Small geometry faults
- **Mirrored boxes:** 28 box instances in `links.js` (`#21`) have negative scale: −0.3 on x, 0.3 × 0.3 × 6.7 m posts around (117…123, −319…−295, −549.5). They draw inside out and are invisible from outside. Quick fix: use the absolute scale.
- **Floating figures:** 17 of 1,091 Undercity figures stand more than 0.5 m above any surface, mostly at the Shift Halt (x −20…−10, z −450…−420).
- **Unsupported boxes:** two 4.6 × 0.5 × 4.6 m Undercity boxes at (−128, −35, −334), at the head of the hotel lift.
- **Zero-size instances:** three, in total.

### 15. `tools/shot.mjs` first-pose problem: the cause
Freezing the loop with `tick=()=>{}` still lets the frame that is already queued run the old `tick`. That frame resets the camera to the terrace and draws once more, after the pose. `shot.mjs` works around it by posing twice. The audit harness's `window.__freeze()` returns a promise that resolves after two frames: await it, then pose (`tools/audit/page.mjs`).

## Clean bills (checked, nothing found)
- **WebGL errors: 0.** Every draw, upload, framebuffer, blit and uniform call was followed by `gl.getError()`: about 110 k calls across boot, 5.5 s of live flight, the light bake, 22 posed views and rain on.
- **Console warnings or errors: 0. Page errors: 0.**
- **Unbound uniforms: 0** in 67 linked programs, including `onBeforeCompile`-patched paint, road-carve and rail-loop materials after first render. Every active uniform of every ShaderMaterial is bound to a non-null value. The `{...u}` spreads in `smoke.js:371`, `paint.js:59`, `terrace.js:19`, `steam.js:23` and `weather.js:16,113` don't currently drop anything a shader reads.
- **Textures never uploaded: 0** of 17. Stale uploads: 0.
- **NaN or Infinity** in any instance matrix or instanced attribute: 0. Out-of-range indices: 0.
- **Fog hiding the bases:** not the cause.
  - Contrast fell, but nothing disappeared. Drawn solids against the bare sky behind them have a median Weber contrast of about 0.57 at y 0…60. That falls to about 0.38–0.40 at y −260…−200, roughly 30% less.
  - Under 2% of solid rays are "faint" (contrast below 0.1) at any height.
  - So the empty bases are item 1, geometry discarded in the shader.
  - This measure came from the run with the south skyline hidden.

## Not measured, or measured only partly
- **Faceting and texel density:** surfaces are mostly procedural, so texel density has no single number. Figure meshes are built from quads: the street-life group is 90.7 k triangles, and the Undercity people and moving pieces are 261 k triangles in all. No per-silhouette faceting metric was built.
- **Coplanar box pairs near the circuit:** reported by source and area, not yet by distance to the circuit.
- **Flight feel** (stiff motion) is out of scope for a geometry audit.

## Quick-fix candidates (automatable)
Items 1–7 are done (see "Fixed since the audit"); item 8 is open. The design decisions (audit items 2, 4 and 8) were taken and done in the second pass; items 10 and 11 remain.
1. Remove the Old Quarter vault discard, `paint.js:474` (item 1).
2. Build Undercity and labour collision from their drawn geometry instead of proxies (item 3).
3. Cap the jewel tower's top tier under the Crown (item 5).
4. Drop hidden boxes at build time (items 6 and 11).
5. Lift the Accord Square paving 2 cm; nudge coplanar box pairs 1–2 mm (item 9).
6. Segment long `world.cast` rays (item 13).
7. Use absolute scale for the 28 mirrored link posts (item 14).
8. Defer `details`, `banners` and `smoke` past the first frame; cache the collision build (item 12).

## Design decisions needed
- Civic brightness and saturation targets (item 10).
- Splitting batches for culling (item 11).

## Tools (`tools/audit/`)
Run each through the heavy-job gate. Each one opens at most one headless Chrome and closes it on exit.

**Ghosts and phantoms**
- `ghosts.mjs [out] [lattice m] [S]`: the ghost and phantom survey. It streams `raw.ndjson`; use `FROM`/`TO` to run in chunks, `SOUTH=0` for the terrace or walk state, and `COLOUR=0` to skip the visibility measure.
- `ghost-report.mjs [dir]`: clusters the survey and names the collision source behind every ghost. It writes `summary.txt` and `report.json`.
- `faces.mjs out x,y,z…`: probe-face strips (finished frame, bare sky, ID colours, ghost and phantom overlay).
- `evidence.mjs out views.json`: posed renders with an optional ghost and phantom overlay. It logs sample ghost points; feed them to `whatis.mjs`.

**Buried content and geometry**
- `solids.mjs`: buried content, hidden boxes, coplanar faces.
- `whatis.mjs x,y,z | #index | bigtri:A`: which drawn and collision boxes and painted faces are at a point.
- `voids.mjs box…`: share of a box that lies inside road bores.
- `floating.mjs`: Undercity figures and boxes with nothing under them.
- `instances.mjs`: mirrored, zero-size and NaN instances.
- `inventory.mjs`: the scene's top-level groups with counts.

**Performance and shaders**
- `perf.mjs [out] [views] [frames]`: per-view frame time, draw calls, triangles and colour statistics by family; boot steps, light bake, memory, `world.cast` cost. It moves a view's eye out of solids automatically.
- `gl.mjs`: WebGL errors, console messages, unbound uniforms, never-uploaded textures.
- `boot-node.mjs`: `architecture()` step timings in node.

**Library and debug**
- `page.mjs`: the harness, with hooks and boot instrumentation.
- `inpage.js`: the in-page library (object-ID and depth pass, probes, shader audit).
- `png.mjs`: the PNG writer.
- `idview.mjs`, `probe-one.mjs`, `probe-time.mjs`: debug helpers.

**View lists**
- `views.json`: the 22 fixed views.
- `evidence-views.json`: the evidence shots.
