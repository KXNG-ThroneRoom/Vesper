// Vesper — the glider.
// A lone figure, prone under a midnight wing cape. Origin at body centre,
// facing -Z, Y up. Shaders write raw sRGB; no scene lights are used.
import * as T from 'three';
import {busGLSL} from './bus.js'; // r4-bus
import {loadGLB} from './assets.js'; // Lane 1: hero meshes
import {createGliderLight, lightGLSL, LAMPS} from './glider-light.js'; // r6-glider
import {createMotion} from './glider-motion.js'; // r6-glider
import {createSpray} from './glider-rain.js'; // r6-glider
import {createCourierBody} from './courier-body.js'; // feat/courier-model: the same courier flies

const HALF = 2.335; // cape half-span scale (m)
const UMAX = 0.985; // spanwise parameter limit (keeps the tip non-degenerate)

/* ------------------------------------------------------------ shared GLSL */

const PAINT = /* glsl */ `
const vec3 RED   = vec3(.62, .10, .07);
const vec3 COLD  = vec3(.50, .66, .85);
const vec3 AMBER = vec3(.90, .55, .20);

float hash(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p){
  return .6 * vnoise(p) + .3 * vnoise(p * 2.3 + 7.1) + .1 * vnoise(p * 5.1 + 3.);
}
// three soft ink-wash steps, edges broken by brush noise
float wash(float x, float n){
  x += (n - .5) * .22;
  return (smoothstep(.22, .30, x) + smoothstep(.50, .58, x) + smoothstep(.78, .86, x)) / 3.;
}
vec3 paint(vec3 base, vec3 N, vec3 V, float n, float gloss, float r0, float gold){
  float up = N.y * .5 + .5;
  float fr = 1. - clamp(dot(N, V), 0., 1.);
  vec3 c = base * (.45 + .9 * wash(up, n));
  c += RED * wash(smoothstep(.45, 1., up), n) * .2;          // crimson sky
  c += AMBER * smoothstep(.55, 1., 1. - up) * .05;            // lamp glow from below
  c += COLD * smoothstep(r0, r0 + .24, fr + (n - .5) * .2) * gloss; // cold rim
  vec3 g = mix(vec3(.20, .13, .05), vec3(.62, .47, .22), wash(up * .6 + fr * .5, n))
         + vec3(.90, .78, .50) * fr * fr * fr * .35;          // antique gold
  c = mix(c, g, gold);
  c *= .86 + .28 * n;                                         // brush grain
  return c;
}
`;

/* ------------------------------------------------------------------ body */

// r6-glider: the body is lit by the city's lamps (ambient cube + four point lamps, see
// glider-light.js), darkens and shines when wet, and carries beads that run back with the air.
const GOLD = /* glsl */ `const vec3 GOLD = vec3(1., .74, .38);`;
// r6-glider: water on the glider (after busGLSL and lightGLSL).
const WET = /* glsl */ `
// a surface frame from screen derivatives: Tq, Bq are the world directions of q.x and q.y
void qFrame(vec3 P, vec3 N, vec2 q, out vec3 Tq, out vec3 Bq){
  vec3 dpx = dFdx(P), dpy = dFdy(P);
  vec2 dqx = dFdx(q), dqy = dFdy(q);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  Tq = r1 * dqx.x + r2 * dqy.x; Bq = r1 * dqx.y + r2 * dqy.y;
  Tq *= inversesqrt(max(dot(Tq, Tq), 1e-20)); Bq *= inversesqrt(max(dot(Bq, Bq), 1e-20));
}
// all the lamps at P: their summed light, and the direction most of it comes from
vec3 lampMix(vec3 P, out vec3 Ld){
  vec3 Ec = vec3(0.), acc = vec3(0., 1e-4, 0.);
  for (int i = 0; i < ${LAMPS}; i++){ vec3 L; vec3 E = lampAt(i, P, L); Ec += E; acc += L * dot(E, vec3(.3, .5, .2)); }
  Ld = normalize(acc);
  return Ec;
}
// a film of water: the red night above and the lamplit street below, in a mirror
vec3 wetSheen(vec3 N, vec3 V){
  vec3 R = reflect(-V, N);
  float fr = .04 + .96 * pow(1. - clamp(dot(N, V), 0., 1.), 5.);
  vec3 env = mix(BUS_BOUNCE * .35, BUS_KEY * .5, smoothstep(-.25, .45, R.y)) + ambCube(R) * 2.5;
  return env * (.08 + fr);
}
// a bead: a dark lens rim, a bright spot toward the light, a soft caustic on the far side
vec3 beadLight(vec4 bd, vec3 V, vec3 Tq, vec3 Bq, vec3 Ec, vec3 Ld, vec3 env){
  vec2 e = bd.yz / .7;
  vec3 H = normalize(Ld + V);
  vec2 h = vec2(dot(H, Tq), dot(H, Bq));
  vec2 a = e - h * .55, b = e + h * .4;
  float spot = exp(-dot(a, a) * 20.), caus = exp(-dot(b, b) * 5.);
  return bd.x * (spot * (Ec * 3. + env * 2. + .025) + caus * (Ec * .5 + env * .3));
}
`;

