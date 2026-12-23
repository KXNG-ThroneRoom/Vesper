# Performance measurements

Runs on a hosted runner from `.github/workflows/perf-measure.yml` when `perf/measure` is pushed. Game code is unchanged: `measure.mjs` bundles `src/main.js` with the audit hooks, and `inpage.js` switches parts of the frame on and off.

`node tools/perf/measure.mjs <mode> <out>`, where mode is `base`, `base1080`, `geo`, `fx`, `groups`, `cull`, `cpu` `boot` or `count`. The Linux job has no GPU: only its counts and script times are meaningful.

Each frame ends in a one-pixel read, so GPU work is counted. Every configuration is compared with the full frame inside the same round, the order changes each round, and `control` is the full frame measured twice. A virtual GPU ranks costs; it does not predict the frame rate on a real PC.
