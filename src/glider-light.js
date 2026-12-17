// r6-glider — the glider's light and weather probe.
//
// The city's lamps are baked into 3D light volumes (src/spill.js) that every wall samples per
// fragment. The glider is one small moving object, so it does not need per-fragment volume
// reads: once a frame the CPU reads the same volumes at the glider (the textures keep their
// bytes in `.image.data`) and hands the shaders
//   - an ambient cube: spill(p, ±X/±Y/±Z), i.e. exactly how a wall facing each way would be lit
//     right here. Its N²-weighted sum is the soft, occluded (when baked) lamp diffuse.
//   - the four strongest real lamps nearby as point lights, for the parts a volume cannot give:
//     a highlight that slides over the wet lacquer and gold as he passes, and a rim when the lamp
//     is behind him. Each lamp fades in and out of its slot (no pops) and is gated by one
//     collision ray per frame (round robin), so a lamp behind a wall does not light him.
//   - rain at the glider: the world rain's own weighting (src/weather.js: .62+.95·smoothstep(.3,
//     .85, windGust), none above y 475–520), times a cover term from a ray cast straight up (and
//     the baked sky AO when present). Wetness builds with it and dries slowly.
// Cost: no draw calls, no texture reads in the shaders; ~7 volume probes + 2 rays per frame.
import * as T from 'three'
import {volumes} from './spill.js'
import {windGust, windHeight} from './wind.js'
import {rainU} from './rain.js' // r7-polish: the Rain switch

export const LAMPS = 4;

// The world rain's weighting (keep in step with src/weather.js).
export const RAIN = { GUST_LO: 0.3, GUST_HI: 0.85, BASE: 0.62, GAIN: 0.95, DRY_LO: 475, DRY_HI: 520 };
export function rainWeight(x, y, z, t) {
  const g = windGust(x, z, t), s = Math.min(1, Math.max(0, (g - RAIN.GUST_LO) / (RAIN.GUST_HI - RAIN.GUST_LO)));
  const dry = Math.min(1, Math.max(0, (y - RAIN.DRY_LO) / (RAIN.DRY_HI - RAIN.DRY_LO)));
  return (RAIN.BASE + RAIN.GAIN * s * s * (3 - 2 * s)) / (RAIN.BASE + RAIN.GAIN) * (1 - dry * dry * (3 - 2 * dry));
}

export function lightUniforms() {
  return {
    uAmb: { value: Array.from({ length: 6 }, () => new T.Vector3()) },
    uLampP: { value: Array.from({ length: LAMPS }, () => new T.Vector4(0, -1e4, 0, 1)) },
    uLampC: { value: Array.from({ length: LAMPS }, () => new T.Vector3()) },
    uWet: { value: 0 }, uRain: { value: 0 }, uAir: { value: 0 }, uRainT: { value: 0 },
    uGrav: { value: new T.Vector3(0, -1, 0) }, // world down in the rig's frame (spray)
  };
}

// Trilinear read of an RGBA8 volume, as texture() with linear filter and clamp-to-edge does,
// times spill.js's edge fade. Adds rgb*k into out; returns alpha (sky AO) at the point.
function readVolume(tex, vol, x, y, z, k, out) {
  const data = tex?.image?.data;
  if (!data) return 1;
  const [w, h, d] = vol.size, s = vol.step, o = vol.origin;
  const ux = (x - o[0]) / (w * s), uy = (y - o[1]) / (h * s), uz = (z - o[2]) / (d * s);
  const e = Math.min(ux, 1 - ux, uy, 1 - uy, uz, 1 - uz);
  if (e <= 0) return 1;
  const fade = e >= 0.05 ? 1 : (e / 0.05) ** 2 * (3 - 2 * e / 0.05);
  const fx = Math.min(Math.max(ux * w - 0.5, 0), w - 1), fy = Math.min(Math.max(uy * h - 0.5, 0), h - 1),
    fz = Math.min(Math.max(uz * d - 0.5, 0), d - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
  const x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1), z1 = Math.min(z0 + 1, d - 1);
  const ax = fx - x0, ay = fy - y0, az = fz - z0;
  let r = 0, g = 0, b = 0, a = 0;
  for (let c = 0; c < 8; c++) {
    const ix = c & 1 ? x1 : x0, iy = c & 2 ? y1 : y0, iz = c & 4 ? z1 : z0;
    const wt = (c & 1 ? ax : 1 - ax) * (c & 2 ? ay : 1 - ay) * (c & 4 ? az : 1 - az);
    const i = 4 * ((iz * h + iy) * w + ix);
    r += data[i] * wt; g += data[i + 1] * wt; b += data[i + 2] * wt; a += data[i + 3] * wt;
  }
  const f = (fade * k) / 255;
  out.x += r * f; out.y += g * f; out.z += b * f;
  return a / 255;
}

