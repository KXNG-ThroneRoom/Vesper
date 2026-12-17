// Vesper — the glider.
// A lone figure, prone under a midnight wing cape. Origin at body centre,
// facing -Z, Y up. Shaders write raw sRGB; no scene lights are used.
import * as T from 'three';
import {busGLSL} from './bus.js'; // r4-bus
import {loadGLB} from './assets.js'; // Lane 1: hero meshes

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

const bodyMaterial = () =>
  new T.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec4 aInk; // gold, seam, tone, angle
      varying vec4 vInk;
      varying vec3 vN, vW, vP;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.);
        vW = w.xyz;
        vN = mat3(modelMatrix) * normal;
        vP = position;
        vInk = aInk;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vInk;
      varying vec3 vN, vW, vP;
      ${PAINT}${busGLSL}
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        float n = fbm(vP.xz * 15. + vP.y * 9.);
        float tone = vInk.z;
        vec3 base = mix(vec3(.045, .055, .11), vec3(.028, .027, .04), tone);
        float seam = vInk.y * (1. - smoothstep(.016, .03, abs(vInk.w - .25)));
        float gold = max(smoothstep(.4, .6, vInk.x), seam);
        gl_FragColor = vec4(bus(paint(base, N, V, n, mix(.4, .65, tone), .6, gold), vW, N), 1.); // r4-bus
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

const capeMaterial = (uniforms) =>
  new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uPh, uSpd, uBank, uPitch, uTuck;
      uniform float uFlare, uWall, uSnap; // r5-flight: air brake, wall cling, push-off snap
      uniform vec2 uD; // dihedral slope: right, left
      varying vec2 vUv;
      varying vec3 vN, vW;
      varying float vCh, vFold;
      const float HALF = ${HALF}, UMAX = ${UMAX}, PI = 3.14159265;

      // The whole wing as one function of (span u, chord v).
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
           * (1. + 1.3 * uFlare + 1.8 * uSnap) * (1. - .6 * uWall); // r5-flight
        y += free * (.04 * exp(-x * x * 8.) - uPitch * .18 * ch);
        y += sin(uPh * .21 + a * 2.5) * .02 * a;             // slow breathing of the span
        z += free * .07 * uSpd * ch;                         // streams longer at speed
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
        return vec3(s * x + free * uBank * .06, y, z);
      }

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
      ${PAINT}${busGLSL}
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

        vec3 base = mix(mix(vec3(.022, .028, .065), vec3(.05, .062, .13), v),
                        vec3(.17, .028, .04), 1. - front);   // wine lining beneath
        base *= 1. + .35 * clamp(vFold, -1., 1.);            // ink pools in the folds
        vec3 c = paint(base, N, V, n, .3, .74, gold * front);
        c *= 1. - .4 * rib * (1. - front);
        c += COLD * (1. - smoothstep(0., .014, (1. - v) * ch)) * .4; // cold trailing edge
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

