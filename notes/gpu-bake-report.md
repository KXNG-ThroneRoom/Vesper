# Vesper GPU bake queue — execution report

Branch `feat/round5-district`, worktree `/Users/amirtbz/projects/Vesper/.claude/worktrees/r5-integration`.
Nothing pushed, `main` untouched. Every round below was built and verified with
`npm run build && npm run check` (exit 0; zero errors on desktop HTTP, mobile HTTP and `file://`
fallback) and inspected via before/after renders before committing.

Note on runtime: the torch bakes ran locally on Apple MPS (torch 2.15) rather than Colab T4.
The notebooks keep their CUDA/T4 path and were run from the same cell sources

## Commits (in order)

| Round | Commit | Summary |
|---|---|---|
| 1 | `fee1378` | `gpu-r1`: road-band light volume, 64-sample 2-bounce bake, 3D sky AO in cityLight.a |
| 5 | `1dcd662` | `gpu-r5`: deckField.ktx2 cloud height/density/flow field wired into seaGLSL |
| 6 | `92425d6` | `gpu-r6`: high-craft pigment atlas + normal/roughness detail map near-field wiring |
| 2 | `ddb0a62` | `gpu-r2`: SDXL Van Gogh impasto sky dome + normal relief wired into sky() |
| 4 | `31be611` | `gpu-r4`: smoke billow flipbook + 3D curl turbulence wired into smoke.js with fallback |

## Round 1 — Full-district lighting v2

- `src/spill.js`: third volume `roadLight` (160×48×192 @ 3 m, origin [-112,-250,-464], y -250..-106); `spill()` samples it in the road band.
- `src/architecture.js`: road lamps (`src/roads.js` LAMPS) added to the light bake as a lamp-only descriptor, so frame 0, `file://` fallback and offline export see them. Gondola station and beacon lamps were already captured through `batch.js`.
- `scripts/baking/export-district-lights.mjs` re-export: 1,657 lamps (1,521 scene + 136 road), 14,102 boxes, 94,951 triangles.
- `scripts/baking/bake_vesper_lighting.ipynb`: 64 shadow samples, two warm bounces, 3D sky visibility in `cityLight.a`, all three volumes written. Unoccluded reference checks: cityLight 0.999998, laneLight 0.999991, roadLight 0.999999 (max diff 1).
- Assets: `assets/lighting/cityLight.bin.gz` (RGBA), `laneLight.bin.gz`, `roadLight.bin.gz`, `manifest.json` (v2).
- Before: `after/gpu-r0/before/{terrace,market,roads,belfry,gondola}.jpg`
- After: `after/gpu-r1/{terrace,market,roads,belfry,gondola}.jpg`
- Measured lift: market mean luminance +4.5%, roads +4%; sky AO mean 0.82 (min 0.05).

## Round 5 — Cloud deck height / density / flow field

- `scripts/baking/bake_deck_field.ipynb` → `assets/textures/deckField.ktx2` (1024², UASTC linear, RGBA height/density/flow, 943 KB, seam error < 0.005).
- `src/clouds.js`: `deckFieldUniform()` singleton (HTTP only, `dataset.deck` states); `seaCover`/`seaPuff` are gently perturbed by the field (banks, crown grouping) and the painted sweep follows the field's flow direction. `deckOn = 0` over `file://` or on failure keeps the procedural deck untouched.
- `src/main.js`: deck uniforms bound after `initAssets` (so the KTX2 transcoder is ready).
- Before (asset absent / procedural): `after/gpu-r5/before/deck.jpg`
- After: `after/gpu-r5/deck.jpg`
- Tuning note: a strong replacement pass produced contour rings and open holes; dialled back to a perturbation that keeps the deck reading as painted cloud while adding grouped crowns/creases.

## Round 6 — Pigment atlas + normal/roughness detail

- `scripts/baking/bake_pigment_atlas.ipynb` → `/tmp/vesper-baking/pig-out/pigment.png`, `pigmentDetail.png`.
- Encoded with basisu UASTC linear: `assets/textures/pigment.ktx2` (1,285,654 B; same R/G/B/A contract, means 127.5, σ 30/26/34/25, seamless) and `assets/textures/pigmentDetail.ktx2` (1,286,888 B; RG normal, B roughness, A height).
- `src/pigment.js`: `pigmentDetailUniform()` + near-field micro detail in `layPigment` (weighted by the existing pixel-footprint `near` term so it fades with distance); fallback leaves the shader unchanged.
- Before (previous sheet): `after/gpu-r6/before/{market_close,roads_close,terrace_close}.jpg`
- After: `after/gpu-r6/{market_close,roads_close,terrace_close}.jpg`
- Diffs: market 19.8% pixels >4 levels (p99 32), roads 7.7%, terrace 18.3%; colour bus intact.

## Round 2 — Van Gogh impasto sky dome

- `scripts/baking/bake_vangogh_sky.ipynb` (SDXL base 1.0, `madebyollin/sdxl-vae-fp16-fix`, guidance 6.0, circular-X conv padding, pure-sky Starry Night prompt with no liquid/molten wording). Candidate seed 1890 selected from four generated candidates.
- Border stripes came from the VAE tiling/conv padding at the top and bottom of the decode; disabled tiling and cropped the 56 px margins. Seam MAE 0.0171 (< 0.04).
- `scripts/baking/import-vangogh-sky.mjs` → `assets/textures/skyVanGogh.ktx2` (3.0 MB), `skyImpasto.ktx2` (2.5 MB), `cloudStudy.ktx2` (606 KB), `sky-manifest.json`.
- `src/paint.js`: equirect sampling of the painting + brushstroke normal/height relief (moon + ember lighting), graded into Vesper's indigo/burnt-vermilion night palette so the daylit oil colours sit in the city; `skyOn = 0` over `file://` or on failure.
- Before: `after/gpu-r2/before/{terrace,sky_terrace_up,sky_canyon_up}.jpg`
- After: `after/gpu-r2/{terrace,sky_terrace_up,sky_canyon_up}.jpg`

## Round 4 — Smoke billow flipbook + curl turbulence

- `scripts/baking/bake_smoke_plume.ipynb` → `plumeFlip.png` (16-frame 4×4 atlas, 256² frames: R density, GB billow normal, A coverage) and `curl3d.bin.gz` (64³ RGBA8 divergence-free field).
- Encoded `assets/smoke/plumeFlip.ktx2` (ETC1S linear, 151 KB) + `assets/smoke/curl3d.bin.gz` (971 KB) + `manifest.json`.
- `src/smoke.js`: `smokeAssetUniforms()` loads over HTTP; fragment shader samples the flipbook by puff age with a world-space curl-field warp, blends into density/height while keeping wake carving and the procedural path over `file://` or on failure.
- Before (procedural): `after/gpu-r4/before/{terrace,smoke_close}.jpg`
- After: `after/gpu-r4/{terrace,smoke_close}.jpg`

## Round 3 — Rain wetness + ripples (deferred)

Not wired, per coordination note: Claude's `r6-rain` is active on `feat/undercity`. Staged on disk at
`/tmp/vesper-baking/rain-out/` (`rainWet.bin.gz` 365 KB, `rainRipples.png/.ktx2`, `rain-manifest.json`) and
the baker lives at `/tmp/vesper-baking/nb/bake-rain.py`. The untracked `src/rainWet.js` was left
unreferenced (not imported anywhere, not committed) so it cannot conflict.

## Tooling added

- `tools/shot-http.mjs`: posed-view screenshot harness over local HTTP so pre-baked assets load; stops the page's rAF loop before posing to keep camera checks deterministic.
