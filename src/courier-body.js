// Vesper — the courier's body, on foot and under the wing (feat/courier-model, 2026-12-21).
//
// One skinned mesh, one draw call: a floor-born courier in a belted olive work jacket, oxblood
// scarf, flat cap with flying goggles, gloves, work trousers and boots, a satchel across the body
// and the glider's midnight cape folded and strapped on the back. The mesh is sculpted as signed
// distance fields at build time (scripts/meshes/courier-sdf.mjs → courier.mjs → src/courier-mesh.js:
// ~45k triangles, meshopt-compressed in the bundle, so it also works from file://) and decoded at
// boot (a few ms, asynchronous: `body.ready`). The CPU poses ~30 bones a frame; the GPU skins.
//
// The same body flies: glider.js hangs it prone under the cape (body.glide), so the courier on foot
// and the figure under the wing are one person; landing and take-off fold and unfold the cape.
//
// Frame: origin between the feet on the ground, Y up, facing -Z (the glider's convention), so
// main.js sets root.position to the feet and root.rotation.y to the walker's yaw.
//
// Body and outfit are separate: the mesh carries a material id per vertex (skin, jacket, scarf…);
// an outfit is a palette for those ids. setOutfit(o) swaps the palette (no rebuild).
//
//   const body = createCourierBody({ uniforms })   // uniforms: the glider's light (uAmb, uLampP..)
//   scene.add(body.root)
//   body.update(dt, { speed, phase, air, vy, landed, open, t })
//   body.fromGlide()   // just landed out of a glide: start in the open pose and gather in
//   body.glide(dt, pose) // under the wing (glider.js)
import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import * as Bus from './bus.js'
import { lightGLSL, lightUniforms } from './glider-light.js'
import { COURIER_MESH as MESH } from './courier-mesh.js'

/* ------------------------------------------------------------------ outfit */

const MAT = MESH.mats
const EYE = { x: 0.0305, y: 1.6555, z: -0.0815 } // keep in step with courier-sdf.mjs EYE
// Painted base colours (sRGB) and finish per material:
//   rough 0..1, spec strength, weave kind (0 none, 1 wool twill, 2 knit, 3 leather, 4 cotton
//   canvas, 5 skin, 6 tweed), metal 0..1.
export const OUTFITS = {
  floor: {
    name: 'floor',
    skin: 0x705548, hair: 0x1f1915, eye: 0x1a1412, lip: 0x6f4a3c,
    jacket: 0x444a2f, lining: 0x2c2620, horn: 0x231a14,
    scarf: 0x5a1a19, cap: 0x4c4033, capBand: 0x2e2a25, brass: 0x8f7344, glass: 0x1a2226,
    glove: 0x3b2b20, trousers: 0x2f2b28, boot: 0x2c2018, sole: 0x161210,
    belt: 0x2a1d14, iron: 0x3c3a38, bag: 0x6e4c30, strap: 0x4a3220,
    cape: 0x171b2d, capeLining: 0x4e161c, gold: 0xa8854c, shirt: 0x2a2724, beard: 0x3c302a,
  },
}
const FINISH = {
  skin: [0.55, 0.22, 5, 0], hair: [0.7, 0.12, 0, 0], eye: [0.25, 0.5, 0, 0], lip: [0.45, 0.25, 5, 0],
  jacket: [0.92, 0.04, 1, 0], lining: [0.9, 0.03, 4, 0], horn: [0.4, 0.35, 0, 0],
  scarf: [0.95, 0.03, 2, 0], cap: [0.93, 0.03, 6, 0], capBand: [0.85, 0.05, 4, 0], brass: [0.42, 1, 0, 1], glass: [0.12, 0.8, 0, 0],
  glove: [0.6, 0.18, 3, 0], trousers: [0.9, 0.04, 4, 0], boot: [0.55, 0.2, 3, 0], sole: [0.85, 0.05, 0, 0],
  belt: [0.6, 0.18, 3, 0], iron: [0.5, 0.6, 0, 1], bag: [0.62, 0.16, 3, 0], strap: [0.62, 0.15, 3, 0],
  cape: [0.85, 0.06, 1, 0], capeLining: [0.85, 0.06, 1, 0], gold: [0.4, 1, 0, 1], shirt: [0.9, 0.03, 4, 0], beard: [0.7, 0.12, 5, 0],
}
const NMAT = Object.keys(MAT).length

/* ---------------------------------------------------------------- skeleton */

const BONES = MESH.bones
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]))
const BPOS = Object.fromEntries(BONES.map((b) => [b[0], new T.Vector3(b[2], b[3], b[4])]))
export const BODY = { hip: 0.97, thigh: 0.425, shin: 0.422, ankle: 0.088, hipJoint: 0.935 }

/* ---------------------------------------------------------------- geometry */

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
let decoded = null
function decodeMesh() {
  if (decoded) return decoded
  decoded = MeshoptDecoder.ready.then(() => {
    const n = MESH.count, P = new Uint16Array(n * 4), N = new Int8Array(n * 4), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4)
    const I = new Uint16Array(MESH.icount)
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(P.buffer), n, 8, b64(MESH.pos))
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(N.buffer), n, 4, b64(MESH.nor))
    MeshoptDecoder.decodeVertexBuffer(J, n, 4, b64(MESH.joints))
    MeshoptDecoder.decodeVertexBuffer(W, n, 4, b64(MESH.weights))
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(I.buffer), MESH.icount, 2, b64(MESH.index))
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), mat = new Float32Array(n), ao = new Float32Array(n)
    const { lo, hi } = MESH
    for (let v = 0; v < n; v++) {
      for (let c = 0; c < 3; c++) {
        pos[v * 3 + c] = lo[c] + (P[v * 4 + c] / 65535) * (hi[c] - lo[c])
        nor[v * 3 + c] = N[v * 4 + c] / 127
      }
      mat[v] = P[v * 4 + 3]; ao[v] = N[v * 4 + 3] / 127
    }
    return { pos, nor, mat, ao, J, W, I }
  })
  return decoded
}
function buildGeometry(d) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(d.pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(d.nor, 3))
  g.setAttribute('aMat', new T.BufferAttribute(d.mat, 1))
  g.setAttribute('aAO', new T.BufferAttribute(d.ao, 1))
  g.setAttribute('skinIndex', new T.Uint8BufferAttribute(d.J, 4))
  g.setAttribute('skinWeight', new T.Uint8BufferAttribute(d.W, 4, true))
  g.setIndex(new T.BufferAttribute(d.I, 1))
  g.computeBoundingSphere()
  g.boundingSphere.radius += 0.7 // skinned bounds move with the pose: room for a stride or a reach
  return g
}

