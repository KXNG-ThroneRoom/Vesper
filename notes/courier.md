# The courier: playable loop

The premise is in [vision.md](vision.md). This page covers how the loop is built.

## Controls
- **In the air:**
  - **F** lands on flat ground within 30 m below you.
  - Skimming slowly over a roof or street (braking with C, sinking with Q, or below 12 m/s) also sets you down.
- **On foot (third person):**
  - **WASD** walks relative to the camera. **Shift** runs.
  - **Drag or the arrow keys** turn the camera.
  - **Space** leaps and opens the cape where there is room. Stepping off a drop of more than 3 m opens it too.
  - **E** talks to whoever is in reach.
- **Anywhere:** **J** (or a click on the job panel at the top left) opens the dispatch slips: take a job wherever you are, in the air or on foot. With a job in hand it shows the job and **Cancel job**, which asks first. Cancelling before pickup costs nothing; after pickup the parcel goes back and standing with that band drops by 1. The job goes back on the list. After a delivery, **Next slip** opens the list.
- **Take-off and landing** keep the camera continuous: it eases from the on-foot view to the flight view (and back) over 0.9 s, following the courier, lens included.
- **The reveal:** taking a job, or collecting its parcel, shoots the target's pillar into the sky and the camera rises, turns to it and leans in, then hands back (about 4 s). Any key or click skips it. The glide or walk is frozen while it plays and carries on exactly as it was.
- The old first-person walk is gone. The Places menu "Walk" entries now drop you on foot at those streets.

## One shift (src/courier.js)
Jobs come from the courier board on the Terrace or from the dispatch slips (J) anywhere. Each job is collected and handed over on foot. The panel at the top left shows the target's distance and height.

## Finding the way (src/wayfinding.js)
The city is big and stacked, so the target answers which way, how far and up or down at a glance:
- **Screen mark.** A small diamond over the target, or pinned to the screen edge with a chevron when it is out of view (to the side when it is behind you). It shows the distance and ▲/▼ metres when the climb or drop matters, bobbing when it is steep. Ivory hollow = collect, amber filled = deliver, small brass = the courier board when you have no job.
- **Pillar.** 1.4 km of light from the target, widened with distance so it stays visible across the city; it fades out within a few metres so it never floods the screen at the door.
- **Lantern trail.** Motes along a flight route from you to the target (the atlas planner, src/route.js), pulsing toward it. Replanned only if you stray more than 55 m off it (at most every 7 s); passed motes drop away; hidden within 30 m.
- **Hand-over ring.** A sunburst ring on the ground at the door, the size of the reach, brighter when you stand in it.
Cost: 3 draw calls, a projection and one style write per frame.
- **Where am I.** A quiet line at the top centre names the nearest place (atlas landmarks, stops, courier doors, within about 110 m across and 55 m up or down) and the band: the floor below −150 m, the civic band to 150 m, the towers above. Away from named places it shows the band alone. It cross-fades on change and drops below the atlas course banner when one is set. Every delivery pays crowns, changes your standing with one band, and leaves a piece of story. Progress is saved in `localStorage` under `vesper.courier`.

| Job | From → to | Pressure | Pay |
|---|---|---|---|
| The sealed letter | Washing Lane (floor) → the Orangery (towers) | Reading it shows you the story but costs the tip and the standing gain. | 40 + 20 tip |
| Hot supper | Lower market → Solace Ballroom, 475 m higher | 150 s clock. The tip shrinks with time; late means half the fee. | 30 + up to 30 |
| Strike bills | Pump Court → Belfry Loop, under the clock tower | The Eye hunts you. Its light raises heat, and shade (walls, roofs, smoke, the floor below it) cools it. Full heat loses the bills and 1 floor standing. | 90 |

The Eye's hunt is in src/eye.js (`eyeHunt`, `eyeBeam`, `eyeHuntState`). Without a hunt it patrols as before and keeps its beam off the player. With one it moves through readable stages:
- **Search:** it sweeps round where it last heard of him (a rumour that creeps toward him), lids narrowed. It can only notice him near its aim and with a clear line from the lens.
- **Spotted:** the lids snap wide, the red lamp burns steady, and the beam swings onto him. This stage always shows for about a second before it locks on.
- **Locked:** heat rises only while it holds him (about 3.4 s to full). Shade cools it (about 5 s). Past 55% the lamp flutters and the screen edges pulse cold. Out of sight for 1.6 s, it goes back to searching.
- **Caught:** no card and no pause. The beam holds the spot, the bills scatter from him, a caption comes up and the world drops to 0.3× speed until E, Enter, Esc or a click puts the caption away. It also closes itself after 20 s. Then time eases back to normal.

The feedback lives in src/eye-hunt.js: the eye glyph and line at the top of the screen, the cold screen edges, the scattered bills, the caption and the sounds (drone, clack, bell). Slow motion lives in src/slowmo.js, and main.js scales each frame's time by it. `node tools/eye-hunt-shot.mjs` frames every stage to after/hunt-*.jpg. `node tools/eye-hunt-probe.mjs` logs the beam's angle off the courier and the heat.

