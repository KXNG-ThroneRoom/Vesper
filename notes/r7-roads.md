# r7-roads — tunnels, a connected network, timetabled traffic

Files: `src/roads-net.js` (the network as data: roads, bores, lanes, connectors, routes, the
timetable, `tunnelAt`, `carsAt`), `src/roads.js` (decks, tunnels, portals, spiral, junction,
customs, cars, lights, the carve), `src/collision.js` (`voids`), `src/paint.js` (one `// r7-roads`
block: asphalt, tile, concrete, sodium light in the bores), `src/score.js` (tunnel acoustics and
traffic voices, `// r7-roads`). Hooks marked `// r7-roads` in `src/architecture.js` (deck tags,
`carveTowers`) and `src/main.js` (`roadClock` for the audio). Tools in `tools/r7/`.

## The network (world metres; y is the deck)

| Road | Lanes | Route |
|---|---|---|
| Meridian Way | 2+2 | hidden far end (−600,−150,−302) → closed far portal in tower (−604,−293) at x −562 → West Alley along z −302 → customs post at x −232 → **Hotel Bore** x −151 → −19 (132 m) → the well, Well Junction at (28,−296) → canyon curve (78,−252), (150,−234), (212,−250) → lane drop (kerb lane merges, 178→214) → E1's south face (222,−281) |
| Undercroft | 1+1 | **E1 Bore** z −281 → −341 at x 222, y −150 → **Foundry Spiral**: centre (249,−378), radius 27, 4¾ laps, −150 → −226 (16 m a lap, about 9 %) → along E1's north face → **T2 Bore** x 156.5 → 77.5 at z −344, y −226 → the r5 line (0,−344), (−80,−372) → Courts Run z −425 → closed far portal in tower (−616,−417) at x −573 |
| Belfry Cut | 1+1 | hidden far end (28,−80,−850) → closed far portal (28,−814) → North Run climbing −86 → −106 → **T1 Bore** z −408 → −364 → over the well → **T3 upper bore** z −234 → −186 (y −116 → −112) → **T7 upper bore** x 44, y −108 → **Gate Bore** (tower (42,−22)) → closed far portal at z 117 |
| Market Spur | 1+1 | Well Junction (south side of Meridian) → 10 % ramp → **T3 lower bore** (x 22, y −146.5 → −143) → **T7 Bore** x 35 → Gate lower bore x 44, y −140 → closed far portal at z 117 |
| T3 interchange | — | lit bays in both T3 bores; cars leave one bore into a bay and come out of a bay in the other (the ramp itself is hidden inside the tower) |

Fifteen bores: 10 flyable (Hotel, E1, T2, T1, T3 ×2, T7 ×2, Gate ×2) and 5 closed far portals
beyond the flight bounds. Every road end leads into a tunnel; no road stops at a wall.

Junction: the Well Junction is a signalised T. Eastbound right turns into the Spur use an
auxiliary lane (x −30 → 62), westbound left turns cross the eastbound lanes. Two signal stages on
a 40 s cycle (Meridian 0–21 s, Spur and the left arrow 25–36 s, amber 3 s, all-red between).

## Tunnels and voids

Section: 1+1 bores 14.6 m clear between the tiled walls, walls 7.2 m, vault crown 11.2 m;
2+2 (Hotel Bore) 21.2 m wide, crown 12.2 m. Jet fans and lane signals hang above 9.3 m, so the
clear envelope is about 14 × 9 m (21 × 9 m in the Hotel Bore). Lining: dark dado, glazed cream
tile, a lamp cove with sodium luminaires every 6 m on both walls, ribs every 12 m, a raised
safety walk each side, SOS niches with a lamp, lane-control signals, jet fan pairs every 45 m.

Portals: a hood (the lining carried 5.7 m out of the face, louvred soffit, heavy lip), three
stepped arched rings of voussoirs on jambs, a brass keystone, a stone panel, Deco pylons with
lamps, and a lit name board.

Carve: each bore is an oriented, sloped box (`BORES`: centre, heading, half length = half bore +
5.4 m, half width = clear + 0.45 m, floor/crown). `carveTowers()` patches every painted material
whose meshes meet a bore with a discard inside those boxes (cheap AABB early-out); the roads'
own material (`ROADS` define) is never carved. Anything proud of a tower face within 5.4 m (piers,
balconies, banners) is cut too, and the hood hides the cut edge. No building moves or changes
size.

Collision: `collision.js` exports `voids`. A solid box that meets a void is flagged; a contact
with it is dropped while the sphere's centre is inside a void (or within 3.2 m of a mouth, along
the bore). The lining (tagged `userData.lining`) is exempt from burial inside the voids and keeps
finer faces, so the tunnel walls and vault stay solid. The train loop's West Tower bore (x −274…
−262, y −42…−26, z −384.5…−329.5) has a void in the same form.

## Traffic model

