# r5-cloth — flags and banners that read from the glide (Claude, 2026-12-17)

Owner: "I also asked for flags and banners hanging off of buildings that I never got." Round 4's 55 pieces
were real but too small to notice at flight distance. This round makes the cloth unmistakable.

## Files
- `src/banners.js` (owned): new builders `greatBanner`, `gonfalons`, `flagstaffs`, `streamerMast`, `festoon`,
  `finial`; new drape mode 5 (great banner) and a long-streamer branch in mode 3; heraldry designs 8–14,
  hem shapes (pointed / swallowtail / square, gilt tassel fringe), floodlight lamps and gilt sheen in the
  lamp splice; all new placements. The r4 procession row of six small banners is replaced by four great ones;
  r4 rooftop flags are enlarged (h 15–19 m, 6–7 × 3.4–3.9 m). Everything else from r4 is unchanged.
  Imports `circuit` (district.js) and `stops` (stops.js) read-only, to place streamer masts near the route
  and away from atlas places.
- `test/cloth.mjs` (owned): new cluster minimums, mode-5 reach, per-piece vertex ranges, and a new check that
  flies every atlas course (both modes, as test/courses.mjs does) and keeps it ≥ 3 m from the reach of every
  r5 piece. Offenders are named (kind, site, course, point).
- `tools/cloth-*.mjs` (new probes): `sites` (faces the forward-looking glider sees from the circuit),
  `gaps` (facing walls for festoons near the circuit), `face`/`flat` (relief map of a face), `pick` (what a
  pixel of a posed view hits), `probe` (stats, `-v` placement reasons, `-k kind` list), `dump` (piece
  bounding boxes), `route-views` (posed views along the circuit for tools/shot.mjs).
- No shared files touched. `architecture.js` hook is r4's (line 79), unchanged. paint.js/bus.js untouched;
  the cloth still splices into the paint shader at the same five points.

## What's there (144 pieces; 89 new or rebuilt)
- **20 great banners** (mode 5), 6.5–11 m wide, 30–92 m long, gilt bar on stand-off brackets with stepped
  Deco finials and a lit pediment, two floodlights each below the hem:
  procession towers (4: petrol crest banners on the lee face, oxblood evening-star banners on the windward
  face; they frame the Terrace view), the hotel's flank bays (2, the far focus of the Terrace view),
  under the terrace (1), Lyric west face (3 petrol "rising sun" swallowtails), Belfry west face (2),
  the void face east of the low turn (2), lower town and the high turn (3+1), and one on each rich tower's
  west face (Halcyon, Corvin 92 m, Solace).
- **Heraldry (invented)**: the Vesper crest (gilt roundel under a fan of rays, eight-point evening star over
  a chevron V, stepped head bands, nested chevrons to a fringed point); the evening star cradled in a
  crescent with stepped bars and a lozenge chain; chevron cascade; rising sun; gonfalon ziggurat + star;
  pennant stripes; facade flag star + chevron.
- **13 raked flagstaffs** (7 m staffs at 31°, finials, wall lamp) in rows on lee faces only — every staff is
  checked so the fly is in free air for every heading the wind can take; **16 gonfalons** on 4.8 m poles
  (face along the street, a wall lamp to one side lights one face and glows through the other).
- **14 streamer masts / 26 pieces** on tower tops and setbacks (y ~120–300): a 3.2 × 14–17 m swallowtail and a
  1.6 × 22–30 m tapered streamer each, ivory/oxblood/gold/petrol, nearest the circuit first.
- **20 festoons** (291 pennants, 0.9 × 1.3 m) with lamp bulbs that ride the cord as it swings, across the
  mid and lower streets beside and below the circuit; 8 rooftop flags enlarged.

## Motion
Vertex shader only, from `clock` + the shared wind. Great banners: belly off the wall when the air pulls
(lee faces), pressed flat when it pushes, never closer than 0.45 m toward the wall; long waves roll down from
the bar (λ = 0.3 L, two harmonics, speed up in gusts), vertical pleats breathe, the hem slides a little
downwind. Folds rake the floodlight (normals from finite differences; fold shading 0.3). Streamers (L > 5 m):
shorter, faster waves growing to the tail plus a snapping second harmonic and a slight vertical twist; flags
unchanged below 5 m.

## Cost
**Draw calls: 2** (unchanged: one cloth mesh, one halo mesh). Cloth mesh 90.7k vertices / 99.6k triangles
(r4: 19.8k / 17.7k); 290 halos (r4: 30). Fragment cost unchanged in kind (designs are branches on a
per-vertex id). Startup: architecture() 1.4–1.6 s in node (r4 run: 1.3 s).

## Evidence
- Tests (all pass): build, cloth (route ≥ 12.3 m, stops 7.5 m, auto-fly nodes +0.2 m beyond half clearance,
  atlas courses ≥ 4.5 m from r5 pieces, 0 hems upwind, flags 0.0° off the wind), flight, district, route,
  auto, courses, map, dive, walk, check-browser (desktop, mobile, file://: no errors).
- Renders under `/Users/amirtbz/projects/Vesper/after/r5-cloth/`:
  - `compare-terrace-r02.jpg` (before | after: Terrace; circuit r02), `compare-r08-r13.jpg`,
    `compare-r14-r15.jpg` — before/after pairs; all 16 circuit views in `before/r00..r15.jpg` and
    `after/r00..r15.jpg` (tools/cloth-route-views.mjs 16).
  - `passes.jpg`: flight-script passes (`after/pass-lee.jpg` launch glide, `after/pass-lyric.jpg` close pass
    in front of the Lyric banners) and posed Belfry / Corvin views.
  - `motion-pairs.jpg`: procession banners and a streamer mast at clock 40 and 41.5 s (`after/motion-*`,
    `after/streamers-*`).

## Known problems
- Posed shots: the second view of an identical pose can come out with a different camera (lens drift /
  stale frame in tools/shot.mjs); the motion pairs are from the same pose but the camera moves slightly.
- Several towers' crowns are visual-only (not in collision); streamer masts are placed on collision roofs, so
  some stand on setbacks partly hidden by the tower above and read only from certain sides.
- Teal is now a deeper petrol for great banners, but floodlit bottoms still run a little hot/saturated.
- The rich-tower banners are mostly seen from Auto fly and the Upper Reach courses, rarely from the guided
  circuit; the circuit's high turn (r04–r06) still shows little cloth.
- The club tower's south face was rejected by the relief check (balconies); no banner there.
- Test reach for great banners is conservative (3.2 m + 4 % of length off the wall on every face); the
  windward ones barely move, so a few placements were trimmed more than they need.

## Critique
The Terrace view now has a frame: petrol crests left, oxblood stars right, the hotel's pair dead ahead — the
cloth is the first thing you read, and the procession banners visibly breathe off the lee wall. The Lyric
pass is the best single moment (glider in front of three floodlit swallowtails). Crests are legible within
~120 m; beyond that the banners read as lit vertical strokes with chevrons, which is right for the skyline.
Streamers against the red sky are honest silhouettes but small; a lit gold streamer on Corvin's crown would
carry the high wind better. Festoons work as texture over the lower streets rather than as features.
