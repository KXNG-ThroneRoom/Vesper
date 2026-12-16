# Vesper technical notes

Each feature owner reads this first and adds decisions, known problems and verified evidence at handoff. The art director incorporates accepted notes into this master before the next assignment.

## District flight

- The district is assembled in src/architecture.js. The launcher and test share the same collision geometry. src/district.js owns flight points, landmark positions and the rail transform. Keep brushwork on surfaces.
- Night flight uses a guided approach and a continuous circuit. It hands over to manual steering at the current pose. Run node build.mjs and node test/flight.mjs in the project copy. Keep sources editable. Build the offline launcher without remote assets.
- Original Web Audio score with location-based train, steam, club, market, wind and rain. Overhead shelter reduces rain and reverb. Keep all tracks on the Music switch.
- Codex checked the pre-Crescent build in Chrome on desktop and touch emulation, the circuit at 10, 30 and 60 fps, and route views. A 28-second offline audio sample passed the stereo and clipping checks before the final rain adjustment. Earlier Claude jobs had no shell. These checks were run by Codex.
- Check all changes along the full route, especially the eastern bend and the camera during takeover. Avoid obstructing the Oriole view. Wet paving polish and interiors are deferred. No claim of real mobile hardware performance.

## The Crescent

The elevated avenue in src/east.js wraps a circular plaza at (174, 11, -262) below the Oriole. The district registers it before shadows and collisions. Claude produced geometry and design notes. Codex ran the assembled flight check at 10, 30 and 60 simulated fps and sampled the eastern turn in Chrome. The guided route passes above the street, so close ground-level detail still needs an art review. The new technical director workflow itself has yet to run end to end.

## Technical director — Crescent below to above (Claude, 2026-12-15 04:19–04:47 UTC)

Worked solo with no subagents because there were only 28 minutes. I did not use network, git, deletion or Firecrawl. I edited files only with the editor tools after the user's shell restriction.

Decisions
- New module `src/hollow.js`, registered in `src/architecture.js` right after `crescent` and before collision capture. It adds the Hollow, a working neighbourhood grown into the chalice pier at (174,-262). It has seven uneven tiers of separate dwellings between y -71 and -22, each with a random width, depth, height, set-back and face. Trim is weathered brass, verdigris or rust, not gilt. Some dwellings have lean-to roofs, chimneys, small balconies, cloth awnings over windows and laundry. Rooms are implied only by lit pane quads, which use the existing `paneId` window shader, so there are no interiors. There are also a north-face stair, lantern-strung festoons under the vault ribs and one sagging plank footbridge from the pier to the Garnet spine at y≈-50.
- Retrofuturist infrastructure is the lamp-lift. It has twin brass rails on the north-west pier corner from -74 to -18, a counterweight, and a sheave house with a 20-segment wheel at -12. Its lit glass cage makes a slow 250-second round on the scene clock: it rises from -66.5 to -41.5 to -21, then comes back down, waiting at each landing. This is the in-session slow change.
- Reason to return across nights: in the Hollow, which rooms are lit depends on the UTC day, using a separate `wake()` RNG. Solids, cloth and footprints use only the fixed seed, so collision is identical every night. Glows appear only on lit rooms.
- North arrival (`reverse` view) in `src/east.js`: the S2a avenue used to end at a blank portal. It now ends at a porte-cochère. There is a six-panel lit glass screen (a solid plane, so no passage is implied), brass bollards and a waiting cab with red tail glows toward the viewer. A doorman stands by and three amber chevrons are painted on the deck surface.
- Figures in `fig()` are now a tapering coat silhouette with a narrow waist, a small head, a four-tier domed umbrella and a brimmed hat. Cab `cab()` is a stepped streamline body with teardrop fender stacks.
- Inspection: `inspect-views.mjs` is a local module imported by `motion.mjs`. It injects `window.look` and renders the baseline cameras (under, depth, reverse, street, entrance, lift) plus an 8-frame descent past the Hollow to `after/<tag>-*.jpg`.

Evidence (all local, in `after/`)
- `round1-*` first Hollow, `round2-*` arrival plus figures, `round3-*` asymmetric Hollow after the art note, `round4-*` nightly lighting, `round5-*`/`round6-*` festoons, `final-*` before the lift animation, `round7-lift`/`round7-liftLater` show the cage at clock 40 and clock 100, `round8-*` adds rooms in the fins, `handoff-*` is the verification set before the wheel tweak, and `handoff2-*` is the last verification set (it adds octagonal cab wheels with brass hubs). The route frames `5…74.jpg` are overwritten on each run, and the route positions were identical every round.
- `node test/flight.mjs` passed after every round (10, 30 and 60 fps, plus manual takeover). `node check-browser.mjs` passed on desktop and touch emulation with no errors in rounds 4, 7 and 8 and on the final build at about 04:30 UTC.

Creative critique (TD)
- The Hollow gives the depth a pulse, but from the under view it is still a lower-frame accent. The strongest image is the descent past it (`handoff2-descent4.jpg`). A future pass could pull one lit dwelling and one festoon toward the guided route's eye line instead of adding more.
- The porte-cochère solves the dead end, but the glass screen is very bright against the dark tower. The art director may want it dimmer and warmer so the cab's tail lamps lead.
- The figures and cabs are still assembled from boxes. Real grace needs a few hand-shaped silhouette cards (flat painted quads), which I'd propose as a separate, art-approved step.

Known problems and work not done
- Score: I made one small, reversible change in `listen()` in `src/score.js`. The record gain is ×0.9 normally, rising to ×1.0 at the exposed high vista (y 55→150, ignored under cover) and falling to ×0.76 far below (y -25→-150). The record low-pass (`tone`, previously a fixed 6 kHz) now opens to 7.6 kHz at the vista and closes to 2.7 kHz deep below. Time constants of 1.8–2.2 s keep transitions soft. Peak record gain stays at or below the original 1.0. Not tested: there was no offline audio render or stereo/clipping check this session. `check-browser.mjs` only confirms that the Music switch runs without errors.
- Cabs are still visibly boxy up close at the entrance view. The silhouette is better but needs curved geometry, which the box batch does not offer.
- In the under view, the upper chalice now carries about ten scattered lit rooms on the fin faces (a flush pane at +3 cm, with its own seed, nightly lit state) and the festoons. It is still mostly dark stone. I left it sparse on purpose to give the eye quiet space, but the art director may want a warmer focal point there.
- Lift risk: the moving cage (`liftCage`/`liftRide` in `src/hollow.js`, added in `architecture.js` after `createWorld`) is not part of collision. It is 1.5 m wide and stays inside its rails at the pier corner, away from any route, but a manual flyer could pass through it. It uses `onBeforeRender` with `frustumCulled=false`, which costs one extra instanced draw call. It follows `u.clock`, so it stays parked under reduced motion. Its warm halo is fixed at the middle landing, because halos are world-space instances.
- No real mobile hardware test. No audio check this round.

