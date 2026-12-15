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