Stateless, on the GPU. A car is a phase on a route; its position is a texture lookup at
`fract(phase + clock/T)`.

- Tracks: one polyline per lane and direction, plus connectors (junction turns, lane changes,
  the lane drop, bays). Each track has one speed profile (cruise per lane, the curvature limit
  for 2.3 m/s² lateral, slow zones at the customs, junction, lane drop and bays, then
  acceleration 1.6 and braking 2.4 m/s²). Every car on a track uses it, so gaps hold.
- Routes (16): closed loops through the network, each with one hidden return between two far
  portals that pads it to P/k (P = 1200 s), so the whole city repeats every 20 minutes.
- Timetable: `network()` walks each route forward and books every car on every track it uses
  (headway from car lengths + 3.2 m at the slowest speed on the shared stretch), at every crossing
  (3.4 s) and against the signal stage at each stop line. Periodic clashes are checked modulo
  P/lcm(k₁,k₂). The result: 271 cars, no overlaps, platoons and gaps, queues that brake into the
  junction and pull away on green.
- Second texture per route: distance travelled (wheels spin), indicator (from 4 s before a turn,
  lane change or bay to its end; 1.6 Hz), braking (brake lamps brighten), speed.
- Models: streamline sedan, cab (chequer band, roof lamp), motor coach (lit windows, roof marker
  lamps), delivery van. Lamps: head, tail/brake, markers, four indicators.
- Lights: one additive instanced quad for road, tunnel and portal lamps, junction signal heads
  (state from the same 40 s cycle the timetable uses), car lamps and their wet streaks.
- `carsAt(clock, near, r)` gives the CPU the same positions (used by the audio).

## Acoustics (score.js)

`tunnelAt(x,y,z)` gives 0 outside, rising to 1 a few metres inside a mouth. In a bore: a send
from the city's diegetic bus (and a little of the record) into a convolver with a synthetic IR
(12 discrete early reflections 9–88 ms, a dense 1.1 s tail warmed toward the low mids, its own
noise so the score's random stream is unchanged), a 190 Hz +3.5 dB body, a 70 Hz high-pass and a
3.8 kHz top; the rain, wind and chasm fall away (×0.15–0.3) and the city bus darkens. Traffic:
three voices on the nearest cars (tyre roar band-passed by speed and approach, engine rumble),
plus a bed for the rest; louder in a bore. All changes steered over 0.35–0.6 s.

Measured with `node audio.mjs --r3 --only climb,works,tunnel` (new `tunnel` scenario: along
Meridian through the Hotel Bore at 10 m/s, and the same with the tunnel muted):

| | open road | mouth | inside | west alley | peak |
|---|---|---|---|---|---|
| tunnel | −19.3 | −20.2 | −18.4 | −19.6 LUFS | 0.586 |
| tunnel muted | −19.3 | −21.0 | −19.7 | — | 0.541 |

Inside a bore the highs drop from −22 to −38 dB of total, the lows rise; overall +1.3 LU over the
muted run, no samples over 0.75. The climb and works bands are unchanged against integrate/r7
(identical to 0.0 LU, peak 0.768 with the same 2 samples over 0.75 as before).

## Cost

Draw calls: 3 for all the roads (deck batch, cars, lights), as in r5. Deck batch about 65k
quads (130k triangles). 271 cars, 861 static lamps (the bake gets those `lampFilter` keeps).

Measured against integrate/r7 (tools/r7/bench.mjs, median of 40 frames with a read-back, two runs
each; boot = page load to ready, headless Chrome on this Mac):

| view | before | after |
|---|---|---|
| opening | 13.9–14.5 ms | 15.2–15.4 |
| chase | 12.7–12.8 | 13.1–13.6 |
| aerial | 16.6 | 17.5–17.6 |
| canyon | 10.4–10.5 | 11.0–11.1 |
| Meridian west mouth | 8.9–9.0 | 10.4–10.5 |
| spiral | 6.7–6.8 | 8.9 |
| inside the Hotel Bore | 8.4 | 10.2 |
| boot | 3059–3126 ms | 3387–3396 ms |

Boot is +270–330 ms in the page, about +370 ms of CPU in node (`architecture()`), over the
+250 ms budget: deck build ~75 ms, timetable ~40 ms, traffic tables ~20 ms, the rest collision
(lining faces, carved-solid flags) and the carve patch. Frame time is +0.5–1 ms in open views and
up to +2 ms where the spiral or a bore fills the screen (more geometry, the carve's discard).

## Known problems

- Tunnel vaults read grey and flat; the stone paint is not a sprayed-concrete look.
- The T3 interchange ramp is hidden inside the tower; only its bays show.
- The Spur's deck meets Meridian's south edge with a square corner, no splayed kerb.
- Lamp pools on open decks were removed (they read as dark rectangles); open roads rely on the
  light bake.
- No bus stops (coaches only run through).
- A route's cars change lanes only at fixed places (the aux lane, the lane drop).
