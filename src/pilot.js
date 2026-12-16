// Vesper — pilot: gliding flight model and chase camera.
// Conventions: forward -Z, up +Y. `bank` is positive with the right wing down,
// `pitch` is positive nose-up (radians); `speed` is metres per second.
import {district,rail} from './district.js'
import * as T from 'three';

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

  let yaw = 0, pitch = 0, bank = 0, speed = CRUISE, approach = false, grazed = false, lift = 0;
  const rise = new T.Vector3();
  const previous = new T.Vector3();
  let travelled = 0, stalled = 0, recover = 0, exitYaw = 0, exitPitch = 0;
  let camYaw = 0, camPitch = 0, camRoll = 0, arm = 1, fov = 62;
  let dive = 0, manual = false; // tuck 0..1; true while the last update came from the player

  const cast = (a, b, r) => (world && world.cast ? world.cast(a, b, r) : null);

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
      const hit = cast(pos, tmp.copy(pos).add(step), RADIUS);
      if (!hit) { pos.add(step); return; }
      const t = Math.max(0, hit.t - SKIN / len);
      wall.copy(hit.normal);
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
        const hit = cast(pos, tmp.multiplyScalar(26).add(pos), RADIUS);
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
    root.position.copy(pos);
    root.rotation.set(pitch, yaw, -bank, 'YXZ');
    pilot.speed = speed;
    pilot.bank = bank;
    pilot.pitch = pitch;
    pilot.yaw = yaw;
    pilot.dive = dive;
    pilot.manual = manual;
    // The glider reads its tuck from here, so main.js's animate(t, speed, bank, pitch) is unchanged.
    root.userData.dive = dive;
  }

  function chase(dt, gaze) {
    camYaw += wrap(yaw - camYaw) * (1 - Math.exp(-5 * dt));
    // Dive: the camera follows a little more of the nose down and trails ~10% further back,
    // and the lens opens a few degrees past boost speed. All of it eased; no shake.
    camPitch = damp(camPitch, gaze ?? pitch * (0.6 + 0.12 * dive), 3, dt);
    camRoll = damp(camRoll, bank * 0.08, 3, dt);
    fov = damp(fov, 62 + 12 * smoothstep(speed, CRUISE, BOOST) + 4 * smoothstep(speed, BOOST, DIVE.MAX), 2.5, dt);

    const tall = Math.max(0, 1 - (camera.aspect || 1)); // portrait: pull back and widen
    const c = Math.cos(camPitch);
    look.set(-Math.sin(camYaw) * c, Math.sin(camPitch), -Math.cos(camYaw) * c);
    eye.copy(pos).addScaledVector(look, -ARM * (1 + 0.5 * tall) * (1 + 0.1 * dive));
    eye.y += RISE;

    // Shorten the arm at once when blocked, let it ease back out when clear.
    const hit = cast(pos, eye, CAM_RADIUS), reach = hit ? hit.t : 1;
    arm = reach < arm ? reach : damp(arm, reach, 3, dt);

    camera.position.lerpVectors(pos, eye, arm);
    camera.up.set(0, 1, 0);
    tmp.copy(pos).addScaledVector(look, 14);
    tmp.y += 2.6; // aim above the glider so it sits in the lower third
    camera.lookAt(tmp);
    camera.rotateZ(-camRoll);
    camera.fov = fov * (1 + 0.28 * tall);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
  }

  function launch() {
    pos.fromArray(district.launch);
    yaw = bank = camYaw = camRoll = 0;
    pitch = LAUNCH_PITCH;
    camPitch = pitch * 0.6;
    speed = CRUISE;
    approach = true;
    recover = stalled = travelled = 0; previous.copy(pos);
    arm = 1;
    fov = 62;
    dive = lift = 0; manual = false;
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
    bank = camRoll = 0;
    speed = CRUISE * 0.8; // a stepping-off speed; trim brings it to cruise within a few seconds
    approach = false;
    recover = stalled = travelled = 0; previous.copy(pos);
    arm = 1;
    fov = 62;
    dive = lift = 0; manual = true;
    pose();
    chase(0);
    return true;
  }

  function update(dt, input = {}) {
    dt = clamp(+dt || 0, 0, 0.15);
    let turn = axis(input.turn);
    const climb = axis(input.climb), vertical = axis(input.vertical);
    const brake = !!input.brake, boost = !brake && !!input.boost;

    // An untouched launch slips over the express, then dips under the promenade.
    // Hand over on the first steering input. Follow distance, independent of frame rate.
    if (climb || turn || vertical || pos.z < -385) approach = false;
    // Manual = the player's own keys/drag. Auto fly always sends `pace`; `input.auto` also opts out.
    manual = !(input.pace > 0) && !input.auto;
    // Tuck builds while the player holds a firm dive, and opens again on release.
    const tuckWant = manual && !vertical && !brake ? smoothstep(-climb, 0.3, 0.9) : 0;
    dive = damp(dive, tuckWant, tuckWant > dive ? DIVE.TUCK_IN : DIVE.TUCK_OUT, dt);
    // Swoop: when fast, W may raise the nose further than the calm-flight limit.
    const swoop = manual ? DIVE.SWOOP * smoothstep(speed, CRUISE + 6, BOOST) : 0;
    let aim = climb * (climb > 0 ? Math.max(MAX_UP, swoop) : MAX_DOWN + (DIVE.PITCH - MAX_DOWN) * dive);
    // Lift/sink: ease the vertical rate in and out; level the nose unless pitch is also held.
    lift = damp(lift, vertical * LIFT, vertical ? 1.6 : 2.4, dt);
    if (vertical && !climb) aim *= 0.2;
    if (approach) {
      const targetYaw = 0.27 * smoothstep(-pos.z, 273, 310) * (1 - smoothstep(-pos.z, 337, 371));
      turn = (yaw - targetYaw) * 2.25 + bank * 0.18;
      if (pos.z > rail.origin[2]) aim = LAUNCH_PITCH;
      else if (pos.z < -219) aim = -0.20 * (1 - smoothstep(-pos.z, 273, 300));
    }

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
    const ahead = cast(pos, tmp.copy(pos).addScaledVector(fwd, Math.max(14, speed * 0.8)), RADIUS);
    if (ahead) {
      const n = ahead.normal, urgency = (1 - ahead.t) * Math.max(0, -n.dot(fwd));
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
      aim = lerp(aim, 0.35, flare);
      dive *= 1 - Math.min(1, flare * 4 * dt);
    }
    turn = clamp(turn, -1, 1);
    aim = clamp(aim, manual ? -DIVE.PITCH : -MAX_DOWN, Math.max(MAX_UP, swoop));

    // Energy: dives pay out generously, climbs cost little, momentum bleeds slowly.
    const sp = Math.sin(pitch);
    // Auto fly asks for a calmer cruise through `pace`; manual flight never sets it.
    let cruise = input.pace > 0 ? clamp(input.pace, CREEP, BOOST) : CRUISE;
    // While lifting or sinking, glide slowly forward so a shaft can be climbed without striking a wall.
    if (vertical) cruise = Math.min(cruise, LIFT_PACE);
    const want = (brake ? Math.min(cruise,CREEP) : boost && !vertical ? BOOST : cruise) - sp * (sp < 0 ? 34 : 10) * (brake ? 0.3 : 1);
    const rate = brake ? 2.2 : want < speed ? 0.5 : boost ? 1.3 : 0.8;
    if (manual && !brake && !vertical) {
      // Weighted glide: gravity along the path, drag above the wing's trim speed (less when
      // tucked), and the trim pulling a slow wing back up to cruise. A flare adds a little drag.
      const trim = boost && !vertical ? BOOST : cruise;
      let a = -DIVE.G * sp;
      if (speed > trim) {
        a -= lerp(DIVE.QUAD, DIVE.QUAD_TUCK, dive) * (speed * speed - trim * trim)
           + lerp(DIVE.LIN, DIVE.LIN_TUCK, dive) * (speed - trim) * (1 + 2 * flare);
      } else a += (boost ? 1.3 : DIVE.TRIM) * (trim - speed);
      speed += a * dt;
      if (speed > DIVE.MAX) speed = damp(speed, DIVE.MAX, 3, dt);
      speed = Math.max(MIN_SPEED, speed);
    } else speed = Math.max(MIN_SPEED, damp(speed, want, rate, dt));

    // Auto fly may ask for the same fan-of-paths recovery when it finds itself pinned.
    if (input.exit && recover <= 0) chooseExit();
    // Substep so fast flight still curves smoothly and sweeps stay short.
    if (recover > 0) {
      turn = clamp(wrap(yaw - exitYaw) * 1.5, -1, 1);
      aim = exitPitch;
    }
    const steps = clamp(Math.ceil((speed + Math.abs(lift)) * dt / 2), 1, 12), h = dt / steps;
    grazed = false;
    for (let i = 0; i < steps; i++) {
      bank = damp(bank, turn * MAX_BANK, 4, h);
      pitch = damp(pitch, aim, manual ? lerp(2.4, 1.7, dive) : 2.4, h); // a tucked wing answers heavier
      if (recover > 0) yaw += clamp(wrap(exitYaw - yaw), -3.6 * h, 3.6 * h);
      else yaw -= (bank / MAX_BANK) * clamp(30 / speed, 0.55, 2) * h; // slower flies tighter
      step.copy(heading()).multiplyScalar(speed * h).add(rise.set(0, lift * h, 0));
      confine();
      slide();
    }

    // After contact, swing the nose onto the surface tangent and scrub a little speed.
    const into = grazed ? -wall.dot(fwd) : 0;
    if (into > 0 && recover <= 0) {
      tmp.copy(fwd).addScaledVector(wall, into);
      const flat = Math.hypot(tmp.x, tmp.z), k = 1 - Math.exp(-10 * dt);
      if (flat > 0.05) yaw += wrap(Math.atan2(-tmp.x, -tmp.z) - yaw) * k;
      pitch += (clamp(Math.atan2(tmp.y, flat), -MAX_DOWN, MAX_UP) - pitch) * k;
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
    dive = damp(dive, 0, DIVE.TUCK_OUT, dt);
    pos.copy(sample.point);
    previous.copy(pos);
    speed = sample.speed;
    pitch = sample.pitch;
    yaw = sample.yaw;
    bank = damp(bank, sample.bank, 4, dt);
    pose();
    chase(dt, sample.gaze);
    return true;
  }

  const pilot = { launch, launchFrom, update, follow, speed, bank, pitch, yaw, dive: 0, manual: false };
  launch();
  return pilot;
}
