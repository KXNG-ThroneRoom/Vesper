// Vesper — pilot: gliding flight model and chase camera.
// Conventions: forward -Z, up +Y. `bank` is positive with the right wing down,
// `pitch` is positive nose-up (radians); `speed` is metres per second.
import {district,rail} from './district.js'
import * as T from 'three';
import { createAssist, ASSIST } from './assist.js'; // flight feel: small helps for manual flight

const { clamp, lerp, smoothstep } = T.MathUtils;

const CRUISE = 26, BOOST = 55, CREEP = 7, MIN_SPEED = 4;
const MAX_BANK = 0.85, MAX_UP = 0.6, MAX_DOWN = 0.9;
const RADIUS = 2.4, SKIN = 0.02;
const ARM = 8.6, RISE = 2.3, CAM_RADIUS = 0.8;

// Per axis (x, y, z): lower bound, upper bound, soft margin inside the bound.
// Ceiling (2026-12-15): the tallest modelled spire is the outskirts tower at y≈642
// (x 384, z -226; measured by test/district.mjs). The soft wall begins at 820-45=775,
// so manual flight clears that tip by ~133 m and the Wick's belvedere (240) by far more.
// Start easing above the street lamps. The roof of the city needs a longer margin.
export const BOUNDS = [[-450, 450, 110], [-321, 820, 45, 10], [-850, 70, 110]];
// Held lift/sink (input.vertical ±1): a graceful vertical rate that eases in and out,
// sweeps through the same collision and slows forward speed so tight shafts stay safe.
export const LIFT = 22, LIFT_PACE = 5;
// Manual dive (r4-dive). Only manual input (no `pace`) flies on this energy model; Auto fly,
// Night flight and assisted courses keep their own behaviour unchanged.
// Hold S / Down / drag down: the wing tucks over ~0.7 s, the nose goes past the normal 0.9 rad
// limit to ~1.2 rad, gravity pays speed in (g·sin pitch) against a drag that the tuck halves.
// W / Up after a dive swoops: speed is paid back as height through the same gravity term.
export const DIVE = { G: 9.81, PITCH: 1.2, MAX: 76, SWOOP: 0.85, TUCK_IN: 1.5, TUCK_OUT: 1.1,
  QUAD: 0.0015, QUAD_TUCK: 0.0011, LIN: 0.1, LIN_TUCK: 0.08, TRIM: 0.8 };
// r5-flight — air brake (manual only; C or B, the touch "Slow" button). The cape flares open over
// ~0.2 s (eased `airbrake`), a strong drag pulls speed toward a slow hover-glide of SPEED m/s, the
// path levels while the body pitches NOSE rad up (attitude only), and below ~18 m/s the sink rises
// toward SINK m/s like a wing near the stall, never a fall. Release eases the trim back in.
export const BRAKE = { SPEED: 6, RATE: 1.45, IN: 6, OUT: 2.2, SINK: 2.6, NOSE: 0.34, ARM: 0.2 };
// r5-flight — wall cling. A manual head-on strike (velocity within ~40° of the wall normal, i.e.
// -dir·n > STEEP, on a wall whose |n.y| < 0.5, above MIN_SPEED) stops him flat against the wall.
// He slips SLIP m/s easing to HOLD m/s, E/Q climb along it, and after SETTLE s the next direction
// key pushes off: A/D along the wall, S kicks straight back, W springs up and away. Keys already
// held at impact count only after a release or once held HELD s. Auto fly, Night flight and
// courses never cling; a non-manual update while clinging kicks clear first.
export const CLING = { STEEP: 0.77, MIN_SPEED: 9, SETTLE: 0.3, HELD: 0.8, SLIP: 1.1, HOLD: 0.2, CLIMB: 3.2,
  PUSH: 32, PUSH_BOOST: 44, COOLDOWN: 0.8, GAP: 0.55, GRACE: 30 };
// Manual turning (flight tune 2026-12). Turn rate at full bank is K / speed rad/s, held between
// MIN and MAX: the radius is about speed² / K (19 m at the 26 m/s cruise, a little tighter than the
// original 30 / speed). The bank follows the keys on a critically damped spring, so it rolls in and
// fades back to level smoothly: IN rad/s rolling into a turn, OUT rolling back (~0.33 s each).
// The chase camera follows the heading at CAM /s and leads into the turn by LEAD s of the yaw rate,
// eased in at LEAD_EASE /s (none at the default).
// Auto fly, Night flight and courses keep the original response (30 / speed, first-order bank).
export const TURN = { K: 36, MIN: 0.55, MAX: 2, IN: 12, OUT: 12, LEAD: 0, LEAD_EASE: 4, CAM: 3.8 };
// Flight feel (2026-12-21), manual flight only.
// PITCH, PITCH_DIVE: how quickly the path follows the stick (/s), open wing and tucked. LIFT_IN,
// LIFT_OUT: E/Q easing (/s). NOSE_MAX: the fastest a brush with a wall may swing the nose (rad/s).
// The body leads the path. Its attitude rides on three lively springs (W rad/s, Z damping) that
// lean, nod and yaw into a turn or a pull before the path bends, run a little past, and settle:
// ROLL × the bank asked for, NOSE × the pitch still to come (at most NOSE_CAP rad), SLIP rad of yaw
// into the turn at full bank. It is only his attitude: the path and the camera never see it.
export const FEEL = { PITCH: 3.4, PITCH_DIVE: 1.9, LIFT_IN: 2.4, LIFT_OUT: 3, NOSE_MAX: 5,
  W: 9.5, Z: 0.55, W_KNIFE: 14, Z_KNIFE: 0.72, ROLL: 1.13, NOSE: 0.4, NOSE_CAP: 0.26, SLIP: 0.12, LEAN: 0.11 };
// Low over the floor the wing is tighter and the glide a little slower: blends in between the two
// heights TOP and FULL (m, world), with no key held. K and MAX as in TURN; SPEED is the trim there.
export const LOW = { TOP: -215, FULL: -275, K: 50, MAX: 2.3, SPEED: 23 };
// Precision flying (held key, input.precise): blends over ~1/EASE s to a tight, quick wing for
// threading streets: K 60 (radius ~5.4 m at SPEED), a quicker bank, a camera that leads into the
// turn, and the speed easing down toward SPEED m/s while held (extra drag BLEED /s above it).
// Release blends back and the trim returns him to cruise.
export const PRECISE = { K: 60, MAX: 2.4, IN: 12, OUT: 20, LEAD: 0.1, SPEED: 18, EASE: 4, BLEED: 0.35 };
// U-turn (flight tune 2026-12): one key flies a smooth 180° reversal for you. The preferred shape
// is a climbing pivot: pull up along the street, swing round at the top, drop back down the same
// line the other way, with no sideways room needed (a 12 m street is enough). In open air a flat
// banked half-circle may be used instead. Every candidate path is swept through the collision world
// before it starts (RADIUS + CLEAR), tallest and longest first; if none is clear the request is
// refused. Entry and exit speed are the current speed, so there is no jolt at either end.
// DUR s is the preferred length; RISE m the climb tiers; FLAT m the flat half-circle radii.
export const UTURN = { DUR: 2.4, RISE: [12, 8.5, 6], REACH: [1, 0.75, 0.55], FLAT: [14, 10], CLEAR: 0.35,
  MIN_SPEED: 10, PITCH: 0.55, BANK: 0.6 };

