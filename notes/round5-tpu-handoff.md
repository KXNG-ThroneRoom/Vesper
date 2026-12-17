# Round 5 → offline baking handoff (TPU / Colab)

For the baking thread (Hermes, Google Colab). Written 2026-12-17 against branch `feat/round5-district`.
Read `scripts/baking/README.md` first: it documents the existing T4 light-volume bake and the KTX2 pipeline. The `notes/r5-*.md` files describe each round-5 feature in detail.

## What round 5 added (all procedural, all live in the browser today)
| Feature | File | Draw calls | Runtime cost that baking could remove or improve |
|---|---|---|---|
| Smoke and steam: 43 roof/wall sources, wind lean, wake when flown through | `src/smoke.js` (+ `steam.js`) | 3 | Plumes have little internal structure (big plumes side-on read as an even grey veil) |
| Great banners, flags, streamers, festoons (144 pieces) | `src/banners.js` | 2 | Motion is analytic vertex waves; no real folds or self-collision |
| Elevated roads (757 m, 3 levels) and 73 cars | `src/roads.js` | 3 | Road lamps are not in either light bake |
| Sky gondolas: 3 lines, 10 cabins, stations | `src/gondolas.js` | 4 | Station lamps are only in the in-browser bake |
| Aerial perspective in 10 height bands, district veil, 13 beacon masts, repainted cloud deck | `src/bus.js`, `src/clouds.js`, `src/outskirts.js` | 1 | Cloud deck crowns read smooth and pale lilac |
| Flight: air-brake (C / B / Slow button), wall cling and push-off | `src/pilot.js`, `src/glider.js` | 0 | none |

The sky dome itself was left alone on purpose. The Van Gogh sky is the baking thread's job (`scripts/baking/bake_vangogh_sky.ipynb`, `import-vangogh-sky.mjs`, untracked in the main checkout).

## TPU fit
TPUs run JAX/XLA on dense, fixed-shape arrays. That suits batched ray–box tests, grid fluid solves (FFT/convolution) and batched constraint solvers. It does not suit rasterising, KTX2 encoding (basisu is CPU) or anything with data-dependent shapes unless padded. The current light notebook is PyTorch-on-CUDA and finishes in 2–4 min on a T4, so moving it pays off only if the TPU buys more quality (samples, bounces, resolution), not speed.

## Jobs to move, best payoff first

### 1. Light volumes v2: more emitters, more bounces (port to JAX)
- **Today:** `bake_vesper_lighting.ipynb` traces lamps against 14k boxes and 83k triangles into `cityLight` (128×144×120 @ 7 m, origin [-448,-336,-686]) and `laneLight` (192×32×224 @ 2 m, origin [-208,-336,-396]). That covers y −336..−272 only, so the floor streets.
- **Gap:** the export (`export-district-lights.mjs`) snapshots the scene at the moment `architecture()` calls `bakeSpill`. Everything added after that is missing from both bakes: road lamps and car lights, banner floodlights, smoke ember glows, gondola cabin lights, beacon-mast lamps, swing.js lanterns. Gondola stations and road decks are added before it, so they occlude correctly.
- **Wanted:**
  - a third fine grid for the road band (about y −240..−100, 3 m cells, covering the roads' x/z extent in `src/roads.js`);
  - 2–3 bounces instead of 1;
  - 64+ samples.
- **JAX notes:** pad the per-cell solid lists to fixed buckets (for example 256/1024/4096 entries with a mask). Run segment–box slab tests and Möller–Trumbore as `vmap` over (ray, solid) pairs; the bounce is a masked 3D stencil (`lax.conv`). Keep the output format byte-identical to v1: RGB u8, x fastest, gz, plus `manifest.json` `"baked": true`.
- **Engine side (Claude does this before the bake):** extend the export with the late emitters (static lamps only; moving cars stay additive), add the road grid to `src/spill.js` volumes and `spillGLSL`, and bump the manifest schema. Until then, v1 runs unchanged.

### 2. Smoke turbulence volume
- **Why:** plumes need billow structure. A baked, tiling velocity/density field gives every puff real internal light and shade at no runtime simulation cost.
- **Bake:**
  - a 2D or 3D stable-fluids / vortex-sheet plume sim in JAX (FFT pressure solve; TPU-friendly);
  - from it, a tiling 3D curl-noise velocity field (64³, RG16F or RGBA8), plus a 16–32 frame density flipbook of one rising plume (512² frames in an atlas).
- **Deliver:**
  - `assets/smoke/plumeFlip.ktx2` (ETC1S, linear);
  - `assets/smoke/curl3d.bin.gz` (raw, x fastest);
  - a `manifest.json` with sizes.
- **Engine side:** `src/smoke.js` samples the flipbook by puff age and offsets by the curl field. If the asset is missing it falls back to today's procedural look (same pattern as `loadPigment`).

### 3. Cloud deck height and stroke field
- **Bake:** a tiling 1024² cloud height/density field with erosion detail (multi-octave noise plus a cheap advection sim), and a matching stroke-direction flow map so the deck's painted strokes follow the cloud forms. Values are grouped into crown, body and trough.
- **Deliver:** `assets/textures/deckField.ktx2` (UASTC, linear; RGBA = height, density, flow.x, flow.y).
- **Engine side:** `src/clouds.js` replaces its analytic crowns with this field. `cloudStudy.ktx2` stays.

### 4. Banner cloth vertex-animation textures (optional, highest effort)
- **Bake:** an XPBD cloth sim in JAX of the 20 great banners (`banners.js` exports their sizes and anchors). Run it under the shared wind (`src/wind.js`: `windDirection`, `windStrength`, `windGust` are deterministic in time) for one 60 s loop, and store per-vertex offsets as a VAT (vertex animation texture).
- **Deliver:** `assets/cloth/banners-vat.ktx2` plus an index JSON.
- **Engine side:** the banners.js vertex shader blends the VAT with today's live wind response. Do this only after 1–3.

## Not for TPU, but the biggest phone win
On the merged branch the phone test passes (JS heap 331 MB max, budget 400; GPU about 288 MB). But throttled phones spend **7–12 s in one boot task** (iphone@4x/6x, pixel@4x/6x). That is the CPU building the procedural district and running the surveys (details, smoke, banners, roads). Baking geometry and collision offline into meshopt `.glb` / binary buffers would cut that the most. It is Node/CPU work (Lane 1's GLTFLoader + Meshopt path already exists), so it's best done locally or on a Colab CPU runtime, not TPU.

## Rules for the baking thread
- Generators must be deterministic, with seeds and inputs checked into the notebook. Prove two runs are byte-identical, as `export-textures.mjs` does.
- Every baked asset needs a runtime fallback (the app must still work over `file://` and with the asset missing), and a size/grid check before it is swapped in (as `spill.js` does).
- Keep the asset budget in view: phone GPU is about 288 MB today and its limit is 450 MB.
- Verify with `npm run build && npm run check && node scripts/baking/check-lane2.mjs`, plus `node test/phone.mjs` for any new texture.

## Order
1. Claude adds the late emitters to the export and the road light grid (engine side).
2. Light v2 bake.
3. Smoke volume.
4. Cloud field.
5. Cloth VAT if wanted.

Jobs 2 and 3 can start now; they don't depend on step 1.
