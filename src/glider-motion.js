// r6-glider — the glider's secondary motion.
//
// No clips and no loops: every joint is a damped spring pulled by what the flight is doing, read
// from the glider's own transform each frame (so Auto fly, Night flight and courses drive it too):
//   - the felt load (acceleration minus gravity, in the body frame): pull-ups weigh the legs down
//     and lift the wing tips, a braking surge swings the limbs forward, a slip swings the legs;
//   - turn and roll rate: the head looks into the turn ahead of the body, the wrists warp the
//     cape's leading edge to roll, the shoulders follow;
//   - the air itself: a frozen turbulence field (two octaves of value noise, ~22 m and ~7 m eddies,
//     carried downwind by the shared wind and scaled by its height profile and gust) that the
//     glider flies through, so buffeting gets faster with speed and rougher high up and in gusts.
//     The cape tips flex with it at once; the pilot answers a beat later (a lagged correction);
//   - a startle when a gust front arrives or the cape brushes a wall: a head jerk, an arm flinch,
//     a leg kick and a ripple running down the chord;
//   - attention: the head holds a target for a second or three, then picks another: straight
//     ahead, a lamp he is passing, the drop below him, the inside of a turn;
//   - breathing, faster after effort.
// Units: radians for joints, metres for the cape flex. Cost: ~25 springs, no allocation per frame.
import * as T from 'three'
import {windGust, windAt, windHeight} from './wind.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Damped spring toward a target, substepped for stability at low frame rates.
class Spring {
  constructor(w, z, x = 0) { this.w = w; this.z = z; this.x = x; this.v = 0; }
  step(target, dt) {
    const n = Math.max(1, Math.ceil(dt * this.w / 0.35)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (this.w * this.w * (target - this.x) - 2 * this.z * this.w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  kick(dv) { this.v += dv; }
}

// Smooth 3D value noise, -1..1.
const hash = (i, j, k) => {
  let h = (i * 374761393 + j * 668265263 + k * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) / 32767.5 - 1;
};
function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let fx = x - i, fy = y - j, fz = z - k;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash(i, j, k), hash(i + 1, j, k), fx), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), fx), fy),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), fx), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), fx), fy),
    fz);
}