const bodyMaterial = (uniforms) =>
  new T.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aInk; // gold, seam, tone, angle
      uniform mat4 uRigInv; // r6-glider: world -> rig, so the beads run along the airflow
      varying vec4 vInk;
      varying vec3 vN, vW, vP, vR;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.);
        vW = w.xyz;
        vN = mat3(modelMatrix) * normal;
        vP = position;
        vR = (uRigInv * w).xyz;
        vInk = aInk;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vInk;
      varying vec3 vN, vW, vP, vR;
      ${PAINT}${busGLSL}${lightGLSL}${GOLD}${WET}
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        float n = fbm(vP.xz * 15. + vP.y * 9.);
        float tone = vInk.z;
        float wet = uWet;
        vec3 base = mix(vec3(.045, .055, .11), vec3(.028, .027, .04), tone) * mix(1., .7, wet);
        float seam = vInk.y * (1. - smoothstep(.016, .03, abs(vInk.w - .25)));
        float gold = max(smoothstep(.4, .6, vInk.x), seam);
        vec3 c = paint(base, N, V, n, mix(.4, .65, tone), .6, gold);
        // r6-glider: water on the suit and helmet, running back (+Z in the rig) with the air.
        vec2 q = vec2(vR.x * 1.3 + vR.y * .8, vR.z) * 1.6;
        float px = 1. / max(length(fwidth(q)), 1e-5);
        vec4 bd = beads(q, uRainT, (.25 + .035 * uAir) * 1.6, wet, px);
        vec3 Tq, Bq; qFrame(vW, N, q, Tq, Bq);
        vec3 Ld, Ec = lampMix(vW, Ld);
        vec3 dif = mix(base, vec3(.42, .3, .14), gold);
        c += wetSheen(N, V) * wet * (1. - .5 * gold);
        c += gliderLamps(c, dif, N, V, vW, mix(.5, .9, wet), mix(.3, 1., wet),
                         mix(vec3(1.), GOLD, gold * .85), .5 + .4 * wet);
        c *= 1. - .35 * bd.x * smoothstep(.45, 1., length(bd.yz / .7));
        c += beadLight(bd, V, Tq, Bq, Ec, Ld, ambCube(reflect(-V, N)) + BUS_KEY * .12);
        c *= 1. - .08 * bd.w * wet;
        gl_FragColor = vec4(bus(c, vW, N), 1.); // r4-bus
      }`,
  });

// Lofted tube along +Z. ring = [z, rx, ry, cy, tone, gold, seam]
function tube(rings, matrix, seg = 14) {
  const n = rings.length, row = seg + 1;
  const pos = [], nor = [], ink = [], idx = [];
  for (let i = 0; i < n; i++) {
    const [z, rx, ry, cy = 0, tone = 0, gold = 0, seam = 0] = rings[i];
    const a = rings[Math.max(i - 1, 0)], b = rings[Math.min(i + 1, n - 1)];
    const dz = b[0] - a[0], dr = (b[1] + b[2] - a[1] - a[2]) * 0.5;
    for (let j = 0; j <= seg; j++) {
      const f = (j / seg) * Math.PI * 2, c = Math.cos(f), s = Math.sin(f);
      let nx = c * ry, ny = s * rx;
      const l = Math.hypot(nx, ny) || 1;
      nx = (nx / l) * dz; ny = (ny / l) * dz;
      const m = Math.hypot(nx, ny, dr) || 1;
      pos.push(rx * c, cy + ry * s, z);
      nor.push(nx / m, ny / m, -dr / m);
      ink.push(gold, seam, tone, j / seg);
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < seg; j++) {
      const p = i * row + j, q = p + row;
      idx.push(p, p + 1, q, p + 1, q + 1, q);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('aInk', new T.Float32BufferAttribute(ink, 4));
  g.setIndex(idx);
  if (matrix) g.applyMatrix4(matrix);
  return g;
}

// Matrix taking +Z to direction d, translated to p.
const SEGS = 9; // feat/courier-fidelity: body capsules under the cape (see CAPE_GLSL)
const ORIGIN = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
const aim = (d, p = ORIGIN) => new T.Matrix4().lookAt(d, ORIGIN, UP).setPosition(p);

const TORSO = [
  [-0.70, 0.045, 0.045], [-0.64, 0.05, 0.05], [-0.61, 0.10, 0.07],
  [-0.57, 0.185, 0.095], [-0.48, 0.19, 0.11], [-0.30, 0.16, 0.105],
  [-0.14, 0.126, 0.091], [-0.115, 0.127, 0.092],
  [-0.11, 0.133, 0.097, 0, 0, 1], [-0.075, 0.135, 0.098, 0, 0, 1],
  [-0.07, 0.131, 0.095], [0.02, 0.155, 0.10], [0.12, 0.15, 0.095],
  [0.20, 0.10, 0.07], [0.24, 0.001, 0.001],
];

// streamlined flying helmet: crest seam, one gold band
const HEAD = [-1, -0.93, -0.76, -0.5, -0.2, 0.1, 0.33, 0.34, 0.43, 0.44, 0.66, 0.85, 0.96, 1].map((t) => {
  const r = Math.sqrt(Math.max(1 - t * t, 1e-4));
  const band = t > 0.335 && t < 0.435 ? 1 : 0;
  return [-0.14 + t * (t < 0 ? 0.12 : 0.15), 0.088 * r, 0.098 * r, 0.035, 1, band, 1];
});

const ARM = [
  [0, 0.05, 0.05], [0.06, 0.07, 0.066], [0.2, 0.056, 0.054], [0.38, 0.046, 0.046],
  [0.5, 0.048, 0.048], [0.545, 0.046, 0.046],
  [0.55, 0.066, 0.066, 0, 1, 1, 1], [0.58, 0.062, 0.062, 0, 1, 1, 1],
  [0.584, 0.06, 0.06, 0, 1, 0, 1], [0.68, 0.038, 0.038, 0, 1, 0, 1],
  [0.72, 0.046, 0.05, 0.004, 1], [0.79, 0.044, 0.048, 0.004, 1],
  [0.815, 0.02, 0.02, 0.004, 1], [0.82, 0.001, 0.001, 0.004, 1],
];

const LEG = [
  [0, 0.06, 0.06], [0.05, 0.085, 0.085], [0.2, 0.082, 0.08], [0.36, 0.066, 0.064],
  [0.375, 0.066, 0.064],
  [0.38, 0.082, 0.08, 0, 1, 1, 1], [0.41, 0.08, 0.078, 0, 1, 1, 1],
  [0.414, 0.078, 0.076, 0, 1, 0, 1], [0.47, 0.064, 0.064, 0, 1, 0, 1],
  [0.6, 0.066, 0.068, 0.006, 1, 0, 1], [0.76, 0.046, 0.046, 0, 1, 0, 1],
  [0.82, 0.04, 0.042, 0, 1, 0, 1], [0.87, 0.04, 0.052, 0.014, 1, 0, 1],
  [0.93, 0.032, 0.034, 0.004, 1], [0.98, 0.012, 0.012, 0, 1], [0.985, 0.001, 0.001, 0, 1],
];

/* ------------------------------------------------------------------ cape */

function capeGeometry(nu = 96, nv = 26) {
  const pos = [], idx = [], row = nv + 1;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) pos.push((i / nu * 2 - 1) * UMAX, j / nv, 0);
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const p = i * row + j, q = p + row;
      idx.push(p, p + 1, q, p + 1, q + 1, q);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); // (u, v, 0)
  g.setIndex(idx);
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.15, 0.1), 2.7);
  return g;
}

// The whole wing as one function of (span u, chord v), in the rig's frame. Shared by the cape
// and (r6-glider) the rain spray, which sheds its drops from the same hem and leading edge.
const CAPE_GLSL = /* glsl */ `
      uniform float uPh, uSpd, uBank, uPitch, uTuck;
      uniform float uFlare, uWall, uSnap; // r5-flight: air brake, wall cling, push-off snap
      uniform vec2 uD; // dihedral slope: right, left
      // r6-glider: per side (right, left) tip flex (m), arm sweep (rad), wrist warp; flutter gain;
      // a ripple down the chord after a gust (age s, amplitude)
      uniform vec2 uFlex, uSw, uTw, uRip;
      uniform float uBuf;
      uniform float uUnf; // feat/courier-model: 0 furled (the roll on his back) .. 1 the open wing
      // feat/courier-fidelity: the body under the wing as capsules (rig space, xyz + radius): the
      // cloth lies over them and drapes off, so no pose (legs, boots, satchel) can pierce it.
      uniform vec4 uSegA[${SEGS}], uSegB[${SEGS}];
      const float HALF = ${HALF}, UMAX = ${UMAX}, PI = 3.14159265;

      vec3 cape(vec2 q, out float ch, out float fold){
        float s = q.x < 0. ? -1. : 1.;
        float a = max(abs(q.x), 1e-4), v = q.y;
        float af = pow(a, mix(1.2, .88, v));                 // seams fan outward
        float le = -.62 + .95 * pow(af, 1.6);                // swept leading edge
        float te = .60 + .25 * pow(1. - af, 4.) - .27 * pow(af, 2.4); // ogee tail
        ch = te - le;
        float x = af * HALF, z = mix(le, te, v), free = v * v;

        float y = .07 + (s > 0. ? uD.x : uD.y) * x + .1 * af * af * af;
        y += .06 * exp(-x * x * 20.) * (.35 + .65 * smoothstep(0., .2, v)) * (1. - .4 * v); // over the back
        y += ch * sin(PI * pow(v, .8)) * (.05 + .03 * uSpd) * (.4 + .6 * smoothstep(0., .3, a)); // camber
        y += .035 * ch * sin(PI * v) * (.5 - .5 * cos(a * 12. * PI)); // cells swell between seams

        float w = .50 * sin(z * 7. - uPh + q.x * 4.)
                + .25 * sin(z * 13. - uPh * 1.7 - a * 9.)
                + .30 * sin(q.x * 7. - uPh * .6);
        fold = w * free;
        y += fold * mix(.08, .045, uSpd) * (.35 + .65 * ch) * (1. - .55 * uTuck)
           * (1. + 1.3 * uFlare + 1.8 * uSnap) * (1. - .6 * uWall) * (1. + uBuf); // r5-flight, r6-glider
        y += free * (.04 * exp(-x * x * 8.) - uPitch * .18 * ch);
        z += free * .07 * uSpd * ch;                         // streams longer at speed
        // r6-glider: the tips flex with the load and the air; the wrists warp the outer wing; a
        // gust's ripple runs from the leading edge to the hem.
        y += (s > 0. ? uFlex.x : uFlex.y) * af * af * (1. + .25 * v);
        y += (s > 0. ? uTw.x : uTw.y) * .5 * smoothstep(.1, .9, af) * (z - le);
        float rv = v - uRip.x * 2.3;
        y += uRip.y * exp(-uRip.x * 2.2) * exp(-rv * rv * 40.) * .07 * ch * (.3 + .7 * a);
        // Dive tuck: span folds in, the wing sweeps back into a dart, tips wrap down, hem streams.
        y -= uTuck * (.16 * af * af + .03 * v);
        z += uTuck * (.62 * pow(af, 1.15) + .16 * free * ch);
        x *= 1. - .36 * uTuck * smoothstep(.05, .6, af);
        // r5-flight — air brake: the span opens, the canopy billows and its trailing half drops
        // like a flap, the hem bunching forward as it catches the air.
        x *= 1. + .1 * uFlare + .07 * uSnap;
        y += uFlare * (.24 * ch * sin(PI * pow(v, .8)) - .62 * free * ch + .1 * af);
        z -= uFlare * .2 * free * ch;
        y += uSnap * .12 * af;
        // r5-flight — on a wall: pressed flat and spread, tips and hem wrapping to the stone (-Y).
        x *= 1. + .08 * uWall;
        y = mix(y, .05 + .4 * fold * free * .08 - .34 * af * af - .14 * free * ch * af, uWall * .9);
        // r6-glider: the half-wing turns with its arm about the shoulder (as arms[i].rotation.y).
        float sw = (s > 0. ? uSw.x : uSw.y) * smoothstep(0., .15, af);
        // feat/courier-model: unfurling out of the roll on his back: the span and chord grow from
        // the shoulders, the cloth gathered and lifted while it is still short
        float uf = uUnf * uUnf * (3. - 2. * uUnf);
        // (feat/courier-fidelity: it grows out of the roll across his shoulder blades, rig z -.48)
        x *= .12 + .88 * uf; z = mix(-.48 + .25 * (z + .48), z, uf); y += (1. - uf) * (.1 - .05 * v);
        float X = s * x, cs = cos(sw), sn = sin(sw);
        vec3 o = vec3(X * cs + z * sn + free * uBank * .06, y, -X * sn + z * cs);
        // feat/courier-fidelity: over the body: on a capsule the cloth sits on its top; off it, it
        // falls away at a drape slope. A max, so the wing is untouched where it is clear.
        for (int i = 0; i < ${SEGS}; i++){
          vec4 A = uSegA[i], B = uSegB[i];
          vec2 ab = B.xz - A.xz;
          float t = clamp(dot(o.xz - A.xz, ab) / max(dot(ab, ab), 1e-6), 0., 1.);
          float d = length(o.xz - A.xz - ab * t), r = mix(A.w, B.w, t) + .035, yc = mix(A.y, B.y, t);
          float env = yc + (d < r ? sqrt(r * r - d * d) : -.9 * (d - r));
          float h = max(.03 - abs(o.y - env), 0.) / .03;
          o.y = max(o.y, env) + h * h * .0075;
        }
        return o;
      }
