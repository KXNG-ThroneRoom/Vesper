# r6-eye — the watching city (Claude, 2026-12-17)

The clock tower carries a mechanical eye whose searchlight sweeps the city and sometimes finds the glider. The Board of Hours posts its notices on the walls.

## Files
- New: `src/eye.js` (the eye, the dial, the beam, the behaviour), `src/eye-kit.js` (triangle and sprite writers), `src/billboard.js` (sites, slogans, the lettering atlas, frames and lamps).
- `src/bus.js`: one spotlight term (see the contract below).
- Hooks, each marked `// r6-eye`:
  - `src/architecture.js` l.36 (import) and l.111 `eye(scene,u,world,{track})`. It runs after collision, so nothing here is solid.
  - `src/main.js` l.27–28 (imports) and l.58 `busLink(scene);eyeWatch(bird.root,()=>flying)`.
- Tools:
  - `tools/eye-probe.mjs`: clearance and cast cost.
  - `tools/eye-poi.mjs`: line of sight to the places the eye watches.
  - `tools/eye-sites.mjs`: the billboard wall survey.
  - `tools/eye-shot.mjs`: `tools/shot.mjs` plus the eye's state per view. It also steps the eye's brain every simulated frame in flight scripts.
- `Vesper.html` and `index.html` were rebuilt locally but not committed, to avoid conflicts across lanes. Run `node build.mjs` after the merge.

## Which tower, and why the Belfry
- **The Belfry** (x 31, z −386) is the eye's tower.
  - It stands dead ahead on the avenue axis in the opening Terrace frame, 380 m out. Its crown sits in the clear red sky between the two big towers, and it is the focal point of the protected opening shot.
  - The southern half of the guided circuit runs under it and around it, so the eye looks down on the route.
  - It already rings the quarters (r4-swing bells), so it was a clock tower in all but the face.
- **The Wick's Loggia of Hours was rejected.** Its clock is 2.9 m across and sits behind the left-hand towers from the Terrace. It is only 10 m wide, so an eye there would read as a fitting, not a landmark.
- **What was built:**
  - A 16.4 m backlit ivory dial on an iron drum, standing proud of the south face's pilasters at y 109. It has Roman hours, a minute track, an inscription ring ("EVERY HOUR IS SEEN · EVERY HOUR IS KEPT") and iron lashes along the upper rim. Its hands keep real local time.
  - In front of the dial, a riveted iron eyeball (R 4 m) hangs from an iron lattice girder on the parapet. A two-axis gimbal carries it: a yaw ring gear and pinion, a fork yoke with bearing bosses, pitch gears and pinion motors. Stays run to the bell chamber, and there is a caged red "recording" lamp.
  - Two brass lid shells close over the ball like shutters, giving an almond slit from the front.
  - At the front: a bolted bezel, a sun hood, a Fresnel lens with a lamp behind it, and a procedural nine-blade iris.
  - From far off, the glowing dial with the dark ball and the white pupil reads as one eye (`after/r6-eye-opening.jpg` against `after/r6-eye-opening-before.jpg`).
- The design is original: no book or series insignia. The emblem on the boards is an almond eye in a twelve-mark clock ring.

## Behaviour
- **Patrol.** A pure function of the scene clock, so poses at any clock are reproducible.
  - 12 places in a cycle of about 2 minutes: the Terrace, an avenue sweep, the Lamplighters' Bridge, the Loggia of Hours, the express (it follows the train), the Belfry Cut, a sweep across façades, the market and four windows.
  - Each is held for 5–10 s with a slow searching drift, joined by 3–4.5 s eased slews.
  - The iris hunts for focus when it settles on a new place.
- **Noticing the glider.**
  - About 3–6 s after a flight starts, and then every 22–38 s, it checks whether it can see him: inside its field (yaw ±97°, it looks down only), within 700 m, and nothing solid between (one segmented collision march).
  - When it sees him, it slews onto him and leads his velocity, so a critically damped spring does not trail behind.
  - It narrows lids and iris, tightens the beam (3.2° → 2.2° half-angle) and brightens it. The red lamp blinks fast while locked.
  - It holds and tracks for 3.8–6.2 s, blinks and lets go.
  - If it loses line of sight for 1.4 s (he dives behind a building), it gives up. Hiding works.
- **Blinks.** The lids close every ~11 s, and on release. The lamp, beam and spot fade with the lids.
- **The upper city is never lit.** The pitch stops at the horizon: "rest is a privilege of altitude".
- **State for other modules.** `globalThis.vesperEye` = `{mode: patrol|acquire|hold, lock, yaw, pitch, reach, place, hit}`.

## The bus contract change (`src/bus.js`)
`busLight` now ends with `busSpot()`. Every surface that goes through `bus()` or `busSurface()` (stone, cloth, leaves, people, cars, roads, smoke stacks, the glider) is lit by the beam where it lands.