export function createMotion() {
  let seed = 0x2f6e2b1;
  const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;

  const prevP = new T.Vector3(), vel = new T.Vector3(), velS = new T.Vector3(), prevV = new T.Vector3();
  const acc = new T.Vector3(), felt = new T.Vector3(), prevQ = new T.Quaternion(), qInv = new T.Quaternion();
  const dq = new T.Quaternion(), omega = new T.Vector3(), tmp = new T.Vector3(), gaze = new T.Vector3();
  let primed = false;

  const S = {
    flexR: new Spring(8.5, 0.28), flexL: new Spring(8.5, 0.28),         // cape tips (m)
    dihR: new Spring(6, 0.5), dihL: new Spring(6, 0.5),                 // arm dihedral (slope)
    swR: new Spring(5.5, 0.55), swL: new Spring(5.5, 0.55),             // arm sweep (rad, + forward)
    twR: new Spring(7, 0.6), twL: new Spring(7, 0.6),                   // wrist warp of the cape
    legP0: new Spring(6, 0.38), legP1: new Spring(6, 0.38),             // legs up/down (+ down)
    legY0: new Spring(5, 0.45), legY1: new Spring(5, 0.45),             // legs sideways
    spread: new Spring(4, 0.7),
    hYaw: new Spring(11, 0.78), hPitch: new Spring(11, 0.78), hRoll: new Spring(8, 0.6),
    roll: new Spring(5, 0.45), twist: new Spring(4.5, 0.6), arch: new Spring(4, 0.6),
    heave: new Spring(9, 0.32), bobR: new Spring(7, 0.35), bobP: new Spring(7, 0.4),
  };
  let felRoll = 0, felHeave = 0, prevBank = 0, bankRate = 0, prevGust = -1, lastStartle = -9, startle = 0;
  let ripple = 9, rippleAmp = 0, breath = 0, exert = 0, prevT0 = 0, prevT1 = 0, prevT2 = 0;
  let attention = { kind: 'ahead', id: -1, until: 0 }, lastGlance = -9, clock = 0;
  const out = {
    flex: [0, 0], dih: [0, 0], sweep: [0, 0], twist: [0, 0], legP: [0, 0], legY: [0, 0], spread: 0,
    head: [0, 0, 0], spine: [0, 0, 0], breath: 0, bob: [0, 0, 0], buffet: 0, ripple: [9, 0], turb: 0, nz: 1,
  };

  // lights: [{p:Vector3-like, e: irradiance}] (the glider-light slots); drop: clearance below (m).
  function update(dt, t, root, s) {
    clock += dt;
    const p = root.position, q = root.quaternion;
    if (!primed || dt <= 0 || p.distanceTo(prevP) > 40) {
      prevP.copy(p); prevQ.copy(q); velS.set(0, 0, 0); prevV.set(0, 0, 0); acc.set(0, 0, 0); omega.set(0, 0, 0);
      primed = true;
      if (dt <= 0) return out;
    }
    // Velocity, felt load and turn rates from the transform.
    vel.subVectors(p, prevP).divideScalar(dt);
    prevP.copy(p);
    velS.lerp(vel, 1 - Math.exp(-dt * 25));
    tmp.subVectors(velS, prevV).divideScalar(dt);
    prevV.copy(velS);
    acc.lerp(tmp, 1 - Math.exp(-dt * 9));
    qInv.copy(q).invert();
    felt.copy(acc).setY(acc.y + 9.81).applyQuaternion(qInv).divideScalar(9.81); // body frame, in g
    felt.clampLength(0, 4);
    dq.copy(prevQ).invert().multiply(q);
    prevQ.copy(q);
    const sg = dq.w < 0 ? -2 : 2;
    tmp.set(dq.x * sg, dq.y * sg, dq.z * sg).divideScalar(dt);
    omega.lerp(tmp.clampLength(0, 6), 1 - Math.exp(-dt * 12));
    bankRate += ((s.bank - prevBank) / dt - bankRate) * (1 - Math.exp(-dt * 10));
    prevBank = s.bank;
    const nz = felt.y, lateral = felt.x, surge = felt.z; // surge > 0: decelerating
    out.nz = nz;

    // The air he is flying through.
    const W = windAt(p.x, p.y, p.z, t), gust = windGust(p.x, p.z, t);
    const drift = t * 14;
    const ax = p.x - W[0] / (Math.hypot(W[0], W[2]) || 1) * drift, az = p.z - W[2] / (Math.hypot(W[0], W[2]) || 1) * drift;
    const n0 = noise3(ax * 0.045, p.y * 0.05, az * 0.045) + 0.45 * noise3(ax * 0.13 + 17, p.y * 0.14, az * 0.13);
    const n1 = noise3(ax * 0.05 + 41, p.y * 0.05 + 9, az * 0.05) + 0.45 * noise3(ax * 0.15 + 3, p.y * 0.15 + 29, az * 0.15);
    const n2 = noise3(ax * 0.04 + 83, p.y * 0.04 + 51, az * 0.04);
    const shelter = 1 - 0.65 * (s.cover ?? 0);
    const turb = clamp(windHeight(p.y) * (0.35 + 0.65 * gust) * (0.45 + s.speed / 45) * shelter * (1 - s.wall), 0, 1.6);
    out.turb = turb;
    // rates of change of the field along the path: what the cape actually feels
    const d0 = (n0 - prevT0) / dt, d1 = (n1 - prevT1) / dt, d2 = (n2 - prevT2) / dt;
    prevT0 = n0; prevT1 = n1; prevT2 = n2;
    const heaveF = n0 * turb, rollF = n1 * turb, yawF = n2 * turb;

    // Startle: a gust front arriving, or a scrape along a wall.
    const gr = prevGust < 0 ? 0 : (gust - prevGust) / dt;
    prevGust = gust;
    const graze = !!s.graze && s.wall < 0.1;
    if ((gust > 0.5 && gr > 0.06 && clock - lastStartle > 5 && windHeight(p.y) > 0.5) || (graze && clock - lastStartle > 1.2)) {
      lastStartle = clock;
      startle = 1;
      const side = graze ? 1 : rnd() < 0.5 ? -1 : 1;
      S.hPitch.kick(3.2); S.hYaw.kick(2.4 * side);
      S.dihR.kick(1.6); S.dihL.kick(1.6);
      S.swR.kick(1.8); S.swL.kick(1.8);
      S.legP0.kick(5 * side); S.legP1.kick(-4 * side);
      S.heave.kick(-0.6);
      ripple = 0; rippleAmp = graze ? 0.6 : 1;
    }
    startle *= Math.exp(-dt * 2.5);
    ripple += dt;

    // Trim kicks: when the air gets rough the legs kick to steady him (not on a schedule).
    const rough = Math.abs(d0) * turb;
    if (rnd() < dt * clamp(rough * 0.5 - 0.05, 0, 1.2) * (1 - s.tuck) * (1 - s.wall)) {
      const i = rnd() < 0.5;
      (i ? S.legP0 : S.legP1).kick((1.5 + 2.5 * rnd()) * Math.sign(d0 || 1));
      (i ? S.legY0 : S.legY1).kick((rnd() - 0.5) * 2);
    }
    // A climb starts with a little scissor of the legs.
    if (omega.x > 0.5 && rnd() < dt * 2) { S.legP0.kick(-2); S.legP1.kick(2); }

    // The pilot perceives the bumps a beat late and answers them.
    felRoll += (rollF - felRoll) * (1 - Math.exp(-dt * 5));
    felHeave += (heaveF - felHeave) * (1 - Math.exp(-dt * 4));
    const calm = 1 - s.wall;

    // Cape tips: inertia (heave and roll acceleration) and the air directly. Positive = tip up.
    const load = clamp(nz - 1, -1, 1.6);
    const tipBase = 0.05 * load * (1 - 0.6 * s.tuck);
    out.flex[0] = S.flexR.step(calm * (tipBase + 0.09 * heaveF + 0.07 * rollF - 0.012 * d0 * turb), dt);
    out.flex[1] = S.flexL.step(calm * (tipBase + 0.09 * heaveF - 0.07 * rollF - 0.012 * d0 * turb), dt);

    // Arms: dihedral (slope added to the cape's), sweep (rad, + forward), wrist warp.
    const corr = -0.05 * felRoll, turnSide = clamp(-s.bank, -1, 1); // + = turning left
    out.dih[0] = S.dihR.step(calm * (corr + 0.025 * load - 0.03 * felHeave + 0.05 * startle), dt);
    out.dih[1] = S.dihL.step(calm * (-corr + 0.025 * load - 0.03 * felHeave + 0.05 * startle), dt);
    const surgeK = clamp(surge, -1, 1.5) * 0.12, boostK = s.boost ? -0.06 : 0;
    const yawCorr = 0.05 * clamp(yawF - 0.3 * d2 * 0.05, -1, 1);
    out.sweep[0] = S.swR.step(calm * (surgeK + boostK + 0.05 * turnSide + yawCorr + 0.12 * startle), dt);
    out.sweep[1] = S.swL.step(calm * (surgeK + boostK - 0.05 * turnSide - yawCorr + 0.12 * startle), dt);
    const warp = clamp(bankRate * 0.12, -0.25, 0.25) - 0.12 * felRoll;
    out.twist[0] = S.twR.step(calm * warp, dt);
    out.twist[1] = S.twL.step(-calm * warp, dt);
    out.buffet = clamp(0.35 * turb + 0.12 * Math.abs(d1) * turb + 0.8 * startle, 0, 1.5);
    out.ripple[0] = ripple; out.ripple[1] = rippleAmp;

    // Legs: weight under load, swing on a surge or a slip, rudder in a turn, kicks.
    const legT = calm * (0.08 * load + 0.25 * clamp(surge, -1, 1) - 0.04 * omega.x);
    out.legP[0] = S.legP0.step(legT + 0.05 * heaveF, dt);
    out.legP[1] = S.legP1.step(legT - 0.04 * heaveF, dt);
    const rud = calm * (-0.35 * clamp(lateral, -1, 1) + 0.06 * yawF + 0.08 * clamp(omega.y, -1, 1));
    out.legY[0] = S.legY0.step(rud, dt);
    out.legY[1] = S.legY1.step(rud, dt);
    out.spread = S.spread.step(calm * (0.05 * turb + 0.06 * (1 - clamp((s.speed - 12) / 20, 0, 1))) * (1 - s.tuck), dt);

    // Body: shoulders roll with the slip and the bumps, twist toward the gaze; the whole figure is
    // nudged by the air (a few centimetres), which the chase camera does not follow.
    out.spine[2] = S.roll.step(calm * clamp(0.3 * lateral - 0.05 * rollF + 0.03 * omega.z, -0.14, 0.14), dt);
    out.spine[0] = S.arch.step(calm * clamp(-0.03 * load + 0.04 * startle, -0.08, 0.06), dt);
    out.bob[1] = S.heave.step(calm * 0.05 * heaveF, dt);
    out.bob[2] = S.bobR.step(calm * 0.025 * rollF, dt);
    out.bob[0] = S.bobP.step(calm * 0.015 * (n2 * turb), dt);

    // Attention: what the head is looking at.
    if (clock > attention.until || (attention.kind === 'lamp' && !(s.lights[attention.id]?.e > 0.02))) {
      const options = [['ahead', -1, 1.2]];
      s.lights.forEach((l, i) => {
        if (!l || l.e < 0.03) return;
        tmp.copy(l.p).sub(p).applyQuaternion(qInv);
        const d = tmp.length(), ahead = -tmp.z / (d || 1);
        if (d < 45 && ahead > -0.2) options.push(['lamp', i, Math.min(2, l.e * 2) * (0.5 + ahead)]);
      });
      if (s.drop > 60 && s.tuck < 0.3 && s.speed < 40) options.push(['drop', -1, 0.5 * Math.min(1, s.drop / 140)]);
      options.push(['side', rnd() < 0.5 ? -1 : 1, 0.35 * (0.3 + turb)]);
      let sum = options.reduce((a, o) => a + o[2], 0), r = rnd() * sum, pick = options[0];
      for (const o of options) if ((r -= o[2]) <= 0) { pick = o; break; }
      attention = { kind: pick[0], id: pick[1], until: clock + 1 + 2.2 * rnd() };
    }
    // A lamp passing close in front catches the eye.
    s.lights.forEach((l, i) => {
      if (!l || clock - lastGlance < 2.5 || attention.kind === 'lamp') return;
      tmp.copy(l.p).sub(p).applyQuaternion(qInv);
      if (tmp.length() < 9 && -tmp.z > 0 && l.e > 0.08) {
        attention = { kind: 'lamp', id: i, until: clock + 0.6 + 0.5 * rnd() };
        lastGlance = clock;
      }
    });
    let gy = 0, gp = 0;
    if (attention.kind === 'lamp' && s.lights[attention.id]) {
      gaze.copy(s.lights[attention.id].p).sub(p).applyQuaternion(qInv).normalize();
      gy = Math.atan2(-gaze.x, -gaze.z); gp = Math.asin(clamp(gaze.y, -1, 1));
    } else if (attention.kind === 'drop') {
      gaze.set(0, -1, 0).applyQuaternion(qInv).add(tmp.set(0, 0, -0.8)).normalize();
      gy = Math.atan2(-gaze.x, -gaze.z) * 0.5; gp = Math.asin(clamp(gaze.y, -1, 1));
    } else if (attention.kind === 'side') {
      gy = 0.55 * attention.id; gp = -0.1;
    }
    // the turn always pulls the eyes in ahead of the body
    const turnLook = clamp(0.45 * omega.y - 0.35 * s.bank, -0.9, 0.9);
    const tw = clamp(Math.abs(turnLook) * 2, 0, 0.85);
    gy = gy * (1 - tw) + turnLook * tw * 1.2;
    out.head[1] = S.hYaw.step(calm * clamp(gy, -1.1, 1.1), dt);
    out.head[0] = S.hPitch.step(calm * clamp(gp, -0.7, 0.75), dt);
    out.head[2] = S.hRoll.step(calm * -0.4 * out.spine[2] + 0.02 * rollF, dt);
    out.spine[1] = S.twist.step(calm * clamp(0.08 * out.head[1], -0.05, 0.05), dt);

    // Breathing: slow when gliding, quicker after effort.
    const effort = Math.max(s.brake, s.wall, startle, clamp(Math.abs(load) * 0.6, 0, 1), s.boost ? 0.4 : 0);
    exert += (effort - exert) * (1 - Math.exp(-dt * (effort > exert ? 2 : 0.15)));
    breath += dt * Math.PI * 2 * (0.2 + 0.32 * exert);
    out.breath = Math.sin(breath) * (0.012 + 0.012 * exert);
    return out;
  }
  return { update };
}