`;

const capeMaterial = (uniforms) =>
  new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN, vW;
      varying float vCh, vFold;
      ${CAPE_GLSL}
      void main(){
        vec2 q = position.xy;
        const float e = .006;
        float c0, f0, c1, f1;
        vec3 p  = cape(q, c0, f0);
        vec3 du = cape(vec2(min(q.x + e, UMAX), q.y), c1, f1) - cape(vec2(max(q.x - e, -UMAX), q.y), c1, f1);
        vec3 dv = cape(vec2(q.x, min(q.y + e, 1.)), c1, f1) - cape(vec2(q.x, max(q.y - e, 0.)), c1, f1);
        vec4 w = modelMatrix * vec4(p, 1.);
        vUv = q; vCh = c0; vFold = f0; vW = w.xyz;
        vN = mat3(modelMatrix) * normalize(cross(dv, du));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN, vW;
      varying float vCh, vFold;
      uniform float uUnf;
      ${PAINT}${busGLSL}${lightGLSL}${GOLD}${WET}
      void main(){
        float a = abs(vUv.x), v = vUv.y, ch = vCh;
        float front = gl_FrontFacing ? 1. : 0.;
        vec3 N = normalize(vN) * (front * 2. - 1.);
        vec3 V = normalize(cameraPosition - vW);
        float n = fbm(vec2(vUv.x * 16., v * 3. + vUv.x * 2.)); // strokes follow the airflow

        // gold inlay, widths in metres
        float ar = a * 6., dr = abs(fract(ar + .5) - .5);
        float rib = 1. - smoothstep(.028, .028 + fwidth(ar), dr);
        float fv = fwidth(v) * ch;
        float hem  = 1. - smoothstep(.009, .009 + fv, abs(v - .93) * ch);
        float hem2 = 1. - smoothstep(.005, .005 + fv, abs(v - .885) * ch);
        float spar = 1. - smoothstep(.020, .020 + fv, v * ch);
        float dq = dr * ${(HALF / 6 / 0.034).toFixed(3)} + abs(v - .885) * ch / .06;
        float stud = 1. - smoothstep(1. - fwidth(dq), 1., dq);
        float gold = max(max(rib, stud), max(max(hem, hem2), spar));
        gold *= smoothstep(.45, .95, uUnf); // feat/courier-fidelity: no gold crush while it unrolls

        // r6-glider: rain. The cloth darkens as it soaks; on top, beads run back along the chord
        // with the airflow and fresh drops strike in small rings; under the hem it gathers.
        float wet = uWet * mix(.75, 1., front);
        vec3 base = mix(mix(vec3(.022, .028, .065), vec3(.05, .062, .13), v),
                        vec3(.17, .028, .04), 1. - front);   // wine lining beneath
        base *= 1. + .35 * clamp(vFold, -1., 1.);            // ink pools in the folds
        base *= mix(1., .62, wet);
        vec3 c = paint(base, N, V, n, .3, .74, gold * front);
        c *= 1. - .4 * rib * (1. - front);
        float unr = smoothstep(.35, 1., uUnf); // feat/courier-fidelity: still bunched in the roll
        c += COLD * (1. - smoothstep(0., .014, (1. - v) * ch)) * .4 * unr; // cold trailing edge

        vec2 q = vec2(vUv.x * ${HALF}, v * ch);                  // metres: across, along the flow
        vec2 fq = fwidth(q);
        float px = 1. / max(max(fq.x, fq.y), 1e-5);
        vec4 bd = beads(q, uRainT, .3 + .04 * uAir, wet * front, px);
        vec3 Tq, Bq; qFrame(vW, N, q, Tq, Bq);
        vec3 Ld, Ec = lampMix(vW, Ld);
        // the cloth's lacquer: sharper and stronger as it wets; gold is metal
        vec3 tint = mix(vec3(1.), GOLD, gold * front);
        vec3 dif = mix(base, vec3(.4, .28, .12), gold * front);
        float sp = mix(.3, 1.05, wet) * mix(1., 1.5, gold * front) * mix(.6, 1., front);
        c += wetSheen(N, V) * wet * (1. - .5 * gold * front);
        c += gliderLamps(c, dif, N, V, vW, mix(.42, .9, wet), sp, tint, .55 + .45 * wet);
        c *= 1. - .35 * bd.x * smoothstep(.45, 1., length(bd.yz / .7)); // a bead's dark lens rim
        c += beadLight(bd, V, Tq, Bq, Ec, Ld, ambCube(reflect(-V, N)) + BUS_KEY * .12);
        c *= 1. - .08 * bd.w * wet;                           // the darker wet trail behind a bead
        // strikes: fresh drops landing on the upper surface flash in whatever light is there
        float hit = strikes(q, uRainT, uRain * .35, px) * front;
        c += hit * (Ec + wetSheen(N, V) * 2. + .02);
        c *= mix(.45, 1., unr); // bunched cloth: no bright rims or lining glow while it unrolls
        gl_FragColor = vec4(bus(c, vW, N), 1.); // r4-bus
      }`,
  });

