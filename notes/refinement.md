# Refinement backlog

Round 7 is the last round of new content. After it, work is refinement only. Every known problem lives here so nothing gets lost. Lanes add items here, and an item comes off only when a render or test shows it fixed.

## 1. Flight traversal (top priority)
Flying is the main way to move, so it must be seamless.
- Narrow passages between buildings: gaps too tight to fly comfortably. Survey them all (gap width versus glider clearance) and fix them by widening lanes or opening a clear way. This needs the building-move pipeline.
- Spacing pass: civic notes list five buildings with awkward spacing. The tightest is the 31 m gap between the Exchange and the tower east of it (`notes/r6-civic.md`).
- Auto-fly paths that skim walls, and the abrupt recovery turn (TECH-NOTES "Auto fly").
- Tunnels (r7 roads): confirm comfortable fly-through and camera clearance.

## 2. Look of the city
- Undercity: blocky figures up close, washing reads as rectangles from 30 m, the Heap's outer edge is too regular, and it lacks grime and smog (soot brick, smoke from every chimney, haze), which the Birmingham reference depends on.
- The floor lit by its own lamps: progressive occluded light bake (r6 light lane).
- Civic: the white stone is too bright and flat against the painterly towers. The bank's side walls and the Collegium's north range are plain, and the bridge arch is thin at route distance.
- Chongqing depth: one deck so far. It needs stacked levels, streets along tower faces, and traffic at several heights at once.
- Eye: the brass looks orange and plastic up close, and the clock hands are lost behind the ball.
- Billboards: small ones are illegible at circuit distance, and shabby ones go dark during dead spells.
- Rain: drips read only in motion, the dry patch under a bridge ends in a straight line, and ripples are hidden by mirror reflections in stills.
- Glider: motion is subtle in calm air, and rain on it reads mostly as sheen at chase distance.
- Cabs and figures are faceted everywhere, not just in the Undercity.

## 3. Systems and tech
- Moving objects (cars, trains, glider) neither shelter rain nor cast shadows.
- The searchlight has no occlusion inside its cone.
- Billboard sites must be re-run after every geometry change (`tools/eye-sites2.mjs`).
- Rain patches paint materials at a fixed anchor line in `paint.js`. If that line changes, wet ground silently turns off (`dataset.rainDry` reads 0).
- The Colab light bake is off (`baked:false`) until geometry locks.
- Boot time: one long synchronous build task. Measure it after round 7.