const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export function createGliderLight(u) {
  const L = lightUniforms();
  const vol = Object.fromEntries(volumes.map((v) => [v.key, v]));
  const tmp = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  const amb = AXES.map(() => new T.Vector3());

  // spill() of src/spill.js, on the CPU.
  function spill(p, n, out) {
    out.set(0, 0, 0);
    const tex = (k) => u?.[k]?.value;
    const ao = readVolume(tex('cityLight'), vol.cityLight, p.x + n[0] * 3.2, p.y + n[1] * 3.2, p.z + n[2] * 3.2, 1, out);
    if (p.y < -272) {
      const qx = p.x + n[0] * 1.35, qy = p.y + n[1] * 1.35, qz = p.z + n[2] * 1.35;
      readVolume(tex('laneLight'), vol.laneLight, qx, qy, qz, 1.28, out);
      // r6-light: the Undercity grid, cross-faded where laneLight ends (spill.js laneXZ)
      if (vol.underLight) {
        const L = vol.laneLight, ux = (qx - L.origin[0]) / (L.size[0] * L.step), uz = (qz - L.origin[2]) / (L.size[2] * L.step);
        const e = Math.min(ux, 1 - ux, uz, 1 - uz), t = Math.min(Math.max(e / 0.05, 0), 1), lane = t * t * (3 - 2 * t);
        if (lane < 1) readVolume(tex('underLight'), vol.underLight, qx, qy, qz, 1.28 * (1 - lane), out);
      }
    }
    if (p.y > -252 && p.y < -104 && vol.roadLight)
      readVolume(tex('roadLight'), vol.roadLight, p.x + n[0] * 2.1, p.y + n[1] * 2.1, p.z + n[2] * 2.1, 1.12, out);
    out.x /= 0.82 + out.x; out.y /= 0.82 + out.y; out.z /= 0.82 + out.z;
    return ao;
  }

  // Every static halo in the city is a lamp (centerRadius = xyz + halo radius, radiance = rgb + power).
  // Moving lamps (cabs, rewritten each frame) are left out.
  let lamps = null, grid = null, gatheredAt = -1;
  const CELL = 24, key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  function gather(scene) {
    const list = [];
    const p = new T.Vector3();
    scene.updateMatrixWorld();
    scene.traverse((o) => {
      const at = o.geometry?.attributes, c = at?.centerRadius, r = at?.radiance;
      if (!o.isMesh || !c || !r || c.usage === T.DynamicDrawUsage) return;
      for (let i = 0; i < c.count; i++) {
        const power = r.getW(i), rad = c.getW(i);
        if (power < 0.2 || rad < 0.4 || rad > 32) continue;
        p.set(c.getX(i), c.getY(i), c.getZ(i)).applyMatrix4(o.matrixWorld);
        // Reach and strength follow spill.js's lampShape (radius ≈ 1.68·r m, centre ≈ .73·tint).
        const reach = Math.max(5, Math.min(45, 1.68 * rad * 2));
        const s = Math.min(1, power) * Math.min(1, 6 / rad) * 3;
        list.push({ x: p.x, y: p.y, z: p.z, reach, r: r.getX(i) * s, g: r.getY(i) * s, b: r.getZ(i) * s, lum: s });
      }
    });
    lamps = list;
    grid = new Map();
    list.forEach((l, i) => {
      const k = key(Math.floor(l.x / CELL), Math.floor(l.y / CELL), Math.floor(l.z / CELL));
      let g = grid.get(k);
      if (!g) grid.set(k, (g = []));
      g.push(i);
    });
  }

  // Slots: a lamp id, its eased fade and its eased visibility (ray gate).
  const slots = Array.from({ length: LAMPS }, () => ({ id: -1, fade: 0, vis: 1, seen: 1 }));
  let ray = 0, coverRay = 0, cover = 0, coverWant = 0, drop = 999, wet = 0, rain = 0, ao = 1;
  const weightOf = (l, x, y, z) => {
    const d2 = (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2, R = l.reach * 1.5;
    if (d2 >= R * R) return 0;
    const q = d2 / (R * R);
    return l.lum * (1 - q) * (1 - q) / (1 + 6 * q);
  };

  function update(root, dt, clock, speed, frame) {
    const p = root.position;
    const scene = root.parent;
    if (scene && (!lamps || (gatheredAt < 6 && clock - gatheredAt > 4) || gatheredAt < 0)) {
      gather(scene);
      gatheredAt = Math.max(clock, 0.001);
    }
    const k = 1 - Math.exp(-dt * 10);

    // Ambient cube from the light volumes.
    if (u) {
      for (let i = 0; i < 6; i++) {
        const o = spill(p, AXES[i], tmp);
        if (i === 2) ao = o;
        amb[i].lerp(tmp, dt > 0 ? k : 1);
        L.uAmb.value[i].copy(amb[i]).multiplyScalar(globalThis.__gliderLight === 0 ? 0 : 1);
      }
    }

    // Candidate lamps: the strongest few around him.
    const world = root.userData.world;
    if (lamps && lamps.length) {
      const ci = Math.floor(p.x / CELL), cj = Math.floor(p.y / CELL), ck = Math.floor(p.z / CELL);
      const best = [];
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let m = -2; m <= 2; m++) {
        const g = grid.get(key(ci + i, cj + j, ck + m));
        if (!g) continue;
        for (const id of g) {
          const w = weightOf(lamps[id], p.x, p.y, p.z);
          if (w > 0.002) best.push([w, id]);
        }
      }
      best.sort((x, y) => y[0] - x[0]);
      const want = new Set(best.slice(0, LAMPS).map((e) => e[1]));
      // Fade out slots whose lamp fell out of the top set; refill empty slots.
      for (const s of slots) if (s.id >= 0 && !want.has(s.id)) s.fade = Math.max(0, s.fade - dt * 4);
      for (const s of slots) if (s.id >= 0 && s.fade <= 0 && !want.has(s.id)) s.id = -1;
      const held = new Set(slots.map((s) => s.id));
      for (const id of want) {
        if (held.has(id)) continue;
        const s = slots.find((q) => q.id < 0);
        if (!s) break;
        s.id = id; s.fade = 0; s.vis = s.seen = 1; held.add(id);
      }
      // One visibility ray per frame, round robin over the slots.
      if (world?.cast) {
        for (let n = 0; n < LAMPS; n++) {
          const s = slots[(ray + n) % LAMPS];
          if (s.id < 0) continue;
          const l = lamps[s.id];
          b.set(l.x, l.y, l.z);
          const dist = b.distanceTo(p);
          if (dist > 1.6) {
            b.lerp(p, 1.4 / dist);
            s.seen = world.cast(p, b, 0.05) ? 0 : 1;
          } else s.seen = 1;
          ray = (ray + n + 1) % LAMPS;
          break;
        }
      }
      for (let i = 0; i < LAMPS; i++) {
        const s = slots[i];
        if (s.id >= 0 && want.has(s.id)) s.fade = Math.min(1, s.fade + dt * 4);
        s.vis += (s.seen - s.vis) * (1 - Math.exp(-dt * 9));
        const l = s.id >= 0 ? lamps[s.id] : null;
        if (!l) { L.uLampC.value[i].set(0, 0, 0); continue; }
        const f = s.fade * s.fade * (3 - 2 * s.fade) * s.vis * (globalThis.__gliderLight === 0 ? 0 : 1); // A/B switch for renders
        L.uLampP.value[i].set(l.x, l.y, l.z, l.reach);
        L.uLampC.value[i].set(l.r * f, l.g * f, l.b * f);
      }
    }

    // Rain at the glider: the world's weighting, less under cover.
    if (world?.cast && frame % 3 === 0) {
      // alternate: cover overhead / clearance below (for the gaze)
      if ((coverRay ^= 1)) {
        const h = world.cast(p, a.set(p.x, p.y + 70, p.z), 0.3);
        const up = h ? h.t * 70 : 70;
        coverWant = 1 - smoothstep(up, 12, 60);
      } else {
        const h = world.cast(p, a.set(p.x, p.y - 140, p.z), 0.3);
        drop = h ? h.t * 140 : 140;
      }
    }
    cover += (coverWant - cover) * (1 - Math.exp(-dt * 4));
    const open = (1 - 0.88 * cover) * (0.55 + 0.45 * Math.min(1, ao * 1.15));
    const fall = rainU.rainAir.value * (1 - rainU.rainSnow.value); // snow neither sprays nor soaks
    const want = rainWeight(p.x, p.y, p.z, clock) * open * fall; if (fall < 0.01) wet *= Math.exp(-dt * 0.8); // r7-polish: Rain off: no spray, the cloth dries in seconds
    rain += (want - rain) * (1 - Math.exp(-dt * 6));
    // Wetness: soaks in fast under rain, dries slowly (a little faster at speed, in the airflow).
    const soak = rain * 0.9, dry = 0.035 + 0.0015 * Math.max(0, speed - 10) * (1 - rain);
    wet += (soak > wet ? (soak - wet) * (1 - Math.exp(-dt * 1.4)) : -(wet - soak) * (1 - Math.exp(-dt * dry)));
    L.uRain.value = rain;
    L.uWet.value = wet;
    L.uAir.value = speed;
    L.uRainT.value = clock;
  }

  function lampsNear(p, r) {
    if (!lamps) return [];
    return lamps.filter((l) => Math.hypot(l.x - p[0], l.y - p[1], l.z - p[2]) < r)
      .map((l) => ({ p: [l.x, l.y, l.z].map((v) => +v.toFixed(1)), reach: +l.reach.toFixed(1), lum: +l.lum.toFixed(2) }));
  }

  const state = () => ({
    rain: +rain.toFixed(2), wet: +wet.toFixed(2), cover: +cover.toFixed(2), drop: +drop.toFixed(0), ao: +ao.toFixed(2),
    amb: amb.map((v) => +Math.max(v.x, v.y, v.z).toFixed(3)),
    lamps: slots.map((s) => (s.id < 0 ? null : { id: s.id, f: +s.fade.toFixed(2), vis: +s.vis.toFixed(2) })),
  });
  return { uniforms: L, update, lampsNear, state, probe: (x, y, z) => { const o = new T.Vector3(); const ao = spill({ x, y, z }, [0, 1, 0], o); return [o.x, o.y, o.z, ao]; }, slots, lamps: () => lamps, drop: () => drop, cover: () => cover };
}

