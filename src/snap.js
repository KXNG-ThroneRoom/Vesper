// Vesper — feat/snap: the courier breaks the Undercity's washing lines. Run or fly into one and the
// cord parts where he struck it: the two halves swing down from their hooks and the washing drops,
// tumbling and tipping as it falls, and lies flat where it lands. It stays down for the session.
//
// The lines live in the undercity-motion mesh (src/undercity.js records each one's vertex range in
// UNDERCITY.lines). A broken line's vertices are copied into a small mesh of its own that shares the
// motion material, so it is lit and fogged exactly as before, then hidden in the big mesh (collapsed
// and made still, a partial upload of that range only). The debris is posed on the CPU for the few
// seconds it moves, then left still. Lines sit in an 8 m grid; a frame tests the handful nearby.
//
//   createSnap(scene, world)
//     .update(dt, p, onFoot)   p: the courier's feet (on foot) or the glider's centre (in flight).
//                              Returns true while debris is moving (the frame must be drawn).
//     .lines                   the line count; .broken the number broken (debug, tests)
//     .strike(i, at, v)        break line i at a point, as if struck moving at v (tests, the dev hook)
import * as T from 'three'
import {UNDERCITY} from './undercity.js'

const CELL = 8, key = (i, j) => (i + 4096) * 8192 + (j + 4096)
const FOOT = [.35, .95, 1.6], R_FOOT = .32, R_FLY = .9   // body heights and radii that catch a line
const HANG = .55                                          // the washing's body: this far under the cord
const G = 9.8, TERM = 3.2                                 // cloth falls slow: a drag-limited drop

// closest points between segments p1-q1 and p2-q2: returns [squared distance, s on 1, t on 2]
function segSeg(p1, q1, p2, q2) {
  const d1x = q1[0] - p1[0], d1y = q1[1] - p1[1], d1z = q1[2] - p1[2], d2x = q2[0] - p2[0], d2y = q2[1] - p2[1], d2z = q2[2] - p2[2]
  const rx = p1[0] - p2[0], ry = p1[1] - p2[1], rz = p1[2] - p2[2]
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz
  let s, t
  if (a < 1e-9 && e < 1e-9) { s = t = 0 }
  else if (a < 1e-9) { s = 0; t = Math.min(1, Math.max(0, f / e)) }
  else {
    const c = d1x * rx + d1y * ry + d1z * rz
    if (e < 1e-9) { t = 0; s = Math.min(1, Math.max(0, -c / a)) }
    else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b
      s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0
      t = (b * s + f) / e
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)) } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)) }
    }
  }
  const x = rx + d1x * s - d2x * t, y = ry + d1y * s - d2y * t, z = rz + d1z * s - d2z * t
  return [x * x + y * y + z * z, s, t]
}

// rotate v about unit axis k by angle a (Rodrigues), into out
function rot(out, v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c)
  out[0] = v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d
  out[1] = v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d
  out[2] = v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d
  return out
}

