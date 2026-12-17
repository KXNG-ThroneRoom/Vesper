# Offline baking

Run everything from the repo root. These steps are only needed when the generators or the district change.

## Startup textures (KTX2)

```
brew install basis_universal          # basisu 2.50
node scripts/baking/export-textures.mjs
```

Renders `pigmentPixels()` (src/pigment.js) and `cloudCanvas()` (src/clouds.js) in headless Chrome twice, checks that both runs are byte-identical, writes `/tmp/vesper-baking/*.png`, and encodes:

| File | Codec | Settings |
|---|---|---|
| `assets/textures/pigment.ktx2` | UASTC LDR 4x4 + Zstd | `-uastc -uastc_level 3 -mipmap -mip_linear -linear` (linear transfer: brush data, not colour) |
| `assets/textures/cloudStudy.ktx2` | ETC1S | `-etc1s -q 255 -comp_level 4 -mipmap -mip_linear -linear` |

Over HTTP the app starts with 1×1 neutral stand-ins and swaps these in (`loadPigment`, `cloudsUniform`). If a load fails it paints the texture on the CPU. Over `file://` (`Vesper.html`) the CPU generators run as before.

## Occluded light volumes (Colab)

1. `node scripts/baking/export-district-lights.mjs` writes `/tmp/vesper-baking/district-lights.json.gz` (about 1 MB). It holds the lamps and solids that `bakeSpill` sees, plus the CPU bake as a reference.
2. Open `scripts/baking/bake_vesper_lighting.ipynb` in Google Colab. Choose Runtime → Change runtime type → T4 GPU, then Run all, and upload the `.json.gz` when asked.
3. Unzip the downloaded `vesper-lighting.zip` into `assets/lighting/`. This replaces `manifest.json` (it now says `"baked": true`) and adds `cityLight.bin.gz` and `laneLight.bin.gz`.

`src/spill.js` always runs the CPU bake first, so frame 0 is lit. Over HTTP it then swaps in the baked volumes, but only if the manifest says `"baked": true` and the grid sizes match.

## Verify

```
npm run build && npm run check && node scripts/baking/check-lane2.mjs
```

`check-lane2.mjs` writes its screenshots and diff images to `/tmp/vesper-baking/compare/`.
