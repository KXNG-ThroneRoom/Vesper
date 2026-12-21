// Vesper — flight assist: small, quick helps for manual flight. The pilot (src/pilot.js) asks once a
// frame and applies what comes back; Auto fly, Night flight and courses never call it.
//
//   knife  a gap narrower than the spread wings: the body rolls on edge to slip through. Attitude
//          only: it adds no turn and no height change. On edge, the swept sphere is SLIM, not 2.4 m.
//   dodge  about to clip something on one side: a short sidestep away from it, with a lean.
//   turn   turning hard toward a wall on the outside of the turn: the same turn, tightened (and the
//          speed eased) by the least that clears it.
//   entry  aimed at an opening (a road tunnel's mouth, or a slot between two walls) but a little
//          off: heading, height, pitch and speed are corrected to line up.
//
// The rules they share: every help first proves, with swept casts, that it leads somewhere clear; it
// only ever nudges the path the player is already on; steering against it lets go at once; and all
// of it is eased, so nothing snaps. Flying straight at a wall gets no help, so wall cling is as it was.
import * as T from 'three';
import { voids } from './collision.js';

const { clamp, lerp, smoothstep } = T.MathUtils;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const BOW = 1.5; // the pull-out into a tunnel is rounder than the hardest he could fly
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// SCALE is the one knob: 1 as tuned, 0 off, 0.5 half as strong. ?assist=off (or ?assist=0.5) in the
// address sets the same thing for one visit (src/main.js).
export const ASSIST = {
  SCALE: 1,
  MIN_SPEED: 10,     // m/s; slower than this he can thread things himself
  LOOK: 1.15,        // s of flight looked along
  VETO: 0.3,         // steering against a help beyond this lets it go...
  LOCK: 0.6,         // ...for this long (s)
  // knife edge: gap widths (m) where it starts and where it is full; roll (rad); s of warning; the
  // sphere on edge (m); s it is held in a gap the wings would fit
  KNIFE: { START: 7.2, FULL: 5.4, ROLL: 1.36, AHEAD: 0.55, SLIM: 1.5, HOLD: 1.5 },
  // wing dodge: clearance asked for (m), the longest sidestep (m), the longest while he is steering
  // (it only ever carries him past an edge; his heading stays on the stick), its top speed (m/s), quickness (/s)
  DODGE: { MARGIN: 0.55, MAX: 3.2, TURNING: 1.8, SPEED: 9, RATE: 9 },
  // turn tightening: tries, gentlest first, as [turn rate ×, speed ×]; s looked along the arc;
  // clearance (m); braking (m/s²)
  TURN: { TRY: [[1.25, 1], [1.5, 0.92], [1.85, 0.84], [2.3, 0.74], [2.8, 0.64]], LOOK: 1.6, MARGIN: 0.8, BRAKE: 22 },
  // slot entry: how far outside the opening's edge the aim may fall (m), widest opening (m)
  SLOT: { MISS: 2, WIDE: 13, YAW: 0.9 },
  // tunnel entry: aim error allowed outside the mouth (m, sideways and up/down), s of flight ahead,
  // turn rate it may add and the hardest it may bend the path up or down (rad/s), and the fastest
  // it lets him go in (m/s)
  TUNNEL: { MISS: 5, LOOK: 2.4, YAW: 1.5, PULL: 2.6, SPEED: 46 },
};