export function createSnap(scene, world) {
  let ready = false, mesh = null, stamp = 0, live = 0, broken = 0
  const grid = new Map(), lines = [], debris = []
  const prev = new T.Vector3(), cur = new T.Vector3()
  let hasPrev = false, wasFoot = true

  function build() {
    ready = true
    scene.traverse(o => { if (o.name === 'undercity-motion') mesh = o })
    if (!mesh) return
    for (const r of UNDERCITY.lines || []) {
      const { a, b, sag } = r, n = 6
      // the sag as a polyline, and the washing's body under it
      const P = f => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - sag * Math.sin(Math.PI * f), a[2] + (b[2] - a[2]) * f]
      const pts = Array.from({ length: n + 1 }, (_, i) => P(i / n))
      const L = { ...r, pts, n, mark: 0, broken: false, i: lines.length }
      lines.push(L)
      const x0 = Math.min(a[0], b[0]) - 1, x1 = Math.max(a[0], b[0]) + 1, z0 = Math.min(a[2], b[2]) - 1, z1 = Math.max(a[2], b[2]) + 1
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = key(i, j); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(L)
      }
    }
  }

  // Does the courier's sweep from p0 to p1 catch line L? Returns the struck fraction along it, or -1.
  const s0 = [0, 0, 0], s1 = [0, 0, 0], l0 = [0, 0, 0], l1 = [0, 0, 0]
  function catches(L, p0, p1, onFoot) {
    const hs = onFoot ? FOOT : [0], r = onFoot ? R_FOOT : R_FLY
    for (const h of hs) {
      s0[0] = p0.x; s0[1] = p0.y + h; s0[2] = p0.z; s1[0] = p1.x; s1[1] = p1.y + h; s1[2] = p1.z
      for (const drop of [0, HANG]) for (let i = 0; i < L.n; i++) {
        const A = L.pts[i], B = L.pts[i + 1]
        l0[0] = A[0]; l0[1] = A[1] - drop; l0[2] = A[2]; l1[0] = B[0]; l1[1] = B[1] - drop; l1[2] = B[2]
        const [d2, , t] = segSeg(s0, s1, l0, l1)
        if (d2 < r * r) return (i + t) / L.n
      }
    }
    return -1
  }

  // ── breaking ──────────────────────────────────────────────────────────────────────────────────
  const a3 = new T.Vector3(), b3 = new T.Vector3()
  const ground = (x, y, z) => {
    const h = world?.cast(new T.Vector3(x, y, z), new T.Vector3(x, y - 40, z), .05)
    return h ? y - 40 * h.t - .05 : UNDERCITY.ground
  }
  function strike(i, at, v = new T.Vector3()) {
    if (!ready) build()
    const L = lines[i]; if (!L || L.broken || !mesh) return
    L.broken = true; broken++
    const g = mesh.geometry, A = g.attributes, n = L.v1 - L.v0
    // the debris mesh: a copy of the line's vertices, sharing the motion material
    const dg = new T.BufferGeometry()
    for (const name of ['position', 'normal', 'tint', 'anim', 'pivot', 'lamp', 'lampC']) {
      const src = A[name]; if (!src) continue
      const k = src.itemSize, arr = src.array.slice(L.v0 * k, L.v1 * k)
      if (name === 'anim') for (let j = 0; j < n; j++) arr[j * 4] = 0    // posed here, not by the wind
      dg.setAttribute(name, new T.BufferAttribute(arr, k))
    }
    const rest = dg.attributes.position.array.slice()
    const dm = new T.Mesh(dg, mesh.material); dm.frustumCulled = false; dm.name = 'snapped-washing'
    scene.add(dm)
    // hide the line in the big mesh: collapse its range and make it still (only that range uploads)
    const pos = A.position.array, an = A.anim.array
    for (let j = L.v0; j < L.v1; j++) { pos[j * 3] = L.a[0]; pos[j * 3 + 1] = L.a[1]; pos[j * 3 + 2] = L.a[2]; an[j * 4] = 0 }
    A.position.addUpdateRange(L.v0 * 3, n * 3); A.position.needsUpdate = true
    A.anim.addUpdateRange(L.v0 * 4, n * 4); A.anim.needsUpdate = true
    // where along it he struck, and the drift he gives the washing (his pace, a little, sideways)
    const E = [L.b[0] - L.a[0], 0, L.b[2] - L.a[2]], El = Math.hypot(E[0], E[2]) || 1; E[0] /= El; E[2] /= El
    const P = f => [L.a[0] + (L.b[0] - L.a[0]) * f, L.a[1] + (L.b[1] - L.a[1]) * f - L.sag * Math.sin(Math.PI * f), L.a[2] + (L.b[2] - L.a[2]) * f]
    let fc = .5
    if (at) { const d = ((at.x - L.a[0]) * E[0] + (at.z - L.a[2]) * E[2]) / El; fc = Math.min(.95, Math.max(.05, d)) }
    const sp = Math.min(Math.hypot(v.x, v.z), 14), dx = sp > .1 ? v.x / sp : -E[2], dz = sp > .1 ? v.z / sp : E[0]
    const push = Math.min(1.4, .15 * sp + .3)
    let seed = (i * 7919 + 17) >>> 0; const R = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
    // the two halves of the cord: each swings down about its own hook
    const parts = []
    const nCord = L.cord - L.v0, quads = nCord / 6
    for (const left of [true, false]) {
      const hook = left ? L.a : L.b, axis = [E[2] * (left ? 1 : -1), 0, -E[0] * (left ? 1 : -1)]
      const ids = []
      for (let q = 0; q < quads; q++) if (((q + .5) / quads < fc) === left) for (let k = 0; k < 6; k++) ids.push(q * 6 + k)
      parts.push({ cord: true, ids, pivot: hook, axis, gy: ground(hook[0], hook[1], hook[2]), delay: 0 })
    }
    // the washing: unpegged from the cut outward, each piece tips and tumbles down and lies flat
    for (const pc of L.pieces) {
      const ids = []; for (let j = pc.v0; j < pc.v1; j++) ids.push(j - L.v0)
      const [tx, ty, tz] = pc.top
      let hang = 0; for (const id of ids) hang = Math.max(hang, ty - rest[id * 3 + 1])
      const drift = [dx * push * (.6 + .6 * R()) + (R() - .5) * .8, dz * push * (.6 + .6 * R()) + (R() - .5) * .8]
      // it drifts only as far as the open air goes (never into a wall), and lands on the ground there
      const g0 = ground(tx, ty - .05, tz), low = g0 + .3
      const free = (x, z, ux, uz, len) => { const h = len > .05 && world?.cast(a3.set(x, low, z), b3.set(x + ux * len, low, z + uz * len), .08); return h ? Math.max(0, h.t * len - .15) : len }
      const dl = Math.hypot(drift[0], drift[1]); if (dl > .05) { const k = free(tx, tz, drift[0] / dl, drift[1] / dl, dl) / dl; drift[0] *= k; drift[1] *= k }
      let gy = ground(tx + drift[0], ty - .05, tz + drift[1])
      if (gy > ty - .4 || Math.abs(gy - g0) > 1.5) { drift[0] = drift[1] = 0; gy = g0 }   // a ledge or a wall: straight down
      gy += .1 + R() * .03                              // over the street paving, which is drawn above the collision floor
      // it lies down on the open side: the way he ran if that is clear, else whichever has more room
      const nx = -E[2], nz = E[0], want = (dx * nx + dz * nz) >= 0 ? 1 : -1, cx = tx + drift[0], cz = tz + drift[1]
      const fa = free(cx, cz, nx * want, nz * want, hang + .2), fb = free(cx, cz, -nx * want, -nz * want, hang + .2)
      const lay = fa >= hang || fa >= fb ? want : -want, tilt = [-E[0] * lay, 0, -E[2] * lay]
      parts.push({ ids, pivot: pc.top, axis: tilt, gy, delay: Math.abs(pc.f - fc) * El * .06 + R() * .08, drift,
        spin: (R() - .5) * .8, flutter: 7 + R() * 5, ph: R() * 6 })
    }
    debris.push({ mesh: dm, rest, parts, t: 0, done: false })
    live++
  }

  const v = [0, 0, 0], w = [0, 0, 0], up = [0, 1, 0]
  function pose(d, dt) {
    d.t += dt
    const pos = d.mesh.geometry.attributes.position.array, rest = d.rest
    let moving = false
    for (const p of d.parts) {
      const t = Math.max(0, d.t - p.delay), [px, py, pz] = p.pivot
      if (p.cord) {
        // a damped swing to hanging straight down; lie on whatever it reaches
        const ang = 1.5708 * (1 - Math.exp(-2.6 * t) * Math.cos(5.2 * t))
        if (t < 4) moving = true
        for (const id of p.ids) {
          v[0] = rest[id * 3] - px; v[1] = rest[id * 3 + 1] - py; v[2] = rest[id * 3 + 2] - pz
          rot(w, v, p.axis, ang)
          pos[id * 3] = px + w[0]; pos[id * 3 + 1] = Math.max(p.gy + .02, py + w[1]); pos[id * 3 + 2] = pz + w[2]
        }
        continue
      }
      // fall: accelerate to a cloth's terminal speed
      const tt = TERM / G, fall = t < tt ? .5 * G * t * t : .5 * G * tt * tt + TERM * (t - tt)
      const drop = py - p.gy, k = drop > 1e-3 ? Math.min(1, fall / drop) : 1
      if (k < 1) moving = true
      const e = k * k * (3 - 2 * k), flick = (1 - e) * Math.min(1, t * 3)
      const tip = 1.5708 * e + .35 * Math.sin(t * p.flutter + p.ph) * flick          // tips over as it nears the ground
      const yaw = p.spin * e + .2 * Math.sin(t * p.flutter * .7 + p.ph) * flick
      const cx = px + p.drift[0] * (1 - Math.exp(-1.4 * t)), cz = pz + p.drift[1] * (1 - Math.exp(-1.4 * t)), cy = py - drop * k
      for (const id of p.ids) {
        v[0] = rest[id * 3] - px; v[1] = rest[id * 3 + 1] - py; v[2] = rest[id * 3 + 2] - pz
        rot(w, v, p.axis, tip); rot(v, w, up, yaw)
        pos[id * 3] = cx + v[0]; pos[id * 3 + 1] = Math.max(p.gy, cy + v[1]); pos[id * 3 + 2] = cz + v[2]
      }
    }
    d.mesh.geometry.attributes.position.needsUpdate = true
    if (!moving) { d.done = true; live-- }
  }

  function update(dt, p, onFoot) {
    if (!ready) build()
    if (!mesh) return false
    cur.copy(p)
    if (!hasPrev || wasFoot !== onFoot || cur.distanceToSquared(prev) > 400) { prev.copy(cur); hasPrev = true; wasFoot = onFoot }
    // lines near the sweep
    if (cur.y < UNDERCITY.ground + 120) {
      stamp++
      const ci = Math.floor(cur.x / CELL), cj = Math.floor(cur.z / CELL)
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        const c = grid.get(key(i, j)); if (!c) continue
        for (const L of c) {
          if (L.mark === stamp || L.broken) continue
          L.mark = stamp
          const f = catches(L, prev, cur, onFoot)
          if (f >= 0) {
            const at = new T.Vector3(L.pts[0][0], 0, L.pts[0][2]).lerp(new T.Vector3(L.pts[L.n][0], 0, L.pts[L.n][2]), f)
            strike(L.i, at, cur.clone().sub(prev).divideScalar(Math.max(dt, 1e-3)))
          }
        }
      }
    }
    prev.copy(cur)
    if (live) for (const d of debris) if (!d.done) pose(d, dt)
    return live > 0
  }

  return { update, strike, get lines() { if (!ready) build(); return lines.length }, get broken() { return broken },
    line: i => { if (!ready) build(); const L = lines[i]; return L && { a: L.a, b: L.b, sag: L.sag, pieces: L.pieces.length, broken: L.broken } } }
}
