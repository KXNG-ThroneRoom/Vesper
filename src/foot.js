// Vesper — on foot (feat/courier, 2026-12-21). Third-person movement anywhere the city has ground.
// Pure module: no DOM. main.js feeds input, poses the camera and the courier figure from it.
//
// One body with two states:
//   ground  walks on whatever the shared collision world offers (world.cast), steps up and down
//           kerbs, slides along walls. Walking off an edge drops into `air`.
//   air     falls under a gravity the half-open cape slows to a gentle drop. Touching flat ground
//           lands; a long enough drop (or Space at a clear point) opens the cape into a glide.
// Movement is relative to the camera, which orbits the courier and pulls in against walls.
import * as T from 'three'

// Feet to the figure's body centre (the glider rig's origin, stood upright).
export const HIP = 1.08
const BODY = .32, STEP = .5
export const PACE = { WALK: 4.4, RUN: 8.2, ACCEL: 9, DECEL: 12, TURN: 10 }
// LEAP: Space on foot. One beat of the cape throws the courier ~3.8 m up, high enough to open it.
// LIFT: a leap that finds no room for the cape (a court between tall walls) keeps beating upward at
// LIFT m/s, while the sky above is open, until the cape can open, at most LIFT_MAX m over the leap.
export const AIR = { G: 16, LEAP: 11, FALL: 10, CAPE: 7, STEER: 3, GLIDE_AFTER: .55, LIFT: 7, LIFT_MAX: 30 }
// Landing from flight (flight tune 2026-12): the glide's speed carries into the fall and a run-out.
// In the air the carried drift fades at DRAG /s (not the usual steer toward standing still); on the
// ground, with no keys, it eases down at DECEL m/s² (a few running steps), and keys steer it at
// STEER /s while it slows toward the wanted pace. With no keys held the run-out stops at a ledge
// rather than carrying him off it. MAX caps the carried ground speed (m/s).
export const RUNOUT = { DRAG: .8, DECEL: 7, STEER: 6, MAX: 12 }
const FLAT = .72   // ground normal.y needed to stand on
const CAM = { ARM: 4.4, RISE: 1.55, AIM: 1.45, R: .25, FOLLOW: 2.2, PITCH: -.18 }

const TURNS = [0, 1, -1, 2, -2, 3, -3, 6].map(k => k * Math.PI / 6)
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt))
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