| Uniform | xyz | w |
|---|---|---|
| `busSpotP` | lens position (world) | reach: metres along the axis to the first solid the beam meets |
| `busSpotD` | unit beam direction | cos(outer half-angle) |
| `busSpotC` | colour × intensity (all zero means off) | cos(inner half-angle) |

- **Reach as the occlusion trick.** `src/eye.js` marches the collision world along the beam axis once a frame (40 m segments, about 0.04 ms). Light fades out just past that distance, so walls behind the first hit stay dark. There are no shadow maps.
- **`float busSpotAt(vec3 p)`.** Returns 0..1 beam irradiance. It is for additive or particle shaders that do not call `bus()`: `c += busSpotC.rgb*busSpotAt(p)*k`. Lane B could use it to light rain drops in the beam. `weather.js` was not touched.
- **JS side.**
  - `busSpotUniforms` holds the three shared `{value}` objects.
  - `busLink(root)` gives them to every ShaderMaterial whose fragment shader includes `busGLSL`. `main.js` calls it once after the scene is built.
  - A material built later and never linked reads all zeros, which `busSpot` treats as off, so it never shows NaN.
- **Response.** `c + C·s·lam·(albedo + .02)`, where albedo is estimated from the lit colour. The estimate saturates, so dark walls show a clear disc while lit cloth and the glider brighten without whiting out.
- **Cost.** About 12 ALU and one branch per fragment. Outside the cone it is exactly zero.

## Billboards
- **18 boards** on walls that tools/eye-sites.mjs found facing the guided circuit, the arrival and the stops squarely. Each wall carries the whole board on one plane, and each board is at least 10 m from the circuit, auto-fly legs, stops, gondola ropes and roads.
- **gilt (4, upper):** black lacquer, a gold double rule, Didot letters and the emblem, a stepped crest, steady champagne lamps.
  - "REST IS A PRIVILEGE OF ALTITUDE"
  - "GRATITUDE IS COUNTED"
  - "THE LIFTS RISE FOR THE DESERVING"
  - "KNOW YOUR LEVEL"
