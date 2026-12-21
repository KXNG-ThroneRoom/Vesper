// Grapple (2026-12). node test/grapple.mjs
// From every authored walking start, planGrapple must find a straight climb of at least MIN m, its
// whole column clear of geometry at the courier's sweep radius, and a clear point at the top for
// the cape to open (pilot.launchFrom accepts it). Under a low ceiling it refuses; under a higher one it
// stops short of it.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'
import {AREAS} from '../src/walk.js'
import {createFoot} from '../src/foot.js'
import {planGrapple, GRAPPLE} from '../src/grapple.js'

const scene = new T.Scene()
const {world} = architecture(scene, {})
scene.updateMatrixWorld(true)
const foot = createFoot(world)
const pilot = createPilot(new T.PerspectiveCamera(), new T.Group(), world)
for (const a of AREAS) {
  foot.enter(new T.Vector3(...a.start), a.yaw)
  const f = foot.feet.clone(), p = planGrapple(world, f, a.yaw)
  assert.ok(p.rise >= GRAPPLE.MIN, a.id + ': refused (' + p.reason + ')')
  const lo = new T.Vector3(f.x, f.y + 0.3, f.z), hi = new T.Vector3(f.x, f.y + p.rise + 1.9, f.z)
  assert.ok(!world.cast(lo, hi, GRAPPLE.BODY), a.id + ': column blocked')
  assert.ok(pilot.launchFrom(p.launch, a.yaw, GRAPPLE.PITCH), a.id + ': no glide at the top')
  console.log(`${a.id}: rises ${p.rise.toFixed(1)} m, hook bites ${p.bite} at ${p.anchor.y.toFixed(1)}`)
}
// Under a roof: the real world plus a flat slab `gap` m over the Old Quarter start. A slab 5 m up
// leaves no headroom (refused); one 20 m up stops the climb short of it, the hook biting the stone.
const q = AREAS.find((x) => x.id === 'quarter')
foot.enter(new T.Vector3(...q.start), q.yaw)
const f0 = foot.feet.clone()
const slab = (gap) => ({ cast(p, r, rad) {
  const y = f0.y + gap - rad, hit = world.cast(p, r, rad)
  if ((p.y - y) * (r.y - y) >= 0 || Math.abs(p.x - f0.x) > 30 || Math.abs(p.z - f0.z) > 30) return hit
  const t = (y - p.y) / (r.y - p.y)
  return hit && hit.t < t ? hit : { t, normal: new T.Vector3(0, -1, 0) }
} })
assert.equal(planGrapple(slab(5), f0, q.yaw).reason, 'headroom', 'a 5 m ceiling must refuse')
const p20 = planGrapple(slab(20), f0, q.yaw)
assert.ok(p20.rise >= GRAPPLE.MIN && p20.rise <= 20 - GRAPPLE.HIP - GRAPPLE.ROOM + 1e-6 && p20.bite === 'stone', 'a 20 m ceiling stops the climb short')
console.log(`slab 5 m: refused; slab 20 m: rises ${p20.rise.toFixed(1)} m, hook bites ${p20.bite}`)
console.log('grapple ok')
