// Landing run-out (flight tune 2026-12). node test/landing.mjs
// Lands the courier out of a glide the way main.js landHere() does, keys released, and logs the
// horizontal speed and height every 0.1 s. FOOT=/path/to/foot.js (with OLD=1 for the old hand-off:
// horizontal speed capped at 9, no sink carried) measures another copy. Asserts no tunnelling.
import * as T from 'three'
import {strict as assert} from 'node:assert'
import {architecture} from '../src/architecture.js'
const {createFoot, groundBelow, HIP} = await import(process.env.FOOT || '../src/foot.js')
const old = !!process.env.OLD

const scene = new T.Scene()
const {world} = architecture(scene, {})
scene.updateMatrixWorld(true)
// [label, glider position, yaw, speed, pitch]
const CASES = [
  ['quarter street, braked skim 3 m up', [-2, -320.5, -20], 0, 10, -0.08],
  ['quarter street, F from 12 m at 20 m/s', [-2, -311, -20], 0, 20, -0.15],
  ['terrace roof, sink-landing at 14 m/s', [0, 1.5, 8], 0, 14, -0.2],
]
for (const [label, at, yaw, speed, pitch] of CASES) {
  const p = new T.Vector3(...at), g = groundBelow(world, p, 30)
  if (!g) { console.log(label, ': no ground below'); continue }
  const foot = createFoot(world)
  const hs = old ? Math.min(speed, 9) : Math.min(speed * Math.cos(pitch), 12)
  const vs = old ? 0 : Math.max(-7, Math.min(0, speed * Math.sin(pitch)))
  const v = new T.Vector3(-Math.sin(yaw) * hs, vs, -Math.cos(yaw) * hs)
  foot.enter(new T.Vector3(p.x, p.y - HIP, p.z), yaw, {air: g.d > HIP + .6, v})
  const log = []
  let prev = foot.feet.clone(), dist = 0, tLand = null
  for (let i = 0; i <= 240; i++) {
    if (i % 6 === 0) log.push(`${(i / 60).toFixed(1)}s ${foot.state[0]} v${foot.speed.toFixed(1)} h${(foot.feet.y - (p.y - g.d)).toFixed(1)}`)
    const ev = foot.update(1 / 60, {})
    if (ev === 'landed' && tLand === null) tLand = (i + 1) / 60
    const c = foot.feet.clone(); c.y += 1
    const pc = prev.clone(); pc.y += 1
    assert.ok(!(c.distanceTo(pc) > 1e-4 && world.cast(pc, c, .05)), 'tunnelled at ' + i)
    dist += Math.hypot(foot.feet.x - prev.x, foot.feet.z - prev.z)
    prev = foot.feet.clone()
  }
  console.log(`${label}: touchdown ${tLand ?? '-'} s, travelled ${dist.toFixed(1)} m, final ${foot.state} ${foot.speed.toFixed(2)} m/s`)
  console.log('  ' + log.slice(0, 22).join(' | '))
}
