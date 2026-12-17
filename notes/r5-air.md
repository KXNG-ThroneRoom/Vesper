# r5-air: aerial perspective and the district edge

Base: feat/phase2-combined (5005eb3). Owner's ask: distance, darkness, colour and perspective
should shift dynamically and realistically on a dive; the blue looked wrong from height; the
district needs a clear boundary.

## What it does

- **One banded air model** (`src/bus.js`, section 2, `busAirQ`/`busAir`/`busVeil`). The old
  camera-aware hacks (low term, above-roofs, descent clearing, ridge) are gone. The air is ten
  height bands (floor y -325 to 820), each with a density and a colour, integrated front to back
  along the view ray (midpoint rule per clipped band). So a look down a shaft passes through
  every band below the eye, a level look stays in one band, and nothing depends on where the
  camera is except the ray itself. No pops on a dive.
  - Bands: amber gloom at the floor, dark umber-petrol low city, petrol-plum mid city, warm
    ember just under the deck, thin cold violet above it.
  - Direction-aware: air high up is brighter toward the sky's glow (`busGlowAt`), darker away.
  - Mid-level teal cast removed; a narrow luminous petrol only for near-level looks in the
    mid bands (it is what keeps the Terrace bridge-arch haze).
  - `busVeil` takes contrast and saturation first, then mixes to the air colour: far masses
    flatten and grey toward the air, near keep their ink.
- **District veil** (`busOut`): the length of the ray outside the flight bounds (xz) adds a
  thick dark veil, quantised in paint.js into 4 stepped value planes (stage flats) so the
  outskirts fall back as flat silhouette layers.
- **Cordon beacon masts** (`src/outskirts.js`, `cordon()`): 13 slender Deco mooring masts 32 m
  outside the flight bounds (4 corners, 3 west, 3 east, 3 north; south is the existing
  skyline wall), floor to y 522: red lamp galleries every ~140 m with halos on the inner face,
  a lit lamplight slot up each inner face, lantern and needle poking through the cloud deck.
  Sites were checked against the collision columns. No collision.
- **Cloud deck** (`src/clouds.js`): cool moonlit crowns above (rose/mauve/dusk palette), long
  thin wind-combed painted strokes instead of airbrush, warm city glow through the deck when
  looking down from inside it, cooler looking up.
- **Canyons** (`src/lighting.js`): ink loses its blue low down (petrol, not teal).
- **Halos** (`src/paint.js` halo()): additive light now fades by `1.-busAir(centre,d).a`, per
  the bus contract; distance cull loosened so the cordon lamps carry.
- **Floor-up**: the sky slot is a thin bright red crack (`busCrack`), added in `sky()` only.

## Files touched (all edits marked `// r5-air`)

- `src/bus.js`: side fill (l.68), `busCrack` (l.78-81), section 2 rewritten (l.82 on),
  street-fog start depth (l.170).
- `src/clouds.js`: palette (l.110), wisps (l.169), inside-deck tint (l.177), strokes (l.241).
- `src/lighting.js`: l.70-75.
- `src/outskirts.js`: import (l.2), call (l.13), `cordon()` (l.229 on).
- `src/paint.js`: **sky() one line, l.155 (`c+=busCrack(d)*pit;`), sky lane's function**;
  fog section l.486, 603-701; halo l.715, 723.
- `Vesper.html`, `index.html`: build output.

## Draw calls

+1 (the outskirts group now has a halo mesh for the cordon lamps). Mast geometry joins the
existing outskirts instanced box mesh.

## Evidence (`/Users/amirtbz/projects/Vesper/after/r5-air/`)

Before/after pairs, left before, right after:
- `BA-problems.jpg`: p1-high, p2-mid, Terrace, floor-up.
- `BA-dive-down.jpg`, `BA-dive-level.jpg`: y 780, 500, 300, 100, -100, -250, -320.
- `BA-edges.jpg`: approach to each edge and the two north corners.
- `BA-masts.jpg`: the cordon from inside, along each edge, and from above the deck.
- `BA-deck.jpg`: above, inside and below the deck.
Single frames in `before/` and `final/`.

## Known problems

- Deck strokes from straight above (dive780-down) still read slightly furry/streaky rather
  than loaded brush; a sky-lane pass on the dome may want a matching stroke here.
- (Fixed in the follow-up below: floor-up slit, deck strokes, darkness, teal street fog.)
- The teal street fog on the floor (R3, commit e23a44d) is kept, now only below y -262.
- Dive -250-down is much darker than before; lamp pools carry it, but it may be too dark on
  a dim screen.
- Hanging inverted silhouettes in far skyline views exist in the baseline too; not fixed.
- The masts read clearly near the edge and from above; from mid-district they are thin lines
  with red dots, which is the intent but not a strong landmark.

## Art critique

The dive now reads as a descent through air: cold above, ember under the deck, plum-dark
mid city with warm windows, a closing amber gloom at the floor. The mid-level teal is gone and
the Terrace is close to the baseline. The deck is the weakest part: better than airbrush, but
the strokes are mechanical. The edge is legible from near and from above; from far inside it
relies on the veil more than the masts.

## Follow-up fixes (lead review)

The sky lane was cancelled, so the deck is matched to the current dome.

- **Floor-up slit** (`busSlit` in `src/bus.js`, replaces `busCrack`; `sky()` in paint.js now
  has the single line `c=mix(c,busSlit(d,c),pit);` in place of the old busPit mix, crack and
  smoulder lines). The dome's own paint shows through, desaturated by the haze, brightest at
  the zenith core and falling off into the dull pit veil toward the walls. No flat fill.
- **Deck strokes** (`src/clouds.js`): the thin combed dabs and the fine bristle are gone. The
  crowns take a few broad strokes (~70 m across, ~170 m along the wind), their values grouped
  into crown, body and trough with soft edges, like the dome. Inside-deck wisps lean in broad
  sweeps instead of fine streaks.
- **Darkness**: the two lowest air bands are lifted to a warm amber-umber gloom, with a little
  more density so visibility still shortens with depth. Median luma vs the pre-r5 baseline
  (0-255): dive -250 down 33 to 28 (0.85), level 35 to 27 (0.77); floor-up 0.98; Old Quarter
  floor 0.86; market 0.86; dive -100 level 0.78.
- **Street fog**: the teal is gone. `busStreet(d,dyn)` in `src/bus.js` is the one warm floor air
  (umber near, amber far, fading up the walls into `busPit`, which is also warm now). paint.js
  and greenery.js call it; clouds.js `pitHaze` is kept equal to `busPit`.
  Cross-lane: `src/greenery.js` one line (marked `// r5-air`) now calls `busStreet`.

Evidence: `after/r5-air/BA2-problems.jpg`, `BA2-dive-down.jpg`, `BA2-dive-level.jpg`,
`BA2-floor.jpg`, `BA2-deck.jpg`, `BA2-edges.jpg` (left before r5, right after the fixes);
frames in `after/r5-air/final2/`.

Remaining: the slit is still the shape the wall silhouettes cut (stair-stepped tower
outlines are geometry); the deck crowns are smooth and a little pale/lilac; the walls on the
floor are still blue-lit by the surface lighting, only the air is warm.