## Shareable playtest

The stable production address is https://vesper-city-of-steps.vercel.app/ on Vercel project `vesper-city-of-steps`. This is public to anyone with the link. Keep playtest releases out of search results and only publish reviewed builds. No automatic reload during flight. The document revalidates on refresh.

Run `node work/ship/prepare.mjs` from the workspace root after rebuilding the launcher in `outputs/Vesper-Flight`. It builds an isolated copy, checks flight and verifies the launcher matches the source. Run `node smoke.mjs <absolute-path-to-site/index.html>` in `work/ship`. Deploy only the generated site's index.html, night-flight.jpg and vercel.json through the Vercel connector to the same production project. Do not upload the workspace, notes, reference files, credentials or game development directories. Verify the public HTML and preview against the release, then run `node smoke.mjs https://vesper-city-of-steps.vercel.app/` from `work/ship` without a logged-in session.

The Hollow release passed desktop and touch emulation on the public address. An offline 28-second audio sample showed stereo separation and no clipping. Actual phone hardware remains unverified.

## Auto fly and first-flight performance

- Auto fly (T) can take over mid-glide, steers toward varied reachable points in the district and hands back control on steering or drag. It preserves the music switch. G still starts the authored Night flight with music. Pilot collision and camera behavior are shared. Some paths skim dark walls and the recovery turn can be abrupt.
- The combined release passed node test/flight.mjs and node test/auto.mjs. The latter exercised four trajectories over 37 simulated minutes. A separate set of 24 three-minute flights with varying frame intervals checked for stalls. Local evidence is in work/flightcheck/after and work/cruise/after. Flight simulation rates are not hardware frame rate measurements.
- src/quality.js adapts resolution to sustained frame times. The integrated startup prepares the glider and rear skyline on a tiny target while still on the terrace. Taking off cancels remaining warmup. Desktop initializes a silent audio device before takeoff, which adds some page startup time. Audio buffers are synthesized in a worker on first music request. Keep the sample generator self-contained for the offline launcher. Blocked workers fall back to local synthesis on the main thread.
- Use work/eye/first.mjs for Mac Chrome startup timing. Use work/ship/flight-smoke.mjs for the combined game controls, worker startup and simulated mobile touch. Safari and actual phones have not been benchmarked.

## World — the Wick, vertical spine and lift/sink (Claude TD, 2026-12-15 05:28–05:39 UTC)

Worked solo with no subagents, given the 12-minute budget. No network, git, deletion or Firecrawl. All source changes were made with the editor tools. Files: new `src/spine.js`, `src/stops.js`, `test/district.mjs` and `study.mjs`; edited `src/architecture.js` and `src/pilot.js`. Inspection-only edits to `inspect-views.mjs`, `motion.mjs` and `check-browser.mjs`.

Decisions
- Site: `study.mjs` surveyed the district for clear columns. The open shaft at (−78, −116) is empty from the floor to the sky, 45–60 m off the guided circuit. A tall block stands to the west (face x≈−91), a low block to the east (face x≈−65, roof ≈−86), and buildings to the north rise to about −36. The Wick stair-tower stands there, from −325 to its tip at ≈332.
- Each altitude has its own build. Base (−325→−84): weathered, buttressed and amber. It is built wall to wall across the shaft so no glider-sized slot remains. Auto fly seed 7 once wedged into the 7 m west slot and slid to the floor, so the slot was filled. Deco shaft (−84→40): brass fins, ribbon windows and a brass lift on the south face. Ivory shaft (40→240): colonettes and lancets whose spacing widens upward, with two brass lamplighters' galleries at 118 and 186. Belvedere (240) carries the Gothic needle.
- Motif, the Wick lamp: a brass bracket lamp over three painted chevrons pointing up. It appears every ~24 m on the stair turret and at every junction, amber below −20, pale gold in the middle and moon-ivory above 120. A spiral of slit windows climbing the turret implies the stair without interiors.
- New places, each with a lit door and a physical junction:
  - Wick Yard (floor): night stalls, a three-arch arcade and a trough.
  - Lamplighters' Bridge (−118): a lantern bridge from the turret door north, then a dog-leg east to the lower-market lane. Both legs are cast-checked clear of buildings.
  - Tallow Roof (−82): a covered bridge onto the east roof, with tables, a stove, festoons and a stair-house.
  - Loggia of Hours (40): an ivory-pillared ring with a brass clock facing the terrace, and a west footbridge to a lit hall door.
  - Moon Belvedere (240): above the old 215 ceiling, with columns, moon lamps, a telescope and figures.
- Contract: `src/stops.js` exports `stops` (5 entries). Each has `{id,name,point,note}` and every note names the adjoining area and the turn marker.
- Ceiling: the tallest modelled point is the outskirts tower at y=642.2 (x 384, z −226), measured over every box top and quad vertex. `BOUNDS` y is now [−314, 820, margin 45] and exported, so the soft wall starts at 775, 133 m above that tip. The floor is unchanged.
- Lift/sink: `pilot.update(dt,{...,vertical})`, where ±1 means held. The vertical rate eases toward ±15 m/s (`LIFT`). Forward speed caps at 11 m/s (`LIFT_PACE`) and boost is ignored while lifting. Pitch keeps 20% of the W/S input unless climb is also held, so pitch-WASD is preserved. The lift fades across the soft ceiling and floor, and a short vertical probe eases it to a stop before ceilings and floors. Motion uses the same swept `slide()`. Atlas maps keys and touch to `vertical`.

