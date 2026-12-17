# r6-glider — the glider lit, alive and wet (Claude, 2026-12-17)

Base: `feat/undercity` (2f19668). The worktree started at aa4404e (an ancestor) and was fast-forwarded to that base before any work, so the road-band light volume and `cityAOAt` are present.

## Files
- `src/glider.js` (owned): body and cape shaders now take the lamp light, wetness, beads, strikes and a wet sheen; the cape's shape function moved into `CAPE_GLSL` (shared with the spray) and gained per-side tip flex, arm sweep and wrist warp, a gust ripple and a flutter gain; a `spine` group (torso, head, legs) rolls and twists between the arms; the head uses `YXZ` order; `createGlider(u)` takes the uniform bag (optional; tests still call `createGlider()`). `animate(t, speed, bank, pitch, tuck)` is unchanged.
- `src/glider-light.js` (new): CPU light probe (ambient cube from the light volumes, four nearest lamps with fades and ray visibility), rain at the glider (world weighting, cover, wetness), and the shared GLSL (`gliderLamps`, `ambCube`, `lampAt`, `beads`, `strikes`).
- `src/glider-motion.js` (new): springs and the attention system.
- `src/glider-rain.js` (new): the instanced spray (the one extra draw).
- `src/pilot.js` (signals only, 4 lines marked `r6-glider`): `root.userData.world` (for the glider's two rays), `root.userData.graze` (brushed a surface this frame), `root.userData.boost`, and `grazed = false` in `follow()` so guided flight never reports a stale graze. No flight logic touched; `flight`, `dive`, `wall` and `courses` pass.
- `src/main.js`, one line: `const bird=createGlider(u) // r6-glider: lamp light volumes, clock and wind for the glider` (was `createGlider()`).
- `tools/glider-shot.mjs` (new): renders in the glider's own frame (`cam.off`), from a world eye (`cam.eye`), strips while flying (`seq`), A/B with the glider's lamp light off (`"light": false`), `--http` for the baked volumes and hero GLB.
- Not committed: `Vesper.html` / `index.html` (run `node build.mjs` after merging), renders under `after/`.

## 1. Light
- **Ambient cube from the volumes.** Each frame the CPU reads `cityLight`/`laneLight`/`roadLight` at the glider exactly as `spill()` does (same offsets, gains, band limits and edge fade; the textures keep their bytes in `.image.data`, CPU bake on file://, the occluded Colab bake over HTTP). Six directions → `uAmb[6]`, so the side facing a lit wall is lit. No 3D texture reads in the glider shaders.
- **Four real lamps.** Every static halo (`centerRadius` + `radiance`, moving cab lamps skipped) is a lamp, binned in a 24 m grid (gathered once, again ~4 s later). The four strongest around him (spill.js falloff shape over ~1.68·r·2 m) fill four slots; a lamp leaving the set fades out over 0.25 s before its slot is reused (no pops). One `world.cast` per frame, round robin, gates each slot (eased), so a lamp behind a wall goes dark.
- **Shading** (`gliderLamps`, before `bus()`): wrapped diffuse that warms the painted colour (as lamplight warms the stone) plus a little of its own; Blinn-Phong specular whose sharpness and strength rise with wetness (lacquer white, gold inlay tinted and 1.5× stronger); the ambient cube seen in the mirror direction; a back-light rim when a lamp is beyond him. `bus(c, vW, N)` stays the last step in both shaders.
- Evidence: `after/r6-glider/r6-glider-lamp-ab-sheet.jpg` (left: glider lamp light off, right: on, same frames over HTTP while he passes the Market pier lamps) and `r6-glider-lamp-on-0..5.jpg` vs `-off-0..5.jpg`.

## 2. Motion (`glider-motion.js`)
All damped springs (semi-implicit, substepped), driven by the glider's own transform, so Auto fly, Night flight and courses move him too:
- felt load (accel − g in the body frame): tips flex up and legs weigh down under load, limbs swing forward on a braking surge, legs swing with a slip;
- turn/roll rate: wrist warp of the outer cape to roll, arms sweep slightly, shoulders roll, the head looks into the turn ahead of the body;
- turbulence: a frozen 3D value-noise field (~22 m and ~7 m eddies) carried downwind at the gust-front speed, scaled by `windHeight`, the gust and airspeed, less under cover. The cape tips flex with it at once; the pilot's arm/dihedral correction answers a beat later; the whole figure is nudged a few cm (camera does not follow);
- startle: a gust front arriving (gust rising past 0.5 with height > canyon floor, ≥ 5 s apart) or a graze: head jerk, arm flinch, leg kick, and a ripple that runs down the chord;
- trim kicks when the air gets rough (random, rate ∝ roughness), a leg scissor when a climb starts;
- attention: the head holds a target 1–3 s (ahead, a lamp in front, the drop below when > 60 m clear, a side glance), a lamp passing within 9 m catches the eye; turn look blends over it;
- breathing (torso scale ±1.2–2.4 %), faster after effort (brake, cling, load, startle, boost).
Everything fades out on a wall (`uWall`) so the r5 cling pose is untouched. The cape follows the arms: arm sweep is applied to the half-wing as the same rotation about the shoulder; arm dihedral feeds `uD`.
Evidence: `r6-glider-turn-0..2.jpg`, strips `after/r6-glider-dev/sheet-mo-straight.jpg`, `sheet-mo-turn.jpg`, `sheet-low.jpg` (consecutive frames 80–130 ms apart show tip flex, leg trim and head changes).

## 3. Rain on the character
- Rain strength at the glider = the world's weighting (`.62+.95·smoothstep(.3,.85,windGust)`, normalised, none above y 475–520; constants in `RAIN` in `glider-light.js`, keep in step with `weather.js`) × cover: a ray straight up every 6 frames (roof within 12 m → covered, open by 60 m; 88 % less rain covered) × the baked sky AO when present. Wetness soaks in at ~1.4/s and dries over ~30 s (faster at speed).
- Shaders: wet cloth darkens (×0.62) and gets sharper, stronger lacquer; a wet sheen (red night above, lamplit street below, the ambient cube) by Fresnel; beads that run back along the chord (and back along the body in rig space) at 0.3 + 0.04·airspeed m/s, each with a dark lens rim, a bright spot toward the dominant lamp and a soft caustic; they fade to sheen below ~1–4 px. Strikes: stateless rings and a flash where fresh drops land on the upper surface (rate ∝ rain), only drawn when a centimetre is several pixels.
- Spray (1 draw, 260 instanced streaks, stateless): drips off the hem (∝ wetness), spray off the leading edge and flecks off the helmet (∝ rain). Spawn points use the cape's own `cape()` so they follow tuck/brake/flex; once free a drop relaxes to the airspeed with τ 50–120 ms plus gravity (in the rig frame), so at cruise it streaks a few metres back in 0.2 s and on the brake it falls. Additive, lit only by the lamps and the ambient cube, faded by `busAir`, so spray shows where there is light to catch it.
- Evidence: `r6-glider-close-top.jpg` (beads, strikes, hem drips), `r6-glider-close-front.jpg`, `r6-glider-backlit.jpg`.

## Cost
- Draw calls: +1 (spray). Body/cape: no new textures; per fragment ~4 lamp evaluations twice (shading and the bead light) + ambient cube + bead and strike hashes, roughly 250 ALU, only on the glider's pixels. Spray: 260 × 4 vertices, cape() evaluated once per vertex.
- CPU per frame: ~7 volume probes (≤ 3 trilinear reads each), lamp grid lookup (125 cells), 1 lamp ray, 1 cover/drop ray every 3 frames, ~25 springs. No per-frame allocation in the hot path except the small candidate sort.
- Boot: one scene traverse for lamps at first animate and once ~4 s later.

## Tests (all run through the memory gate, sequentially)
`node build.mjs` ok · `test/flight.mjs` pass · `test/dive.mjs` pass · `test/district.mjs` pass · `test/courses.mjs` 54 tests, 0 failed · `test/walk.mjs` pass · `check-browser.mjs` desktop/mobile/file:// no errors · `test/wall.mjs` pass at 10/30/60 fps.

## Renders
`after/r6-glider/` (HTTP, baked light, hero GLB): `r6-glider-lamp-ab-sheet.jpg`, `r6-glider-close-top.jpg`, `r6-glider-close-front.jpg`, `r6-glider-backlit.jpg`, `r6-glider-turn-1.jpg`, `r6-glider-sheet.jpg`. Dev strips (file://) in `after/r6-glider-dev/`.

## Known problems
- The light volumes are dim in open air (they were baked to light walls), so most of the visible lamp response comes from the four analytic lamps; big emissive panels that are not halos (e.g. the pier lanterns' glass) do not light him.
- Lamp visibility uses the coarse collision world: thin geometry does not block, and a lamp buried in a wall box is tested to 1.4 m short of its centre.
- The pale fallback-tube boot soles seen from behind are the pre-existing cold rim in `paint()`, not this lane; the hero GLB is a little better.
- Wetness starts at 0 on load and needs ~1 s to read; A/B renders taken one after another therefore differ slightly in wetness.
- Turn load (`nz`) reaches ~2.8 g in hard pilot turns because the flight model's bank and yaw rate are not coordinated; leg weight is clamped so it reads as a trailing swing, not a collapse.
- No sound for startles or kicks (`score.js` is not mine); `root.userData` carries no startle signal yet.
- The world rain (lane B) may change its constants; `RAIN` in `glider-light.js` must follow.

## Art critique
The lamp pass is the win: the near wing warms, the gold ribs pick out the lamp and a thin rim draws the edge as he goes by; with the glider light off the same frames look pasted on. Close up the cape finally reads as soaked lacquer, with beads and small strike rings that move. At chase distance the rain on him is mostly sheen and a faint spray wake, which is honest but quiet; a brighter hem drip trail in lamplight would sell it more. The motion is restrained on purpose: it reads as weight and attention rather than as an animation, but in calm low air it is subtle enough that a casual player may not notice it until a gust front hits. The cape top still reads maroon (the paint's crimson sky wash over navy), which hides some of the wet sheen's colour.
