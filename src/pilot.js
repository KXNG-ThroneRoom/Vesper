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
// The floor and its 45 m margin are unchanged.
export const BOUNDS = [[-450, 450, 110], [-314, 820, 45], [-850, 70, 110]];
// Held lift/sink (input.vertical ±1): a graceful vertical rate that eases in and out,
// sweeps through the same collision and slows forward speed so tight shafts stay safe.
export const LIFT = 22, LIFT_PACE = 5;

// Launch glide slope: from (0, 0, -10) to 22 m above the rail bridge (y -44, z -127).
const LAUNCH_DROP = district.launch[1] - (rail.origin[1] + 22), LAUNCH_RUN = district.launch[2] - rail.origin[2];
const LAUNCH_PITCH = -Math.atan2(LAUNCH_DROP, LAUNCH_RUN);

const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const axis = (v) => clamp(+v || 0, -1, 1);

// Signed inward push, 0 in open air rising to ±1 at the bound itself.
const edge = (v, [lo, hi, m]) => clamp((lo + m - v) / m, 0, 1) - clamp((v - hi + m) / m, 0, 1);

export function createPilot(camera, root, world) {
  const pos = new T.Vector3(), fwd = new T.Vector3(), step = new T.Vector3();
  const wall = new T.Vector3(), tmp = new T.Vector3();
  const eye = new T.Vector3(), look = new T.Vector3();

  let yaw = 0, pitch = 0, bank = 0, speed = CRUISE, approach = false, grazed = false, lift = 0;
  const rise = new T.Vector3();
  const previous = new T.Vector3();
  let travelled = 0, stalled = 0, recover = 0, exitYaw = 0, exitPitch = 0;
  let camYaw = 0, camPitch = 0, camRoll = 0, arm = 1, fov = 62;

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
  }

  function chase(dt) {
    camYaw += wrap(yaw - camYaw) * (1 - Math.exp(-5 * dt));
    camPitch = damp(camPitch, pitch * 0.6, 3, dt);
    camRoll = damp(camRoll, bank * 0.08, 3, dt);
    fov = damp(fov, 62 + 12 * smoothstep(speed, CRUISE, BOOST), 2.5, dt);

    const tall = Math.max(0, 1 - (camera.aspect || 1)); // portrait: pull back and widen
    const c = Math.cos(camPitch);
    look.set(-Math.sin(camYaw) * c, Math.sin(camPitch), -Math.cos(camYaw) * c);
    eye.copy(pos).addScaledVector(look, -ARM * (1 + 0.5 * tall));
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
    pose();
    chase(0);
  }

  function update(dt, input = {}) {
    dt = clamp(+dt || 0, 0, 0.15);
    let turn = axis(input.turn);
    const climb = axis(input.climb), vertical = axis(input.vertical);
    const brake = !!input.brake, boost = !brake && !!input.boost;

    // An untouched launch slips over the express, then dips under the promenade.
    // Hand over on the first steering input. Follow distance, independent of frame rate.
    if (climb || turn || vertical || pos.z < -385) approach = false;
    let aim = climb * (climb > 0 ? MAX_UP : MAX_DOWN);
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
    turn = clamp(turn, -1, 1);
    aim = clamp(aim, -MAX_DOWN, MAX_UP);

    // Energy: dives pay out generously, climbs cost little, momentum bleeds slowly.
    const sp = Math.sin(pitch);
    // Auto fly asks for a calmer cruise through `pace`; manual flight never sets it.
    let cruise = input.pace > 0 ? clamp(input.pace, CREEP, BOOST) : CRUISE;
    // While lifting or sinking, glide slowly forward so a shaft can be climbed without striking a wall.
    if (vertical) cruise = Math.min(cruise, LIFT_PACE);
    const want = (brake ? Math.min(cruise,CREEP) : boost && !vertical ? BOOST : cruise) - sp * (sp < 0 ? 34 : 10) * (brake ? 0.3 : 1);
    const rate = brake ? 2.2 : want < speed ? 0.5 : boost ? 1.3 : 0.8;
    speed = Math.max(MIN_SPEED, damp(speed, want, rate, dt));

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
      pitch = damp(pitch, aim, 2.4, h);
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
    pos.copy(sample.point);
    previous.copy(pos);
    speed = sample.speed;
    pitch = sample.pitch;
    yaw = sample.yaw;
    bank = damp(bank, sample.bank, 4, dt);
    pose();
    chase(dt);
    return true;
  }

  const pilot = { launch, update, follow, speed, bank, pitch, yaw };
  launch();
  return pilot;
}