/* ------------------------------------------------------------ hero meshes */

// Lane 1 (2026-12-17). The hero .glb files (scripts/meshes/) are packed by gltfpack: each part is a
// named node whose child mesh carries a dequantisation transform and Uint8/Int16 attributes. This
// turns a loaded GLTF into Map(part name -> BufferGeometry) with float position, normal and the
// data colour (`color`, rgba) in the part's own frame. Returns null for a null GLTF (file://).
// Shared by glider.js, blimp.js, life.js and details.js; kept here because this module is light.
export function heroParts(gltf) {
  if (!gltf?.scene) return null;
  const out = new Map();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    let n = o;
    while (n && n !== gltf.scene && (!n.name || /^mesh(_\d+)?$/.test(n.name))) n = n.parent;
    const name = n && n !== gltf.scene ? n.name : o.name, src = o.geometry, g = new T.BufferGeometry();
    for (const key of ['position', 'normal', 'color']) {
      const a = src.getAttribute(key);
      if (!a) continue;
      const k = key === 'color' ? 4 : 3, arr = new Float32Array(a.count * k);
      for (let i = 0; i < a.count; i++) {
        arr[i * k] = a.getX(i); arr[i * k + 1] = a.getY(i); arr[i * k + 2] = a.getZ(i);
        if (k === 4) arr[i * k + 3] = a.itemSize > 3 ? a.getW(i) : 1;
      }
      g.setAttribute(key, new T.BufferAttribute(arr, k));
    }
    if (src.index) g.setIndex(new T.BufferAttribute(Uint32Array.from(src.index.array), 1));
    g.applyMatrix4(o.matrixWorld);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.computeBoundingSphere();
    out.set(name, g);
  });
  return out.size ? out : null;
}