/* ---------------------------------------------------------------- material */

// Matte, physically plausible: diffuse from the city's light (the glider's ambient cube and
// lamps), a soft painterly key from the red night above and the amber street below to sit in the
// ink-wash city, roughness-based specular only where it belongs (leather, brass, glass, a little
// on skin), a sheen for cloth instead of lacquer, and woven micro-relief in the shading.
const GLSL = /* glsl */ `
float h1(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + 1.), f.x), f.y), f.z);
}
float fbm3(vec3 p){ return .55 * vn(p) + .3 * vn(p * 2.13 + 5.2) + .15 * vn(p * 4.37 + 2.1); }
// woven relief in one plane (u, v in metres)
float weave(vec2 q, float kind){
  if (kind < 1.5) {               // wool twill: diagonal ribs, fuzzy
    float r = sin((q.x + q.y) * 2600.);
    return .6 * r + .4 * (vn(vec3(q * 1400., 0.)) - .5);
  }
  if (kind < 2.5) {               // knit: rows of v-shaped stitches
    vec2 c = q * vec2(260., 330.);
    float v = abs(fract(c.x) - .5) * 2.;
    return sin((c.y + v * .8) * 6.2832) * .8 + .2 * (vn(vec3(q * 900., 1.)) - .5);
  }
  if (kind < 3.5) {               // leather: pebbled grain and creases
    return .7 * (vn(vec3(q * 1500., 2.)) - .5) + .6 * (smoothstep(.45, .5, vn(vec3(q * 90., 3.))) - .5) * .4;
  }
  if (kind < 4.5) {               // cotton canvas: a fine plain weave
    return .5 * sin(q.x * 4200.) * sin(q.y * 4200.) + .35 * (vn(vec3(q * 1800., 4.)) - .5);
  }
  if (kind < 5.5) {               // skin: pores, faint
    return .25 * (vn(vec3(q * 2500., 5.)) - .5);
  }
  // tweed: herringbone and flecks
  float hb = sin((q.x + abs(fract(q.y * 180.) - .5) * .011) * 2400.);
  return .5 * hb + .5 * (vn(vec3(q * 1600., 6.)) - .5);
}
// triplanar in the bind pose, so the pattern rides on the cloth
float relief(vec3 P, vec3 B, float kind){
  vec3 w = pow(abs(B), vec3(4.)); w /= w.x + w.y + w.z;
  return weave(P.yz, kind) * w.x + weave(P.xz, kind) * w.y + weave(P.xy, kind) * w.z;
}
// bump from a height field without tangents (Mikkelsen 2010)
vec3 bumpN(vec3 Pw, vec3 N, float h){
  vec3 dpx = dFdx(Pw), dpy = dFdy(Pw);
  float dhx = dFdx(h), dhy = dFdy(h);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dhx * r1 + dhy * r2);
  return normalize(abs(det) * N - g);
}
float ggx(float NH, float a){ float a2 = a * a, d = NH * NH * (a2 - 1.) + 1.; return a2 / (3.14159 * d * d); }
`