Evidence (local)
- `node test/district.mjs` passed: tallest point 642.2 m with a 133 m margin, and all 5 stops clear in 6 directions at the glider's radius. Lift reached y≈702 (spire +60) in 48 s at both 30 and 10 fps. Held at the ceiling it peaked at 808–813 m, below the 820 hard bound. Sinking brought it back below the terrace in ~55 s. In a tight shaft beside the Wick it rose 366 m then sank, sweep-checked every frame with no pass-through. Neutral input does not lift, and both market-bridge legs are clear.
- `node test/flight.mjs` passed (10, 30 and 60 fps plus takeover). `node test/auto.mjs` passed all four long flights after the base fill (contact 0.45–1.23%, ≤1 escape, 4.2–4.6 casts per frame). `node build.mjs` rebuilt `Vesper.html`, and `node check-browser.mjs` passed on desktop and touch emulation with no errors.
- `check-browser.mjs` previously reported two "external request"s. Both were in-page `blob:null/…` URLs from the audio worker, so the filter now treats `file:`, `blob:` and `data:` as local. Real network requests still fail the check.
- Renders: `after/wick1-*.jpg` include yard, yardUp, bridge, bridgeBack, tallow, loggia, loggiaBack, belvedere, above, altitude (camera at y 720), skyline and terrace, plus an 8-frame rise `wick1-climb0…7`. Route frames `after/5…74.jpg` and Auto fly frames `after/auto-motion-*.jpg` are from the same run. The Hollow set reruns with `HOLLOW=1`, but the shell allowlist did not permit that this session.

Known problems and work not done
- The Wick Yard close view (`wick1-yard`) is dark and the stall awnings crowd the camera. The floor is the weakest of the five places.
- The market-bridge planks, lift rails and fins are too slight to count as collision (by design), so a flyer passes through them. The pier posts, slabs and cores do collide.
- No audio pass. The Wick has no sound of its own, and the score's altitude response in `src/score.js` still tops out at y 150. Above that the mix is the "vista" mix all the way to 800 m.
- Auto fly keeps its own soft ceiling in `src/auto-fly.js` (not my file), so it never visits the Belvedere. Only manual lift or the stop does.
- Fog and sky at 700 m+ look coherent in the render (teal haze, the district readable below). The heavens dome follows the camera. There is no real-hardware frame-time measurement. The Wick adds 3 draw calls (boxes, quads, halos).

Independent art critique (TD)
- The best image is `wick1-bridgeBack`: the lantern bridge leading the eye north to the market's lit galleries is exactly the warm, close, lower life the brief asks for. From the guided route (`after/66.jpg`) the bridge now reads as a thread of lamps in the lower left, and that view is worth keeping.
- The tower reads as a dignified needle against the red sky (`wick1-skyline`), but it is too clean and too thin beside the massive neighbours. It risks reading as a modern pylon. One or two heavier Gothic setbacks, and a darker belvedere roof so the moon lamps lead, would anchor it.
- The chevrons work as wayfinding at human scale (`wick1-loggia`, `wick1-climb4`). At distance they vanish. The art director may want one large painted chevron per altitude zone, visible from the circuit.
- Ivory surfaces take the brush texture as marble swirl (`wick1-belvedere`). That may be too glossy for "ivory". A flatter warm grey would be calmer.

## Atlas team (2026-12-15)

## District atlas — Atlas team (Claude, 2026-12-15, ends 05:34 UTC)

Worked alone with no subagents because the time box was about 12 minutes. No network, git, deletion or Firecrawl was used. I did not touch `src/pilot.js` or `src/stops.js`.

Decisions
- New module `src/atlas.js` holds `CATALOG` (Terrace/home, Meridian Station, Hanging Gardens, The Lyric/cinema, The Oriole/club, The Crescent, The Hollow, The Belfry, Switchback Market, The Great Arch, Old Quarter/ground). `mergePlaces(stops)` validates each World stop, overrides a catalog entry when the id matches and otherwise appends it. It also exports `createAtlas()` and a pure `guidance(place,pose)`. The catalog points are approximate sights taken from `district.js`, the overlooks and `strata.js`. Only World stops are promised collision-clear, so stops get a 22 m arrival radius and landmarks 38 m.
- The atlas is drawn with Canvas 2D in a DOM overlay, never in the WebGL pass. It redraws only while open, at 400 ms intervals, on hover and on resize, so flight frames pay nothing extra apart from a text update for the course line every 120 ms.
- The plan view is fitted to every place plus the player, with north up. It has a 50 m grid, the Crescent ring, the viaduct as a brass double line, and the night-flight `circuit` as a dotted amber "lamp lane", which is the one known open-air route. The bearing to a chosen place is a faint dashed hairline, and the caption says bearings are not safe paths. Each place has a height stalk and a colour by altitude (ivory high, amber mid, brass low), and World stops are diamonds. Labels are placed by trying six positions and dropping any that would collide, while the list always keeps every name. When places are stacked in plan within 12 px, they share a label led by the highest, e.g. "+11 m ▾ The Hollow −46".
- Height rail: a vertical section running from −340 to max(420, highest place + 120, player + 60), so it automatically covers the new tall range. Labels are pushed apart and joined to their ticks by leader lines. It shows a ground hatch at −325, a terrace datum at 0 and the player's marker.
- Controls: there is a Map button in the bar, and L opens or closes the atlas. Tab opens it unless focus is in the bar, so Tab still walks the bar. Inside the atlas, ↑/↓ choose, Enter or a click sets the course, and X clears it. Tab, L, Esc, Close or a click on the backdrop closes it. Opening pauses a live glide and clears held keys and touch, and closing resumes only if the atlas did the pausing. Choosing a place never launches, teleports or steers. On the terrace it only says "Course set … Space to glide".
- The course line (`#course`, top centre, hidden when there is no course) shows a rotating arrow for relative bearing, the name, the distance, "ahead / bear left / bear right / behind you / overhead", "N m above/below", and "climb · hold E" or "sink · hold Q". The place's note appears within 160 m. On arrival it shows "Arrived · name · note" and clears itself after 6 s. × or X cancels.
- Vertical input: `fly()` now passes `input.vertical` to `pilot.update`, signed in [−1, 1] (E is +1, Q is −1, and the touch ▲/▼ pad in `#lift` adds the same). The pad shows only on coarse pointers while flying and unpaused, at 50 % opacity on the right edge. Any vertical input cancels Night flight and Auto fly, the same as steering. **The World team's pilot must read `input.vertical`.** This copy's pilot ignores it, so E/Q have no effect on flight here yet.
- Help text in all three states mentions E/Q, L and the map. `check-browser.mjs` now treats local `blob:` URLs (the existing music worker) as offline. It had been failing on that worker before any atlas change.