// Announce a hero swap (window event 'vesper-hero', detail = asset name), for checks and tools.
export const heroSwapped = (name) => globalThis.dispatchEvent?.(new CustomEvent('vesper-hero', { detail: name }));

/* ---------------------------------------------------------------- export */

// `u` (optional) is the shared uniform bag: with it the glider reads the baked lamp light
// (cityLight/laneLight/roadLight), the clock and the wind. Without it (tests) it draws as before.
export function createGlider(u) {
  const root = new T.Group();
  const rig = new T.Group();
  root.add(rig);

  // r6-glider: light and weather probe, secondary motion, rain spray.
  const light = createGliderLight(u);
  const LU = light.uniforms;
  const motion = createMotion();
  const rigInv = { value: new T.Matrix4() };

  const mat = bodyMaterial({ ...LU, uRigInv: rigInv });
  // r6-glider: the torso, head and legs hang from a spine that rolls and twists between the
  // arms; the arms stay on the rig because they hold the cape's leading edge.
  const spine = new T.Group();
  rig.add(spine);
  const part = (geo, parent = spine) => {
    const m = new T.Mesh(geo, mat);
    parent.add(m);
    return m;
  };
  const pivot = (x, y, z, parent = spine) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };

  const torsoMesh = part(tube(TORSO, null, 16));
  torsoMesh.visible = false; // feat/courier-model

  const head = pivot(0, 0.02, -0.68);
  head.rotation.order = 'YXZ'; // r6-glider: turn, then nod
  const headMesh = part(tube(HEAD, null, 16), head);
  headMesh.visible = false; // feat/courier-model
  const limbMeshes = [];

  // arms pivot on the centreline so they stay on the cape's leading edge
  const arms = [1, -1].map((s) => {
    const g = pivot(0, 0.04, 0, rig);
    const m = aim(new T.Vector3(0.972 * s, 0, 0.2345), new T.Vector3(0.15 * s, 0, -0.578));
    limbMeshes.push(['arm', m, part(tube(ARM, m, 12), g)]);
    limbMeshes[limbMeshes.length - 1][2].visible = false; // feat/courier-model
    return g;
  });

  const legs = [1, -1].map((s) => {
    const g = pivot(0.075 * s, -0.01, 0.1);
    const m = aim(new T.Vector3(0.045 * s, -0.06, 0.98));
    limbMeshes.push(['leg', m, part(tube(LEG, m, 12), g)]);
    limbMeshes[limbMeshes.length - 1][2].visible = false; // feat/courier-model
    return g;
  });

  const cu = {
    uPh: { value: 0 },
    uSpd: { value: 0 },
    uBank: { value: 0 },
    uPitch: { value: 0 },
    uTuck: { value: 0 },
    uFlare: { value: 0 }, uWall: { value: 0 }, uSnap: { value: 0 }, // r5-flight
    uD: { value: new T.Vector2(0.14, 0.14) },
    // r6-glider
    uFlex: { value: new T.Vector2() }, uSw: { value: new T.Vector2() }, uTw: { value: new T.Vector2() },
    uRip: { value: new T.Vector2(9, 0) }, uBuf: { value: 0 },
    uUnf: { value: 1 }, // feat/courier-model
    uSegA: { value: Array.from({ length: SEGS }, () => new T.Vector4(0, -9, 0, 0)) }, // feat/courier-fidelity
    uSegB: { value: Array.from({ length: SEGS }, () => new T.Vector4(0, -9, 0, 0)) },
    ...LU,
  };
  // feat/courier-model: the pilot is the courier himself (src/courier-body.js), prone under the
  // cape: body up (+Y) along the rig's -Z, his front down (-Y), shoulders where the arms meet the
  // cape's leading edge. The old lofted pilot stays built (and hidden) as a fallback.
  const pilotBody = createCourierBody({ uniforms: LU });
  pilotBody.root.rotation.x = -Math.PI / 2;
  pilotBody.root.position.set(0, -0.045, 0.85);
  rig.add(pilotBody.root);
  const armDir = [new T.Vector3(), new T.Vector3()], ARM0 = [1, -1].map((s) => new T.Vector3(0.972 * s, 0, 0.2345).normalize());
  const toBody = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0)); // rig -> body root
  let unf = 1;
  const capeMesh = new T.Mesh(capeGeometry(), capeMaterial(cu));
  const spray = createSpray(CAPE_GLSL, cu); // r6-glider: the one extra draw
  rig.add(capeMesh);
  rig.add(spray);

  // Hero body (assets/models/glider.glb): the procedural tubes draw from frame 0 and stay as the
  // file:// fallback; over HTTP the lofted Deco body replaces them in the same frames, with the
  // file's COLOR_0 bound as the body shader's aInk (gold, seam, tone, angle). The cape rig is untouched.
  loadGLB('models/glider.glb').then((gltf) => {
    const P = heroParts(gltf);
    if (!P) return;
    const swap = (mesh, name, matrix) => {
      const src = P.get(name);
      if (!src || !src.getAttribute('color')) return;
      const g = new T.BufferGeometry();
      g.setAttribute('position', src.attributes.position.clone());
      g.setAttribute('normal', src.attributes.normal.clone());
      g.setAttribute('aInk', src.attributes.color.clone());
      g.setIndex(src.index);
      if (matrix) g.applyMatrix4(matrix);
      g.computeBoundingSphere();
      mesh.geometry.dispose();
      mesh.geometry = g;
    };
    swap(torsoMesh, 'torso');
    swap(headMesh, 'head');
    for (const [name, m, mesh] of limbMeshes) swap(mesh, name, m);
    heroSwapped('glider');
  });

  let last = -1, ph = 0, b = 0, p = 0, tk = 0, fl = 0, wl = 0, kn = 0, dg = 0, frame = 0, mo = null;
  const down = new T.Vector3(), q = new T.Quaternion();
  const lights = Array.from({ length: 4 }, () => ({ p: new T.Vector3(), e: 0 }));

  // `tuck` (0..1) is optional: when omitted it is read from root.userData.dive, which the
  // pilot writes each frame, so main.js keeps calling animate(t, speed, bank, pitch).
  function animate(t, speed = 30, bank = 0, pitch = 0, tuck) {
    if (standing) unstand(); // feat/courier: back in the air, the cape opens and the arms take its edge
    const dt = last < 0 ? 0 : Math.min(Math.max(t - last, 0), 0.1);
    last = t;
    frame++;
    const sp = Math.min(Math.max((speed - 10) / 50, 0), 1);
    const k = 1 - Math.exp(-dt * 5);
    b += (Math.max(-1.2, Math.min(1.2, bank)) - b) * k;
    p += (Math.max(-1, Math.min(1, pitch)) - p) * k;
    // flight feel (src/assist.js): on edge through a gap the wing draws in to a blade; in a sidestep
    // the wing nearest the wall sweeps back out of the way.
    kn += ((+root.userData.knife || 0) - kn) * (1 - Math.exp(-dt * 12));
    dg += ((+root.userData.dodge || 0) - dg) * (1 - Math.exp(-dt * 10));
    const want = Math.max(0, Math.min(1, +(tuck ?? root.userData.dive) || 0), 0.5 * Math.abs(kn));
    tk += (want - tk) * (1 - Math.exp(-dt * (Math.abs(kn) > 0.05 ? 12 : 6)));
    // r5-flight: pose weights the pilot writes (air brake, wall cling, impact, push-off).
    const ud = root.userData;
    fl += (Math.min(1, +ud.brake || 0) - fl) * (1 - Math.exp(-dt * 8));
    wl += (Math.min(1, +ud.cling || 0) - wl) * (1 - Math.exp(-dt * 12));
    const ct = ud.clingT ?? -1, kt = ud.kick ?? 9;
    const squash = ct >= 0 ? (+ud.impact || 0) * Math.exp(-7 * ct) * Math.cos(13 * ct) : 0;
    const snap = kt < 2 ? Math.exp(-4 * kt) * Math.min(1, kt * 30) : 0;
    ph += dt * (4 + Math.max(speed, 14 * fl + 10 * wl) * 0.22 + 9 * (+ud.air || 0)); // the cape keeps working in the wind (air.js: faster in a rush)

    // r6-glider: light, rain and the secondary motion, all from where he is and what he is doing.
    const clock = u?.clock ? u.clock.value : t;
    light.update(root, dt, clock, speed, frame);
    for (let i = 0; i < 4; i++) {
      const c = LU.uLampC.value[i], l = LU.uLampP.value[i];
      lights[i].p.set(l.x, l.y, l.z);
      const d2 = lights[i].p.distanceToSquared(root.position), R = l.w * 1.5;
      lights[i].e = d2 < R * R ? Math.max(c.x, c.y, c.z) * (1 - d2 / (R * R)) ** 2 : 0;
    }
    const m = motion.update(dt, clock, root, {
      bank: b, speed, tuck: tk, brake: fl, wall: wl, boost: !!ud.boost, graze: !!ud.graze,
      cover: light.cover(), drop: light.drop(), lights,
    });
    mo = m;

    // wings flatten with speed; the inner wing lifts into a turn; a tuck draws them down
    const d0 = 0.16 - 0.07 * sp - 0.1 * tk + 0.1 * fl - 0.18 * wl; // r5-flight: raised to brake, flat on a wall
    const dR = d0 - b * 0.08 + m.dih[0], dL = d0 + b * 0.08 + m.dih[1];
    cu.uPh.value = ph;
    cu.uSpd.value = sp;
    cu.uBank.value = b;
    cu.uPitch.value = p;
    cu.uTuck.value = tk;
    cu.uFlare.value = fl * (1 - wl);
    cu.uWall.value = wl;
    cu.uSnap.value = snap;
    cu.uD.value.set(dR, dL);
    cu.uFlex.value.set(m.flex[0], m.flex[1]);
    const swR = m.sweep[0] - 0.4 * Math.max(0, -dg), swL = m.sweep[1] - 0.4 * Math.max(0, dg);
    cu.uSw.value.set(swR, -swL);
    cu.uTw.value.set(m.twist[0], m.twist[1]);
    cu.uRip.value.set(m.ripple[0], m.ripple[1]);
    cu.uBuf.value = m.buffet + (+ud.air || 0); // air.js hook: train wake and dive rush
    // arms sweep back along the leading edge; forward to brake; overhead on a wall
    // (r6-glider: plus their own sweep and flex, which the cape follows)
    const reach = 0.38 * fl + 0.45 * wl;
    arms[0].rotation.set(0.6 * m.twist[0], -0.55 * tk + reach + swR, Math.atan(dR));
    arms[1].rotation.set(0.6 * m.twist[1], 0.55 * tk - reach - swL, -Math.atan(dL));

    // head stays level with the horizon; tucked, it lifts to see ahead (r5-flight: lifted when
    // braking; on a wall, turned to look out over the shoulder). r6-glider: where it looks is
    // the motion's attention (lamps, the drop, into the turn), on a quick spring.
    head.rotation.set(0.1 + p * 0.3 + 0.3 * tk + 0.25 * fl - 0.2 * wl + m.head[0] + 0.25 * m.breath,
      0.7 * wl * (ud.side ?? 1) + m.head[1], -(b + 1.1 * kn) * 0.35 + m.head[2]);

    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1;
      legs[i].rotation.x = p * 0.1 * (1 - tk) + 0.75 * fl * (1 - wl) + m.legP[i] * (1 - 0.6 * tk); // r5-flight: legs drop to brake
      legs[i].rotation.y = b * 0.08 + m.legY[i] * (1 - 0.7 * tk)
        - s * (0.04 * tk - 0.12 * fl - 0.26 * wl - m.spread); // close in a tuck, spread to brake or cling
    }
    spine.rotation.set(m.spine[0], m.spine[1], m.spine[2]);
    torsoMesh.scale.set(1 + 0.8 * m.breath, 1 + m.breath, 1);
    rig.position.set(0, m.bob[1], 0);
    rig.rotation.set(m.bob[0], 0, m.bob[2]);
    // r5-flight: a short squash into the wall on impact, settling with one rebound.
    rig.scale.set(1 + 0.12 * squash, 1 - 0.32 * squash, 1 + 0.08 * squash);

    // feat/courier-model: the cape unfurls out of the roll (take-off); the courier's body follows
    // the rig's arms, legs, spine and head.
    unf = Math.min(1, unf + dt / 0.55);
    cu.uUnf.value = unf;
    for (let i = 0; i < 2; i++) armDir[i].copy(ARM0[i]).applyEuler(arms[i].rotation).applyQuaternion(toBody);
    pilotBody.glide(dt, {
      arms: armDir, legs: legs.map((g) => [g.rotation.x, g.rotation.y]),
      spine: [spine.rotation.x, spine.rotation.y, spine.rotation.z], head: [head.rotation.x, head.rotation.y, head.rotation.z],
      breath: m.breath, tuck: tk, brake: fl, wall: wl, unfurl: unf,
    });

    // r6-glider: world -> rig for the body's beads; world down in the rig frame for the spray.
    rig.updateMatrixWorld();
    rigInv.value.copy(rig.matrixWorld).invert();
    // feat/courier-fidelity: the body's capsules, in the rig's frame, for the cape to lie over
    pilotBody.capsules(rigInv.value, cu.uSegA.value, cu.uSegB.value);
    rig.getWorldQuaternion(q).invert();
    LU.uGrav.value.copy(down.set(0, -1, 0).applyQuaternion(q));
  }

  // feat/courier: on foot. The same body stood upright (rig +Z points down, its belly forward),
  // the cape furled away, arms hanging from the shoulders and swinging with the stride.
  // `phase` is the stride phase in radians, `speed` m/s, `air` 0..1 while falling or jumping,
  // `landed` 0..1 just after touching down (a short knee-give).
  let standing = false;
  const SHOULDER = [1, -1].map((s) => new T.Vector3(0.15 * s, 0, -0.578));
  function unstand() {
    standing = false;
    capeMesh.visible = spray.visible = true;
    arms.forEach((g) => { g.position.set(0, 0.04, 0); g.children[0].position.set(0, 0, 0); });
    head.rotation.set(0, 0, 0); rig.scale.set(1, 1, 1);
    last = -1;
    unf = 0; // feat/courier-model: off the ground, the cape unfurls from the roll
  }
  function stand(t, { speed = 0, phase = 0, air = 0, landed = 0 } = {}) {
    const dt = last < 0 ? 0 : Math.min(Math.max(t - last, 0), 0.1);
    last = t;
    frame++;
    if (!standing) {
      standing = true;
      capeMesh.visible = spray.visible = false;
      arms.forEach((g, i) => { g.position.copy(SHOULDER[i]).y += 0.04; g.children[0].position.copy(SHOULDER[i]).negate(); });
    }
    const clock = u?.clock ? u.clock.value : t;
    light.update(root, dt, clock, speed, frame);
    const stride = Math.min(1, speed / 4.4), run = Math.min(1, Math.max(0, (speed - 4.4) / 3.8));
    const swing = Math.sin(phase) * (0.42 + 0.3 * run) * stride * (1 - air);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, w = i ? -swing : swing;
      // hang: turn the arm from out along the cape edge to down at the side; air: out for balance
      arms[i].rotation.set(-w * 0.9 + 0.25 * run - 0.5 * air, s * (-1.21 + 0.75 * air), 0);
      legs[i].rotation.set(w + 0.35 * air * (i ? 1 : 0.4), 0, 0);
    }
    head.rotation.set(-0.08 * run, 0, 0);
    spine.rotation.set(0, Math.sin(phase) * 0.06 * stride, 0);
    torsoMesh.scale.set(1, 1, 1);
    const lean = 0.06 * stride + 0.12 * run;
    rig.rotation.set(Math.PI / 2 - lean, 0, 0);
    rig.position.set(0, Math.abs(Math.cos(phase)) * 0.05 * stride - 0.12 * landed, 0);
    rig.scale.set(1 + 0.05 * landed, 1, 1 - 0.1 * landed);
    rig.updateMatrixWorld();
    rigInv.value.copy(rig.matrixWorld).invert();
    rig.getWorldQuaternion(q).invert();
    LU.uGrav.value.copy(down.set(0, -1, 0).applyQuaternion(q));
  }

  animate(0, 30, 0, 0, 0);
  last = -1;
  const debug = () => ({ ...light.state(), E: lights.map((l) => +l.e.toFixed(3)), nz: mo && +mo.nz.toFixed(2), turb: mo && +mo.turb.toFixed(2) });
  return { root, animate, stand, tuck: () => tk, debug, lampsNear: light.lampsNear, probe: light.probe, light: LU, body: pilotBody };
}