export function bodyMaterial(light) {
  const uniforms = {
    ...lightUniforms(), ...(light || {}), ...(Bus.busSpotUniforms || {}),
    uPal: { value: Array.from({ length: NMAT }, () => new T.Vector3()) },
    uFin: { value: Array.from({ length: NMAT }, () => new T.Vector4()) },
    uFold: { value: 0 }, // cape bundle hidden (unfolded into the wing)
  }
  const m = new T.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      attribute float aMat, aAO;
      uniform vec3 uPal[${NMAT}];
      uniform vec4 uFin[${NMAT}];
      varying vec3 vN, vW, vP, vB, vAlb;
      varying vec4 vFin;
      varying float vAO, vMat;
      void main(){
        #include <skinbase_vertex>
        vec3 objectNormal = normal;
        #include <skinnormal_vertex>
        vec3 transformed = position;
        #include <skinning_vertex>
        vec4 w = modelMatrix * vec4(transformed, 1.);
        int mi = int(aMat + .5);
        vAlb = uPal[mi]; vFin = uFin[mi]; vMat = aMat;
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); vP = position; vB = normal; vAO = aAO;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uPal[${NMAT}];
      varying vec3 vN, vW, vP, vB, vAlb;
      varying vec4 vFin;
      varying float vAO, vMat;
      ${GLSL}${Bus.busGLSL}${lightGLSL}
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN);
        if (dot(N, V) < -.2) N = -N;                       // the inside of a cuff or hem
        float rough = vFin.x, spec = vFin.y, kind = vFin.z, metal = vFin.w;
        float wet = uWet;
        // woven micro-relief, faded out where it would alias
        float px = length(fwidth(vP));
        float fade = 1. - smoothstep(.0004, .0016, px);
        // and a mid-scale crumple (1-3 cm: wear, slack, creases between the sculpted folds) that
        // still reads at the game's distance; both as one height for one bump
        float fade2 = 1. - smoothstep(.004, .014, px);
        float isCloth = step(.5, kind) * step(kind, 4.5) + step(5.5, kind);
        float hgt = 0.;
        if (kind > .5 && fade > 0.) hgt += relief(vP, normalize(vB), kind) * .00022 * fade;
        if (isCloth > 0. && fade2 > 0.) hgt += (fbm3(vP * vec3(46., 26., 46.)) - .5) * .0018 * fade2;
        if (hgt != 0.) N = bumpN(vW, N, hgt);
        // albedo: painted base to linear, worn variation, dust low on the body and at the edges
        vec3 alb = vAlb * vAlb;
        // The head: hair, brows, stubble and the skin's own colour drawn here from the bind
        // position, with soft edges (the mesh only knows skin, hair shell, lips and eyes).
        if (vP.y > 1.45 && (abs(vMat - ${MAT.skin}.) < .5 || abs(vMat - ${MAT.hair}.) < .5 || abs(vMat - ${MAT.beard}.) < .5)) {
          vec3 P = vP; float ax = abs(P.x);
          vec3 skin = uPal[${MAT.skin}] * uPal[${MAT.skin}], hairC = uPal[${MAT.hair}] * uPal[${MAT.hair}], beardC = uPal[${MAT.beard}] * uPal[${MAT.beard}];
          float strand = vn(P * vec3(1400., 260., 1400.));
          float hl = P.y - (1.648 + .042 * smoothstep(.02, -.07, P.z) - .05 * smoothstep(0., .06, P.z)) + (fbm3(P * vec3(420., 120., 420.)) - .5) * .007;
          float hair = smoothstep(-.0015, .002, hl);
          hair *= smoothstep(.026, .032, length(vec3(ax - .075, P.y - 1.645, P.z - .012)));
          hair = max(hair, smoothstep(.009, .004, abs(P.z + .02 + .3 * (P.y - 1.64))) * smoothstep(1.616, 1.628, P.y) * smoothstep(.058, .066, ax)); // sideburns
          float bx = (ax - .033) / .021, by = (P.y - 1.6738 - .0045 * (1. - bx * bx)) / (.0042 + .0012 * (1. - abs(bx)));
          float brow = (1. - smoothstep(.55, 1.15, bx * bx + by * by)) * smoothstep(-.06, -.075, P.z) * (.65 + .35 * strand);
          float jaw = smoothstep(1.606, 1.594, P.y + .25 * max(0., -P.z - .06)) * smoothstep(.036, .0, P.z) * smoothstep(.079, .066, ax) * smoothstep(1.525, 1.545, P.y);
          float lipUp = smoothstep(.027, .019, ax) * smoothstep(1.5935, 1.5975, P.y) * smoothstep(1.609, 1.604, P.y) * smoothstep(-.075, -.085, P.z);
          float stub = max(jaw, lipUp * .6) * (.4 + .6 * vn(P * 2600.));
          // skin: warmer on the nose, cheeks and ears, a little darker under the eyes
          float warm = exp(-dot(P - vec3(0., 1.621, -.105), P - vec3(0., 1.621, -.105)) * 4000.)
                     + .6 * exp(-dot(vec3(ax, P.y, P.z) - vec3(.05, 1.62, -.07), vec3(ax, P.y, P.z) - vec3(.05, 1.62, -.07)) * 3000.)
                     + .5 * smoothstep(.068, .078, ax) * smoothstep(1.66, 1.64, P.y);
          float tired = exp(-pow((P.y - 1.6455) / .004, 2.)) * smoothstep(.05, .03, abs(ax - .031)) * smoothstep(-.07, -.085, P.z);
          alb = skin * (1. + .25 * warm * vec3(1., .55, .5) - .2 * tired);
          alb = mix(alb, beardC, stub * .4);
          alb = mix(alb, hairC, max(hair * (.85 + .15 * strand), brow));
        }
        // eyes: a wet, dim sclera (not glowing), a dark iris, the pupil
        if (abs(vMat - ${MAT.eye}.) < .5) {
          vec3 e = vP - vec3(sign(vP.x) * ${EYE.x}, ${EYE.y}, ${EYE.z});
          vec3 dir = normalize(e), fwd = normalize(vec3(sign(vP.x) * -.03, -.02, -1.));
          float r = length(dir - fwd * dot(dir, fwd)) * step(0., dot(dir, fwd));
          vec3 scl = vec3(.24, .2, .18) * mix(1., .7, smoothstep(.6, .95, r)); // darker toward the corners
          vec3 iris = vec3(.05, .03, .018) * (.8 + .4 * vn(e * 9000.));
          alb = mix(scl, iris, smoothstep(.5, .45, r * (dot(dir, fwd) > 0. ? 1. : 9.)));
          alb = mix(alb, vec3(.006), smoothstep(.22, .18, r));
          alb *= mix(.6, 1., smoothstep(-.0055, .0, e.y)); // the upper lid's shadow
        }
        float n1 = fbm3(vP * 9.), n2 = fbm3(vP * 38. + 3.);
        float cloth = step(.5, kind) * step(kind, 4.5) + step(5.5, kind);
        alb *= mix(1., .78 + .44 * n1, .7 * cloth + .3) * (.9 + .2 * n2);
        float dust = smoothstep(.55, .05, vP.y) * cloth * (.5 + .5 * n1);
        alb = mix(alb, vec3(.16, .13, .1) * .55, .35 * dust);
        alb *= mix(1., .62, wet * (1. - metal));
        float ao = vAO * vAO;
        // The city's painted light, shaped so the forms read: a soft key from the moon's side
        // (the direction the city's baked moon shadows fall from), the red night on everything
        // facing up, amber street bounce from below, and a floor so he is never black in the dark.
        // It works on the painted colour (as the glider's paint() does), not the linear albedo:
        // the baked spill is zero away from lamp pools, so this is often his only light.
        float up = N.y * .5 + .5;
        float key = clamp(dot(N, normalize(vec3(-.75, 1., .42))) * .5 + .55 + (n1 - .5) * .12, 0., 1.);
        key *= sqrt(key);
        vec3 paintL = vec3(.17, .14, .15)
                    + vec3(.5, .4, .4) * .8 * key
                    + vec3(.62, .13, .07) * .32 * smoothstep(.35, 1., up)
                    + vec3(.9, .55, .2) * .1 * smoothstep(.5, 1., 1. - up);
        vec3 c = sqrt(alb) * paintL * mix(1., ao, .92);
        // lamps and the baked lamp pools
        float NV = clamp(dot(N, V), 1e-3, 1.);
        vec3 irr = ambCube(N) * 2.4 * ao, sp = vec3(0.), sh = vec3(0.);
        vec3 F0 = mix(vec3(.035), vAlb * vAlb * 1.6, metal);
        float a = max(rough * rough, .02);
        float wetS = wet * (1. - step(.5, metal));
        for (int i = 0; i < ${4}; i++){
          vec3 L; vec3 E = lampAt(i, vW, L);
          float NL = dot(N, L);
          float wrap = clamp((NL + .25 + .1 * step(4.5, kind) * step(kind, 5.5)) / 1.25, 0., 1.);
          irr += E * wrap * mix(1., ao, .5);
          vec3 H = normalize(L + V);
          float NH = max(dot(N, H), 0.), nl = max(NL, 0.);
          float fr = pow(1. - max(dot(H, V), 0.), 5.);
          sp += E * nl * ggx(NH, a) * .25 * spec * (F0 + (1. - F0) * fr);
          sp += E * nl * ggx(NH, .12) * .25 * wetS * .06;                       // a film of rain
          // cloth sheen: fibres catch light at grazing angles, tinted by the cloth
          sh += E * pow(1. - NV, 3.) * (.35 + .65 * nl) * smoothstep(-.2, .5, dot(L, -V) + .3);
        }
        c += irr * alb * 1.25 * (1. - .85 * metal) + sp;
        c += sh * (alb * 1.6 + .015) * cloth * .55;
        // the silhouette: whatever light is behind him wraps his edges (and the red night on top)
        float edge = pow(1. - NV, 3.5) * ao;
        c += edge * (ambCube(-V) * 1.6 + vec3(.62, .13, .07) * (.05 + .1 * smoothstep(.3, 1., up)) + .012) * (sqrt(alb) + .05);
        // environment in metal and glass only
        c += ambCube(reflect(-V, N)) * (F0 + .2 * pow(1. - NV, 5.)) * spec * (.6 + .6 * metal) * ao;
        gl_FragColor = vec4(bus(c, vW, N), 1.);
      }`,
  })
  return m
}
function applyOutfit(material, o) {
  const U = material.uniforms
  for (const [name, id] of Object.entries(MAT)) {
    const h = o[name] ?? 0x808080
    U.uPal.value[id].set(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255)
    const f = FINISH[name] || [0.9, 0.04, 0, 0]
    U.uFin.value[id].set(...f)
  }
}

/* --------------------------------------------------------------- animation */

const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt))
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
// a damped spring toward a target
const spring = () => ({ x: 0, v: 0 })
const ez = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x) }
// The take-off handover: the walker's last opening pose, read by the body under the wing on its
// first glide frame (two instances: main.js's walker and glider.js's pilot), so the leap flows
// into the glide instead of snapping prone.
let HANDOFF = null
const step = (s, target, k, c, dt) => {
  const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n
  for (let i = 0; i < n; i++) { s.v += ((target - s.x) * k - s.v * c) * h; s.x += s.v * h }
  return s.x
}

// grapple: the hanging arm pose (shoulder pitch, shoulder roll, elbow), radians.
const HANG = { ARM_X: -2.75, ARM_Z: 0.12, FORE_X: 0.12 }
export function createCourierBody({ uniforms = null, outfit = OUTFITS.floor } = {}) {
  const root = new T.Group()
  root.name = 'courier-body'
  const bones = BONES.map(([name]) => { const b = new T.Bone(); b.name = name; return b })
  BONES.forEach(([, parent, x, y, z], i) => {
    const p = parent ? BONES[BI[parent]] : null
    bones[i].position.set(x - (p ? p[2] : 0), y - (p ? p[3] : 0), z - (p ? p[4] : 0))
    if (p) bones[BI[parent]].add(bones[i])
  })
  const skeleton = new T.Skeleton(bones)
  const material = bodyMaterial(uniforms)
  applyOutfit(material, outfit)
  const mesh = new T.SkinnedMesh(new T.BufferGeometry(), material)
  mesh.add(bones[0])
  mesh.bind(skeleton)
  mesh.frustumCulled = true
  mesh.name = 'courier-mesh'
  root.add(mesh)
  const ready = decodeMesh().then((d) => {
    const old = mesh.geometry
    mesh.geometry = buildGeometry(d)
    old.dispose()
    return body
  })
  const b = Object.fromEntries(BONES.map(([name], i) => [name, bones[i]]))
  for (const k of ['neck', 'head']) b[k].rotation.order = 'ZXY'
  const HIP0 = b.hips.position.y

  // Secondary motion: springs for the cape bundle, scarf tails, satchel, coat-tail follow-through
  // and the forearms' lag, driven by the body's acceleration and its bob.
  const S = {
    cape0: spring(), cape1: spring(), capeZ: spring(), scarf0: spring(), scarf1: spring(), scarfZ: spring(),
    bagX: spring(), bagZ: spring(), lagR: spring(), lagL: spring(), headY: spring(), bob: spring(),
  }
  let lastSpeed = 0, lastHip = HIP0, t0 = 0, handoff = 0, crouch = 0, airW = 0, runW = 0, moveW = 0, accelS = 0
  let wasAir = false, impact = 0, fold = 1, flying = 0
  // take-off: time since the cape began to open; arm, torso and leg weights (overlapping)
  let launchT = 0, wA = 0, wT = 0, wL = 0, push = 0
  // under the wing: the blend out of the walker's take-off pose
  let lastUnf = 1, blend = null

  // Leg vertical reach (hip joint to ankle) for a thigh and knee angle: used to plant the stance foot.
  const L1 = BODY.thigh, L2 = BODY.shin
  const reach = (a, k) => L1 * Math.cos(a) + L2 * Math.cos(a + k)

  function reset() {
    for (const bone of bones) { bone.rotation.set(0, 0, 0); bone.scale.set(1, 1, 1) }
    b.hips.position.set(0, HIP0, 0)
  }

  // speed m/s; phase: the walker's stride phase (radians, 2π per two steps); air 0..1; vy vertical
  // speed; landed 0..1 just after touching down; open 0..1 the cape about to open (take-off).
  // hang 0..1 (grapple): the right arm up holding the line overhead, the left reaching up to it.
  function update(dt, { speed = 0, phase = 0, air = 0, vy = 0, landed = 0, open = 0, t, hang = 0 } = {}) {
    dt = Math.min(Math.max(+dt || 0, 0), 0.1)
    t0 = t ?? t0 + dt
    flying = 0
    const accel = dt > 0 ? (speed - lastSpeed) / dt : 0
    lastSpeed = speed
    accelS = damp(accelS, clamp(accel, -20, 20), 10, dt)
    moveW = damp(moveW, Math.min(1, speed / 1.3), 7, dt)
    runW = damp(runW, sm(4.4, 7.4, speed), 5, dt)
    airW = damp(airW, air > 0 ? 1 : 0, air > 0 ? 12 : 22, dt)
    if (air > 0) wasAir = true
    else if (wasAir) { wasAir = false; impact = 1 }
    impact = Math.max(0, impact - dt * 3.2)
    crouch = Math.max(crouch * Math.exp(-dt * 5.5), landed, impact * impact * 0.7)
    handoff = Math.max(0, handoff - dt * 2.2)
    // Landing (fromGlide) opens the pose at once and gathers in; take-off eases out of the leap
    // with overlapping timing: a push-off, the arms sweeping up and out to take the cape's edge,
    // the torso pitching toward the prone line, the legs drawing together last.
    const land = handoff * handoff * (3 - 2 * handoff)
    const opening = open > 0
    launchT = opening ? launchT + dt : 0
    const dec = (w) => damp(w, 0, 6, dt)
    wA = opening ? Math.max(ez(launchT / 0.34), dec(wA)) : dec(wA)
    wT = opening ? Math.max(ez((launchT - 0.06) / 0.44), dec(wT)) : dec(wT)
    wL = opening ? Math.max(ez((launchT - 0.14) / 0.46), dec(wL)) : dec(wL)
    push = opening ? Math.sin(Math.PI * clamp(launchT / 0.3, 0, 1)) : damp(push, 0, 12, dt)
    const op = Math.max(land, wA), opT = Math.max(land, wT), opL = Math.max(land, wL)
    fold = damp(fold, 1 - op * 0.7, 10, dt)
    const g = 1 - airW // grounded weight
    const idle = 1 - moveW
    reset()

    // ---- gait: walk ↔ run, each leg half a cycle apart. The stride: heel strike at p = π/2
    // (thigh forward), push-off near p = -π/3 (thigh back, knee bending, toe rolling).
    const ampT = (0.4 + 0.3 * runW) * moveW
    const legs = []
    for (const [s, k, off] of [[1, 'R', 0], [-1, 'L', Math.PI]]) {
      const p = phase + off
      let th = ampT * Math.sin(p) + (0.04 + 0.16 * runW) * moveW
      // knee: a big bend through the swing (thigh coming forward), a small give after heel strike
      const swing = Math.max(0, Math.cos(p + 0.25 + 0.3 * runW))
      let kn = -moveW * ((0.06 + 0.1 * runW) + (0.75 + 1.1 * runW) * Math.pow(swing, 1.4) + 0.12 * Math.max(0, Math.sin(p - 0.6)) * (1 - runW))
      // idle: weight on one leg, the other knee soft
      const shift = Math.sin(t0 * 0.31) * 0.7 + Math.sin(t0 * 0.13) * 0.3
      kn -= idle * 0.1 * Math.max(0, s * shift + 0.35)
      th += idle * 0.04 * Math.max(0, s * shift + 0.2)
      legs.push({ s, k, p, th, kn, swing })
    }
    // air: a leap drives the lead knee up and trails the other; falling, the legs reach for the ground
    const rising = sm(-3, 4, vy)
    const lead = legs[0], trail = legs[1]
    lead.th = lead.th * g + airW * (0.95 * rising + 0.3 * (1 - rising)) * (1 - land * 0.7)
    lead.kn = lead.kn * g + airW * -(0.3 + 1.2 * rising) * (1 - land * 0.5)
    trail.th = trail.th * g + airW * (-0.4 * rising + 0.05 * (1 - rising)) * (1 - land)
    trail.kn = trail.kn * g + airW * -(0.75 * rising + 0.25) * (1 - land * 0.5)
    // take-off: the push-off (trail leg driving back, lead knee up), then both legs drawn
    // together, nearly straight and trailing a little, toes pointed (the glide's leg line)
    lead.th += 0.35 * push; lead.kn -= 0.5 * push; trail.th -= 0.45 * push; trail.kn += 0.2 * push
    for (const l of legs) { l.th += (0.1 - l.th) * wL; l.kn += (-0.22 - l.kn) * wL }
    // landing: knees give, hips sink
    for (const l of legs) { l.th += 0.6 * crouch; l.kn -= 1.15 * crouch }

    // Plant the stance foot: the hips sit at the reach of the longer leg.
    const lean = (0.04 * moveW + 0.16 * runW) * g + 0.18 * crouch + clamp(accelS * 0.012, -0.08, 0.1) * g
    let hipY = HIP0
    if (g > 0.01) {
      const r = Math.max(reach(lead.th, lead.kn), reach(trail.th, trail.kn))
      const planted = BODY.ankle + r + (HIP0 - BODY.hipJoint)
      hipY = HIP0 + (planted - HIP0) * g
    }
    // a spring on the hip height: weight settles, the run floats
    const bob = step(S.bob, hipY, 260, 26, dt)
    b.hips.position.y = bob
    const hipV = dt > 0 ? (bob - lastHip) / dt : 0
    lastHip = bob
    // opening the cape (or just out of one): the whole body pitches toward the glider's prone line
    b.hips.rotation.x = -Math.max(land * (0.25 + 0.6 * airW), wT * 1.05)
    const sway = Math.sin(t0 * 0.31) * 0.7 + Math.sin(t0 * 0.13) * 0.3
    b.hips.position.x = 0.02 * idle * sway * g + 0.012 * moveW * (1 - runW) * Math.sin(phase) * g
    b.hips.rotation.z = -0.035 * idle * sway * g + 0.05 * moveW * Math.sin(phase) * g * (1 - 0.4 * runW)
    b.hips.rotation.y = 0.14 * (0.6 + 0.5 * runW) * moveW * Math.sin(phase) * g
    for (const l of legs) {
      const Th = b['thigh' + l.k], Sh = b['shin' + l.k], Ft = b['foot' + l.k], To = b['toe' + l.k]
      Th.rotation.x = l.th
      Th.rotation.z = -b.hips.rotation.z + l.s * 0.015 + airW * l.s * 0.06 * (1 - opL) + l.s * 0.05 * wL
      Th.rotation.y = -b.hips.rotation.y * 0.8 + l.s * 0.04
      Sh.rotation.x = l.kn
      // foot: flat in stance; toe up into heel strike; heel lifts and the toes roll at push-off
      const flat = -(l.th + l.kn)
      const strike = Math.max(0, Math.sin(l.p + 1.1)) * Math.max(0, Math.cos(l.p)) // just before contact
      const push = Math.pow(Math.max(0, Math.sin(-l.p - 0.9)), 2)
      Ft.rotation.x = flat * (0.9 * g + 0.25 * airW) + moveW * g * (0.35 * strike - 0.4 * push) - airW * (0.3 + 0.2 * rising) + land * 0.4 - 0.4 * wL - 0.35 * push
      To.rotation.x = moveW * g * 0.55 * push + airW * 0.15
    }

    // ---- torso: lean into a run, counter-twist, breathe
    const breath = Math.sin(t0 * (1.6 + 1.6 * runW)) * (0.7 + 0.6 * moveW)
    b.spine.rotation.x = -lean * 0.55 - 0.22 * opT + 0.015 * breath
    b.spine.rotation.y = -b.hips.rotation.y * 1.3
    b.spine.rotation.z = -b.hips.rotation.z * 0.7
    b.chest.rotation.x = -lean * 0.35 - 0.012 * breath - 0.3 * opT + 0.08 * airW * (1 - opT) * rising + 0.04 * idle
    b.chest.rotation.y = -b.hips.rotation.y * 0.55
    b.chest.scale.set(1 + 0.008 * breath, 1, 1 + 0.012 * breath)
    // head: steadied against the bob and twist; idle, a slow look round, listening to the street
    const look = idle * g * (0.42 * Math.sin(t0 * 0.21) * Math.sin(t0 * 0.09 + 1) + 0.12 * Math.sin(t0 * 0.53))
    const hy = step(S.headY, look, 30, 9, dt)
    b.neck.rotation.x = lean * 0.45 + 0.18 * opT + 0.12 * wT - 0.03 * idle
    b.head.rotation.x = lean * 0.45 + 0.005 * breath + 0.22 * opT + 0.2 * wT - clamp(hipV * 0.015, -0.05, 0.05) + 0.05 * idle * Math.sin(t0 * 0.17)
    b.head.rotation.y = hy - (b.chest.rotation.y + b.spine.rotation.y + b.hips.rotation.y) * 0.8
    b.head.rotation.z = -(b.hips.rotation.z + b.spine.rotation.z) * 0.6
    b.neck.rotation.y = hy * 0.3

    // ---- arms: counter-swing from the shoulder, the forearm lagging; elbows bend into a run
    for (const [s, k, leg] of [[1, 'R', legs[1]], [-1, 'L', legs[0]]]) {
      const A = b['arm' + k], Fo = b['fore' + k], H = b['hand' + k], Fi = b['fing' + k]
      const sw = Math.sin(leg.p) * (0.32 + 0.5 * runW) * moveW
      const lag = step(S['lag' + k], sw, 70, 11, dt)
      const idleOut = 0.05 + 0.012 * breath
      A.rotation.x = (sw * 0.95 + 0.05 * runW) * g + lean * 0.25 + airW * (-0.5 + 1.25 * rising) * (1 - op) * (s > 0 ? 1 : 0.75) - 0.2 * op
      A.rotation.z = s * (idleOut + 0.04 * runW + airW * (0.5 + 0.35 * (1 - rising)) + 1.1 * op) + (k === 'L' ? -0.05 : 0) // the satchel keeps the left arm a touch out
      A.rotation.y = -s * (0.06 * moveW + 0.15 * runW)
      Fo.rotation.x = ((0.12 + 0.18 * moveW + 1.1 * runW) + 0.35 * Math.max(0, lag) + 0.15 * (lag - sw)) * g + airW * (0.5 + 0.4 * rising) * (1 - op) + 0.1 * idle + 0.6 * crouch * (1 - op)
      Fo.rotation.y = s * (0.15 + 0.25 * runW)
      H.rotation.x = 0.08 + 0.12 * runW - 0.25 * op
      H.rotation.z = -s * (0.08 + 0.08 * runW)
      Fi.rotation.z = -s * (0.25 + 0.6 * runW + 0.3 * airW * (1 - op)) // a loose fist when running
      // take-off: up and forward with the push-off, then out wide and a little back, the hands
      // closing on the cape's edge as it unrolls (where the glide's arms take over)
      if (wA > 0 || push > 0) {
        const up = push * (1 - wA)
        A.rotation.x += (-0.18 - A.rotation.x) * wA + 0.9 * up
        A.rotation.z += (s * 1.32 - A.rotation.z) * wA + s * 0.25 * up
        A.rotation.y += (-s * 0.1 - A.rotation.y) * wA
        Fo.rotation.x += (0.14 - Fo.rotation.x) * wA + 0.5 * up
        H.rotation.x += (-0.15 - H.rotation.x) * wA
        Fi.rotation.z += (-s * 1.0 - Fi.rotation.z) * wA
      }
    }

    // grapple: the arms go up the line (blended over the pose above by `hang`)
    if (hang > 0) {
      const h = hang * hang * (3 - 2 * hang)
      for (const [k, ax, az, fx] of [['R', HANG.ARM_X, HANG.ARM_Z, HANG.FORE_X], ['L', HANG.ARM_X * 0.82, -HANG.ARM_Z * 1.6, HANG.FORE_X * 2.2]]) {
        const A = b['arm' + k], Fo = b['fore' + k]
        A.rotation.x += (ax - A.rotation.x) * h; A.rotation.z += (az - A.rotation.z) * h; A.rotation.y *= 1 - h
        Fo.rotation.x += (fx - Fo.rotation.x) * h
      }
    }

    // ---- secondary: cape bundle, scarf tails, satchel
    const kick = -accelS * 0.02 + airW * (vy < 0 ? 0.5 : -0.15) + hipV * 0.25
    const c0 = step(S.cape0, -0.04 * speed / 7 - 0.03 * runW + kick * 0.6, 55, 7.5, dt)
    const c1 = step(S.cape1, c0 * 0.7 - 0.05 * runW + kick * 0.5 + 0.04 * Math.sin(phase * 2 - 0.8) * moveW, 38, 5.5, dt)
    const cz = step(S.capeZ, 0.05 * Math.sin(phase) * moveW - b.hips.rotation.z, 30, 5, dt)
    b.capeA.rotation.x = clamp(c0, -0.6, 0.15) - 0.15 * op
    b.capeB.rotation.x = clamp(c1, -0.7, 0.25)
    b.capeA.rotation.z = cz * 0.5; b.capeB.rotation.z = cz * 0.6
    b.capeA.scale.set(1 + 0.3 * op, fold, 1 + 0.4 * op)
    const s0 = step(S.scarf0, -0.15 * runW - 0.04 * moveW + kick * 0.8 - (b.spine.rotation.x + b.chest.rotation.x) * 0.8, 40, 5, dt)
    const s1 = step(S.scarf1, s0 * 0.8 - 0.1 * runW + 0.08 * Math.sin(phase * 2) * moveW, 30, 4, dt)
    const sz = step(S.scarfZ, 0.12 * Math.sin(phase + 0.5) * moveW - (b.hips.rotation.y + b.spine.rotation.y) * 0.5, 25, 4, dt)
    b.scarfA.rotation.x = clamp(-s0, -0.2, 1.1); b.scarfB.rotation.x = clamp(-s1 * 0.8, -0.3, 1)
    b.scarfA.rotation.z = sz; b.scarfB.rotation.z = sz * 0.6
    const bx = step(S.bagX, -0.06 * moveW - 0.1 * runW + accelS * 0.012 + 0.07 * Math.sin(phase * 2) * moveW - 0.25 * airW * (vy < 0 ? -1 : 1) + hipV * 0.08, 45, 5, dt)
    const bz = step(S.bagZ, 0.05 * Math.sin(phase) * moveW + 0.15 * airW * (vy < 0 ? 1 : 0) - b.hips.rotation.z, 35, 4.5, dt)
    b.bag.rotation.x = clamp(bx, -0.5, 0.4); b.bag.rotation.z = clamp(-0.02 + Math.max(-0.05, bz), -0.3, 0.4)
    material.uniforms.uFold.value = 0
    if (opening) HANDOFF = {
      at: performance.now(), hips: b.hips.rotation.x, spine: b.spine.rotation.x, chest: b.chest.rotation.x,
      th: [b.thighR.rotation.x, b.thighL.rotation.x], kn: [b.shinR.rotation.x, b.shinL.rotation.x],
    }
  }

  // Under the wing (glider.js): the body lies prone in the rig; the glider hands over where the arms
  // point (rig-space unit vectors along the cape's leading edge), the legs' pitch and spread, the
  // spine's roll and twist, the head's look, the breath and the tuck. Positions: see glider.js.
  const qa = new T.Quaternion(), qb = new T.Quaternion(), va = new T.Vector3(), vb = new T.Vector3()
  const REST = { R: BPOS.foreR.clone().sub(BPOS.armR).normalize(), L: BPOS.foreL.clone().sub(BPOS.armL).normalize() }
  function glide(dt, P) {
    dt = Math.min(Math.max(+dt || 0, 0), 0.1)
    t0 += dt
    flying = 1
    reset()
    const { arms, legs = [[0, 0], [0, 0]], spine = [0, 0, 0], head = [0, 0, 0], breath = 0, tuck = 0, brake = 0, wall = 0 } = P
    // spine: the rig's spine roll/twist (rig X = body X, rig Y = body +Z, rig Z = body -Y)
    b.hips.rotation.set(spine[0] * 0.5, -spine[2] * 0.5, spine[1] * 0.5)
    b.spine.rotation.set(spine[0] * 0.3 - 0.06, -spine[2] * 0.3, spine[1] * 0.3)
    b.chest.rotation.set(spine[0] * 0.2 - 0.06 - 0.02 * breath, -spine[2] * 0.2, spine[1] * 0.2)
    b.chest.scale.set(1 + 0.6 * breath, 1, 1 + 0.9 * breath)
    // Just off the ground (the cape starts to unroll): ease out of the walker's take-off pose.
    // The torso comes level first; the legs hang a little longer, knees soft, then trail.
    const unfurl = P.unfurl ?? 1
    if (unfurl < lastUnf - 0.2 && HANDOFF && performance.now() - HANDOFF.at < 400) blend = { ...HANDOFF, t: 0 }
    lastUnf = unfurl
    let eT = 0, eL = 0
    if (blend) {
      blend.t += dt
      eT = 1 - ez(blend.t / 0.4); eL = 1 - ez((blend.t - 0.04) / 0.62)
      if (eL <= 0) blend = null
      else {
        const up = Math.PI / 2 + blend.hips // how far from prone the walker's hips were
        b.hips.rotation.x += up * eT
        b.spine.rotation.x += (blend.spine - b.spine.rotation.x) * eT
        b.chest.rotation.x += (blend.chest - b.chest.rotation.x) * eT
      }
    }
    // head: lifted to see ahead (prone), turned about the world's vertical (body Z)
    b.neck.rotation.set(0.55 + 0.5 * head[0] * 0.5, 0, head[1] * 0.4)
    b.head.rotation.set(0.5 + head[0] * 0.5 + 0.2 * tuck, -head[2] * 0.5, head[1] * 0.6)
    // arms: aim the upper arm along the edge the glider gives; the hands grip the cape
    root.updateMatrixWorld(true)
    for (const [i, k] of [[0, 'R'], [1, 'L']]) {
      const A = b['arm' + k]
      // the desired direction, in the body root's frame, then in the chest's
      va.copy(arms[i])
      b.chest.getWorldQuaternion(qa); root.getWorldQuaternion(qb)
      qa.premultiply(qb.invert()).invert()
      va.applyQuaternion(qa).normalize()
      A.quaternion.setFromUnitVectors(REST[k], va)
      b['fore' + k].rotation.set(0.12 + 0.3 * brake, 0, 0)
      b['hand' + k].rotation.set(-0.15, 0, k === 'R' ? 0.25 : -0.25)
      b['fing' + k].rotation.z = (k === 'R' ? -1 : 1) * 1.0
    }
    // legs: trailing, the rig's pitch and spread (thigh x = pitch; z = spread)
    for (const [i, k, s] of [[0, 'R', 1], [1, 'L', -1]]) {
      // Leg clearance under the cape: the rig's leg pitch (glider-motion springs, the pitch term, and
      // take-off out of the walk pose) dips to about -0.45 rad (legs UP) in turns, the U-turn, boost
      // and the first half second after the leap, which put the boots through the cape's trailing
      // edge. The legs may still drop (brake, kicks down) but never rise above 0.14 rad below the
      // body line, which keeps the boots under the cloth in every state.
      b['thigh' + k].rotation.set(Math.max(legs[i][0], 0) + 0.14 + 0.4 * brake * (1 - wall), 0, legs[i][1] + s * 0.06)
      b['shin' + k].rotation.x = -0.18 - 0.15 * brake * (1 - wall) + 0.1 * tuck
      if (blend) { // the legs lag the torso: still hanging (below the cape), knees soft
        const lag = Math.max(0, eL - eT * 0.6)
        b['thigh' + k].rotation.x += (Math.PI / 2 + blend.hips) * lag * 0.9 + (blend.th[i] - 0.1) * eL
        b['shin' + k].rotation.x += -0.55 * lag * (1 - lag) * 2 + (blend.kn[i] + 0.2) * eL
      }
      b['foot' + k].rotation.x = -0.55 + 0.3 * brake
      b['toe' + k].rotation.x = 0.1
    }
    // the cape is the wing now: fold the bundle away (it unfolds into the wing over ~.3 s)
    fold = 1 - (P.unfurl ?? 1)
    const f = Math.max(fold, 1e-3)
    b.capeA.scale.set(1 + 0.4 * (1 - f) * f, f, f)
    b.scarfA.rotation.x = -1.2; b.scarfB.rotation.x = -0.6 + 0.15 * Math.sin(t0 * 17)
    b.scarfA.rotation.z = 0.1 * Math.sin(t0 * 11)
    b.bag.rotation.x = 0; b.bag.rotation.z = -0.4
  }

  // The body as capsules in a parent frame (glider.js: the rig), for the cape to lie over:
  // torso, satchel (2) and each leg (thigh, shin, boot to the toe tip). xyz + radius into A[i], B[i].
  const cv = new T.Vector3()
  const CAPS = [
    ['hips', [0, -0.23, 0.035], 0.15, 'chest', [0, 0.11, 0.03], 0.15], // from the coat's hem to the shoulder blades
    // the satchel's face runs across the body (front to back): two capsules along it
    ['bag', [-0.07, -0.05, -0.065], 0.065, 'bag', [0.027, -0.05, 0.085], 0.065],
    ['bag', [-0.07, -0.15, -0.065], 0.065, 'bag', [0.027, -0.15, 0.085], 0.065],
    ...['R', 'L'].flatMap((k) => [
      ['thigh' + k, [0, -0.02, 0.01], 0.12, 'shin' + k, [0, 0, 0.005], 0.075],
      ['shin' + k, [0, 0, 0.005], 0.075, 'foot' + k, [0, 0, 0.045], 0.065],
      ['foot' + k, [0, -0.05, 0.06], 0.08, 'toe' + k, [0, 0, -0.09], 0.055], // heel to toe tip
    ]),
  ]
  function capsules(inv, A, B) {
    CAPS.forEach(([ba, oa, ra, bb, ob, rb], i) => {
      cv.set(...oa); b[ba].localToWorld(cv).applyMatrix4(inv); A[i].set(cv.x, cv.y, cv.z, ra)
      cv.set(...ob); b[bb].localToWorld(cv).applyMatrix4(inv); B[i].set(cv.x, cv.y, cv.z, rb)
    })
  }

  const body = {
    root, mesh, bones: b, ready,
    update, glide,
    // Just out of a glide: start open (arms wide, leaning forward) and gather in over ~0.45 s.
    fromGlide() { handoff = 1; fold = 0.2 },
    capsules,
    setOutfit(o) { outfit = o; applyOutfit(material, o) },
    get outfit() { return outfit },
    get flying() { return flying },
    dispose() { mesh.geometry.dispose(); material.dispose() },
  }
  return body
}
