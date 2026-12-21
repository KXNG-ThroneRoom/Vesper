# Landing sweep: what you see vs what you stand on

The courier can land and walk anywhere the collision world has flat ground (src/foot.js). `node test/sweep.mjs` checks every 1 m cell of the city from straight above. It compares the first surface the renderer draws (depth buffer, with every shader cut and discard) against the first collision surface. Transparent draws are ignored. Clusters smaller than 4 m² (lamps, finials, wires) are dropped. Output goes to `after/sweep.json` (clusters, worst first) and `after/sweep.png` (north up; red = ghost floor, cyan = fall-through, grey = matching ground, brighter = higher).

## Kinds of bad spot
- **Ghost floor:** collision is more than 1 m above anything drawn. The courier stands on air.
- **Fall-through:** a drawn surface sits more than 1.5 m above any collision. It looks walkable, but the courier sinks into it or drops through.

## First full run (build of 2026-12-21, feat/courier)
- About 765,000 m² of the footprint has standable collision.
- Ghost floors: 209 clusters, about 8,700 m² (about 1%).
- Fall-throughs: 1,478 clusters, about 35,000 m² (about 5%).

### Worst ghost floors
| Where (x, y, z) | Area | Gap | Likely cause |
|---|---|---|---|
| (−0.5, −32, −127), a band 450 m long | 3,477 m² | 9 m | A collision strip along the rail line with no drawn deck at that height. Check the rail or viaduct collision against `u.railFromWorld`. |
| (121, 329, −650) | 1,277 m² | 1.4 m | The airship's hull is collision at its rest pose, but the airship moves (src/blimp.js). |
| (145, −302, −425) and (142, −302, −445) | 656 m² | 4 m | Collision slabs low in the Undercity with nothing drawn. |
| (195, −289, −413) | 154 m² | 17 m | Same. |
| (−218 and −192, −313, −485) | 2 × 98 m² | 12 m | Long thin rails (1 m wide, 48 m long) in the Undercity. |

### Worst fall-throughs
- **Undercity ground, x −27…68, z −808…−462:** about 3,000 m² drawn about 3 m above the collision. Streets or roofs sit higher than their collision, so the courier walks sunk in to the knees.
- **Undercity west, (−62…−71, −265, −360):** about 450 m².
- **Building roofs and corners:** the cyan rings on most tower tops are statuary, finials and parapets with no collision. You can walk through them, which is minor but visible.
- **Crowds, stalls and tree canopies:** many small cyan specks. Expected; leave them.

## How to use it
Run it after any change to buildings or collision. The ghost floors above are the first fixes, because the courier can land on them. Moving objects (airships, the train, lifts, gondolas) need collision that moves with them, or none at all.