export function createGlider() {
  const root = new T.Group();
  const rig = new T.Group();
  root.add(rig);

  const mat = bodyMaterial();
  const part = (geo, parent = rig) => {
    const m = new T.Mesh(geo, mat);
    parent.add(m);
    return m;
  };
  const pivot = (x, y, z) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    rig.add(g);
    return g;
  };

  const torsoMesh = part(tube(TORSO, null, 16));

  const head = pivot(0, 0.02, -0.68);
  const headMesh = part(tube(HEAD, null, 16), head);
  const limbMeshes = [];

  // arms pivot on the centreline so they stay on the cape's leading edge
  const arms = [1, -1].map((s) => {
    const g = pivot(0, 0.04, 0);
    const m = aim(new T.Vector3(0.972 * s, 0, 0.2345), new T.Vector3(0.15 * s, 0, -0.578));
    limbMeshes.push(['arm', m, part(tube(ARM, m, 12), g)]);
    return g;
  });

  const legs = [1, -1].map((s) => {
    const g = pivot(0.075 * s, -0.01, 0.1);
    const m = aim(new T.Vector3(0.045 * s, -0.06, 0.98));
    limbMeshes.push(['leg', m, part(tube(LEG, m, 12), g)]);
    return g;
  });

  const u = {
    uPh: { value: 0 },
    uSpd: { value: 0 },
    uBank: { value: 0 },
    uPitch: { value: 0 },
    uTuck: { value: 0 },
    uFlare: { value: 0 }, uWall: { value: 0 }, uSnap: { value: 0 }, // r5-flight
    uD: { value: new T.Vector2(0.14, 0.14) },
  };
  rig.add(new T.Mesh(capeGeometry(), capeMaterial(u)));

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

  let last = -1, ph = 0, b = 0, p = 0, tk = 0, fl = 0, wl = 0;

  // `tuck` (0..1) is optional: when omitted it is read from root.userData.dive, which the
  // pilot writes each frame, so main.js keeps calling animate(t, speed, bank, pitch).
  function animate(t, speed = 30, bank = 0, pitch = 0, tuck) {
    const dt = last < 0 ? 0 : Math.min(Math.max(t - last, 0), 0.1);
    last = t;
    const sp = Math.min(Math.max((speed - 10) / 50, 0), 1);
    const k = 1 - Math.exp(-dt * 5);
    b += (Math.max(-1.2, Math.min(1.2, bank)) - b) * k;
    p += (Math.max(-1, Math.min(1, pitch)) - p) * k;
    const want = Math.max(0, Math.min(1, +(tuck ?? root.userData.dive) || 0));
    tk += (want - tk) * (1 - Math.exp(-dt * 6));
    // r5-flight: pose weights the pilot writes (air brake, wall cling, impact, push-off).
    const ud = root.userData;
    fl += (Math.min(1, +ud.brake || 0) - fl) * (1 - Math.exp(-dt * 8));
    wl += (Math.min(1, +ud.cling || 0) - wl) * (1 - Math.exp(-dt * 12));
    const ct = ud.clingT ?? -1, kt = ud.kick ?? 9;
    const squash = ct >= 0 ? (+ud.impact || 0) * Math.exp(-7 * ct) * Math.cos(13 * ct) : 0;
    const snap = kt < 2 ? Math.exp(-4 * kt) * Math.min(1, kt * 30) : 0;
    ph += dt * (4 + Math.max(speed, 14 * fl + 10 * wl) * 0.22); // the cape keeps working in the wind

    // wings flatten with speed; the inner wing lifts into a turn; a tuck draws them down
    const d0 = 0.16 - 0.07 * sp - 0.1 * tk + 0.1 * fl - 0.18 * wl; // r5-flight: raised to brake, flat on a wall
    const dR = d0 - b * 0.08, dL = d0 + b * 0.08;
    u.uPh.value = ph;
    u.uSpd.value = sp;
    u.uBank.value = b;
    u.uPitch.value = p;
    u.uTuck.value = tk;
    u.uFlare.value = fl * (1 - wl);
    u.uWall.value = wl;
    u.uSnap.value = snap;
    u.uD.value.set(dR, dL);
    // arms sweep back along the leading edge; forward to brake; overhead on a wall
    const reach = 0.38 * fl + 0.45 * wl;
    arms[0].rotation.set(0, -0.55 * tk + reach, Math.atan(dR));
    arms[1].rotation.set(0, 0.55 * tk - reach, -Math.atan(dL));

    // head stays level with the horizon and looks into the turn; tucked, it lifts to see ahead
    // (r5-flight: lifted when braking; on a wall, turned to look out over the shoulder)
    head.rotation.set(0.1 + p * 0.45 + 0.3 * tk + 0.25 * fl - 0.2 * wl + Math.sin(t * 0.37) * 0.02,
      b * 0.3 + 0.7 * wl * (ud.side ?? 1), -b * 0.35);

    for (let i = 0; i < 2; i++) {
      legs[i].rotation.x = p * 0.1 * (1 - tk) + Math.sin(ph * 0.13 + i * 2.1) * 0.012 * (1 - 0.7 * tk)
        + 0.75 * fl * (1 - wl); // r5-flight: legs drop to brake
      legs[i].rotation.y = b * 0.08 - (i ? -1 : 1) * (0.04 * tk - 0.12 * fl - 0.26 * wl); // close in a tuck, spread to brake or cling
    }
    rig.position.y = Math.sin(t * 0.9) * 0.015;
    // r5-flight: a short squash into the wall on impact, settling with one rebound.
    rig.scale.set(1 + 0.12 * squash, 1 - 0.32 * squash, 1 + 0.08 * squash);
  }

  animate(0, 30, 0, 0, 0);
  last = -1;
  return { root, animate, tuck: () => tk };
}