export function createFoot(world) {
  const feet = new T.Vector3(), vel = new T.Vector3()
  const a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3()
  const cast = (p, q, r) => world.cast(p, q, r)
  let yaw = 0, state = 'ground', airT = 0, fallFrom = 0, phase = 0, blocked = 0, lifting = false, lifted = false, coyote = 0
  let camYaw = 0, camPitch = CAM.PITCH, arm = 1, idleCam = 0, landed = 0
  let carry = false // flight tune: momentum carried in from a glide, until the run-out ends
  const eye = new T.Vector3(), aim = new T.Vector3()

  // Highest standable ground under (x,z) between y+up and y-down: {y, n} or null.
  // Feet first (r .18); where they find only a ridge, a roof-step lip or a crack between two roofs,
  // the landing sphere's support (r BODY*.9) counts too, so standing agrees with landing. An edge's
  // contact normal swings with the exact offset, so that support may lean a little past FLAT (a
  // plane gives both spheres the same normal, so slopes are judged exactly as before).
  function groundAt(x, y, z, up = STEP + .4, down = STEP + .6) {
    for (const r of [.18, BODY * .9]) {
      const h = cast(a.set(x, y + up, z), b.set(x, y - down, z), r)
      if (h && h.normal.y >= (r < .2 ? FLAT : FLAT - .12)) return { y: a.y + (b.y - a.y) * h.t - r, n: h.normal }
    }
    return null
  }
  // Sweep the body at knee and chest height; the free fraction of the move.
  function sweep(from, d) {
    let t = 1
    for (const k of [.62, 1.3]) {
      const h = cast(a.set(from.x, from.y + k, from.z), b.set(from.x + d.x, from.y + k, from.z + d.z), BODY)
      if (h && h.t < t) { t = h.t; n.copy(h.normal) }
    }
    return t
  }
  // Is there room to open the cape here (glider sphere clear, a run ahead)? Facing a wall in a court,
  // the courier turns toward the open run (the headings the Glide button tries), then opens.
  let glideAt = null
  // clear(p, yaw, turns) may return a point carrying .yaw (findLaunch does); older callers ignore turns.
  function capeRoom(p, y, clear) {
    glideAt = clear([p.x, p.y + HIP, p.z], y, TURNS) || null
    if (glideAt && Number.isFinite(glideAt.yaw)) yaw = wrap(glideAt.yaw)
    return !!glideAt
  }

  // Enter on foot at a point. `air` starts falling (a landing from flight); `v` carries momentum.
  function enter(at, yawIn = 0, opts = {}) {
    feet.copy(at); yaw = yawIn; vel.set(0, 0, 0)
    if (opts.v) vel.copy(opts.v)
    carry = !!opts.v && Math.hypot(vel.x, vel.z) > .5
    const g = groundAt(feet.x, feet.y, feet.z, 1.2, 2)
    if (g && !opts.air) { feet.y = g.y; state = 'ground' } else { state = 'air'; airT = 0; fallFrom = feet.y }
    camYaw = opts.camYaw ?? yaw; camPitch = opts.camPitch ?? CAM.PITCH; arm = 1; blocked = 0; landed = 0; lifting = lifted = false; coyote = 0
  }

  // Horizontal move with wall sliding. Grounded moves must keep ground underfoot or drop.
  const move = new T.Vector3(), part = new T.Vector3(), wall = new T.Vector3()
  // Railings the collision world leaves out (the Terrace balustrade): authored fences that hold the
  // courier inside a box while standing within it. fences: [{box:[xmin,xmax,zmin,zmax], y:[lo,hi]}]
  const fences = []
  function fenced(x, z) {
    for (const f of fences) {
      const [x0, x1, z0, z1] = f.box
      const inNow = feet.x > x0 && feet.x < x1 && feet.z > z0 && feet.z < z1 && feet.y > f.y[0] && feet.y < f.y[1]
      if (inNow && !(x > x0 && x < x1 && z > z0 && z < z1)) return true
    }
    return false
  }
  function slideMove(d) {
    if (fenced(feet.x + d.x, feet.z + d.z)) {
      // Keep whichever axis stays inside, so the courier slides along the rail.
      if (!fenced(feet.x + d.x, feet.z)) d.z = 0
      else if (!fenced(feet.x, feet.z + d.z)) d.x = 0
      else return true
    }
    let hit = false
    move.copy(d)
    for (let i = 0; i < 3 && move.lengthSq() > 1e-8; i++) {
      const t = sweep(feet, move)
      if (t >= 1) { feet.add(move); break }
      hit = true
      const ok = Math.max(0, t - .02)
      feet.addScaledVector(move, ok)
      move.multiplyScalar(1 - ok)
      wall.copy(n); wall.y = 0
      if (wall.lengthSq() < 1e-6) break
      wall.normalize()
      move.addScaledVector(wall, -move.dot(wall))
    }
    return hit
  }

  // feat/bump: things the collision world leaves out (people, carts, horses, fires; src/bump.js)
  // hand back a push out of them. It moves through slideMove, so walls still hold, and on the ground
  // it is refused if it would carry the courier off his footing (a ledge, a riser).
  let obstacles = null
  function shove(d) {
    if (!d) return
    const before = feet.clone()
    slideMove(part.set(d.x, 0, d.z))
    if (state !== 'ground') return
    const g = groundAt(feet.x, feet.y, feet.z)
    if (g && Math.abs(g.y - before.y) < STEP) feet.y = g.y; else feet.copy(before)
  }

  function leap() {
    if (state !== 'ground' && !(coyote > 0)) return
    state = 'air'; airT = 0; fallFrom = feet.y; vel.y = AIR.LEAP; coyote = 0
  }

  // input: forward, side in [-1,1] (camera relative); run; jump (edge); look {dx,dy} radians;
  // clear(p,yaw) => true if a glider can launch at p. Returns an event: 'glide' | 'landed' | null.
  function update(dt, input = {}, clear = () => false) {
    dt = Math.min(Math.max(+dt || 0, 0), .1)
    let event = null
    // Camera orbit from the mouse / arrows.
    camYaw -= input.look?.dx || 0
    camPitch = T.MathUtils.clamp(camPitch - (input.look?.dy || 0) + (input.tilt || 0) * 1.4 * dt, -1.05, .55)
    camYaw += (input.turn || 0) * 2.2 * dt
    const f = T.MathUtils.clamp(input.forward || 0, -1, 1), s = T.MathUtils.clamp(input.side || 0, -1, 1)
    const len = Math.min(1, Math.hypot(f, s))
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw)
    // Wanted direction in the world from the camera's frame (forward is away from the camera).
    const wx = -sy * f + cy * s, wz = -cy * f - sy * s, wl = Math.hypot(wx, wz) || 1
    const pace = input.run ? PACE.RUN : PACE.WALK
    const want = a.set(wx / wl * pace * len, 0, wz / wl * pace * len)
    if (len > .05) {
      yaw += wrap(Math.atan2(-want.x, -want.z) - yaw) * (1 - Math.exp(-PACE.TURN * dt))
      idleCam = 0
    } else idleCam += dt

    if (state === 'ground') {
      lifting = lifted = false
      if (carry) { // flight tune: the run-out after a landing eases down instead of stopping dead
        const h = Math.hypot(vel.x, vel.z), w = want.length()
        if (h <= Math.max(w, .2)) carry = false
        else {
          const nh = Math.max(w, h - RUNOUT.DECEL * dt)
          let dx = vel.x / h, dz = vel.z / h
          if (w > .05) { dx = damp(dx, want.x / w, RUNOUT.STEER, dt); dz = damp(dz, want.z / w, RUNOUT.STEER, dt) }
          const l = Math.hypot(dx, dz) || 1
          vel.x = dx / l * nh; vel.z = dz / l * nh
        }
      }
      if (!carry) {
        const r = want.lengthSq() > vel.x * vel.x + vel.z * vel.z ? PACE.ACCEL : PACE.DECEL
        vel.x = damp(vel.x, want.x, r * .5, dt); vel.z = damp(vel.z, want.z, r * .5, dt)
      }
      vel.y = 0
      const before = feet.clone()
      if (slideMove(part.set(vel.x * dt, 0, vel.z * dt))) blocked = .4
      // Settle on the ground: step up a kerb, down a stair, or walk off the edge into the air.
      const g = groundAt(feet.x, feet.y, feet.z)
      if (g) feet.y = g.y
      else {
        // A riser too tall to step: stay put. Otherwise the floor fell away: drop.
        const up = groundAt(feet.x, feet.y + 1.2, feet.z, .2, 1.2)
        if (up && up.y > feet.y + STEP) { feet.copy(before); vel.x = vel.z = 0; blocked = .4 }
        else if (carry && len <= .05) { feet.copy(before); vel.x = vel.z = 0; carry = false } // flight tune: a run-out stops at the edge
        else { state = 'air'; airT = 0; fallFrom = feet.y; vel.y = 0; coyote = .15 }
      }
      if (input.jump) leap()
      phase += dt * Math.hypot(vel.x, vel.z) * 1.55
    } else {
      airT += dt
      // Space a moment after stepping off an edge (or off a ridge the feet can't hold) still leaps.
      if (input.jump) leap()
      coyote = Math.max(0, coyote - dt)
      // Air control: a little steering; the half-open cape caps the fall.
      if (carry && len <= .05) { vel.x = damp(vel.x, 0, RUNOUT.DRAG, dt); vel.z = damp(vel.z, 0, RUNOUT.DRAG, dt) } // flight tune
      else { vel.x = damp(vel.x, want.x, AIR.STEER * .5, dt); vel.z = damp(vel.z, want.z, AIR.STEER * .5, dt) }
      vel.y -= AIR.G * dt
      if (lifting && vel.y < AIR.LIFT) vel.y = Math.min(AIR.LIFT, vel.y + (AIR.G + 12) * dt) // the cape beats: a net 12 m/s² up
      const cap = airT > .35 ? AIR.CAPE : AIR.FALL
      if (vel.y < -cap) vel.y = damp(vel.y, -cap, 6, dt)
      slideMove(part.set(vel.x * dt, 0, vel.z * dt))
      const dy = vel.y * dt
      if (dy > 0) {
        // Rising (a jump): stop at a ceiling. A glancing touch (the lip of a neighbour's eave beside
        // the head) is no ceiling: step out from under it and keep rising.
        const h = cast(a.set(feet.x, feet.y + .9, feet.z), b.set(feet.x, feet.y + 1.75 + dy, feet.z), BODY)
        if (h && h.normal.y > -.7 && Math.hypot(h.normal.x, h.normal.z) > .3) {
          feet.y += Math.max(0, (.85 + dy) * h.t - .85)
          slideMove(part.set(h.normal.x, 0, h.normal.z).normalize().multiplyScalar(.1))
        } else if (h) { feet.y += Math.max(0, (.85 + dy) * h.t - .85); vel.y = 0; if (lifting) lifting = false, lifted = true } else feet.y += dy
      } else {
        const h = cast(a.set(feet.x, feet.y + .4, feet.z), b.set(feet.x, feet.y + dy - .05, feet.z), BODY * .9)
        // Land only where the feet can stand (groundAt): on a ridge or the lip of a roof step the
        // wide sphere finds a flat-ish contact the feet don't, and the courier would flicker between
        // ground and air every frame (no leap, no take-off). There it slides off instead.
        // A level contact the feet can't confirm (a beam just overhead) still lands, as before.
        const at = h && a.y + (b.y - a.y) * h.t - BODY * .9
        const g = h && h.normal.y >= FLAT && (groundAt(feet.x, at, feet.z) || (h.normal.y > .98 && { y: at }))
        if (g) {
          feet.y = g.y
          landed = Math.min(1, -vel.y / AIR.CAPE)
          state = 'ground'; vel.y = 0; event = 'landed'
        } else if (h) { feet.y += dy * h.t; slideMove(part.set(h.normal.x, 0, h.normal.z).multiplyScalar(.05)) }
        else feet.y += dy
      }
      // Open the cape: on request (Space in the air) or after a real drop, when there is room.
      if (state === 'air') {
        const asked = input.glide || lifting
        const want = asked || (airT > AIR.GLIDE_AFTER && fallFrom - feet.y > 3 && vel.y < 0)
        if (want && capeRoom(feet, yaw, clear)) { event = 'glide'; lifting = false }
        // No room yet: a leap keeps climbing on the cape while the sky above is open.
        // Once per leap: at the ceiling or LIFT_MAX it gives up and drops back.
        else if (asked && !lifted) { lifting = feet.y - fallFrom < AIR.LIFT_MAX; lifted = !lifting }
      }
    }
    if (obstacles) shove(obstacles(feet, vel, dt, state))
    blocked = Math.max(0, blocked - dt)
    landed = Math.max(0, landed - dt * 2.5)
    // Idle or walking straight away from the camera: it eases round behind.
    const speed = Math.hypot(vel.x, vel.z)
    if (speed > 1 && !input.look?.dx && idleCam < .1) {
      const behind = wrap(yaw - camYaw)
      if (Math.abs(behind) < 2.2) camYaw += behind * (1 - Math.exp(-CAM.FOLLOW * dt * Math.min(1, speed / PACE.WALK)))
    }
    if (input.look) input.look.dx = input.look.dy = 0
    return event
  }

  // Third-person camera: an orbit around the shoulders, pulled in against walls.
  function pose(camera, dt = 1 / 60) {
    const c = Math.cos(camPitch)
    aim.set(feet.x, feet.y + CAM.AIM, feet.z)
    eye.set(Math.sin(camYaw) * c, -Math.sin(camPitch), Math.cos(camYaw) * c).multiplyScalar(CAM.ARM).add(aim)
    eye.y += CAM.RISE - CAM.AIM
    const h = cast(aim, eye, CAM.R), reach = h ? Math.max(.08, h.t - .04) : 1
    arm = reach < arm ? reach : damp(arm, reach, 4, dt)
    camera.position.lerpVectors(aim, eye, arm)
    b.set(-Math.sin(camYaw), 0, -Math.cos(camYaw)).multiplyScalar(6).add(aim); b.y += .25 + Math.sin(camPitch) * 4
    camera.up.set(0, 1, 0)
    camera.lookAt(b)
    camera.fov = camera.aspect < .85 ? 72 : 62; camera.zoom = 1; camera.updateProjectionMatrix()
  }

  return {
    enter, update, pose, groundAt, fence(box, y) { fences.push({ box, y }) }, obstacles(fn) { obstacles = fn },
    get feet() { return feet }, get vel() { return vel }, get yaw() { return yaw }, get state() { return state },
    get phase() { return phase }, get speed() { return Math.hypot(vel.x, vel.z) }, get blocked() { return blocked > 0 },
    get airT() { return airT }, get lifting() { return lifting }, get glideAt() { return glideAt }, get landed() { return landed }, get camYaw() { return camYaw }, get camPitch() { return camPitch },
  }
}