function smoothstep(x, a, b) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// windHeight is re-exported for the motion code's turbulence scale.
export { windHeight };

/* -------------------------------------------------------------------- GLSL */

// Shared by the body, the cape and the spray. Inputs in world space.
export const lightGLSL = /* glsl */ `
uniform vec3 uAmb[6];
uniform vec4 uLampP[${LAMPS}];
uniform vec3 uLampC[${LAMPS}];
uniform float uWet, uRain, uAir, uRainT;
vec3 ambCube(vec3 n){
  vec3 q = n * n;
  return q.x * (n.x > 0. ? uAmb[0] : uAmb[1]) + q.y * (n.y > 0. ? uAmb[2] : uAmb[3])
       + q.z * (n.z > 0. ? uAmb[4] : uAmb[5]);
}
// Irradiance of lamp i at P (no facing): spill.js's falloff shape over the lamp's reach.
vec3 lampAt(int i, vec3 P, out vec3 L){
  vec3 d = uLampP[i].xyz - P;
  float d2 = dot(d, d), R = uLampP[i].w * 1.5;
  L = d * inversesqrt(max(d2, 1e-4));
  float q = min(d2 / (R * R), 1.);
  return uLampC[i] * (1. - q) * (1. - q) / (1. + 6. * q) * (1. + 3. * exp(-d2 * .08));
}
// The lamps on a surface. lit: the colour painted so far (the lamps warm it, as they warm the
// painted stone); base: its own colour; gloss 0..1 (sharpness); spec: strength; tint: the
// specular colour (white lacquer, gold metal); rimK: back-light rim. Returns the light to add.
vec3 gliderLamps(vec3 lit, vec3 base, vec3 N, vec3 V, vec3 P, float gloss, float spec, vec3 tint, float rimK){
  float NV = clamp(dot(N, V), 0., 1.);
  float fr = .04 + .96 * pow(1. - NV, 5.);
  float shin = mix(14., 240., gloss);
  float norm = (shin + 8.) / 25.;
  vec3 irr = ambCube(N) * 2.4;                                 // the baked lamp pools, soft
  vec3 c = ambCube(reflect(-V, N)) * tint * spec * mix(.25, 1., fr) * (.35 + .65 * gloss); // pools in the lacquer
  for (int i = 0; i < ${LAMPS}; i++){
    vec3 L;
    vec3 E = lampAt(i, P, L);
    float NL = dot(N, L);
    irr += E * max(0., NL * .7 + .3);                          // wrapped diffuse
    vec3 H = normalize(L + V);
    float s = pow(max(dot(N, H), 0.), shin) * norm * (.35 + .65 * fr) * max(NL, 0.);
    c += E * tint * spec * s;
    // back light: the lamp beyond him, seen past his silhouette
    float back = smoothstep(-.1, .75, dot(L, -V));
    c += E * rimK * 1.6 * pow(1. - NV, 2.2) * back * (.5 + .5 * max(NL + .4, 0.));
  }
  // lamplight on cloth: it warms and lifts the painted colour, plus a little of its own
  return c + irr * (lit * 1.6 + base * 1.2 + .015);
}
// A small field of water beads on a surface: q in metres (x across, y along the flow), t time,
// flow the run speed (m/s). Returns bead coverage in .x, the bead's slope in .yz (for the normal),
// and its trail in .w. px is the size of a metre in pixels-per-unit (fwidth based) for AA.
vec4 beads(vec2 q, float t, float flow, float wet, float px){
  const float W = .045, H = .11;
  float col = floor(q.x / W);
  float h1 = fract(sin(col * 91.7) * 43758.5), h2 = fract(sin(col * 37.3 + 4.1) * 23421.6);
  float y = q.y - t * flow * (.45 + .9 * h1) - h2 * 7.;        // each column runs at its own pace
  float row = floor(y / H);
  float h3 = fract(sin(col * 12.9 + row * 78.2) * 43758.5);
  float h4 = fract(sin(col * 3.7 + row * 17.1 + 2.) * 15731.7);
  vec2 c = vec2((col + .25 + .5 * h3) * W, (row + .3 + .4 * h4) * H);
  vec2 d = vec2(q.x - c.x, y - c.y);
  float on = step(1. - wet * .85, h3);                          // more beads when wetter
  float r = mix(.0045, .009, h4);
  vec2 e = d / vec2(r, r * 1.35);
  float m = 1. - dot(e, e);
  float aa = smoothstep(1.2, 4., 2. * r * px) * on;              // beads under a few pixels fade to sheen
  float b = smoothstep(0., .35, m) * aa;
  // the wet trail it leaves upstream, thinner and fading
  float tr = (1. - smoothstep(r * .35, r * .7, abs(d.x))) * step(d.y, 0.) * exp(d.y / (H * .8)) * aa;
  return vec4(b, e * .7 * step(0., m), tr);
}
// Raindrop strikes: stateless rings that flash and spread. q in metres on the surface.
float strikes(vec2 q, float t, float rate, float px){
  const float C = .07;
  vec2 cell = floor(q / C);
  float slot = .3;
  float ts = floor(t / slot);
  float h = fract(sin(dot(cell, vec2(41.3, 289.1)) + ts * 13.7) * 43758.5);
  float h2 = fract(h * 91.3 + .37);
  float age = t - (ts + h2 * .7) * slot;
  vec2 c = (cell + .2 + .6 * fract(vec2(h * 7.1, h * 3.3))) * C;
  float r = age * .1;
  float ring = 1. - smoothstep(.0, max(.0025, 1.2 / max(px, 1.)), abs(length(q - c) - r));
  float k = clamp(1. - age / .12, 0., 1.);
  float live = step(0., age) * k * k * step(h, rate);
  ring = max(ring * .7, exp(-dot(q - c, q - c) * 6e5) * (1. - smoothstep(0., .03, age)));
  return ring * live * smoothstep(120., 400., px);
}
`;