Evidence (local)
- `node test/map.mjs` (new) passed. It bundles main.js with a probe into `map-inspect.html` and runs the following on desktop at 1280×760 and on a phone at 390×760 with touch. The bar fits and Map is visible. Launching, then opening the atlas, pauses flight. All 14 places are listed, including the three sample stops. Selecting by keyboard (desktop) or tap (phone) closes the atlas, resumes flight with no stuck keys and shows the course. On desktop, E and Q give vertical ±1 and releasing gives 0. On the phone, touch ▲/▼ do the same. A key held while opening with Tab is released after closing with Esc. X clears the course. There were no page errors and no external requests.
- Rendered frames: `after/atlas-desktop.jpg`, `after/atlas-phone.jpg`, and the motion after a selection in `after/course-desktop-1…4.jpg` and `after/course-phone-1…4.jpg`. Distance and height update frame to frame, for example Crown Observatory going from 425 to 400 m and 311 to 323 m above.
- `node check-browser.mjs` passed on desktop and touch emulation. `node test/flight.mjs` and `node test/auto.mjs` passed. `Vesper.html` has been rebuilt by `node build.mjs`.

Known problems and work not done
- E/Q do nothing visible until World's pilot consumes `input.vertical`. The integrated build has not been tested.
- Catalog coordinates are estimated, especially Meridian Station (−10, −36, −34), the Belfry height (40) and the Gardens (17, 140, −26). World should confirm them or supply stops with matching ids, which then override the catalog.
- Arrival was not exercised in motion, because the 2.6 s test flight stays on the launch approach. Only the logic was written, not observed. The motion clips also do not show a bearing change from steering.
- On a 390 px phone, some plan labels (Switchback Market, the Crescent) drop to dots, and the height rail truncates names with an ellipsis. The full names stay in the list. The atlas was not tested with screen readers or on real phone hardware, and `motion.mjs` was not re-run.

Creative critique (independent)
- The ink, brass and ivory card is the strongest new image. It looks like a printed transit card, not a game HUD. The plan still reads as data, though. A hand-inked district silhouette (block outlines and the chasm edges) would make it a place rather than a scatter of dots. That needs a geometry export from World, which I would propose as the next step.
- In flight, the course line is legible but long. It sits in the same top-centre spot as a toast, and on a phone it wraps to two lines over the sky. The art director may want only the arrow, the name and the distance at rest, with the words appearing on change.
- The bar is now eight items and nearly full at 390 px. The Places dropdown and the atlas overlap in purpose, so retiring Places in favour of Map would give the bar back its calm.

## Round-3 visiting critic (Claude, 2026-12-15)

Render and write only; nothing under `src/` changed, so build and tests were not re-run. `inspect-views.mjs` gained `critViews`/`inspectCrit`/`showSouth`; `motion.mjs` gained a no-input launch (`solo`), a start-screen shot and `ONLY=<prefix>` for the critic set. Output in `crit/`, findings in `CRITIQUE.md`. Note for anyone using `look()`: it renders with the south skyline hidden (terrace state), so views looking south from the air need `showSouth(true)`.

## Street life — figures, cabs and the Garnet's crowd (Folk, round 3, 2026-12-15)

**Files:** `src/life.js` (only source file changed). Tooling: `inspect-views.mjs` (`folkViews`, `inspectFolk`), `motion.mjs` (calls `inspectFolk`; `FOLK_ONLY=1` renders only those views). `paint.js`, `architecture.js`, `depths.js` untouched.

**What was wrong close up.** Figures held as dark shapes, but cabs did not: life meshes use the BUILDING paint, so `material()` drew ashlar joints, pilaster flutes and verdigris on cab bodies (ochre and garnet count as "bronze"), and the round-2 close brush octave in `layPigment` then marbled them inside ~8 m. Cabs read as carved gold stone. Separately, the rondel's three circling cars ran at r 11.45 straight through the Garnet's steps and ticket booth.

**Changes.**
- `ink()` now also patches life materials only: the stone pass is skipped (`c=mix(tone,baseColor,.6)`), the pigment sheet is held to 24 % weight, and kept mid-tones take the light's value but keep their own hue (lacquer stays garnet/ochre/bottle instead of greying). All three are string patches guarded by `includes`; if paint.js changes they fall back to the old look.
- `car()`: per-facet baked sheen (sky-facing planes slightly cool, undersides to ink); deeper body and cabin-glass colours.
- Rim light: the hard lit plane keeps a thin 24 % kicker on the next facets round. Fare walkers got a door-light rim. The hailing man on the Garnet's steps stood 0.25 m inside the step; raised.
- Rondel traffic: the ring is replaced by one lane — in from the north-east avenue (S3), round the north side of the rondel, out by the west avenue (S2b). Four through cars, locked to the show clock.
- Cinema crowd: every 170 s (first at clock 20) 17 people come out of the Garnet's two outer doors, cross the steps and leave down the three avenues; two parties wait at the north-east kerb with an arm up, a cab comes for each (clock 67 and 94), and by ~clock 130 the square is quiet. Instanced: 10 small `InstancedMesh`es (4 walkers × 2 footfalls, hail, wait), cap 16 each, drawn only while in use.

**Draw calls.** Moving cars 1 → 6 (+5: four through cars, two fare cabs; cars parked out of sight sit at y −4000). Crowd: 0 when quiet, up to 10 during the ~110 s of a show.

**Tests.** build ok; flight, district, route (60 routes, same two `stop-deep` misses the test tolerates), auto, courses (54, none failed), map — all pass; `check-browser` desktop and touch: no errors. Route and auto-fly frames unchanged in framing.

**Renders.** `after/folk-*.jpg` (final). `folk0-*` is the untouched baseline; `folk1`–`folk4` are intermediate passes.

**Known problems.**
- Crowd figures appear at the door plane and vanish at the tower portals with no fade; the lit glass hides most of it.
- Seen from the lit side, a crowd coat's warm plane is wide on a dress hem (8-sided lathe) — it reads as a lit flank, not a thin rim.
- Rondel traffic is one-way (in by S3, out by S2b); nothing drives the S2a approach to the porte-cochère.
- Moving figures and cars cast no shadow (static shadow map).
- Crowd people do not avoid each other or passing cars; paths were laid to miss the static figures and parked cabs.

**Art critique.** Cabs are now the right kind of object — dark lacquer with a chequer band and warm lamps — but still faceted up close. The best moment is the doors view: black hats against the lit glass. The rim light is honest but blunt; a true view-dependent rim would be finer. The crowd is small enough to feel like a last house, and the quiet after it is the point.

