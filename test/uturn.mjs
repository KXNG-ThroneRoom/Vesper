// U-turn (flight tune 2026-12). node test/uturn.mjs
// In the Old Quarter tram avenue (a 12 m canyon), in open air and in the launch canal: pilot.uturn()
// must start, turn the heading 180°, touch no wall, and hand back at the entry speed. In a tight slot
// between towers, with no room ahead or to the sides, it must refuse rather than fly into anything.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'

const scene = new T.Scene()
const {world} = architecture(scene, {})
scene.updateMatrixWorld(true)
for (const [label, at, pre, boost] of [['quarter avenue, cruise', [-1, -320, -36], 60], ['quarter avenue, boost', [-1, -320, -36], 50, true],
  ['open air', [0, 200, -300], 60], ['launch canal', [0, -10, -60], 30]]) {
  const cam = new T.PerspectiveCamera(62, 1.6, .24, 4600), root = new T.Group(), p = createPilot(cam, root, world)
  assert.ok(p.launchFrom(at, 0, .05), label + ': launch')
  for (let i = 0; i < pre; i++) p.update(1 / 60, {boost})
  const y0 = p.yaw, v0 = p.speed, a = p.position.clone()
  assert.ok(p.uturn(), label + ': refused')
  const kind = p.turnabout
  let t = 0, graze = 0, climb = 0, prev = p.position.clone()
  while (p.turnabout && t < 6) {
    p.update(1 / 60, {turn: 1, climb: -1}) // keys wait until the manoeuvre ends
    t += 1 / 60
    if (root.userData.graze) graze++
    assert.ok(!world.cast(prev, p.position, 2.4), label + ': path through geometry')
    prev.copy(p.position); climb = Math.max(climb, p.position.y - a.y)
  }
  const d = Math.abs(Math.atan2(Math.sin(p.yaw - y0), Math.cos(p.yaw - y0)))
  console.log(`${label}: ${kind} in ${t.toFixed(2)} s, heading ${(d * 57.3).toFixed(0)}°, climb ${climb.toFixed(1)} m, wall frames ${graze}, speed ${v0.toFixed(1)} -> ${p.speed.toFixed(1)}`)
  assert.ok(Math.abs(d - Math.PI) < 0.02 && graze === 0 && Math.abs(p.speed - Math.max(v0, 10)) < 0.01, label)
}
// No room: in this slot between towers there is too little ahead to pull up into, and no room to the
// sides. (The avenue's old dead end is open now: src/avenue.js carries the vault on through it.) The request is refused and flight carries on untouched.
{
  const cam = new T.PerspectiveCamera(), root = new T.Group(), p = createPilot(cam, root, world)
  assert.ok(p.launchFrom([106, -259, -262], Math.PI, 0), 'tight-slot launch')
  const at = p.position.clone(), yaw = p.yaw
  assert.equal(p.uturn(), false, 'U-turn should be refused in the tight slot')
  assert.ok(p.position.equals(at) && p.yaw === yaw && !p.turnabout)
  console.log('tight slot: refused')
}
console.log('U-turn ok')
