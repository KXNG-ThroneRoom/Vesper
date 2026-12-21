// Vesper — feat/bump: the courier on foot bumps into the moving and small things of the Undercity
// floor that the collision world leaves out: people (standing, walking, sitting, asleep), the horse
// drays, handcarts, rickshaws and motorcycles on the labour lane loops, braziers, parked carts,
// barrels, crates and the works' ore tubs.
//
// Most of these are posed on the GPU from the scene clock, so their CPU positions are derived here
// from the same data the shaders read: the people mesh's instance attributes (src/undercity-life.js),
// the lane-loop time tables (src/labour-kit.js track) and UNDERCITY.props (src/undercity.js).
// Every shape is a vertical capsule (a segment on the floor plus a radius) or an axis-aligned box,
// with a height band. Fixed shapes and walkers' lines sit in an 8 m grid; lane vehicles are only
// posed when the courier is inside their loop's bounds. A query touches a handful of shapes.
//
//   createBump(scene, clock)   clock() returns the scene clock (u.clock.value).
//     .resolve(feet, vel, dt, state)   the push (a Vector3, horizontal) that takes the courier out
//                                      of whatever he overlaps, or null. It also takes the part of
//                                      vel that drives into a shape away, so he slides round it.
//     .near(feet)                      the shapes around a point (debug and tests).
import * as T from 'three'
import {UNDERCITY} from './undercity.js'
import {LABOUR} from './labour.js'
import {SAMPLES} from './labour-kit.js'

const RC = .3             // the courier's body radius against these (foot.js BODY is .32 for walls)
const TALL = 1.75         // feet to the top of his head
const CELL = 8, MAXPUSH = .45
const key = (i, j) => (i + 4096) * 8192 + (j + 4096)

// Vehicle footprints along the loop (metres from the vehicle's reference point; src/labour.js):
// [from, to, radius, lateral] per capsule.
function footprint(type) {
  if (type === 'dray' || type === 'coal') {
    const rear = -2.25, bed = type === 'coal' ? 2.6 : 3.4, horse = rear + bed / 2 + 2.9
    return [[rear - bed / 2 - .2, rear + bed / 2 + .1, .82, 0], [rear + bed / 2, horse - .9, .3, 0], [horse - 1.1, horse + 1.8, .45, 0]]
  }
  if (type === 'cart') return [[.3 - 1.85, .3 + 1.25, .6, 0]]
  if (type === 'rickshaw') return [[-.75 - .8, -.75 + 2.4, .72, 0]]
  return [[-.85, .95, .82, .5]]                                             // moto and its sidecar, one body
}