- **civic (6, middle):** printed "PUBLIC NOTICE" bills under gooseneck lamps that dip now and then.
  - "THE CITY KEEPS YOUR HOURS" (on the Belfry's own base)
  - "THE EYE IS FOR YOUR COMFORT"
  - "STAY IN THE LIGHT"
  - "EVERY WINDOW A WITNESS"
  - "A CLEAN LIGHT FEARS NOTHING"
  - "NO ONE IS FORGOTTEN"
- **shabby (5, low):** torn and pasted over, with an older bill and the bare board showing through, a "LIFTS: PASS REQUIRED" scrap and rain grime. Their lamps buzz, stutter and go dead for long spells.
  - "WORK IS WARMTH"
  - "REPORT IDLE HANDS"
  - "WHAT IS HIDDEN IS OWED"
  - "YOUR NEIGHBOUR LISTENS FOR YOU"
- **painted (3, floor):** flaking paint straight on the brick, alpha-cut.
  - "SLEEP WHERE YOU ARE PERMITTED"
  - "DARKNESS IS A CONFESSION"
  - "REPORT IDLE HANDS"
- Every board is "issued by the Board of Hours" (invented). All text is original.

## Cost
- **Draw calls: 2 for everything** (the budget allowed 4): the solid mesh (eye, dial, hands, girder, boards, frames, lamps) and the additive mesh (beam, lens glare, halos).
- **Geometry:** 41.7k vertices (13.9k triangles) solid, 462 additive vertices.
- **Boot:**
  - 27 ms in Chrome, of which 15 ms is the canvas atlas.
  - 20 ms in node (no atlas).
- **GPU memory:** a 2048×1024 RGBA atlas with mipmaps, about 11 MB.
- **Per frame (CPU):** one segmented march, an occasional line-of-sight march while noticing or holding, one `Date` read, a few trig calls, and about 16 uniform writes.
- **Per fragment:**
  - The beam does an analytic ray–cone intersection, 4 in-scatter samples, 5 rain layers and one `busAir`.
  - City shaders gain the `busSpot` cone test.

## Evidence (real output)
- **`node build.mjs`:** ok.
- **`test/flight.mjs`:** "Night flight clears the district and hands off to manual flight."
- **`test/district.mjs`:** "District checks passed."
- **`test/route.mjs`:**
  - `{"routes":60,"failed":[],...}`
  - `{"reachability":112,"unreachable":[]}`
  - "Atlas routes are clear, bounded and deterministic."
- **`test/auto.mjs`:** long flights `contactPct 0`, `blankViewPct 0.74`, "Auto fly: long flights stay in the district, keep exploring, cover every quarter and band, and hand over without jumps."
- **`test/courses.mjs`:** `{ tests: 54, slow: 122, ..., failed: [] }`.
- **`test/blimp.mjs`:** "clear of all geometry by >30 m … position export ok".
- **`test/map.mjs`:** "map test passed".
- **`check-browser.mjs`:** desktop `[]`, mobile emulation `[]`, file:// fallback `[]`.
- **Clearance (`tools/eye-probe.mjs`):** the eye centre is 95.9 m from the guided circuit, 31.6 m from the nearest auto-fly node and 21.1 m from the nearest auto-fly leg (the assembly reaches 6 m from its centre). No stop is within 80 m.
- **Protected shots.** Base `feat/undercity` against this branch, the same posed views with the beam elsewhere (clock 75), PSNR:

| View | PSNR (dB) |
|---|---|
| opening | 31.6 (the only differences are the eye and its beam, now in frame) |
| Oriole | 48.1 |
| tower shoulders | 39.9 (the eye) |
| market | ∞ |
| g18 | 37.3 |
| g45 | 55.8 |
| g66 | 46.5 |
| deep | ∞ |

  The amplified difference images show only local spots where the eye, beam or a board sits. There is no global shift.

## Renders (`after/`)
- **The eye:**
  - `r6-eye-terrace.jpg` (the opening, with the eye looking at you)
  - `r6-eye-mid.jpg` (the beam over the avenue)
  - `r6-eye-close.jpg`, `r6-eye-side.jpg`
  - `r6-eye-macro.jpg`, `r6-eye-macro2.jpg`, `r6-eye-front.jpg`
- **Where the light lands:**
  - `r6-eye-spot52.jpg` (the disc on a façade, with rain lit in the cone)
  - `r6-eye-spot75.jpg` (a spire lit cold, the express behind)
  - `r6-eye-spot10.jpg`
- **The beam finding the glider:** `r6-eye-find00…11.jpg`, sheet `r6-eye-find-sheet.jpg`. The sequence runs patrol → slew → glare and lit rain → glider lit → hold → he clings to a wall and it lets go.
- **Boards:**
  - `r6-eye-board00…17.jpg`
  - sheets `r6-eye-boards1.jpg` and `r6-eye-boards2.jpg` (the first pass, with mirrored text, since fixed)
  - `r6-eye-boards3.jpg` (after the fix)

## Known problems
- **No scene-depth occlusion inside the beam volume.** Front faces are depth-tested, but the in-scatter integral can include stretches inside buildings. Light also ends at the axis reach, so a disc that half-spills past a building edge loses the part that would land on a farther wall.
- **The spot has no shadows.** Within the reach, faces turned away get 20%.
- **Strong glare and white-out.** Looking straight down the beam blows a large glare, and the lens bloom whites out the screen top. This is intentional but strong.
- **Phone frame cost is not measured on real hardware.** On phones the full-screen beam is the risk: 4 samples, 5 rain layers and `busAir` per pixel.
- **Boards are small at circuit distance.** The 13 m boards are legible from about 30–60 m. The floor's painted signs are nearly lost in the floor gloom.
- **Sites were surveyed on the pre-round-6 city.** New slum or civic buildings from other lanes may cover some boards; re-run `tools/eye-sites.mjs` after the merge.
- **The eye sees only the southern field.** It is mounted on the south face, so north of the Belfry the glider is never found. This is by design.
- **`shot.mjs` first-view quirk.** The first view of every batch shows the previous frame, so batches start with a dummy view.
- **Sound** (`score.js` belongs to lane C, so it was not done). Suggestion: a low geared servo whirr panned to `EYE` while `|d yaw|` is large and the glider is within about 250 m, a relay clunk when `vesperEye.mode` becomes `hold`, and a shutter "tchk" on blinks. All the state needed is in `globalThis.vesperEye`.

## Art critique
- **The beam is the best thing here.**
  - From the Terrace the opening shot now has a subject: an eye on the Belfry and a white beam falling into the city.
  - Lit rain in the cone and the cold disc on the warm-and-blue stone sell "being watched".
  - The finding sequence is genuinely unnerving: the glare swells, the rain lights up, the cloth goes white.
- **The eye from far off works as a sign** (a dial-iris, a dark ball, a white pupil).
- **Up close the machine is busy, not uncanny.**
  - The brass reads a little orange and plastic.
  - The lids read as an almond only from the front.
  - The hands cross behind the ball and get lost.
  - Darker blued steel, fewer and larger rivets, and a wet specular would make it more sinister.
- **The billboards are the weakest part.**
  - The lettering is clean and the four kinds differ, but at gliding distance they are small lit rectangles.
  - The civic bill is generic.
  - The real win would be two or three very large boards: one on a roof in the Terrace view, and one the beam regularly lands on, so the slogan reads in the searchlight.