// Launch glide slope: from (0, 0, -10) to 22 m above the rail bridge (y -44, z -127).
const LAUNCH_DROP = district.launch[1] - (rail.origin[1] + 22), LAUNCH_RUN = district.launch[2] - rail.origin[2];
const LAUNCH_PITCH = -Math.atan2(LAUNCH_DROP, LAUNCH_RUN);

const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const axis = (v) => clamp(+v || 0, -1, 1);

// Signed inward push, 0 in open air rising to ±1 at the bound itself.
const edge = (v, [lo, hi, m, floorMargin=m]) => clamp((lo + floorMargin - v) / floorMargin, 0, 1) - clamp((v - hi + m) / m, 0, 1);

export function createPilot(camera, root, world) {
  const pos = new T.Vector3(), fwd = new T.Vector3(), step = new T.Vector3();
  const wall = new T.Vector3(), tmp = new T.Vector3();
  const eye = new T.Vector3(), look = new T.Vector3();

  // flight tune: manual bank spring velocity; manual yaw rate (rad/s) and its eased copy for the camera lead
  let bankV = 0, yawRate = 0, lead = 0, prec = 0; // prec: precision blend 0..1
  // flight feel: the body's own attitude (roll, nose, yaw off the path) and its spring speeds.
  const att = { roll: 0, nose: 0, slip: 0, vr: 0, vn: 0, vs: 0 };
  let rad = RADIUS; // the swept sphere: slimmer while he is on edge (src/assist.js)
  let low = 0; // flight feel: how far down in the floor's streets he is, 0..1
  let turnabout = null; // flight tune: the U-turn in progress (see UTURN)
  let yaw = 0, pitch = 0, bank = 0, speed = CRUISE, approach = false, grazed = false, lift = 0;
  const rise = new T.Vector3();
  const previous = new T.Vector3();
  let travelled = 0, stalled = 0, recover = 0, exitYaw = 0, exitPitch = 0;
  let camYaw = 0, camV = 0, camPitch = 0, camRoll = 0, arm = 1, fov = 62;
  let dive = 0, manual = false; // tuck 0..1; true while the last update came from the player
  // r5-flight: eased air brake, wall cling state and its eased pose/camera weights.
  let airbrake = 0, cling = null, ck = 0, cc = 0, gap = 0, cooldown = 0, kick = 9, clingArm = 1, side = 1;
  const clingN = new T.Vector3(), firstN = new T.Vector3(), dirIn = new T.Vector3(), probe = new T.Vector3();
  const qWall = new T.Quaternion(), basis = new T.Matrix4(), bx = new T.Vector3(), bz = new T.Vector3(0, -1, 0);
  const cEye = new T.Vector3(), cLook = new T.Vector3(), body = new T.Vector3();
  let firstHit = false;
  let orbit = null; // r5-flight: after a push-off the chase camera swings round on a timed ease
  let hold = null;  // r5-flight: the camera's offset at the push-off, eased out of (continuous frame 0)
  const aimAt = new T.Vector3();

  const cast = (a, b, r) => (world && world.cast ? world.cast(a, b, r) : null);
  root.userData.world = world; // r6-glider: the glider casts for lamp visibility and rain cover
  const helper = world && world.cast ? createAssist(cast, RADIUS, world.tunnels) : null, help = helper?.out;

  // One exact-enough step of a damped spring from x (speed v) toward `to`, in short substeps.
  function spring(x, v, to, w, z, dt) {
    const n = Math.max(1, Math.ceil(dt * w / 0.25)), h = dt / n;
    for (let i = 0; i < n; i++) { v += (w * w * (to - x) - 2 * z * w * v) * h; x += v * h; }
    return [x, v];
  }
  // The body's attitude this frame. `turn` and `aim` are what is asked of the wing; the path follows
  // them a moment later. Off (live = false) it settles onto the path.
  function stance(dt, live, turn = 0, aim = pitch) {
    const k = help ? help.knife : 0, on = Math.abs(k);
    if (!live) { // settle onto the path; exactly on it once settled
      const e = Math.exp(-6 * dt);
      att.vr = att.vn = att.vs = 0; lastBank = bank;
      for (const c of ['roll', 'nose', 'slip']) att[c] = Math.abs(att[c]) < 1e-4 ? 0 : att[c] * e;
      return;
    }
    let roll = 0, nose = 0, slip = 0;
    const lean = turn * MAX_BANK * FEEL.ROLL * (help ? 1 + 0.35 * (help.tighten - 1) : 1);
    const side = help ? help.v.x * Math.cos(yaw) - help.v.z * Math.sin(yaw) - 3 * help.yaw : 0;
    roll = clamp(lean + clamp(side * FEEL.LEAN, -0.6, 0.6), -1.15, 1.15);
    roll += (Math.sign(k) * ASSIST.KNIFE.ROLL - roll) * on - bank;
    nose = clamp((aim - pitch) * FEEL.NOSE, -FEEL.NOSE_CAP, FEEL.NOSE_CAP) * (1 - 0.7 * on);
    slip = -turn * FEEL.SLIP * (1 - on);
    const w = lerp(FEEL.W, FEEL.W_KNIFE, on), z = lerp(FEEL.Z, FEEL.Z_KNIFE, on);
    // the roll spring carries the whole bank, so the body starts before the path and arrives past it
    const [r, vr] = spring(att.roll + lastBank, att.vr, roll + bank, w, z, dt);
    att.vr = vr; att.roll = r - bank; lastBank = bank;
    [att.nose, att.vn] = spring(att.nose, att.vn, nose, FEEL.W * 0.85, FEEL.Z, dt);
    [att.slip, att.vs] = spring(att.slip, att.vs, slip, FEEL.W * 0.7, FEEL.Z, dt);
  }
  let lastBank = 0;
  function still() { att.roll = att.nose = att.slip = att.vr = att.vn = att.vs = 0; lastBank = bank; camV = low = 0; rad = RADIUS; helper?.reset(); }

  const heading = () => {
    const c = Math.cos(pitch);
    return fwd.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c);
  };

  // Fade outward motion to nothing across the margin: a soft wall, never a teleport.
  function confine() {
    for (let i = 0; i < 3; i++) {
      const push = edge(pos.getComponent(i), BOUNDS[i]), v = step.getComponent(i);
      if (push * v < 0) step.setComponent(i, v * (1 - push * push));
    }
  }

  // Sweep the body along `step`, sliding along whatever it meets.
  function slide() {
    for (let i = 0; i < 3; i++) {
      const len = step.length();
      if (len < 1e-5) return;
      const hit = cast(pos, tmp.copy(pos).add(step), rad);
      if (!hit) { pos.add(step); return; }
      const t = Math.max(0, hit.t - SKIN / len);
      wall.copy(hit.normal);
      if (!firstHit) { firstHit = true; firstN.copy(hit.normal); } // r5-flight
      grazed = true;
      pos.addScaledVector(step, t).addScaledVector(wall, SKIN * 0.5);
      step.multiplyScalar(1 - t);
      const into = step.dot(wall);
      if (into < 0) step.addScaledVector(wall, -into);
    }
  }

  // In a concave corner neither wall tangent may lead out. Sample a fan of
  // swept paths and smoothly bank toward the nearest clear heading.
  function chooseExit() {
    let best = -Infinity;
    for (const tilt of [0, 0.52, -0.62]) {
      for (let j = -8; j < 8; j++) {
        const angle = yaw + j * Math.PI / 8;
        tmp.set(-Math.sin(angle), Math.tan(tilt), -Math.cos(angle)).normalize();
        const hit = cast(pos, tmp.multiplyScalar(26).add(pos), rad < RADIUS ? 0.6 : RADIUS); // flight feel: slim in a slot
        const score = (hit ? hit.t : 1) - 0.018 * Math.abs(j) - 0.06 * Math.abs(tilt);
        if (score > best) {
          best = score;
          exitYaw = angle;
          exitPitch = tilt;
        }
      }
    }
    recover = 1.25;
    approach = false;
    stalled = 0;
  }

  function pose() {
    // r5-flight: the air brake lifts the nose (attitude only, the path stays level); on a wall the
    // body turns flat against it, belly to the stone, head up, and sits GAP m from the face.
    // flight feel: plus his own lively attitude, off the path (see FEEL).
    root.rotation.set(pitch + BRAKE.NOSE * airbrake * (1 - ck) + att.nose, yaw + att.slip, -bank - att.roll, 'YXZ');
    if (ck > 1e-3) {
      bx.crossVectors(clingN, bz);
      qWall.setFromRotationMatrix(basis.makeBasis(bx, clingN, bz));
      root.quaternion.slerp(qWall, ck);
    }
    root.position.copy(pos).addScaledVector(clingN, -gap);
    root.userData.brake = airbrake;
    root.userData.cling = ck;
    root.userData.clingT = cling ? cling.t : -1;
    root.userData.impact = cling ? cling.impact : 0;
    root.userData.kick = kick;
    root.userData.side = side;
    pilot.clinging = !!cling;
    pilot.airbrake = airbrake;
    pilot.wall = cling ? clingN.toArray() : null;
    pilot.position = pos;
    pilot.speed = speed;
    pilot.bank = bank;
    pilot.pitch = pitch;
    pilot.yaw = yaw;
    pilot.dive = dive;
    pilot.manual = manual;
    pilot.body.roll = bank + att.roll; pilot.body.nose = att.nose; pilot.body.slip = att.slip; pilot.body.radius = rad;
    // the glider draws its wing in on edge, and the near wing back in a sidestep (+ : moving right)
    root.userData.knife = manual && help ? help.knife : 0;
    root.userData.dodge = manual && help ? clamp((help.v.x * Math.cos(yaw) - help.v.z * Math.sin(yaw)) / 6, -1, 1) : 0;
    // The glider reads its tuck from here, so main.js's animate(t, speed, bank, pitch) is unchanged.
    root.userData.dive = dive;
    root.userData.graze = grazed; // r6-glider: brushed a surface this frame (a flinch)
  }

  function chase(dt, gaze) {
    if (orbit) { // r5-flight: from the wall view round to behind him, eased in time (no whip)
      orbit.t += dt;
      const k = clamp(orbit.t / orbit.dur, 0, 1), e = k * k * k * (k * (k * 6 - 15) + 10);
      camYaw = orbit.from + (orbit.delta + wrap(yaw - orbit.yaw)) * e;
      camV = 0;
      if (k >= 1) orbit = null;
    } else { // flight tune: under manual turns the camera leads into the turn (yawRate is 0 otherwise)
      lead = damp(lead, yawRate * lerp(TURN.LEAD, PRECISE.LEAD, prec), TURN.LEAD_EASE, dt);
      if (manual) { // flight feel: a second-order follow, 1 / CAM s behind, that starts and stops softly
        const w = 2 * TURN.CAM, x = -wrap(yaw + lead - camYaw), c = camV + w * x, e = Math.exp(-w * dt);
        camYaw += (x + c * dt) * e - x;
        camV = (camV - w * c * dt) * e;
      } else {
        const d = wrap(yaw + lead - camYaw) * (1 - Math.exp(-5 * dt));
        camYaw += d; if (dt > 0) camV = d / dt;
      }
    }
    // Dive: the camera follows a little more of the nose down and trails ~10% further back,
    // and the lens opens a few degrees past boost speed. All of it eased; no shake.
    camPitch = damp(camPitch, gaze ?? pitch * (0.6 + 0.12 * dive), 3, dt);
    camRoll = damp(camRoll, bank * 0.08, 3, dt);
    fov = damp(fov, 62 + 12 * smoothstep(speed, CRUISE, BOOST) + 4 * smoothstep(speed, BOOST, DIVE.MAX), 2.5, dt);

    const tall = Math.max(0, 1 - (camera.aspect || 1)); // portrait: pull back and widen
    const c = Math.cos(camPitch);
    look.set(-Math.sin(camYaw) * c, Math.sin(camPitch), -Math.cos(camYaw) * c);
    // r5-flight: braking draws the camera in a little.
    eye.copy(pos).addScaledVector(look, -ARM * (1 + 0.5 * tall) * (1 + 0.1 * dive) * (1 - BRAKE.ARM * airbrake));
    eye.y += RISE;

    // Shorten the arm at once when blocked, let it ease back out when clear.
    const hit = cast(pos, eye, CAM_RADIUS), reach = hit ? hit.t : 1;
    arm = reach < arm ? reach : damp(arm, reach, 3, dt);

    camera.position.lerpVectors(pos, eye, arm);
    tmp.copy(pos).addScaledVector(look, 14);
    tmp.y += 2.6; // aim above the glider so it sits in the lower third

    // r5-flight: on a wall the camera eases out and round to a three-quarter view, him on the
    // stone to one side of the frame and the open air he will launch into on the other.
    cc = damp(cc, cling ? 1 : 0, cling ? 2.4 : 1.7, dt);
    const w = cc * cc * (3 - 2 * cc);
    if (w > 1e-3) {
      const yf = Math.atan2(clingN.x, clingN.z); // facing the wall
      body.copy(pos).addScaledVector(clingN, -gap);
      cEye.set(Math.cos(yf) * side, 0, -Math.sin(yf) * side); // along the wall, toward `side`
      cLook.copy(body).addScaledVector(clingN, 3.2).addScaledVector(cEye, -1.2);
      cLook.y += 0.6;
      cEye.multiplyScalar(4.6).addScaledVector(clingN, 7.6).add(body);
      cEye.y += 2 + 1.5 * tall;
      probe.copy(body).addScaledVector(clingN, 1.2);
      const ch = cast(probe, cEye, CAM_RADIUS), cr = ch ? ch.t : 1;
      clingArm = cr < clingArm ? cr : damp(clingArm, cr, 3, dt);
      cEye.sub(probe).multiplyScalar(clingArm).add(probe);
      camera.position.lerp(cEye, w);
      tmp.lerp(cLook, w);
    }
    if (hold) {
      hold.t += dt;
      const k = clamp(hold.t / hold.dur, 0, 1), r = 1 - k * k * k * (k * (k * 6 - 15) + 10);
      camera.position.lerp(probe.copy(root.position).add(hold.off), r);
      tmp.lerp(cLook.copy(root.position).add(hold.look), r);
      if (k >= 1) hold = null;
    }
    aimAt.copy(tmp);
    camera.up.set(0, 1, 0);
    camera.lookAt(tmp);
    camera.rotateZ(-camRoll * (1 - w));
    camera.fov = fov * (1 + 0.28 * tall);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
  }

  function launch() {
    pos.fromArray(district.launch);
    yaw = bank = camYaw = camRoll = bankV = yawRate = 0;
    pitch = LAUNCH_PITCH;
    camPitch = pitch * 0.6;
    speed = CRUISE;
    approach = true;
    recover = stalled = travelled = 0; previous.copy(pos);
    arm = 1;
    fov = 62;
    dive = lift = 0; manual = false;
    unstick(); // r5-flight
    still();
    pose();
    chase(0);
  }

  // Take off from a walker's safe point: world metres [x, y, z], yaw in the pilot's convention
  // (0 faces -Z, positive turns toward -X), pitch nose-up radians. Returns false and leaves
  // every bit of state untouched if the point is outside the flight bounds, within a body
  // radius of anything, or faces a wall closer than 6 m.
  const probeA = new T.Vector3(), probeB = new T.Vector3();
  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  function launchFrom(at, yawIn = 0, pitchIn = 0) {
    if (!at || at.length < 3) return false;
    const p = [+at[0], +at[1], +at[2]], y0 = +yawIn, p0 = clamp(+pitchIn || 0, -MAX_DOWN, MAX_UP);
    if (!p.every(Number.isFinite) || !Number.isFinite(y0)) return false;
    for (let i = 0; i < 3; i++) if (p[i] <= BOUNDS[i][0] || p[i] >= BOUNDS[i][1]) return false;
    probeA.fromArray(p);
    for (const d of DIRS) if (cast(probeA, probeB.fromArray(d).add(probeA), RADIUS)) return false;
    const c = Math.cos(p0);
    probeB.set(-Math.sin(y0) * c, Math.sin(p0), -Math.cos(y0) * c).multiplyScalar(12).add(probeA);
    const runway = cast(probeA, probeB, RADIUS);
    if (runway && runway.t < 0.5) return false;
    pos.copy(probeA);
    yaw = camYaw = wrap(y0);
    pitch = p0;
    camPitch = pitch * 0.6;
    bank = camRoll = bankV = yawRate = 0;
    speed = CRUISE * 0.8; // a stepping-off speed; trim brings it to cruise within a few seconds
    approach = false;
    recover = stalled = travelled = 0; previous.copy(pos);
    arm = 1;
    fov = 62;
    dive = lift = 0; manual = true;
    unstick(); // r5-flight
    still();
    pose();
    chase(0);
    return true;
  }

  /* ---------------------------------------------- r5-flight: wall cling */

  function unstick() {
    cling = null; orbit = hold = null; turnabout = null;
    airbrake = ck = cc = gap = cooldown = 0;
    kick = 9; clingArm = 1;
  }

  // A face to press against, not a corner, edge or pole: four probes around the contact (±1.4 m
  // along the wall, ±1 m up and down) all meet a face turned the same way within 2 m. Deco piers
  // and recesses pass; at a corner a probe misses or meets the other face (tilted normal).
  function flatFace(n) {
    const yf = Math.atan2(n.x, n.z), rx = Math.cos(yf), rz = -Math.sin(yf);
    for (const [a, b] of [[1.4, 0], [-1.4, 0], [0, 1], [0, -1]]) {
      tmp.set(pos.x + rx * a, pos.y + b, pos.z + rz * a);
      const h = cast(tmp, probe.copy(tmp).addScaledVector(n, -(RADIUS + 2)), 0.5);
      if (!h || h.normal.dot(n) < 0.9) return false;
    }
    return true;
  }

  // Strike: stop dead, flat against the wall. Keys already held at impact are latched.
  function grab(n, hitSpeed, turnIn, climbIn) {
    clingN.set(n.x, 0, n.z).normalize();
    const yf = Math.atan2(clingN.x, clingN.z);
    // Swing the camera round on the side it already leans toward (else the right).
    const lean = (camera.position.x - pos.x) * Math.cos(yf) - (camera.position.z - pos.z) * Math.sin(yf);
    side = lean < -0.3 ? -1 : 1;
    cling = { t: 0, impact: clamp(hitSpeed / 40, 0.35, 1), kind: null,
      latch: { turn: Math.abs(turnIn) > 0.3, climb: Math.abs(climbIn) > 0.3 }, held: { turn: 0, climb: 0 } };
    speed = 0; lift = 0; recover = 0; approach = false; stalled = travelled = 0;
    rad = RADIUS; helper?.reset();
    previous.copy(pos);
    pilot.clings++;
  }

  // Launch off the wall toward `kind`, through the nearest clear heading to the one asked for.
  function pushOff(kind, boost) {
    const n = clingN, yf = Math.atan2(n.x, n.z), rx = Math.cos(yf), rz = -Math.sin(yf);
    const s = kind === 'left' ? -1 : kind === 'right' ? 1 : 0;
    const dx = s ? rx * s * 0.87 + n.x * 0.5 : n.x, dz = s ? rz * s * 0.87 + n.z * 0.5 : n.z;
    const want = Math.atan2(-dx, -dz), p0 = kind === 'up' ? 0.8 : kind === 'back' ? 0.06 : 0.12;
    let best = -Infinity, by = want, bp = p0, clear = false;
    for (const dp of [0, 0.3, -0.25, 0.6]) {
      for (let j = 0; j <= 12; j++) {
        const off = (j % 2 ? -1 : 1) * Math.ceil(j / 2) * 0.22, a = want + off;
        const pp = clamp(p0 + dp, -0.5, DIVE.SWOOP), c = Math.cos(pp);
        tmp.set(-Math.sin(a) * c, Math.sin(pp), -Math.cos(a) * c);
        if (tmp.x * n.x + tmp.z * n.z < 0.12) continue; // it must leave the wall
        const hit = cast(pos, probe.copy(pos).addScaledVector(tmp, 24), RADIUS);
        const score = (hit ? hit.t : 1.5) - 0.04 * Math.abs(off) - 0.05 * Math.abs(dp);
        if (score > best) { best = score; by = a; bp = pp; clear = !hit; }
      }
    }
    // Reseed the chase camera on the ray the wall camera already sits on, then orbit it round.
    const ox = camera.position.x - pos.x, oz = camera.position.z - pos.z;
    camYaw = Math.atan2(ox, oz);
    camPitch = clamp(-Math.atan2(camera.position.y - pos.y - RISE, Math.hypot(ox, oz)), -0.6, 0.6);
    const delta = wrap(by - camYaw);
    orbit = { from: camYaw, yaw: by, delta, t: 0, dur: 0.5 + 0.5 * Math.abs(delta) };
    hold = { off: camera.position.clone().sub(root.position), look: aimAt.clone().sub(root.position), t: 0, dur: 1.1 };
    cc = 0;
    yaw = by; pitch = bp; bank = s * 0.5; bankV = yawRate = 0;
    speed = boost ? CLING.PUSH_BOOST : CLING.PUSH;
    pilot.pushed = { kind, yaw: by, pitch: bp, clear, axis: s ? 'turn' : 'climb', wall: n.toArray() };
    cling = null; cooldown = CLING.COOLDOWN; kick = 0;
    lift = recover = stalled = travelled = 0;
    previous.copy(pos);
  }

  // While on the wall: hold (slip easing to a grip), climb with E/Q, wait for a push-off key.
  // Returns false once he has left the wall and normal flight should run this frame.
  function holdWall(dt, turn, climb, vertical, boost) {
    if (!manual) { pushOff('back', false); return false; } // Auto fly took over: kick clear first
    cling.t += dt;
    ck = damp(ck, 1, 9, dt);
    dive = damp(dive, 0, 4, dt);
    airbrake = damp(airbrake, 0, BRAKE.OUT, dt);
    yaw += wrap(Math.atan2(clingN.x, clingN.z) - yaw) * (1 - Math.exp(-6 * dt));
    pitch = damp(pitch, 0, 6, dt);
    bank = damp(bank, 0, 6, dt); bankV = yawRate = 0;
    stance(dt, false);
    // How close the body may sit: a cornice or balcony keeps it further off the face.
    const near = cast(pos, probe.copy(pos).addScaledVector(clingN, -RADIUS), 0.5);
    const room = near ? near.t * RADIUS : 0;
    gap = damp(gap, clamp(Math.min(RADIUS - CLING.GAP, room - 0.05), 0, RADIUS), 10, dt);
    // Slip down a little after the strike, then grip; E/Q climb along the face.
    const vy = vertical ? vertical * CLING.CLIMB : -lerp(CLING.HOLD, CLING.SLIP, Math.exp(-1.6 * cling.t));
    step.set(0, vy * dt, 0);
    confine();
    slide();
    for (const [k, v] of [['turn', turn], ['climb', climb]]) {
      if (!cling.latch[k]) continue;
      if (Math.abs(v) < 0.3) cling.latch[k] = false;
      else if ((cling.held[k] += dt) > CLING.HELD) cling.latch[k] = false;
    }
    let kind = null;
    if (cling.t >= CLING.SETTLE) {
      const tx = cling.latch.turn ? 0 : turn, ty = cling.latch.climb ? 0 : climb;
      if (Math.max(Math.abs(tx), Math.abs(ty)) > 0.5)
        kind = Math.abs(tx) >= Math.abs(ty) ? (tx < 0 ? 'left' : 'right') : (ty < 0 ? 'back' : 'up');
    }
    if (!kind && !near) kind = vertical > 0 ? 'up' : 'back'; // the wall ended under or over him
    if (kind) pushOff(kind, boost);
    return true;
  }

  // Flight tune: the manual bank, an exact critically damped step toward `target` over h s.
  function bankTo(target, h) {
    const w = target * bank < 0 || Math.abs(target) < Math.abs(bank) ? lerp(TURN.OUT, PRECISE.OUT, prec) : lerp(TURN.IN, PRECISE.IN, prec);
    const x = bank - target, c = bankV + w * x, e = Math.exp(-w * h);
    bank = target + (x + c * h) * e;
    bankV = (bankV - w * c * h) * e;
    if (Math.abs(bank) > MAX_BANK) { bank = Math.sign(bank) * MAX_BANK; bankV = 0; }
  }

  /* ------------------------------------------------- flight tune: U-turn */

  // Point on a U-turn path at k (0..1): forward F·sin(πk), sideways L·(1 - cos πk), up H·sin²(πk).
  const ufwd = new T.Vector3(), uside = new T.Vector3(), uat = new T.Vector3(), ua = new T.Vector3();
  function pathAt(u, k, out) {
    const s = Math.sin(Math.PI * k);
    return out.copy(u.p0).addScaledVector(u.f, u.F * s).addScaledVector(u.r, u.side * u.L * (1 - Math.cos(Math.PI * k)))
      .setY(u.p0.y + u.H * s * s);
  }
  function clearPath(u) {
    ua.copy(u.p0);
    for (let i = 1; i <= 32; i++) {
      pathAt(u, i / 32, uat);
      if (cast(ua, uat, RADIUS + UTURN.CLEAR)) return false;
      ua.copy(uat);
    }
    return true;
  }
  // Ask for a U-turn. Returns true if one started (or is already flying), false if there is no room.
  function uturn(prefer = 0) {
    if (turnabout) return true;
    if (cling || recover > 0) return false;
    const v = Math.max(speed, UTURN.MIN_SPEED), side = prefer ? Math.sign(prefer) : bank < -0.05 ? -1 : 1;
    ufwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    uside.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const base = { p0: pos.clone(), f: ufwd.clone(), r: uside.clone(), yaw0: yaw, pitch0: pitch, t: 0, v };
    const tries = [];
    for (const H of UTURN.RISE) for (const m of UTURN.REACH) tries.push({ F: v * UTURN.DUR * m / Math.PI, L: 0, H, side });
    for (const R of UTURN.FLAT) for (const sd of [side, -side]) tries.push({ F: R, L: R, H: 3, side: sd });
    for (const c of tries) {
      const u = { ...base, ...c, D: Math.PI * c.F / v };
      if (u.D < 0.9) continue;
      if (!clearPath(u)) continue;
      turnabout = u; approach = false;
      pilot.uturns = (pilot.uturns || 0) + 1;
      pilot.turnabout = u.L ? 'flat' : 'pivot';
      return true;
    }
    return false;
  }
  function flyTurnabout(dt) {
    const u = turnabout;
    u.t += dt;
    const k = Math.min(1, u.t / u.D), s = Math.sin(Math.PI * k);
    pathAt(u, k, uat);
    if (cast(pos, uat, RADIUS)) { turnabout = null; pilot.turnabout = null; return false; } // never expected: fly on
    pos.copy(uat);
    // Heading: a flat turn swings round evenly; the pivot swings round over the top (smootherstep).
    const q = u.L ? k : clamp((k - 0.22) / 0.56, 0, 1), e = u.L ? q : q * q * q * (q * (q * 6 - 15) + 10);
    yaw = u.yaw0 - u.side * Math.PI * e;
    // Nose up on the way up, level over the top, nose down on the way back; the entry pitch eases out.
    pitch = lerp(u.pitch0, 0, smoothstep(k, 0, 0.25)) + (u.L ? 0 : UTURN.PITCH * Math.sin(2 * Math.PI * k));
    bank = u.side * (u.L ? MAX_BANK : UTURN.BANK) * smoothstep(s, 0, 0.7);
    bankV = yawRate = lift = 0;
    dive = damp(dive, 0, 4, dt);
    airbrake = damp(airbrake, 0, BRAKE.OUT, dt);
    grazed = false;
    if (k >= 1) {
      yaw = wrap(yaw); pitch = 0; bank = 0;
      speed = u.v;
      previous.copy(pos); stalled = travelled = 0;
      turnabout = null; pilot.turnabout = null;
    }
    return true;
  }

  function update(dt, input = {}) {
    dt = clamp(+dt || 0, 0, 0.15);
    const turnIn = axis(input.turn), vertical = axis(input.vertical);
    let turn = turnIn, climb = axis(input.climb);
    const climbIn = climb;
    const brake = !!input.brake, boost = !brake && !!input.boost;
    root.userData.boost = boost; // r6-glider: arms sweep back a little under boost

    // An untouched launch slips over the express, then dips under the promenade.
    // Hand over on the first steering input. Follow distance, independent of frame rate.
    if (climb || turn || vertical || brake || pos.z < -385) approach = false;
    // Manual = the player's own keys/drag. Auto fly always sends `pace`; `input.auto` also opts out.
    manual = !(input.pace > 0) && !input.auto;

    // r5-flight: wall cling and push-off.
    kick += dt;
    cooldown = Math.max(0, cooldown - dt);
    if (cling && holdWall(dt, turnIn, climbIn, vertical, boost)) { pose(); chase(dt); return; }
    // flight tune: a U-turn flies itself (keys wait until it ends); Auto fly taking over ends it.
    if (turnabout && !manual) { turnabout = null; pilot.turnabout = null; }
    if (turnabout && flyTurnabout(dt)) { helper?.reset(); rad = RADIUS; stance(dt, false); pose(); chase(dt, 0.12 * Math.sin(Math.PI * clamp(turnabout ? turnabout.t / turnabout.D : 1, 0, 1))); return; }
    if (!cling) { ck = damp(ck, 0, 5, dt); gap = damp(gap, 0, 6, dt); }
    // The key that launched him off the wall doesn't also dive him for the first moments.
    if (pilot.pushed && pilot.pushed.axis === 'climb' && kick < 0.7) climb *= smoothstep(kick, 0.35, 0.7);
    // r5-flight: air brake, eased in quickly and out more gently.
    airbrake = damp(airbrake, manual && brake ? 1 : 0, manual && brake ? BRAKE.IN : BRAKE.OUT, dt);
    // Tuck builds while the player holds a firm dive, and opens again on release.
    const tuckWant = manual && !vertical && !brake ? smoothstep(-climb, 0.3, 0.9) : 0;
    dive = damp(dive, tuckWant, tuckWant > dive ? DIVE.TUCK_IN : DIVE.TUCK_OUT, dt);
    // Swoop: when fast, W may raise the nose further than the calm-flight limit.
    const swoop = manual ? DIVE.SWOOP * smoothstep(speed, CRUISE + 6, BOOST) : 0;
    let aim = climb * (climb > 0 ? Math.max(MAX_UP, swoop) : MAX_DOWN + (DIVE.PITCH - MAX_DOWN) * dive);
    // Lift/sink: ease the vertical rate in and out; level the nose unless pitch is also held.
    lift = damp(lift, vertical * LIFT, manual ? (vertical ? FEEL.LIFT_IN : FEEL.LIFT_OUT) : vertical ? 1.6 : 2.4, dt);
    if (vertical && !climb) aim *= 0.2;
    if (approach) {
      const targetYaw = 0.27 * smoothstep(-pos.z, 273, 310) * (1 - smoothstep(-pos.z, 337, 371));
      turn = (yaw - targetYaw) * 2.25 + bank * 0.18;
      if (pos.z > rail.origin[2]) aim = LAUNCH_PITCH;
      else if (pos.z < -219) aim = -0.20 * (1 - smoothstep(-pos.z, 273, 300));
    }
    // r5-flight: braking levels the path (W/S still nudge it); the nose-up is attitude only.
    if (airbrake > 1e-3) aim = lerp(aim, clamp(aim * 0.4, -0.35, 0.25), airbrake);

    // Bounds: bank away while heading outward, plus a faint inward bias so a
    // glider running along the edge drifts back inside instead of orbiting.
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const px = edge(pos.x, BOUNDS[0]), py = edge(pos.y, BOUNDS[1]), pz = edge(pos.z, BOUNDS[2]);
    const out = 0.2 * Math.hypot(px, pz) + sy * px + cy * pz;
    if (out > 0) turn += (px * cy - pz * sy >= 0 ? 1 : -1) * Math.min(1.5, 4 * out);
    if (py < 0) aim = Math.min(aim, lerp(MAX_UP, -0.15, -py));
    if (py > 0) aim = Math.max(aim, lerp(-MAX_DOWN, 0.15, py));
    // The lift also fades out across the soft ceiling and floor margins.
    if (py * lift < 0) lift *= 1 - Math.abs(py);
    // Feel for a ceiling or floor before reaching it: ease the lift to a stop short of contact.
    if (Math.abs(lift) > 0.05) {
      const probe = cast(pos, tmp.copy(pos).setY(pos.y + Math.sign(lift) * (RADIUS + Math.abs(lift) * 0.9)), RADIUS * 0.9);
      if (probe) lift *= clamp(probe.t * 1.2 - 0.2, 0, 1);
    }

    // Look ahead and lean away from whatever is coming, before touching it.
    heading();
    // flight feel: how tight the wing turns here, then what the assist would do about what is coming.
    prec = damp(prec, manual && input.precise ? 1 : 0, PRECISE.EASE, dt); // flight tune: precision flying eases in and out
    low = damp(low, manual ? smoothstep(-pos.y, -LOW.TOP, -LOW.FULL) : 0, 1.5, dt);
    const authority = () => manual ? clamp(lerp(lerp(TURN.K, LOW.K, low), PRECISE.K, prec) / speed, TURN.MIN, lerp(lerp(TURN.MAX, LOW.MAX, low), PRECISE.MAX, prec))
      : clamp(30 / speed, 0.55, 2); // slower flies tighter
    let stand = 1; // how much of the look-ahead below still applies while an assist leads
    if (helper) {
      const free = manual && !approach && !vertical && !brake && recover <= 0 && cooldown <= 0 && kick > 0.8;
      helper.update(dt, { on: free, pos, fwd, yaw, pitch, aim, bank, yawRate, speed, turn: clamp(turn, -1, 1), climb, auth: authority() }, pilot.assist ?? ASSIST.SCALE);
      if (!manual) helper.reset();
      rad = help.radius;
      stand = 1 - help.hush;
    }
    const ahead = cast(pos, tmp.copy(pos).addScaledVector(fwd, Math.max(14, speed * 0.8)), rad);
    if (ahead) {
      const n = ahead.normal;
      let urgency = (1 - ahead.t) * Math.max(0, -n.dot(fwd)) * stand;
      // r5-flight: flying straight at a wall is meant; let a fast manual glider strike it and cling.
      if (manual && cooldown <= 0 && recover <= 0 && speed >= CLING.MIN_SPEED && Math.abs(n.y) < 0.5)
        urgency *= 1 - smoothstep(-n.dot(fwd), 0.55, 0.75);
      turn += (n.x * cy - n.z * sy >= 0 ? 1 : -1) * 2.5 * urgency * Math.hypot(n.x, n.z);
      aim += 1.2 * urgency * n.y;
    }
    // Dive safety: look along the fall about 1.6 s ahead (and at the floor bound). As ground or
    // a roof comes up, open the tuck and ease the nose toward a pull-out, harder the closer it is.
    let flare = 0;
    if (manual && fwd.y < -0.1 && (dive > 0.05 || speed > CRUISE + 8)) {
      const reach = Math.max(20, speed * 1.6);
      const below = cast(pos, tmp.copy(pos).addScaledVector(fwd, reach), RADIUS);
      if (below) flare = 1 - below.t;
      const floor = pos.y - (BOUNDS[1][0] + BOUNDS[1][3]), sink = -fwd.y * speed;
      if (sink * 1.6 > floor) flare = Math.max(flare, 1 - floor / (sink * 1.6));
      flare = clamp(flare * 1.4, 0, 1);
      if (help) flare *= 1 - help.guide; // the tunnel line has its own pull-out
      aim = lerp(aim, 0.35, flare);
      dive *= 1 - Math.min(1, flare * 4 * dt);
    }
    if (help && help.guide > 1e-3) { // flight feel: lined up with a tunnel mouth
      aim = lerp(aim, help.pitch, help.guide);
      dive *= 1 - Math.min(1, 1.6 * help.guide * dt);
    }
    turn = clamp(turn, -1, 1);
    aim = clamp(aim, manual ? -DIVE.PITCH : -MAX_DOWN, Math.max(MAX_UP, swoop));

    // Energy: dives pay out generously, climbs cost little, momentum bleeds slowly.
    const sp = Math.sin(pitch);
    // Auto fly asks for a calmer cruise through `pace`; manual flight never sets it.
    let cruise = input.pace > 0 ? clamp(input.pace, CREEP, BOOST) : CRUISE;
    // flight tune: precision flying lowers the trim speed while held; so, less, does the floor.
    if (manual) cruise = lerp(lerp(cruise, Math.min(cruise, LOW.SPEED), low), Math.min(cruise, PRECISE.SPEED), prec);
    pilot.precise = prec;
    // While lifting or sinking, glide slowly forward so a shaft can be climbed without striking a wall.
    if (vertical) cruise = Math.min(cruise, LIFT_PACE);
    const want = (brake ? Math.min(cruise,CREEP) : boost && !vertical ? BOOST : cruise) - sp * (sp < 0 ? 34 : 10) * (brake ? 0.3 : 1);
    const rate = brake ? 2.2 : want < speed ? 0.5 : boost ? 1.3 : 0.8;
    if (manual && !vertical) {
      // Weighted glide: gravity along the path, drag above the wing's trim speed (less when
      // tucked), and the trim pulling a slow wing back up to cruise. A flare adds a little drag.
      const trim = boost && !vertical ? BOOST : cruise;
      let a = -DIVE.G * sp;
      if (speed > trim) {
        a -= lerp(DIVE.QUAD, DIVE.QUAD_TUCK, dive) * (speed * speed - trim * trim)
           + lerp(DIVE.LIN, DIVE.LIN_TUCK, dive) * (speed - trim) * (1 + 2 * flare)
           + PRECISE.BLEED * prec * (speed - trim); // flight tune: precision eases the speed down
      } else a += (boost ? 1.3 : DIVE.TRIM) * (trim - speed);
      // r5-flight: the flared cape is a strong drag toward the slow hover-glide; gravity mostly held.
      if (airbrake > 1e-3) a = lerp(a, -BRAKE.RATE * (speed - BRAKE.SPEED) - 0.25 * DIVE.G * sp, airbrake);
      if (help) a -= help.brake; // flight feel: eased for a turn or a tunnel that needs it
      speed += a * dt;
      if (speed > DIVE.MAX) speed = damp(speed, DIVE.MAX, 3, dt);
      speed = Math.max(MIN_SPEED, speed);
    } else speed = Math.max(MIN_SPEED, damp(speed, want, rate, dt));
    // r5-flight: near the stall a manual wing sinks, up to BRAKE.SINK m/s; never a fall.
    const stallSink = manual && !vertical ? BRAKE.SINK * (1 - smoothstep(speed, BRAKE.SPEED, 18)) : 0;

    // Auto fly may ask for the same fan-of-paths recovery when it finds itself pinned.
    if (input.exit && recover <= 0) chooseExit();
    // Substep so fast flight still curves smoothly and sweeps stay short.
    if (recover > 0) {
      turn = clamp(wrap(yaw - exitYaw) * 1.5, -1, 1);
      aim = exitPitch;
    }
    const steps = clamp(Math.ceil((speed + Math.abs(lift)) * dt / 2), 1, 12), h = dt / steps;
    grazed = false;
    const auth = authority();
    const tighten = manual && help ? help.tighten : 1, veer = manual && help && recover <= 0 ? help.yaw : 0;
    const follow = manual ? lerp(lerp(FEEL.PITCH, FEEL.PITCH_DIVE, dive), 6, help ? help.guide : 0) : 2.4; // a tucked wing answers heavier
    for (let i = 0; i < steps; i++) {
      if (manual) bankTo(turn * MAX_BANK, h);
      else { bank = damp(bank, turn * MAX_BANK, 4, h); bankV = 0; }
      const p0 = pitch;
      pitch = damp(pitch, aim, follow, h);
      if (help && help.guide > 0.02) pitch = clamp(pitch, p0 - ASSIST.TUNNEL.PULL * h, p0 + ASSIST.TUNNEL.PULL * h);
      if (recover > 0) yaw += clamp(wrap(exitYaw - yaw), -3.6 * h, 3.6 * h);
      else yaw += (veer - (bank / MAX_BANK) * auth * tighten) * h;
      step.copy(heading()).multiplyScalar(speed * h).add(rise.set(0, (lift - stallSink) * h, 0));
      if (manual && help) step.addScaledVector(help.v, h); // flight feel: the assist's sidestep, swept like the rest
      if (pilot.air) step.addScaledVector(pilot.air, h); // air.js hook: moving air (m/s), swept and confined like the rest
      confine();
      dirIn.copy(step).normalize();
      firstHit = false;
      slide();
      // r5-flight: a fast, manual, head-on strike on a wall (not a floor or roof) clings.
      if (firstHit && manual && cooldown <= 0 && recover <= 0 && speed >= CLING.MIN_SPEED &&
          Math.abs(firstN.y) < 0.5 && -dirIn.dot(firstN) > CLING.STEEP &&
          flatFace(probe.set(firstN.x, 0, firstN.z).normalize().clone())) {
        grab(firstN, speed, turnIn, climbIn);
        break;
      }
    }
    yawRate = manual && recover <= 0 ? veer - (bank / MAX_BANK) * auth * tighten : 0;
    stance(dt, manual && !cling && recover <= 0, turn, aim);
    if (cling) { pose(); chase(dt); return; }

    // After contact, swing the nose onto the surface tangent and scrub a little speed.
    const into = grazed ? -wall.dot(fwd) : 0;
    if (into > 0 && recover <= 0) {
      tmp.copy(fwd).addScaledVector(wall, into);
      const flat = Math.hypot(tmp.x, tmp.z), k = 1 - Math.exp(-10 * dt);
      const most = manual ? FEEL.NOSE_MAX * dt : Infinity; // flight feel: a firm swing, not a snap
      if (flat > 0.05) yaw += clamp(wrap(Math.atan2(-tmp.x, -tmp.z) - yaw) * k, -most, most);
      pitch += clamp((clamp(Math.atan2(tmp.y, flat), -MAX_DOWN, MAX_UP) - pitch) * k, -most, most);
      speed = Math.max(MIN_SPEED, speed * (1 - Math.min(0.5, 1.5 * into * dt)));
    }

    if (recover > 0) recover -= dt;
    else {
      stalled += dt;
      travelled += speed * dt;
      if (stalled > 0.46) {
        if (pos.distanceTo(previous) < 0.29 * travelled) chooseExit();
        previous.copy(pos);
        travelled = stalled = 0;
      }
    }
    pose();
    chase(dt);
  }

  function follow(dt, sample) {
    // Fall back to manual flight if an edited street closes the route.
    if (cast(pos, sample.point, RADIUS)) return false;
    approach = false;
    manual = false;
    // r5-flight: guided flight never clings or brakes; ease any wall pose away.
    cling = null; turnabout = null; pilot.turnabout = null; // flight tune: nor finishes a U-turn
    ck = damp(ck, 0, 5, dt); gap = damp(gap, 0, 6, dt);
    airbrake = damp(airbrake, 0, BRAKE.OUT, dt);
    dive = damp(dive, 0, DIVE.TUCK_OUT, dt);
    pos.copy(sample.point);
    previous.copy(pos);
    speed = sample.speed;
    pitch = sample.pitch;
    yaw = sample.yaw;
    bank = damp(bank, sample.bank, 4, dt); bankV = yawRate = 0;
    grazed = false; // r6-glider: guided flight never brushes a wall
    helper?.reset(); rad = RADIUS; low = 0; stance(dt, false); // flight feel: guided flight has no helps and no swagger
    pose();
    chase(dt, sample.gaze);
    return true;
  }

  const pilot = { launch, launchFrom, update, follow, uturn, turnabout: null, uturns: 0, speed, bank, pitch, yaw, dive: 0, manual: false,
    assist: null, assisting: help ?? null, body: { roll: 0, nose: 0, slip: 0, radius: RADIUS }, // flight feel: assist overrides ASSIST.SCALE (0 off)
    clinging: false, clings: 0, pushed: null, airbrake: 0, wall: null, position: pos }; // r5-flight
  launch();
  return pilot;
}