// Can the glider open at p (glider-centre metres) facing yaw? The same test pilot.launchFrom makes:
// its 2.4 m sphere free to move 1 m every way, and the first half of a 12 m run ahead clear.
const GR = 2.4, DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
export function canLaunch(world, p, yaw, pitch = .12) {
  const o = new T.Vector3(...p), q = new T.Vector3()
  for (const d of DIRS) if (world.cast(o, q.set(...d).add(o), GR)) return false
  const c = Math.cos(pitch)
  const h = world.cast(o, q.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c).multiplyScalar(12).add(o), GR)
  return !h || h.t >= .5
}

// Search near p (up to 3 m sideways, 2 m higher) for a point where the cape can open: the leap
// carries the courier there unnoticed. Returns [x,y,z] or null. turns: heading offsets to try at
// each point (the sphere test once, then a runway per heading); the point found carries .yaw.
export function findLaunch(world, p, yaw, pitch = .12, turns = [0]) {
  const o = new T.Vector3(), q = new T.Vector3(), c = Math.cos(pitch)
  const room = at => {
    o.fromArray(at)
    for (const d of DIRS) if (world.cast(o, q.set(...d).add(o), GR)) return null
    for (const k of turns) {
      const h = world.cast(o, q.set(-Math.sin(yaw + k) * c, Math.sin(pitch), -Math.cos(yaw + k) * c).multiplyScalar(12).add(o), GR)
      if (!h || h.t >= .5) return Object.assign([...at], { yaw: yaw + k })
    }
    return null
  }
  const here = room(p)
  if (here) return here
  for (const up of [0, 2]) for (const r of [1.5, 3]) for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, at = [p[0] + Math.cos(a) * r, p[1] + up, p[2] + Math.sin(a) * r]
    if (world.cast(new T.Vector3(...p), new T.Vector3(...at), .3)) continue // not through a wall
    const found = room(at)
    if (found) return found
  }
  return null
}

// Where to come down from flight: flat ground under the glider within `reach` metres.
// Returns {y, n} of the ground or null. Used by the F key (drop and land) and the skim landing.
export function groundBelow(world, p, reach = 60) {
  const a = new T.Vector3(p.x, p.y, p.z), b = new T.Vector3(p.x, p.y - reach, p.z)
  const h = world.cast(a, b, .4)
  if (!h || h.normal.y < FLAT) return null
  return { y: p.y - reach * h.t - .4, n: h.normal, d: reach * h.t }
}