## The courier's body (src/courier-body.js)
One person on foot and in the air. The same skinned body walks the streets and lies prone under the wing (src/glider.js hangs it in the rig and poses it from the glider's arms, legs, spine and head; the old lofted pilot is still built but hidden).
- **Outfit:** belted olive work jacket, hip length, with an open skirt, a back vent, flapped patch pockets and horn buttons; oxblood neckerchief knotted to one side, its pointed ends down the chest; tweed flat cap with flying goggles resting on the front of the crown; leather gloves with fingers; work trousers bloused into mid-calf laced boots; a leather satchel on the left hip, its strap across the chest; the midnight cape rolled and strapped across the upper back (wine lining and a gold thread show at the roll's ends).
- **How it is made:** sculpted as signed distance fields in code (scripts/meshes/courier-sdf.mjs), one field per garment so layers keep their thickness. scripts/meshes/courier.mjs meshes each field (surface nets), simplifies it, takes normals from the field (folds and seams shade even where the mesh is coarse), bakes ambient occlusion, drops buried triangles, weights the vertices to 30 bones and writes src/courier-mesh.js (generated; about 73k triangles and 37k vertices, 600 KB meshopt-compressed inside the bundle, so it works from file://). The game decodes it at boot with three.js's MeshoptDecoder (`body.ready`).
- **Rebuild the mesh:** `node scripts/meshes/courier.mjs --meshopt <dir>`, where `<dir>/node_modules/meshoptimizer` is meshoptimizer 0.22 (MIT, Arseny Kapoulkine). It is a build-time tool only and is not in package.json. About 60 s.
- **Materials:** one draw call and one material. Each vertex carries a material id; an outfit is a palette (plus a fixed finish per id: roughness, specular, weave). `setOutfit(o)` swaps the palette with no rebuild. Shading is matte: diffuse from the glider's light probe (ambient cube and the four nearest lamps), a soft red-above, amber-below painted key, cloth sheen instead of lacquer, GGX specular only on leather, brass, glass and a little on skin, woven micro-relief (twill, knit, canvas, tweed, leather grain) faded out at a distance, plus a mid-scale crumple that still reads at the chase camera. The painted light has a soft key from the moon's side, the red night on top, street bounce below, a floor so he is never black, and a rim from whatever light is behind him. Hair, brows, stubble, skin warmth and the eyes (iris, pupil, a dim sclera) are drawn per pixel from the bind position, so their edges are smooth. The old body borrowed the glider's lacquer shading (a cold fresnel rim and a 240-shininess highlight), which is what made it glossy.
- **Animation (on the CPU):** walk and run blend on speed with heel strike, toe roll and a planted stance foot; the hips ride a spring; counter-twist, lean into a run, breathing, a slow look round when idle; forearms lag the swing. Springs move the cape roll, the scarf ends and the satchel. Leap, fall and landing poses; out of a glide the body starts open and gathers in. In flight the roll shrinks away as the cape unfurls from the shoulders (glider.js `uUnf`, 0.55 s).
- **Take-off:** a push-off, the arms swinging up then out to take the cape's edge, the torso pitching toward the prone line, the legs drawn together last; under the wing the body eases out of that pose (torso first, legs trailing) while the cape unrolls from the roll on his back.
- **Cape clearance:** glider.js lifts the cape surface over nine capsules of the body (torso, satchel, thigh, shin and boot per leg) that the body streams each frame, so no pose can push a leg, boot or the satchel through it. tools/courier-cape-check.html skins every body vertex on the CPU and checks it against a JS copy of the cape across 17 flight states (all clear by 8 mm or more).
- **Cost:** one skinned draw call on foot (and one more inside the glider), about 73k triangles each; 30 bone rotations a frame (about 0.006 ms of CPU); the decode takes a few milliseconds once. tools/courier-bench.html times him on the GPU: about 0.8 ms at the chase camera and 1.3 ms in a close-up on this Mac (headless Chrome, Metal).
- **Stills:** tools/courier-body-view.html (poses, views, `pal` to recolour) through tools/courier-body-shot.mjs; tools/courier-flight-view.html shows the body under the wing.

## Checks
- `node test/foot.mjs`: drops the courier over the whole city, checks walking, landing and leaping, then runs the loop in the browser.
- `node test/courier.mjs`: runs the board and all three jobs in the browser.
- `node test/sweep.mjs`: maps where what's drawn and what's solid disagree ([courier-sweep.md](courier-sweep.md)).

## Known gaps
- The face has no expressions, and its eyes do not move.
- The satchel can touch the left forearm at the back of a fast arm swing.
- Only one outfit (floor) so far.
- Indoor scenes are cards for now.
- Money buys nothing yet. Coats, lift passes and the roost come next.
- No touch control for E.
- The civic band has no job yet.
- The train runs over the viaduct deck, where you can land.
