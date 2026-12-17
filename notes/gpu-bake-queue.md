# Vesper GPU Bake Queue — High-Impact Visual Fidelity Rounds

Target worktree: `/Users/amirtbz/projects/Vesper/.claude/worktrees/r5-integration` (branch `feat/round5-district`).
Connected Chrome CDP: `http://127.0.0.1:9222` (`~/.hermes/chrome-debug`, signed into Google Colab; check `authuser=0`, `authuser=1`, `authuser=2`, ... if one account hits T4 quota).

## Strict Rules for Every Round
1. **Work sequentially, one round at a time.** Do NOT touch `main`, do NOT push.
2. **Every round must produce a measurable, visually verified improvement.**
   - Take identical posed BEFORE and AFTER screenshots (`terrace`, `market`, `roads`, `belfry`, `gondola`) saved under `after/gpu-r<N>/`.
   - Inspect the generated textures AND the before/after in-game renders. If an image is blank, striped, off-palette, or looks worse, **fix the parameters and re-bake** — never wire garbage into the game.
   - Run `npm run build && npm run check` after every wiring step. Must exit 0 with zero console/WebGL errors on desktop HTTP, mobile HTTP, and `file://` fallback.
   - Keep `file://` fallback intact on every shader/loader change.
   - Commit each verified round cleanly on `feat/round5-district` (`gpu-r<N>: <short summary>`) so any round can be kept or reverted independently.
3. **Colab reCAPTCHA:** If Colab shows an "I'm not a robot" checkbox, click the checkbox once. If it escalates to an image-puzzle CAPTCHA, switch to the next signed-in `authuser=N` account or log the blocker clearly and move to the next locally-runnable bake.

---

## Round 1 — Full-District Lighting v2 (Late Emitters + Elevated Road Band + 2-Bounce T4 Raytrace + 3D Sky AO)
**Why this matters:** Right now Claude's 757m elevated roads, 73 cars, and gondola station lamps are NOT in the light bake, and `laneLight` only covers the abyss floor (`y: -336..-272`).
- **Engine prep:** Extend `scripts/baking/export-district-lights.mjs` to capture static road lamps, gondola station lamps, and beacon lamps. Add a 3rd fine volume `roadLight` (`160×48×192 @ 3 m` covering the elevated road band `y: -250..-106`) to `src/spill.js` and `spillGLSL`, keeping `cityLight` as 4-channel RGBA (RGB = 2-bounce occluded T4 radiance, A = 3D Sky AO).
- **GPU bake (Colab T4):** Run upgraded `bake_vesper_lighting.ipynb` with 64 samples, 2 warm bounces, full triangle occlusion (arches/decks/roads), and export `cityLight.bin.gz`, `laneLight.bin.gz`, `roadLight.bin.gz`, `manifest.json`.
- **Verify:** Before/after on `roads`, `market`, `terrace`, `belfry`. Elevated roads and gondola stations should cast real warm occluded pools onto surrounding tower flanks.

## Round 2 — True Van Gogh Impasto 360° Sky Dome + Relief Normal Map
**Why this matters:** Replaces the procedural canvas strokes with genuine oil-painted swirling *Starry Night* brushwork that catches moon and ember horizon light.
- **GPU bake (Colab T4):** Update `scripts/baking/bake_vangogh_sky.ipynb` prompt to pure *Starry Night* / *Starry Night Over the Rhône* atmospheric night-sky brushwork (short rhythmic oil dashes, deep indigo/petrol zenith, burnt crimson/vermilion storm clouds, subtle warm horizon glow — NO "liquid/molten paint" words, `guidance_scale = 6.0`). Generate 4 candidates with circular X padding, visually inspect all 4, pick the best pure-sky painting (no buildings, no poured-paint ribbons, seam MAE < 0.04).
- **Encode & wire:** Run `node scripts/baking/import-vangogh-sky.mjs <zip>` to produce `skyVanGogh.ktx2`, `skyImpasto.ktx2`, `cloudStudy.ktx2`. Wire `skyVanGogh.ktx2` + `skyImpasto.ktx2` directional brushstroke relief lighting into `src/paint.js` (`sky()`) with clean `file://` fallback.
- **Verify:** Before/after on `terrace` and upward-looking sky shots.

## Round 3 — 3D Rain-Shelter / Wetness Volume + Animated Rain-Ripple Normal Flipbook
**Why this matters:** Makes rain visibly interact with buildings — exposed roofs, windward walls, and elevated roads glisten with dynamic raindrop ripples and specular streaks while viaduct undersides, awnings, and deep alleys stay matte and dry.
- **GPU bake (Colab T4):** Trace angled wind-driven rain rays (along `SEA_DIR` from `src/clouds.js`) against all 14,102 boxes + 94,951 triangles to bake a compact `128×144×120` `rainWet.bin.gz` (1-channel u8 wetness/exposure). Also render a seamless 16-frame looping rain-ripple & wall-streak normal flipbook (`assets/textures/rainRipples.ktx2`, UASTC linear).
- **Engine wire:** Load `rainWet.bin.gz` + `rainRipples.ktx2` over HTTP in `src/lighting.js` / `src/paint.js` to drive animated roof ripples, vertical rain streaks on exposed walls, and dry sheltered undersides.
- **Verify:** Before/after close-up on `roads`, `terrace` ledges, and `market` overhangs.

## Round 4 — Volumetric Smoke & Steam Fluid Flipbook + 3D Curl Turbulence
**Why this matters:** Claude's `notes/round5-tpu-handoff.md` explicitly flagged that big smoke plumes side-on still read as an even grey veil with little internal billow structure.
- **GPU bake (Colab T4):** Run a 2D/3D fluid smoke sim in PyTorch/CUDA on T4 to export a 16-frame billowing, 4-way-lit smoke/steam density + normal flipbook (`assets/smoke/plumeFlip.ktx2`, ETC1S linear) + tiling `64³` curl-noise turbulence grid (`assets/smoke/curl3d.bin.gz`).
- **Engine wire:** Update `src/smoke.js` to sample `plumeFlip.ktx2` by puff age and warp by `curl3d.bin.gz` while keeping player wake/parting intact and procedural fallback for `file://`.
- **Verify:** Before/after on `terrace` and close-up building smokestacks.

## Round 5 — Cloud Deck Height & Painterly Flow Field (`deckField.ktx2`)
**Why this matters:** Claude's handoff flagged that the high-altitude cloud deck (`y ≈ 428..486`) still reads smooth and pale lilac from above.
- **GPU bake (Colab T4):** Generate a seamless tiling 1024×1024 cloud height/density + brushstroke flow map (`assets/textures/deckField.ktx2`, UASTC linear: R=height, G=density, B=flow.x, A=flow.y).
- **Engine wire:** Wire `deckField.ktx2` into `src/clouds.js` (`seaGLSL`) with procedural fallback on `file://`.
- **Verify:** Before/after from above the cloud deck (`eye [0, 560, -100] at [0, 440, -350]`).

## Round 6 — Painterly Facade & Surface Pigment Atlas Upgrade (`pigment.ktx2` + Normal Relief)
**Why this matters:** Upgrades the close-up feel of Vesper's Art Deco stone, weathered brass, and wet asphalt with real oil-paint relief and architectural surface grit.
- **GPU bake (Colab T4):** Render a high-craft 1024×1024 seamless impasto brush + stone/brass/asphalt relief atlas (`pigment.ktx2`, UASTC linear) + matching subtle normal/roughness detail map.
- **Engine wire:** Swap `assets/textures/pigment.ktx2` and verify crispness up close on `market`, `roads`, and `terrace` without breaking Vesper's color bus.