export function createBump(scene, clock = () => 0) {
  let ready = false, people = null, routes = [], stamp = 0
  const grid = new Map(), shapes = []
  const add = (s, x0, z0, x1, z1) => {
    shapes.push(s); s.mark = 0
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = key(i, j); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(s)
      }
  }
  const cap = (ax, az, bx, bz, r, y0, y1, kind, extra) => add({ t: 0, ax, az, bx, bz, r, y0, y1, kind, ...extra },
    Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r)

  function build() {
    ready = true
    // People of the Undercity floor: read back from the instanced figure's attributes.
    scene.traverse(o => { if (o.name === 'undercity-people') people = o.geometry })
    if (people) {
      const R = people.attributes.iRoot.array, A = people.attributes.iAnim.array, P = people.attributes.iPath.array
      const n = people.instanceCount
      for (let i = 0; i < n; i++) {
        const x = R[i * 4], y = R[i * 4 + 1], z = R[i * 4 + 2], yaw = R[i * 4 + 3], mode = A[i * 4]
        if (mode > 6.5 && mode < 7.5) continue                                   // riding a lift cage
        if (mode > .5 && mode < 1.5) {                                           // a walker: its whole beat
          const L = Math.max(A[i * 4 + 3], 1), dx = P[i * 4] * L / 2, dz = P[i * 4 + 1] * L / 2
          add({ t: 2, i, x, y, z, dx: P[i * 4], dz: P[i * 4 + 1], L, seed: A[i * 4 + 1], spd: A[i * 4 + 2], r: .3, kind: 'walker', y0: y, y1: y + 1.8 },
            x - Math.abs(dx) - .5, z - Math.abs(dz) - .5, x + Math.abs(dx) + .5, z + Math.abs(dz) + .5)
          continue
        }
        if (mode > 5.5 && mode < 6.5) {                                          // asleep: lying along local -x
          const c = Math.cos(yaw), s = Math.sin(yaw)
          cap(x - c * .3, z + s * .3, x - c * 1.5, z + s * 1.5, .3, y, y + .5, 'sleeper'); continue
        }
        const sit = (mode > 4.5 && mode < 5.5) || (mode > 7.5 && mode < 8.5)
        cap(x, z, x, z, sit ? .42 : .3, y, y + (sit ? 1.2 : 1.8), 'person')
      }
    }
    // Small solid things on the floor.
    for (const p of UNDERCITY.props || []) {
      if (p.k === 'slider') { add({ t: 3, ...p, kind: 'slider', y0: p.y, y1: p.y + p.h }, p.x + Math.min(0, p.dx) - p.hx - 1, p.z - p.hz - 1, p.x + Math.max(0, p.dx) + p.hx + 1, p.z + p.hz + 1); continue }
      if (p.hx) add({ t: 1, x: p.x, z: p.z, hx: p.hx, hz: p.hz, y0: p.y, y1: p.y + p.h, kind: p.k }, p.x - p.hx, p.z - p.hz, p.x + p.hx, p.z + p.hz)
      else cap(p.x, p.z, p.x, p.z, p.r, p.y, p.y + p.h, p.k)
    }
    // Lane-loop vehicles: one entry per loop, posed on demand.
    for (const r of LABOUR.routes || []) {
      if (r.name === 'canal') continue                                        // barges: on the water, out of reach
      const tr = r.tr; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y = 0
      for (const p of tr.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); y = p[1] }
      routes.push({ tr, y, box: [x0 - 6, x1 + 6, z0 - 6, z1 + 6], cars: r.types.map((type, k) => ({ phase: r.phases[k], parts: footprint(type), type })) })
    }
  }

  // A point on a loop at a fraction of its length (the shader's labG, linear between samples).
  function at(tr, sf, out) {
    const u = (((sf % 1) + 1) % 1) * SAMPLES, i = Math.floor(u), j = (i + 1) % SAMPLES, f = u - i, g = tr.gRow
    out[0] = g[i * 4] + (g[j * 4] - g[i * 4]) * f; out[1] = g[i * 4 + 1]; out[2] = g[i * 4 + 2] + (g[j * 4 + 2] - g[i * 4 + 2]) * f
    out[3] = Math.min(g[i * 4 + 3], g[j * 4 + 3])
    return out
  }
  const qa = [0, 0, 0, 0], qb = [0, 0, 0, 0], qc = [0, 0, 0, 0]

  const found = []
  // Shapes near (x,z) at clock t, posed: {kind, ax,az,bx,bz,r,y0,y1} capsules or {box} boxes.
  function gather(x, y, z, t) {
    if (!ready) build()
    found.length = 0; stamp++
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL)
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const c = grid.get(key(i, j)); if (!c) continue
      for (const s of c) {
        if (s.mark === stamp) continue
        s.mark = stamp
        if (y > s.y1 - .15 || y + TALL < s.y0) continue
        if (s.t === 2) {
          // walker (undercity-life.js mode 1): out along dir and back, fading out of sight at the ends
          const tt = t + s.seed * 97, T_ = s.L / s.spd, ph = ((tt / (2 * T_)) % 1 + 1) % 1, f = ph < .5 ? ph * 2 : 2 - ph * 2
          if (f < .04 || f > .96) continue
          const px = s.x + s.dx * (f - .5) * s.L, pz = s.z + s.dz * (f - .5) * s.L
          found.push({ kind: 'walker', ax: px, az: pz, bx: px, bz: pz, r: s.r, y0: s.y0, y1: s.y1, vx: s.dx * s.spd * (ph < .5 ? 1 : -1), vz: s.dz * s.spd * (ph < .5 ? 1 : -1) })
        } else if (s.t === 3) {
          const k = .5 - .5 * Math.cos(6.2832 * t / s.P + s.ph * 6.2832)
          found.push({ kind: s.kind, box: true, x: s.x + s.dx * k, z: s.z, hx: s.hx, hz: s.hz, y0: s.y0, y1: s.y1 })
        } else found.push(s.t === 1 ? { ...s, box: true } : s)
      }
    }
    for (const r of routes) {
      const b = r.box
      if (x < b[0] || x > b[1] || z < b[2] || z > b[3] || y > r.y + 2.6 || y + TALL < r.y) continue
      const tr = r.tr
      for (const car of r.cars) {
        const s0 = tr.sAt(car.phase * tr.T + t) / tr.L
        at(tr, s0, qa)
        if (Math.abs(qa[0] - x) > 9 || Math.abs(qa[2] - z) > 9 || qa[3] < .5) continue
        at(tr, s0 + 1.6 / tr.L, qb); at(tr, s0 - 1.6 / tr.L, qc)
        let fx = qb[0] - qc[0], fz = qb[2] - qc[2]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl
        for (const [lo, hi, rad, lat] of car.parts) {
          // each end posed on the loop (a dray bends round a corner); lateral offset to the right
          at(tr, s0 + (lo + rad) / tr.L, qb); at(tr, s0 + Math.max(lo + rad, hi - rad) / tr.L, qc)
          found.push({ kind: car.type, ax: qb[0] - fz * lat, az: qb[2] + fx * lat, bx: qc[0] - fz * lat, bz: qc[2] + fx * lat, r: rad, y0: r.y, y1: r.y + 2.4, vx: fx, vz: fz })
        }
      }
    }
    return found
  }

  const push = new T.Vector3()
  function resolve(feet, vel, dt, state) {
    const list = gather(feet.x, feet.y, feet.z, clock())
    if (!list.length) return null
    push.set(0, 0, 0)
    let hit = false
    for (const s of list) {
      let nx, nz, d
      if (s.box) {
        const qx = Math.max(s.x - s.hx, Math.min(feet.x, s.x + s.hx)), qz = Math.max(s.z - s.hz, Math.min(feet.z, s.z + s.hz))
        nx = feet.x - qx; nz = feet.z - qz; const l = Math.hypot(nx, nz)
        if (l > 1e-5) { d = RC - l; nx /= l; nz /= l }
        else {                                                                   // centre inside: nearest face
          const ex = s.hx - Math.abs(feet.x - s.x), ez = s.hz - Math.abs(feet.z - s.z)
          if (ex < ez) { nx = Math.sign(feet.x - s.x) || 1; nz = 0; d = ex + RC } else { nx = 0; nz = Math.sign(feet.z - s.z) || 1; d = ez + RC }
        }
      } else {
        const ex = s.bx - s.ax, ez = s.bz - s.az, ll = ex * ex + ez * ez
        const k = ll > 1e-8 ? Math.max(0, Math.min(1, ((feet.x - s.ax) * ex + (feet.z - s.az) * ez) / ll)) : 0
        nx = feet.x - (s.ax + ex * k); nz = feet.z - (s.az + ez * k); const l = Math.hypot(nx, nz)
        d = s.r + RC - l
        if (l > 1e-5) { nx /= l; nz /= l } else { nx = -vel.z; nz = vel.x; const m = Math.hypot(nx, nz) || 1; nx /= m; nz /= m; if (!m) nx = 1 }
      }
      if (d <= 0) continue
      hit = true
      push.x += nx * d; push.z += nz * d
      if (s.vx !== undefined) {                       // a walker or a cart meeting him: off its line, not shoved ahead of it
        let px = -s.vz, pz = s.vx; const pl = Math.hypot(px, pz) || 1; px /= pl; pz /= pl
        const side = (feet.x - s.ax) * px + (feet.z - s.az) * pz >= 0 ? 1 : -1
        push.x += px * side * d * .6; push.z += pz * side * d * .6
      }
      // stop driving into it: he slides round the edge instead of pressing on
      const vn = vel.x * nx + vel.z * nz
      if (vn < 0) { vel.x -= vn * nx; vel.z -= vn * nz }
    }
    if (!hit) return null
    const pl = Math.hypot(push.x, push.z)
    if (pl > MAXPUSH) push.multiplyScalar(MAXPUSH / pl)
    return push
  }

  return { resolve, near: (p, t = clock()) => gather(p.x, p.y, p.z, t).map(s => ({ ...s })), get count() { if (!ready) build(); return shapes.length } }
}
