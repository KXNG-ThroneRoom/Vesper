# r5-flight — air brake, wall cling and push-off (Claude, 2026-12-17)

Base: `feat/phase2-combined` (5005eb3). The worktree started at cacdd87 and was fast-forwarded to that base before any work.

## Files touched
- `src/pilot.js` (owned): constants `BRAKE` and `CLING`; cling state; `flatFace`, `grab`, `pushOff`, `holdWall`, `unstick`; the brake in the manual energy model; a wall camera and a push-off camera in `chase()`; the wall pose in `pose()`. New read-only fields on `pilot`: `clinging`, `clings` (count), `pushed` ({kind, yaw, pitch, clear, axis, wall}), `airbrake` (0..1), `wall` (normal or null), `position` (physics centre).
- `src/glider.js` (owned): cape uniforms `uFlare`, `uWall`, `uSnap`. Brake, wall and push-off poses for arms, legs and head. Impact squash on `rig.scale`. Everything is read from `root.userData` (`brake`, `cling`, `clingT`, `impact`, `kick`, `side`), so the `animate(t, speed, bank, pitch)` call is unchanged.
- `src/main.js` (shared, every line marked `// r5-flight`): `CLING` import; `slow` touch flag in `clearInput`; desktop and touch help text; new `wallHelp` and `onWall`; `brake: b || c || slow`; idle grace `CLING.GRACE` (30 s) while clinging; help swap on cling transitions in `fly()`; `'c'` added to the flight key list; the `#slow` pointer handler. Nothing in `tick`.
- `src/page.html`: `<button id="slow">` added inside `#lift` (marked comment). `src/house.css`: one marked rule for `#slow`.
- `test/wall.mjs` (new). `test/dive.mjs` is unchanged and still passes.
- Not committed: `Vesper.html` / `index.html` build output, to avoid conflicts between lanes. Run `node build.mjs` after merging.

## What it does
**Air brake.** Keys are **C** (new) and **B** (kept); touch uses a **Slow** hold button under ▲ ▼. C sits under the left hand's WASD fingers, so it is one reach from D or S. Ctrl clashes with browser and OS shortcuts. X already clears the course. S is the dive. The brake opens over about 0.2 s (eased `airbrake`, rates 6 in and 2.2 out). Drag then pulls speed toward a 6 m/s hover-glide: 55 → about 7 m/s in 2.5 s. The path levels while the body pitches 0.34 rad nose-up (attitude only). Below 18 m/s the sink rises smoothly toward 2.6 m/s, like a wing near the stall, and never becomes a fall. W/S still nudge the path and A/D turn tighter at low speed. The camera arm draws in 20 %. On release, the trim pull eases back in with `airbrake`, so recovery to 24 m/s takes about 3.5 s with acceleration ≤ 8.8 m/s² and no jolt. Pose: the span opens 10 %, the canopy billows, the trailing half drops like a flap, flutter grows, the arms reach forward and the legs drop. Auto fly, Night flight and courses keep the old brake path exactly (non-manual input).

**Wall cling.** A strike clings when all of these hold:
- the input is manual (no `pace`, no `input.auto`);
- speed is at least 9 m/s;
- the surface is a wall (|n.y| < 0.5);
- the hit is head-on (−dir·n > 0.77, within about 40° of the normal);
- the face passes `flatFace`: four 0.5 m probes at ±1.4 m along the wall and ±1 m up and down all meet a face turned the same way. Deco piers and recesses pass; corners and edges do not.

On a cling he stops dead (speed 0). The body turns flat against the stone (belly to the wall, head up) and the visible body sits 0.55 m off the face, while the collision sphere stays outside. There is a short squash and rebound on impact. The cape spreads flat with its tips and hem wrapped to the wall, the arms go overhead, the legs spread and the head turns to look out. He slips 1.1 m/s easing to a 0.2 m/s grip, about 0.8 m in total. E/Q climb along the face at 3.2 m/s. The camera eases out and round to a three-quarter view about 9 m off, with him on the wall on one side of the frame and the open air on the other. It picks the side the camera already leaned toward.

Approach steering changed: the old look-ahead "lean away" is faded out for fast manual head-on approaches (−n·fwd from 0.55 to 0.75), so a player who aims at a wall reaches it. Oblique approaches and Auto fly keep it.

**Push-off.** Available after 0.3 s on the wall:
- **A** pushes off along the wall to the left (about 30° out from it);
- **D** pushes off to the right;
- **S** kicks straight back, 180° from the wall;
- **W** springs up and away (pitch 0.8).