export function createAssist(cast, R, tunnels = voids) {
  const K = ASSIST.KNIFE, D = ASSIST.DODGE;
  const a = new T.Vector3(), b = new T.Vector3(), dir = new T.Vector3(), np = new T.Vector3();
  const right = new T.Vector3(), up = new T.Vector3(0, 1, 0), at = new T.Vector3(), q = new T.Vector3();
  const want = new T.Vector3(), hitAt = new T.Vector3(), hitDir = new T.Vector3(), hitN = new T.Vector3();
  const mouth = new T.Vector3(), inward = new T.Vector3();
  let hitLen = 0, hitTime = 0, gapWas = 2 * K.START;
  let knifeSide = 0, knifeHeld = 0, lock = 0, tight = 1, pulled = 0, tunnel = null, tunnelLock = 0;

  // v: sidestep velocity (m/s, world); yaw: added heading rate (rad/s); tighten: turn rate ×;
  // brake: m/s²; knife: -1..1 (which way he is on edge); radius: the sphere to sweep;
  // guide: 0..1 weight of the tunnel line, pitch: the path it asks for; hush: how far the pilot's own
  // look-ahead should stand down; kind: which help is leading (for tests and tools).
  const out = { v: new T.Vector3(), yaw: 0, tighten: 1, brake: 0, knife: 0, radius: R, guide: 0, pitch: 0, hush: 0, kind: '' };

  function reset() {
    clearPlan(); width = Infinity; gapWas = 2 * K.START;
    out.v.set(0, 0, 0); out.yaw = out.brake = out.knife = out.guide = out.hush = 0;
    out.tighten = tight = 1; out.radius = R; out.kind = '';
    knifeSide = knifeHeld = pulled = lock = tunnelLock = 0; tunnel = null;
  }

  // Sweep the path he is about to fly: heading rate easing from the present one to `rate`, pitch
  // easing to s.aim, moved sideways by `off`. True if it meets something; the contact is left in
  // hitAt (centre), hitDir, hitN, hitLen (m along) and hitTime (s).
  function trace(s, rate, speed, r, time, off, segs) {
    let yaw = s.yaw, len = 0;
    a.copy(s.pos); if (off) a.add(off);
    const h = time / segs;
    for (let i = 0; i < segs; i++) {
      const t = (i + 0.5) * h, e = Math.exp(-7 * t);
      const w = rate + (s.yawRate - rate) * e, p = s.aim + (s.pitch - s.aim) * Math.exp(-3 * t);
      yaw += w * h * 0.5;
      dir.set(-Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p));
      yaw += w * h * 0.5;
      const L = speed * h;
      b.copy(a).addScaledVector(dir, L);
      const hit = cast(a, b, r);
      if (hit) {
        hitLen = len + hit.t * L; hitTime = hitLen / speed;
        hitAt.copy(a).addScaledVector(dir, hit.t * L); hitDir.copy(dir); hitN.copy(hit.normal);
        return true;
      }
      a.copy(b); len += L;
    }
    return false;
  }

  // Distance to the nearest thing beside `p` along ±right, up to `reach` (Infinity if none).
  function beside(p, sx, reach) {
    const hit = cast(p, q.copy(p).addScaledVector(right, sx * reach), 0.25);
    return hit ? hit.t * reach + 0.25 : Infinity;
  }
  const fullness = (w) => 1 - smoothstep(w, K.FULL, K.START);

  /* ------------------------------------------------------------ tunnels */

  // A bore's box starts under its road; he flies above it.
  const middle = (v) => (Math.max(0, v.lo) + v.hi) / 2, halfOf = (v) => (v.hi - Math.max(0, v.lo)) / 2;
  // The mouth of `v` that faces him: `mouth` is the middle of the opening, `inward` the way in.
  function faceOf(v, s) {
    const sg = (s.pos.x - v.c[0]) * v.dir[0] + (s.pos.z - v.c[2]) * v.dir[1] < 0 ? 1 : -1;
    inward.set(v.dir[0] * sg, v.slope * sg, v.dir[1] * sg);
    mouth.set(v.c[0] - v.dir[0] * sg * v.hl, v.c[1] - v.slope * sg * v.hl + middle(v), v.c[2] - v.dir[1] * sg * v.hl);
    return sg;
  }
  function findTunnel(s) {
    const reach = clamp(s.speed * ASSIST.TUNNEL.LOOK, 30, 120);
    let best = null, near = reach;
    for (const v of tunnels) {
      if (v.only) continue;
      const dx = v.c[0] - s.pos.x, dz = v.c[2] - s.pos.z;
      if (dx * dx + dz * dz > (v.hl + reach) ** 2) continue;
      const sg = faceOf(v, s), way = s.fwd.x * inward.x + s.fwd.z * inward.z;
      const back = (mouth.x - s.pos.x) * inward.x + (mouth.z - s.pos.z) * inward.z; // m still to go
      if (back < 6 || way < 0.35) continue;
      if (way < 0.55 * Math.hypot(s.fwd.x, s.fwd.z)) continue; // more than ~55° off the bore
      const go = back / way; // along his nose, to the plane of the mouth
      if (go > near) continue;
      const cx = s.pos.x + s.fwd.x * go - mouth.x, cz = s.pos.z + s.fwd.z * go - mouth.z, cy = s.pos.y + s.fwd.y * go - mouth.y;
      const side = Math.abs(cx * inward.z - cz * inward.x), half = halfOf(v), miss = ASSIST.TUNNEL.MISS;
      if (side > v.hw + miss || cy > half + miss) continue;
      // holding the dive and pointed at the ground in front of it: that is where he is going
      if (cy < -half - (s.climb < -0.3 ? 0.5 : miss)) continue;
      // the mouth must be open to the air, and in sight
      at.copy(mouth).addScaledVector(inward, 6);
      if (cast(q.copy(mouth).addScaledVector(inward, -4), at, R)) continue;
      const high = s.pos.y - mouth.y, meet = high > 0 ? back - lineUp(high, back, BOW * s.speed / ASSIST.TUNNEL.PULL) : 3;
      if (cast(s.pos, q.copy(mouth).addScaledVector(inward, -Math.max(3, meet)), 1.7)) continue;
      best = { v, sg }; near = go;
    }
    return best;
  }
  // Coming down from `high` m above the line with `go` m left to the mouth: how far ahead to meet
  // the line, leaving room to round out with radius `bow` before he is well inside.
  const lineUp = (high, go, bow) => go + 4 - bow * Math.tan(0.5 * Math.atan2(high, Math.max(4, go)));

  // Fly the bore's own line: close on its axis, sideways and in height, over a distance that
  // shrinks as the mouth comes up. Returns false once he is in, or has turned away.
  function flyTunnel(s, dt) {
    const { v, sg } = tunnel, G = ASSIST.TUNNEL;
    inward.set(v.dir[0] * sg, v.slope * sg, v.dir[1] * sg);
    mouth.set(v.c[0] - v.dir[0] * sg * v.hl, v.c[1] - v.slope * sg * v.hl + middle(v), v.c[2] - v.dir[1] * sg * v.hl);
    const dx = s.pos.x - mouth.x, dz = s.pos.z - mouth.z, along = dx * inward.x + dz * inward.z;
    if (along > Math.min(18, v.hl) || s.fwd.x * inward.x + s.fwd.z * inward.z < 0.2) return false;
    const side = dx * -inward.z + dz * inward.x, high = s.pos.y - mouth.y - v.slope * sg * along; // + right, + above
    const near = clamp(-along * 0.6, 8, Math.max(10, s.speed * 0.6));
    const axis = Math.atan2(-inward.x, -inward.z), rise = Math.atan(v.slope * sg);
    // Down onto the line: straight at the point where the pull-out must begin, then round it.
    const bow = BOW * s.speed / G.PULL;
    const wantYaw = axis + Math.atan(side / near), wantPitch = clamp(rise + (high > 0
      ? Math.max(-Math.atan2(high, Math.max(1, lineUp(high, -along, bow))), -Math.acos(1 - Math.min(1, high / bow)))
      : Math.atan(-high / near)), -1.15, 0.7);
    const ey = wrap(wantYaw - s.yaw), ep = wantPitch - s.pitch;
    // Steering away is an answer. So is holding a pull-up, but the pull at the bottom of a dive is
    // on the way in: that counts only once it has gone on a while with him still above the opening.
    pulled = s.climb > ASSIST.VETO && ep < -0.06 && high > halfOf(v) - R ? pulled + dt : 0;
    if ((Math.abs(s.turn) > ASSIST.VETO && -s.turn * ey < 0 && Math.abs(ey) > 0.03) || pulled > (high > bow + halfOf(v) ? 0.35 : 0.9)) { tunnelLock = ASSIST.LOCK; pulled = 0; return false; }
    want.set(clamp(ey * 4.5, -G.YAW, G.YAW), 0, 0);
    out.pitch = wantPitch;
    // Too fast for the bend that is left: ease off, never below what the bend asks for.
    const bend = Math.hypot(ey, ep), over = s.speed - lerp(G.SPEED + 14, G.SPEED * 0.75, smoothstep(bend, 0.08, 0.7));
    out.brake = damp(out.brake, clamp(over * 1.6, 0, 26), 8, dt);
    return true;
  }

  /* ------------------------------------------------------------- one frame */

  // What the last looks found. The two looks (room beside him; the path ahead) take turns, a frame
  // each, to share the cost of their casts; at low frame rates both run.
  const plan = { shift: new T.Vector3(), time: 1, yaw: 0, tight: 1, slow: 0, hush: 0, knife: Infinity, kind: '' };
  let width = Infinity, mid = 0, flip = false;
  function clearPlan() { plan.shift.set(0, 0, 0); plan.time = plan.tight = 1; plan.yaw = plan.slow = plan.hush = 0; plan.knife = Infinity; plan.kind = ''; }

  // How much room there is beside him, now and just ahead.
  function lookBeside(s, dt) {
    width = Infinity; mid = 0;
    let here = Infinity;
    for (let i = 0; i < 3; i++) {
      const t = i * K.AHEAD / 2, y = s.yaw + s.yawRate * t * 0.5;
      at.set(-Math.sin(y), 0, -Math.cos(y)).multiplyScalar(Math.cos(s.pitch) * s.speed * t).add(s.pos);
      at.y += Math.sin(s.pitch) * s.speed * t;
      if (i && cast(s.pos, at, 0.5)) break;
      const r = beside(at, 1, K.START), l = beside(at, -1, K.START);
      if (!i) here = r + l;
      if (r + l < width) { width = r + l; mid = (r - l) / 2; }
    }
    // Not into a dead end: from open air, the way through must be open on edge.
    if (width < K.START && here > 2 * R && !out.knife && cast(s.pos, q.copy(s.pos).addScaledVector(s.fwd, Math.max(12, s.speed * 0.6)), 0.3)) width = Infinity;
    // Stations a few metres apart see a broken wall come and go: let the gap open only so fast.
    if (width < gapWas + 9 * dt) gapWas = width; else width = gapWas = Math.min(gapWas + 9 * dt, 2 * K.START);
  }

  // What is on the path he is flying, and the least that would clear it.
  function lookAhead(s) {
    clearPlan();
    const turning = Math.abs(s.turn) > ASSIST.VETO, rate = -s.turn * s.auth;
    const inside = Math.min(R + D.MARGIN, Math.max(K.SLIM + 0.1, width / 2 - 0.15));
    const blocked = turning ? trace(s, rate, s.speed, R + ASSIST.TURN.MARGIN, ASSIST.TURN.LOOK, null, 5)
      : trace(s, rate, s.speed, inside, clamp(ASSIST.LOOK, 16 / s.speed, 70 / s.speed), null, 3);
    // The pilot's own look-ahead sees only what is straight ahead of his nose and would undo a turn
    // that is already going to clear it.
    if (turning && !blocked) plan.hush = 1;
    if (blocked && Math.abs(hitN.y) < 0.6) {
      // Which side of a turn is it on? + : the wall is on the outside.
      const outside = turning ? Math.sign(s.turn) * (hitN.z * hitDir.x - hitN.x * hitDir.z) : 0;
      if (turning && outside > -0.6 && Math.abs(s.turn) > 0.45) tighten(s, rate);
      else dodge(s, rate);
    }
    // In a tight gap, drift off a wall that is too close.
    const drift = Math.abs(mid) - Math.max(0.15, width / 2 - K.SLIM - 0.7);
    if (width < K.START && plan.kind === '' && drift > 0) {
      plan.shift.copy(right).multiplyScalar(Math.sign(mid) * drift);
      if (!against(s, plan.shift)) plan.time = 0.4;
    }
  }

  // Tighten: the gentlest arc that clears. If none does, the one that gets furthest, if it helps.
  function tighten(s, rate) {
    let pick = null, far = hitLen * 1.15;
    for (const [m, v] of ASSIST.TURN.TRY) {
      if (!trace(s, rate * m, s.speed * v, R + ASSIST.TURN.MARGIN * 0.8, ASSIST.TURN.LOOK / Math.sqrt(m), null, 5)) { pick = [m, v]; break; }
      if (hitLen > far && Math.abs(hitN.y) < 0.6) { far = hitLen; pick = [m, v]; }
    }
    if (!pick) return;
    plan.tight = pick[0]; plan.slow = ASSIST.TURN.BRAKE * Math.min(1, (1 - pick[1]) / 0.26);
    plan.hush = 1; plan.kind = 'turn';
  }

  // Sidestep: the smallest parallel shift of his own path that clears what is ahead. If there is
  // none, perhaps the way through is a slot between two walls that he is nearly lined up with.
  function dodge(s, rate) {
    const dist = hitLen, tHit = hitTime, head = -hitN.dot(hitDir), reach = Math.min(1.6, (dist + 12) / s.speed);
    np.copy(hitN).addScaledVector(hitDir, head);
    const across = np.length();
    const stationX = hitAt.x, stationY = hitAt.y, stationZ = hitAt.z;
    if (across > 0.12) {
      np.divideScalar(across);
      if (Math.abs(np.y) < 0.5) np.y = 0; // a building's side: keep his height
      np.normalize();
      const need = (R + D.MARGIN) * (1 - across) + 0.35;
      for (const more of [0, 0.9, 1.8]) {
        const m = need + more;
        if (m > (Math.abs(s.turn) > ASSIST.VETO ? D.TURNING : D.MAX)) break;
        plan.shift.copy(np).multiplyScalar(m);
        if (cast(s.pos, q.copy(s.pos).add(plan.shift), K.SLIM)) continue;
        if (trace(s, rate, s.speed, R + 0.1, reach, plan.shift, 3) && hitLen < dist + 7) continue;
        plan.time = Math.max(0.22, tHit * 0.65); plan.hush = 0.8; plan.kind = 'dodge';
        return;
      }
      plan.shift.set(0, 0, 0);
    }
    if (dist < 6 || Math.abs(s.turn) > 0.6) return;
    // Slot: look through at a few sideways offsets, nearest first: just past the edge he would
    // clip, if that is what he met, then outward.
    const edge = across > 0.12 ? Math.sign(np.dot(right)) * (Math.max(0, K.SLIM + 0.15 - R * across) + 0.15) : 0;
    for (const o of [edge, 0, 0.8, -0.8, 1.7, -1.7, 2.8, -2.8, 4.2, -4.2, 5.8, -5.8]) {
      if (Math.abs(o) > dist * 0.3) break;
      a.copy(s.pos).addScaledVector(right, o);
      b.copy(a).addScaledVector(s.fwd, dist + 9);
      if (cast(a, b, K.SLIM + 0.05)) continue;
      at.set(stationX, stationY, stationZ).addScaledVector(right, o).addScaledVector(s.fwd, 4);
      const R1 = cast(at, q.copy(at).addScaledVector(right, ASSIST.SLOT.WIDE), 0.25), L1 = cast(at, q.copy(at).addScaledVector(right, -ASSIST.SLOT.WIDE), 0.25);
      if (!R1 || !L1) return; // open air on one side: not an opening, so not ours to choose
      const r = R1.t * ASSIST.SLOT.WIDE + 0.25, l = L1.t * ASSIST.SLOT.WIDE + 0.25, w = r + l, mid = o + (r - l) / 2;
      if (w > ASSIST.SLOT.WIDE || Math.abs(mid) > w / 2 + ASSIST.SLOT.MISS) return;
      // Wide enough to fly flat: only clear the edge. Narrow: the middle.
      const slack = Math.max(0, w / 2 - R - 0.8);
      const m = Math.sign(mid) * Math.max(0, Math.abs(mid) - slack);
      plan.shift.copy(right).multiplyScalar(m);
      if (against(s, plan.shift)) return;
      plan.time = Math.max(0.25, tHit * 0.75); plan.hush = 1; plan.kind = 'slot';
      if (w < K.START && tHit < K.AHEAD + 0.1) plan.knife = w;
      // Turn a little onto the line of the walls, if they agree about it.
      const n1 = R1.normal, n2 = L1.normal;
      if (n1.x * n2.x + n1.z * n2.z < -0.95) {
        let e = wrap(Math.atan2(n1.z, -n1.x) - s.yaw); // along the wall: right-hand normal turned a quarter
        if (e > Math.PI / 2) e -= Math.PI; else if (e < -Math.PI / 2) e += Math.PI;
        if (Math.abs(e) < 0.45) plan.yaw = clamp(e * 3, -ASSIST.SLOT.YAW, ASSIST.SLOT.YAW);
      }
      return;
    }
  }
  // Steering into it on purpose: let go, and stay out of the way for a moment.
  function against(s, v) {
    if (Math.abs(s.turn) <= ASSIST.VETO || s.turn * v.dot(right) >= 0) return false;
    plan.shift.set(0, 0, 0); lock = ASSIST.LOCK; return true;
  }

  // s: {pos, fwd, yaw, pitch, aim, bank, yawRate, speed, turn, climb, auth, on}. scale: ASSIST.SCALE or
  // a per-pilot override. Call with on:false to ease everything away.
  function update(dt, s, scale = ASSIST.SCALE) {
    lock = Math.max(0, lock - dt); tunnelLock = Math.max(0, tunnelLock - dt);
    right.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
    let guide = 0;
    if (s.on && scale > 0 && s.speed >= ASSIST.MIN_SPEED) {
      const both = dt > 1 / 45;
      flip = !flip;
      // Openings first: a tunnel he is lined up with leads until he is inside it.
      if (!tunnel && tunnelLock <= 0 && (flip || both)) tunnel = findTunnel(s);
      if (tunnel && !flyTunnel(s, dt)) tunnel = null;
      if (tunnel) guide = 1;
      if (flip || both) lookBeside(s, both ? dt : 2 * dt);
      if (tunnel || lock > 0) clearPlan(); else if (!flip || both) lookAhead(s);
    } else { clearPlan(); tunnel = null; width = Infinity; gapWas = 2 * K.START; }

    /* ease every help in and out */
    if (tunnel) { plan.yaw = want.x; plan.hush = 1; plan.kind = 'tunnel'; }
    const strong = Math.min(1, scale), gap = Math.min(width, plan.knife);
    let edge = fullness(gap);
    want.copy(plan.shift).divideScalar(plan.time).clampLength(0, D.SPEED).multiplyScalar(Math.min(1.5, scale));
    if (lock > 0) want.set(0, 0, 0);
    out.v.lerp(want, 1 - Math.exp(-(want.lengthSq() > out.v.lengthSq() ? D.RATE : 5) * dt));
    if (out.v.lengthSq() < 1e-4 && want.lengthSq() === 0) out.v.set(0, 0, 0);
    out.yaw = damp(out.yaw, plan.yaw * scale, plan.yaw ? 9 : 7, dt);
    tight = damp(tight, plan.tight, plan.tight > tight ? 11 : 3, dt);
    out.tighten = 1 + (tight - 1) * scale;
    if (!tunnel) out.brake = damp(out.brake, plan.slow * strong, plan.slow > out.brake ? 9 : 5, dt);
    out.guide = damp(out.guide, guide * strong, guide ? 9 : 6, dt);
    out.hush = damp(out.hush, plan.hush * strong, plan.hush ? 14 : 6, dt);

    // Knife: pick a side once (the way he already leans, else the right) and keep it.
    if (edge > 0.02) {
      if (!knifeSide) knifeSide = Math.abs(s.bank) > 0.06 ? Math.sign(s.bank) : Math.abs(s.turn) > 0.1 ? Math.sign(s.turn) : 1;
      knifeHeld += dt;
      // In a long alley the wings would fit, roll back level rather than fly it all on edge.
      if (gap > 2 * R + 0.3) edge *= 1 - smoothstep(knifeHeld, K.HOLD, K.HOLD + 0.7);
    } else if (Math.abs(out.knife) < 0.05) { knifeSide = 0; knifeHeld = 0; }
    out.knife = damp(out.knife, edge * (knifeSide || 1) * strong, edge > Math.abs(out.knife) ? 11 : 5.5, dt);
    if (Math.abs(out.knife) < 1e-3) out.knife = 0;
    // On edge he is slim. The full sphere comes back only as fast as there is room for it.
    const slim = R - (R - K.SLIM) * smoothstep(Math.abs(out.knife), 0.2, 0.6);
    if (slim < out.radius) out.radius = slim;
    else if (out.radius < R) {
      const r = Math.min(slim, out.radius + 4 * dt);
      if (!cast(s.pos, q.copy(s.pos).addScaledVector(s.fwd, 0.05), r + 0.03)) out.radius = r;
    }
    out.kind = plan.kind || (edge > 0.02 ? 'knife' : '');
    return out;
  }

  return { update, reset, out };
}