## Cloud sea — sculpted deck, inside walk, warm ceiling (r3-clouds, Claude, 2026-12-15)
- Files: `src/clouds.js` (`seaGLSL` rewritten; `cloudStudy` untouched). `src/paint.js`: two marked one-line threshold changes (`r3-clouds`): the true deck takes over from the painted ceiling at camera y 290–390 (was 330–430), in the sky dome and in surface paint alike. `inspect-views.mjs`: `cloudViews` + `inspectClouds` (9 views). `motion.mjs`: renders them at the end; `CLOUDS_ONLY=1` renders only them (35 s). `src/weather.js` unchanged.
- `cloudSea(ro,rd,tEnd)` keeps its signature and three readings chosen by eye height:
  - Above: billows from `1-(2n-1)^2` domes at three sizes, normals with a footprint that widens with distance (no shimmer). Moonlit crowns (ivory-rose), mauve body, cool plum creases, ember rim on edges turning away from the eye, warm city glow inside thin cloud, patchy amber haze and hot lips in rifts. Soft collar: anything standing inside the deck takes the cover of a full ray over ~30 m, so roofs never show a cut edge.
  - Inside (any eye between 430 and 484): 10 geometric march steps (3 m → ~170 m) through a world-fixed, drifting wisp field. Wisp edges glow, cores shade, and far banks sink into warm murk. Then a uniform bank for the rest of the ray.
  - Below: a lumpy underside lit from the streets (pooled amber, `seaPool`), dark maroon between. It dissolves into the painted horizon at grazing angles (no seam).
- Cost: no meshes, no draw calls added. Above/below path ≈ 37 texture fetches per fragment that crosses the deck (was ≈ 35). Inside ≈ 33 fetches plus a 10-step loop, only while the eye is in the slab. Rays that don't cross the deck exit after the first slab test, as before. There is no real-GPU frame timing; SwiftShader renders were fine.
- Evidence: `after/clouds-*.jpg` (down750, down750b, mast600, mastLow, inside455, inside470, rise, up380, up380b). All 6 tests and check-browser pass. Guided and auto frames are unchanged (all below 90 m).
- Known: small heaps read as faint dimples from straight overhead (wick1-altitude). The deck horizon from above is a firm line against the ember sky. The underside is still flatter than the top. Inside, rain keeps falling at full strength until 475.
- Critique: the Mast view at 505–600 m is now the postcard: crowns and the liner rise clean out of a lit rose sea. Looking straight down is good but a bit milky. The underside reads as a warm low ceiling but lacks the strong mammatus forms it deserves.

## Wayfinding — r3-reach (Claude, 2026-12-15)
**Diagnosis.** `reach-pairs.mjs` runs planRoute over every named place × place (33 places, 1056 pairs); a 10 m swept flood fill (2.5 m sphere) shows every stop and sample is in ONE connected air volume with the terrace. So nothing is sealed. All 148 planner failures are budget failures (MAX_EXPAND 3000) on long winding ways, classified with `trap.mjs` (logs where the search spends its budget):
- *→ stop-deep* (terrace, arrival, market, all depths stops): the deep north floor is behind a 75 m deep, 150–240 m high band of low exchange blocks (city.js skyline + heights.js needles, z −449..−524). The search dives at the wall face (closest 149 m) and never climbs over. stop-deep itself sits 2.7 m off the Exchange's north pilasters (inside the 3 m clearance).
- *East high (Solace, Ivory Loggia, Mooring Mast, Orangery, stop-edge) → Wick Yard / Pump Court / Washing Lane / ground*: the search arrives east of the Old Quarter (within 13–27 m) but the quarter opens only from above or through 3–6 m lanes.
- *stop-west → Buttress Yard*: stalls at a wall at z −325.
- Origins club / hollow / cinema / market / ground / stop-deep are anchor coordinates inside or against masonry; they are never player positions.
Every failing pair succeeds when chained through one landing (`via.mjs`).

**Changes.** `src/links.js` (new): the Exchange Descent — a 73 m lamplit footbridge from the north concourse (ways.js, y −12) over the block roofs on a stepped midspan pier, a cantilevered head landing with a lift gate and winding house on the Exchange's south face, the Exchange Lift (open four-rail cage, girth rings, tower braces, lit cage parked at the foot, 313 m), and a railed lamplit floor walk round the tower's west end to a lit night door up five Deco steps. Also `landings` (open-air connector landings) and `thread(plan,s,g,cost)`: one landing, then two, each leg a full budgeted planRoute. Hooked by two marked lines in architecture.js. One batch: at most 3 draw calls. `test/route.mjs`: zero tolerated failures; landings must be open; all 16 stops from 7 origins (terrace, Crescent air, Orangery, Solace, Belfry Loop, Pump Court, Glasshouse Row). `inspect-views.mjs` `linkViews` + `motion.mjs` (marked lines; `LINKS_ONLY=1` renders only those).

**Blocked.** The planner fallback needs a 7-line hook in `src/route.js` (rename planRoute→planDirect, new planRoute = direct, then `thread` if start is open). Editing route.js was refused (not in my file list). `probe-thread.mjs` applies the hook in memory: 1056 pairs, every failure left starts from a buried anchor; median 4.9 ms, p90 29 ms, worst 313 ms. Without the hook test/route.mjs fails: 2 routes (→stop-deep) + 2 reach (Solace→Wick Yard, Washing Lane).

**Critique.** The footbridge reads well from the west (links3-farWest) and the shaft reads as a rail tower from below; the head landing is dark and its lift gate is blunt; the floor walk is lonely, which suits the deep north but needs one more incident (a kiosk, a porter). The cage is static.