The strongest axis wins, so diagonal touch drags work. Touch uses drag direction (left, right, down = back, up = up). The burst is 32 m/s, or 44 m/s with Shift held. The bank rolls into the push, the cape snaps open, and a re-cling is blocked for 0.8 s. A key held through the strike is latched: it fires only after a release and a new press, or once held for 0.8 s. Holding S after a back-kick doesn't dive for the first 0.35–0.7 s.

Clear air: a fan of 13 headings × 4 pitches is swept 24 m at body radius, each one required to leave the wall. The clear heading nearest the request wins; if none is clear, the longest-clear one does.

If the wall ends under or over him (slipping off a bottom edge, climbing past a roof), he kicks off automatically. If Auto fly takes over (only after 30 s idle on a wall) or any non-manual input arrives, he kicks back clear first. `launch`, `launchFrom` and `follow` all clear the cling state.

**Push-off camera.** At the push, the camera's actual offset is frozen and eased out over 1.1 s, so frame 0 is continuous. The chase yaw is reseeded on that ray and orbits behind him on a smootherstep timed ease (0.5 + 0.5·|angle| s). There is no whip and the camera never passes through him: the minimum camera distance after a push is > 8 m. Before this fix, a back-kick pulled the camera into the wall and through him.

## Draw calls
None added (uniforms on the existing cape material only). Per manual frame: one extra cast during cling (body gap), four on a strike (`flatFace`), and up to 52 on the single push-off frame.

## Evidence
- `node test/wall.mjs` passes at 10, 30 and 60 fps, on three walls found automatically (`after/wall-report.json`). Values at 60 fps:
  - Strike at 25 m/s gives speed 0, a 0.83 m slip, body 0.52 m from the face, camera ≥ 9 m away, swing ≤ 16 m/s.
  - Push-offs after 1.1 s: left (side −28.7, out 27.3), right (+28.7, 27.3), back (out 40), up (out 35.7, +9.1 m), each ending at about 30 m/s with no re-strike and a clear lane. Camera swing ≤ 31 m/s, ramped (the open-air dive test allows 30).
  - Latch, release-and-press, Shift burst, E climb (+3.2 m/s), ±65° glancing passes and a real shallow scrape all keep flying with no cling.
  - Auto (`pace`) never clings, and an Auto takeover kicks him clear.
  - Brake: 55 → 7.5 m/s in 2.5 s, sink ≤ 2.6 m/s, first-frame decel 12.6 m/s² (35.6 at 10 fps), recovery to 24 m/s in 3.5 s, accel ≤ 8.8 m/s², camera swing ≤ 10 m/s.
