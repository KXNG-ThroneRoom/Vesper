// Turn feel (flight tune 2026-12). node test/turns.mjs [--json]
// Open-air manual flight (no collision world), 60 fps. For cruise, boost and air-brake speeds:
// steady turn radius, time to 90% of the full turn rate from wings level (bank in), time for the
// turn rate to fall under 10% after the key is released (bank out), heading carried past release,
// the chase camera's lag behind the heading, its worst angular acceleration, and the biggest jump in
// that acceleration from one frame to the next (a jolt check). Prints a table.
// PILOT=/path/to/pilot.js measures another copy of the flight model.
import * as T from 'three'
const {createPilot} = await import(process.env.PILOT || '../src/pilot.js')

const FPS = 60, dt = 1 / FPS
const deg = (r) => r * 180 / Math.PI
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function trial(name, base) {
  const camera = new T.PerspectiveCamera(62, 1.6, 0.24, 4600), root = new T.Group()
  const pilot = createPilot(camera, root, null)
  pilot.launchFrom([0, 300, -700], Math.PI, 0) // heading +Z, clear of the soft bounds
  for (let i = 0; i < 8 * FPS; i++) pilot.update(dt, { ...base })            // settle to trim speed
  const v0 = pilot.speed
  const yaws = [], cams = [], speeds = []
  const camDir = new T.Vector3()
  const sample = () => {
    yaws.push(pilot.yaw); speeds.push(pilot.speed)
    camera.getWorldDirection(camDir); cams.push(Math.atan2(-camDir.x, -camDir.z))
  }
  sample()
  const HOLD = 5 * FPS, REL = 3 * FPS
  for (let i = 0; i < HOLD; i++) { pilot.update(dt, { ...base, turn: 1 }); sample() }
  for (let i = 0; i < REL; i++) { pilot.update(dt, { ...base }); sample() }
  const rate = yaws.slice(1).map((y, i) => Math.abs(wrap(y - yaws[i])) / dt)
  const full = Math.max(...rate.slice(0, HOLD))
  const tIn = rate.findIndex((r) => r >= 0.9 * full) / FPS
  const tOut = rate.slice(HOLD).findIndex((r) => r < 0.1 * full) / FPS
  const carried = Math.abs(wrap(yaws[yaws.length - 1] - yaws[HOLD]))
  const vTurn = speeds[HOLD]
  // camera: angular velocity and acceleration of its heading
  const cr = cams.slice(1).map((c, i) => wrap(c - cams[i]) / dt)
  const ca = cr.slice(1).map((c, i) => (c - cr[i]) / dt)
  // the largest jump in that acceleration between two frames: a step here reads as a jolt
  const jolt = Math.max(...ca.slice(1).map((a, i) => Math.abs(a - ca[i])))
  const camLag = Math.abs(wrap(yaws[HOLD] - cams[HOLD]))
  return { name, speed: +v0.toFixed(1), speedInTurn: +vTurn.toFixed(1), rate: +deg(full).toFixed(0),
    radius: +(vTurn / full).toFixed(1), tIn: +tIn.toFixed(2), tOut: +tOut.toFixed(2),
    carried: +deg(carried).toFixed(0), camLag: +deg(camLag).toFixed(0), camAccMax: +deg(Math.max(...ca.map(Math.abs))).toFixed(0),
    camJolt: +deg(jolt).toFixed(0) }
}

const rows = [
  trial('cruise', {}),
  trial('boost', { boost: true }),
  trial('brake (slow)', { brake: true }),
  trial('precision', { precise: true }),          // held through the settle and the turn
  trial('precise+brake', { precise: true, brake: true }),
]
if (process.argv.includes('--json')) console.log(JSON.stringify(rows))
else {
  console.log('speed m/s | full rate deg/s | radius m | bank-in 90% s | bank-out 10% s | carried deg | cam lag deg | cam acc max deg/s2 | cam acc jump per frame deg/s2')
  for (const r of rows) console.log(r.name.padEnd(13), r.speed, '|', r.rate, '|', r.radius, '|', r.tIn, '|', r.tOut, '|', r.carried, '|', r.camLag, '|', r.camAccMax, '|', r.camJolt)
}