## Blimp, round 3 — readable from the Terrace, Deco detail, daily opener (blimp agent, 2026-12-15)
**Files:** `src/blimp.js` (rewritten path, sign, geometry, shaders), `test/blimp.mjs` (new hull size, car/nacelle/mooring clearance spheres, daily-opener and schedule checks), `inspect-views.mjs` (+`blimpViews`/`inspectBlimp`), `motion.mjs` (one marked line: renders `after/blimp3-*.jpg`), new `tools/blimp-survey.mjs` (sightline statistics), `tools/blimp-clearmap.mjs`, `tools/blimp-horizon.mjs`, `tools/blimp-probe.mjs`. `tools/blimp-v9.js.txt` is the v9 module for reference.
- **Why it was unreadable:** measured, not guessed. From the Terrace camera the northern skyline is 10–23° high with a spire to 35° at bearing −10°; the default view tops out near 29°. The v9 north run passed at ~27° behind that spire, 730 m away, with 5.2 m letters (~6 px at 1080p): readable 0% of the lap (`tools/blimp-survey.mjs`).
- **Path:** the loop now opens with a straight westward run 650 m north at ~310 m, bearing +10° to −3°: sign 25–26° up, flank-on, clear of the spire. A time warp (`arcAt`, integrated speed table) slows the airship to 25% over that stretch (`showcase()`), so it lingers ~85 s (3–4 messages) and t=0 (page load) starts there. Pitch/roll come from the path only (the bob no longer tips the sign), clamped to ±3°. LAP 320 s, altitude 271–328 m, max yaw rate 7°/s.
- **Sign:** lines capped at 12 characters (16 original messages, some rewritten), 1.15 m bulb pitch → 8 m letters (~9.5 px at 1080p from the Terrace); hull radius 14 → 16. Distant bulbs keep a 1.8 px minimum and more of their energy (`pow(1/k,.6)`); no post-process.
- **Daily opener:** `dailyIndex(date)` = (local day × 7) mod 16 — same all day, never the same two days running, all 16 in 16 days. Applied as a whole-beat lead on the sign's beat (message starts are now whole beats).
- **Detail (all in the one hull draw):** ribbed car (11 brass hoops), lit windows warmer toward the sill, three brass speed lines and rivet rows bound to the car's surface, stepped keel fin, suspension cables; two nacelles with cowl rings, brass spinners, finlets, exhaust stubs, outriggers and three-bladed props spun in the vertex shader (counter-rotating); brass nose mooring cap, a nose line and two handling lines; a faint warm lamp on the envelope belly. Draw calls unchanged (5); hull 16.4k triangles (was 10.1k), bulbs 2,628 instances (was ~3,200).
- **Evidence:** survey — Terrace readable 26% of the lap, all of it in the default frame (was 0%); guided circuit mean 10% (was 3%), up to 46% at its open eastern stretch. `test/blimp.mjs` clear by >30 m including car, nacelles and nose line. flight/district/route/auto/courses/map pass (route's two `stop-deep` failures are identical in v9); check-browser desktop+touch no errors.
- **Known problems:** from the Terrace the airship sits in the top ~8% of the frame — readable but tight; a little lower would sink the car behind roofs. Letters are ~5 px in the 880×550 inspection renders; legible at real window sizes. With reduced motion the clock is frozen, so the sign stays on its first letter (as in v9). Portrait framing (yaw offset) not checked in renders.
- **Critique:** up close it now reads as a machine — the car and the lamp-lit belly are the best part. From the Terrace it is a small, honest marquee over the roofs rather than a hero shot; the ominous quality comes from its patience (it slows down to make sure you read it). The props are hard to see at flight distance; a faint blur disc would sell the spin.

## Platform QA — phones and Safari (Claude, 2026-12-15, round 3)

**Files.** `src/quality.js` (ladder rework), `src/house.css` (phone/Safari CSS, appended), `test/phone.mjs` (new), five marked compatibility edits in `src/main.js` (`// QA r3 (compat n/5)`). `page.html` unchanged. `test/_gpu-probe.mjs` is an inert leftover (files are never deleted).

**Quality ladder.** A model in `test/phone.mjs` (part A) feeds `quality.js` synthetic phones with vsync. The v9 ladder failed 8 checks. It re-probed a level it could not hold every ~14 s forever (7–8 up/down flips a minute on 38 ms or 60/30 borderline phones). One step down cannot cross a vsync boundary (33.3 ms stays 33.3 ms), so a GPU-bound phone that got hot or a 24 ms laptop was judged "not GPU-bound" and stayed at 30 fps for good. Windows of 36 frames took 2.5 s at 14 fps. New behaviour:
- A window closes after 36 frames or after 0.9 s with at least 12 frames. The first drop now comes at about 1.9 s.
- If a step down brings no 15% gain, the ladder tries the bottom level once before it gives up.
- A slide that ends at the bottom and is still slow gets one A/B look back at the starting level.
- A failed recovery blocks the next attempt for 8, 16, 32, 64, then 120 s.
- Gains are judged against the best recent slow window, so CPU noise does not count as a win.
All 10 model devices pass: at most one probe per minute after settling. iPhone Low Power Mode (30 Hz) and CPU-bound devices end at L0.

**Emulation (Chrome, Mac GPU, CDP CPU throttle, 60 s Auto fly).** iPhone 390×844@3 and Pixel 412×915@2.6 at 1×, 4× and 6× all held 60 fps (p95 16.8 ms). No long tasks in flight. 84–93 draw calls on average, 122 at most. JS heap 175–190 MB settled, with peaks of ~350 MB of uncollected boot garbage. Estimated GPU allocation 238 MB: buffers 111, textures 118 (the 3072² shadow color+depth is ~75 MB), renderbuffers 8. The ladder stayed at L0, which is correct for CPU-bound frames. **Boot is one synchronous task: 1.0 s on the Mac, 4.2 s at 4×, 6.0–6.3 s at 6×.** SwiftShader as a stand-in for fill rate runs at 0.2 fps, so it is opt-in only (`ONLY=fill`).

**Touch and audio (part C).** These pass:
- No AudioContext exists before the first tap. Music runs after a tap.
- Hiding the page suspends the music and showing it resumes.
- After a simulated interruption, the next tap resumes the music. v9 fails this check.
- Auto fly works on and off and mid-glide. A drag takes over.
- The atlas opens and pauses the glide. Close resumes it. Choosing a place sets a course and closes the atlas.
- ▼ and ▲ move the course's vertical cue the right way. Lift buttons are 44 px.
- After rotating to landscape, the buffer aspect follows and the bar fits.

**Open (not my files):**
- Boot blank screen of 4–6 s on mid phones. Suggestion: paint a title before building the city.
- On touch devices, the shadow bake could use 2048 (lighting.js) to save ~40 MB.
- `pigment.js` should check that `OffscreenCanvas.getContext('2d')` is not null.
- Main-thread synthesis fallback if the blob worker fails.
- The ladder ignores frames over 250 ms (main.js), so a device under 4 fps never reaches the bottom level.
- Real WebKit, iOS memory kills and mediump behaviour are not verified here.

Checks: build, flight, district, route, auto, courses, map, check-browser, phone (all parts) and motion all pass.

## Sound — round 3: measured mix, distant siren, felt blimp, the Loggia clock (Claude, sound designer-engineer, 2026-12-15)

Nobody had listened to round 2's sound, so this pass judged it by offline analysis and fixed what the numbers showed. Nobody has listened to this pass either: every claim below is a measurement, not an ear.

**Files changed:** `src/score.js`, `src/samples.js`, `audio.mjs`. Nothing else. `main.js` untouched and no hook needed (the clock reads `new Date()` inside the score).

**How to measure:** `node audio.mjs --r3 --wav --tag r3` renders the listening set to `after/audio-r3-*.wav` and prints the table (about 6 minutes). `node audio.mjs ../v9/src --r3 --tag before` gives the round-2 numbers with the same seed. `--only climb,terrace,blimp,siren,clock` picks scenarios. The old `node audio.mjs [--quick]` report still runs.
- Loudness is a simple K-weighted estimate after BS.1770: the two K filters recomputed for 44.1 kHz, 400 ms blocks at 100 ms hop, −70 LUFS absolute and −10 LU relative gates, stereo sum. Not a certified meter; good for comparing bands.
- Spectrum: Welch (8192-point Hann) on the mid signal; shares of total energy below 250 Hz, 250–2000, 2–4 kHz, above 4 kHz; "peaks" are sixth-octave bands against their neighbours an octave away.
- Steps: sample-to-sample jumps above 0.06 that are also 8× the local slew. DC: channel mean. Loop audit: wrap step against the bed's own largest step, DC/RMS, and level through the crossfade.
- "Solo" renders silence every other layer; a residue of about −47 LUFS remains (gain LFOs), so solo readings below about −44 are "not there".

**Before → after (same seed, climb at 6 m/s from −318 to 800 m, 210 s)**

| Band | Before LUFS | After LUFS |
|---|---|---|
| Depths (below −200) | −21.6 | −19.9 |
| Market (−200…−60) | −19.6 | −18.8 |
| City (−60…150) | −17.7 | −17.7 |
| Upper Reach (150…400) | −18.0 | −17.8 |
| Clouds (400…600) | −23.5 | −21.0 |
| Ceiling (600…800) | −22.9 | −19.9 |
| Spread, all bands | 5.8 LU | 3.3 LU |
| Spread, floor to Upper Reach | 3.9 LU | 2.2 LU |

The sky stays about 3 LU under the city on purpose: the arrangement still thins to the tune alone, it just no longer drops away in level. Spectral balance per band is unchanged (the fix is a make-up gain, `trim`, steered by the same floor/under/sky curves).

| Measure | Before | After |
|---|---|---|
| Terrace, 3 min: integrated / max short-term | −18.2 / −16.0 LUFS | −18.1 / −16.0 |
| Terrace peak; samples over the 0.75 shoulder | 0.816; 1 | 0.710; 0 |
| Largest sample-to-sample jump (a rain drop) | 0.33 | 0.26 |
| Steps with rain and record crackle silenced (climb) | 0 | 0 |
| Mix DC offset (worst channel) | 1.3e-4 | 1e-5 |
| Level dip at loop points: rain / wind / chasm / air | −3.2 / −2.9 / −2.7 / −3.2 dB | −0.6 / −0.1 / −0.2 / −0.2 dB |
| Siren alone at the Terrace | −42.4 LUFS (24 under the mix: not heard) | −30.2 (12 under) |
| Siren alone at the ceiling | −38.2 LUFS | −30.1 |
| Siren's own energy in 2–4 kHz, Terrace / ceiling | −25.6 / −13.9 dB | −51 / −49 dB |
| Blimp alone at closest pass (46 m): level / share above 250 Hz | −43.5 dBFS / −16 dB | −26.1 dBFS / −37 dB |
| Blimp in the mix at closest pass: under-120 Hz energy | −21.3 dBFS | −20.2 dBFS (+1.1 dB), +0.6 LU overall |

**What was wrong, and the fix**
- *Band loudness* ran 5.8 LU from the city to the clouds and 3.9 LU down to the floor. Added `trim` (a gain before the safety stage): +2.3 dB on the floor, +0.8 dB in the under-city, +3 dB in the sky. Constants `TRIM_*` at the top of the listen section.
- *Siren.* The round-2 siren was not piercing in the mid city because it was effectively inaudible there (24 LU under the mix), but up high its filter opened to 2.85 kHz and a quarter of its energy sat in 2–4 kHz. New voice: softer wave (4 harmonics), pitch down about a fourth (370–430 Hz, rising roughly a fourth, 5–7 s per wail), two low-pass stages (520–1140 Hz by altitude, then 1.5 kHz) plus a −14 dB dip at 2.8 kHz, 22% dry to 100% canyon reverb, a per-siren air filter that opens as it nears and closes as it leaves, and a slow tanh-shaped Doppler fall of 38–60 cents over the whole pass. Level is now flat with altitude at about −30 LUFS. The blimp's own siren uses the same voice through a 1.5 kHz ceiling.
- *Blimp drone* was both too quiet to feel and too rich to be "felt only" (8 harmonics, 340 Hz filter, 5.6 Hz flutter). Now two near-sine engines a slow beat apart on a low G (49 Hz) with a breath of the fifth, low-passed at 105 and 170 Hz, a 2.3 Hz pressure pulse, 17 dB more level. Everything above 250 Hz is 37 dB down.
- *Clicks.* No discontinuities were found at loop points or altitude crossfades in round 2 (0 steps once rain and crackle are silenced; every wrap step is smaller than the bed's ordinary steps). What the audit did find: the linear loop crossfade dipped every noise bed 3 dB at each loop point (now equal-power), the loudest rain drops were single-sample ticks near full scale (now capped: 5% of drops affected, peak back under the shoulder), and a little DC in five beds (removed in `normalize`).
- *Resonances.* Nothing harsh: the largest sixth-octave peak in any full mix is +5.4 dB at 600 Hz, which is the melody's register (D5), not a ringing filter.

**New: the Ivory Loggia clock strikes the player's real local time.** Placed at the salon wall behind the colonnade, `[222, 320, −110]` (Halcyon's upper setback, Upper Reach). Four soft bells on the tune's opening rise (G, B♭, D) and the tonic C, in five orders of our own (not the Westminster orders): one phrase at quarter past, two at the half, three at quarter to, four before the hour. The hour's four phrases start 26 s early so the first stroke of the count (a low C, twelve-hour count, 3.3 s apart) lands on the hour. Read with `new Date()` in local time, checked twice a second from `listen()`; nothing is rung if the music is off or the player arrives mid-phrase.
- Heard: at the Loggia 8 LU under the music (−25 LUFS quarters, −24 the hour); 170 m away in the Upper Reach, faint and dark through the canyon reverb (−37 / −34 LUFS, about 18–20 under the mix); silent at the Terrace and everywhere below 120 m (reads at the solo residue). It fades above the clouds.
- The Loggia of Hours on the Wick keeps its three-note chime with the tune, unchanged. The brief named the Ivory Loggia; if the lead meant the Wick's clock face instead, move `LOGGIA_CLOCK` and the `reach` gate (two lines).
- Cost: no new always-on oscillators; a full twelve o'clock schedules 28 short bell notes (7 partials each, at most about 35 sounding at once).

**Test evidence (2026-12-15):** `node build.mjs` ok; `test/flight`, `district`, `route`, `auto`, `courses` (54 tests, 0 failed), `map` all pass; `check-browser.mjs` desktop + touch, no console errors; `node audio.mjs --quick` worst peak 0.721, beat clock 0 backwards steps. Logs in `after/r3-sound-*.log`. No geometry, no draw calls, no new views (nothing visual changed, so `motion.mjs` was not re-rendered).

**Listen to these** (all in `after/`): `audio-r3-climb.wav` (3.5 min, floor to ceiling), `audio-r3-terrace.wav` (3 min), `audio-r3-blimp-pass.wav` (closest at 0:40; use headphones or real speakers, a laptop will not reproduce 49 Hz), `audio-r3-siren-terrace.wav` (siren from about 0:13), `audio-r3-clock-at-loggia.wav` (quarters from 0:14, three o'clock struck at 0:40), `audio-r3-clock-upper-reach.wav`, `audio-r3-clock-terrace.wav` (should be clock-free). Round-2 versions for A/B: `audio-before-*.wav`.

**Known problems**
- Unheard by a person. LUFS says balanced, not beautiful; the siren and bell voices in particular need ears.
- The blimp drone lives at 49–73 Hz. Laptop and phone speakers will give almost nothing, which satisfies "not heard" but not "felt". A faint second harmonic (98 Hz, −13 dB) is all that reaches small speakers.
- The clock bell has no visible clock at the Ivory Loggia; the sound comes from the salon.
- The blimp pass and clock at the Loggia touch the safety shoulder for a handful of samples (peak 0.74–0.77); never past full scale.
- The clock check runs in `listen()`, so a chime is skipped if the tab was hidden at the moment it would have started.
- Solo measurements carry a −47 LUFS residue; faint layers are estimates.

**Art critique.** The mix was already disciplined; the real flaws were of level, not taste, and two layers (siren, blimp) were so shy they did not exist for the player. I have made them exist, cautiously. The risk now is the opposite one: a siren every minute or two at −30 LUFS may be one mournful thing too many under a ballad that is already sad, and the hour bells could turn a wandering flight into clock-watching. If it feels crowded, halve the siren rate before touching its level.

### Sound round 3 addendum — the clock moved to the Loggia of Hours (same day, on the lead's instruction)

This supersedes the "Ivory Loggia" clock paragraph above. The real-hour clock now sounds from the visible ivory face on the Wick's first setback, `LOGGIA_CLOCK = [WICK.x + 4.05, WICK.loggia + 12, WICK.z + 3]` (the face built in `spine.js`), and replaces the old three-note chime there (its `clockIn`/`chimeS` nodes and the bar 0/8/24 scheduling are removed; the tick stays). Phrases, timing and bell voices are unchanged. Nothing sounds at the Ivory Loggia now.
- Height gates: the close voice is full from −60 to 220 m and fades out by −170 m and 360 m; the faint far voice covers −20 to 170 m and is gone by −100 m and 300 m.
- Measured (three o'clock, same seed; quarters / hour): at the Loggia stop `[-55,43,-113]` −25.9 / −24.1 LUFS, about 8 LU under the music; mid city 175 m away `[80,60,-200]` −37.6 / −34.0; the Terrace −37.3 / −33.8 (about 17–19 LU under the mix: faint); Upper Reach `[60,300,-160]` and the Wick yard read at the solo residue (not there). Peak at the Loggia 0.661, no samples over the shoulder.
- `audio.mjs`: clock scenarios are now `clock-at-loggia`, `clock-mid-city`, `clock-terrace`, `clock-upper-reach` (should be clock-free); the legacy layer probes use `strikeS` in place of `chimeS`. All four `after/audio-r3-clock-*.wav` files were re-rendered.
- Re-run after the move: build ok; flight, district, route, auto, courses, map pass; `check-browser.mjs` clean on desktop and touch; `audio.mjs --quick` passes.

## Auto fly integration fix — banking rate, seed 7 (r3-auto2, Claude, 2026-12-15)

Failure in int3: `Banking too brisk (p99 2.16 rad/s) seed 7`. Cause, found with `AUTO_DIAG=1`: one 30-second stretch (318–351 s) on an abyss errand. The glider sank on a graph lift leg that starts at a tight viewpoint beside the Wick, brushed the tower, and the pilot's own wall avoidance jinked it; it then slid into the pocket under the terrace wall just past the soft fence. Neither the new blimp path nor the new connector was involved; the merged geometry only reshuffled the flight onto that leg.

Fix, `src/auto-fly.js` only (no re-bake):
- The 1200 cost on a lift leg that ends at a tight viewpoint (clearance under 16 m) now also applies when it starts at one.
- The soft fence turns the glider back over 14 m, not 35 m, on the terrace side (z max).

Thresholds unchanged. Evidence in the integrated build: `node test/auto.mjs` passes; four long flights mean contact 0.05 → 0.00, blank 0.82 → 0.91, skim 1.63 → 0.96, bank-rate p99 per flight 0.84–1.56 (limit 2), escapes over 12 flights 19 → 3. Sixteen extra flights (`AUTO_EXTRA=16`): sharp turns 0.30 → 0.15 %, skims 0.75 → 0.42 %, contact 0.06 → 0.07 %, worst quarter share 1.6 → 9.9 %; flights that never reach the depths 1 → 4 and never above the clouds 1 → 3 (fewer lift legs means less vertical reach on 5-minute flights).

Tried and rejected on the same 20 flights: re-aiming a lift leg sooner when it drifts off its line (contact 0.06 → 0.14–0.24 %), dearer lift legs in sky/abyss errands (blank view up), spirals from 80 m instead of 110 m (west-far quarter fell under its floor on one flight).

Standing caveat: the per-flight asserts sit on four chaotic flights, so another geometry merge can trip one again. `AUTO_DIAG=1` names the leg; `AUTO_EXTRA=16` says whether a change helps on average.