- Passing regressions: `build`, `flight`, `dive` (numbers identical to before), `auto` (all flights), `courses` (54, 0 failed), `walk`, `route`, `district`, `map`, `cloth`, `check-browser` (desktop, mobile emulation and file:// with no errors), `idle` and `phone touch` (lift pad and landscape safe frame with the taller pad). The full `phone` perf run fails one JS-heap budget (a flat 417 MB on one emulated device). The base build `feat/phase2-combined` fails the same check (iphone@4x and pixel@4x at 417 MB), so it is not from this lane; it is probably the phase-2 asset or texture load.
- District survey (300 random fast head-on strikes, not committed): 80 % cling. Every miss failed `flatFace`, and the probes show those were corners, the edge of a face or irregular spire facets, where today's slide is the right answer.
- Renders in `/Users/amirtbz/projects/Vesper/after/r5-flight/`:
  - brake: `brake-1-boost` … `brake-5-release`;
  - wall: `wall-1-approach`, `wall-2-impact`, `wall-3-settle`, `wall-4-hold`;
  - push-offs: `push-{left,right,back,up}-{1,2,3}`;
  - before shots of the same scripts on the base code in `before/` (base B brake; base wall: he veers and slides off);
  - contact sheets `sheet-brake.jpg`, `sheet-wall.jpg`, `sheet-push.jpg`, and the phone UI with the Slow button in `touch-slow.jpg`.

## Known problems / not done
- Corners and edges don't cling (about 1 strike in 5 at random). A "snap to the nearer face" fallback is possible but adds state; I left it out.
- No sound for the strike, brake rush or push (`score.js` isn't mine). Hooks: `pilot.clings` (counter), `pilot.pushed`, `pilot.airbrake`.
- The cling slerp from the flying pose (nose into the wall) to the wall pose (head up) swings through 90° over about 0.25 s, which is quick but not snapped. The release slerp after a back-kick turns through about 180° and may roll the shorter way.
- The cape on a dark wall reads mostly by its gold ribs. Lighting is another lane's call.
- The touch help line is shorter now ("Walk to land" was dropped to fit two lines on a 390 px phone).

## Art critique
The brake is the strongest new image: the canopy flaring into a dark wing with the legs dropped, set against the red sky (`brake-4-hover`). It reads at once as "slowing", where before it was a thin edge-on wing. The wall hold (`wall-4-hold`) has the right three-quarter composition, the glider spread on the pier-ribbed face and the canyon open to the left. The figure is small and dark against the stone, though; a rim of warm window light, or a faint scuff of rain spray at impact, would help. The push-off frames read as a kick: the slanted cape mid-turn in `push-*-1`, then a clean glide out into open air.

# Flight feel, assists and dive depth (2026-12-21)

Manual flight only. Auto fly, Night flight and courses give bit-identical paths (90 s, three seeds). Files: `src/assist.js` (new), `src/pilot.js`, `src/glider.js`, `src/air.js`, the air.js block of `src/lens.js`, two lines of `src/main.js`.

**Response** (`FEEL`, `TURN`, `LOW` in pilot.js). Bank and turn rate reach 90 % in 0.33 s (was 0.50), pitch in 0.68 s (was 0.97). The path has no overshoot, so it is as easy to place as before. The body rides its own springs on top: it leans, nods and yaws ahead of the path (90 % in 0.23 s), runs about 6° past and settles. The camera never sees that layer. Near the floor (y −215 to −275) the wing tightens and the trim drops to 23 m/s: radius 10.6 m (was 18.7). E still climbs straight up, a little sooner (79 m in 4 s, was 74). A brush with a wall now swings the nose at no more than 5 rad/s.

**Assists** (`ASSIST` in assist.js; `ASSIST.SCALE` scales them all, `?assist=off` or `?assist=0.5` for one visit). `createAssist().update()` runs once a frame and returns a sidestep, a heading rate, a turn multiplier, braking, the knife angle and the sphere to sweep; pilot.js applies them.
- Knife edge: gaps under 7.2 m roll him up to 78° on edge, wing drawn in. Attitude only. On edge the swept sphere is 1.5 m, not 2.4, so gaps narrower than the wings are passable. It won't enter a dead end.
- Wing dodge: the smallest parallel shift (at most 3.2 m, 1.8 while steering) that a swept path shows to be clear, with a lean and the near wing swept back.
- Turn: tries the same turn at ×1.25 to ×2.8 and takes the first that clears, easing speed if needed.
- Entry: road-tunnel mouths come from `voids` in collision.js. He must be pointed within 5 m of the opening. Heading, height, pitch and speed close on the bore's line. Slots between two walls get a smaller version. An opening is only ever one he is already aimed at.
- Letting go: steering against the tunnel or slot line drops it at once for 0.6 s. E, Q, brake, a cling, a U-turn and recovery switch all of them off. Head-on strikes get no help and cling as before.
- Cost in Node: pilot update 0.07 ms mean (0.025 before), 99 % under about 0.36 ms. The two looks take alternate frames.

**Dive** (`AIR` in air.js). Colour blur and pressure are a first part, complete by 260 m as before and a little stronger, plus a second that grows with every metre of one unbroken fall and is full at `FULL_DROP`: the 820 m ceiling to the floor, less the pull-out. The lens now smears colour outward red to blue instead of only fringing it; it is nothing at the centre of the frame. The camera buffet stays at its old maximum. Reduced motion keeps 55 % of the pressure and 30 % of the colour, held still.

**Measured** with `node tools/assist-survey.mjs` (`BASE=/path/pilot.js` adds an older model): before → after, without a touch.

| Test at real sites | Before | After |
|---|---|---|
| Gaps 4.8–7 m, a little off line (72 runs) | 14 % | 94 % |
| Gaps 3.4–4.8 m (8 runs; the city has few) | 0 % | 88 % |
| Corners a wing would clip, cruise / boost (53) | 57 / 47 % | 98 / 98 % |
| Late full turn at a wall under boost (126) | 29 % | 82 % |
| Tunnel mouths, level (112) | 42 % | 100 % |
| Tunnel mouths, dives 25–35° / 45–60° (77 / 71) | 0 / 0 % | 99 / 99 % |
| Seeded street flights: contacts a minute | 9.8 | 5.6 |
| Head-on strikes that cling (200) | 66 % | 66 % |

The dives are flown by a simple script that pulls up late; a person does better than 0 % unaided. `test/assist.mjs` holds the limits. `test/wall.mjs` runs its shallow scrape with the assist off, because the assist now keeps him off that wall. `tools/assist-shot.mjs` renders clips.

**Known limits.** Assists don't look for moving traffic beyond what `world.cast` holds (the express). Slots are only found level with him. The knife rolls the way he is already leaning, else to the right.
