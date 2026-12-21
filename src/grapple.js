// Vesper — the grapple (2026-12). On foot, one key fires a hook straight up: the line shoots out
// with a little slack, bites into the air (or into an overhang, if one is in the way) with a spark
// and a clank, snaps taut, and reels the courier up GRAPPLE.HEIGHT m. At the top main.js opens the
// cape into a glide. It never needs a target: it always goes straight up, stopping short of any
// ceiling above, and it is refused when there is no headroom or no room up there to open the cape.
// Everything here is drawn and voiced in code: the cable (a bent tube in a vertex shader), a
// three-pronged hook, a burst of sparks, and a small WebAudio graph (whoosh, clank, ratchet zip).
import * as T from 'three'
import {findLaunch} from './foot.js'

// HEIGHT m preferred rise; MIN m the least worth doing; SHOOT s for the hook to fly up; BITE s
// the catch; REEL s to climb; BODY m the courier's sweep radius up the column; ROOM m kept clear
// above his head for the cape; TILT rad the camera's upward glance during the climb; PITCH the
// nose-up of the glide it ends in; HIP feet to the glider's centre (foot.js HIP).
export const GRAPPLE = { HEIGHT: 38, MIN: 7, SHOOT: 0.34, BITE: 0.14, REEL: 1.35, BODY: 0.45, ROOM: 2.8,
  TILT: 0.3, PITCH: 0.3, HIP: 1.08, HOOK_ABOVE: 9 }

// Where the courier can be reeled to from `feet` (a Vector3 at his feet), facing `yaw`.
// Returns { rise, anchor: Vector3, bite: 'air'|'stone', launch: [x,y,z] } or null with a reason.
export function planGrapple(world, feet, yaw) {
  const G = GRAPPLE, a = new T.Vector3(feet.x, feet.y + 1.2, feet.z)
  const b = new T.Vector3(feet.x, feet.y + G.HEIGHT + G.HIP + G.ROOM + G.HOOK_ABOVE, feet.z)
  const hit = world.cast(a, b, G.BODY)
  const ceil = hit ? a.y + (b.y - a.y) * hit.t : Infinity
  let rise = Math.min(G.HEIGHT, ceil - feet.y - G.HIP - G.ROOM)
  if (!(rise >= G.MIN)) return { reason: 'headroom' }
  // The cape must have room to open at the top; step the top down until it does.
  for (; rise >= G.MIN; rise -= 3) {
    const at = findLaunch(world, [feet.x, feet.y + rise + G.HIP, feet.z], yaw, G.PITCH, [0, 0.6, -0.6, 1.57, -1.57, 3.14])
    if (at) {
      const anchorY = Math.min(ceil, feet.y + rise + G.HIP + G.HOOK_ABOVE)
      return { rise, launch: at, bite: ceil < Infinity && anchorY >= ceil - 0.01 ? 'stone' : 'air',
        anchor: new T.Vector3(feet.x, anchorY, feet.z) }
    }
  }
  return { reason: 'room' }
}

const smooth = (x) => x * x * (3 - 2 * x)

/* ------------------------------------------------------------- visuals */

// The cable: an open cylinder bent between uA and uB in the vertex shader, with a sideways sag
// (uSag, m at mid-span) that wobbles while slack (uWob).
const cableMaterial = () => new T.ShaderMaterial({
  uniforms: { uA: { value: new T.Vector3() }, uB: { value: new T.Vector3() }, uSag: { value: 0 }, uWob: { value: 0 },
    uT: { value: 0 }, uR: { value: 0.03 }, uSide: { value: new T.Vector3(1, 0, 0) } },
  vertexShader: /* glsl */ `
    uniform vec3 uA, uB, uSide; uniform float uSag, uWob, uT, uR;
    varying vec3 vN, vW;
    void main(){
      float t = position.y + .5;
      vec3 d = uB - uA; float L = max(length(d), 1e-3); d /= L;
      vec3 ref = abs(d.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.);
      vec3 u = normalize(cross(d, ref)), v = cross(d, u);
      float s = sin(3.14159 * t);
      vec3 p = mix(uA, uB, t) + uSide * uSag * s
             + (u * sin(t * 19. - uT * 23.) + v * cos(t * 13. - uT * 17.)) * uWob * s * .35;
      vec3 rn = u * position.x + v * position.z;
      vN = rn; vW = p + rn * uR;
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vN, vW;
    void main(){
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
      float up = N.y * .5 + .5, rim = pow(1. - abs(dot(N, V)), 2.);
      vec3 c = mix(vec3(.05, .045, .05), vec3(.16, .07, .06), up) + vec3(.55, .62, .75) * rim * .45
             + vec3(.9, .55, .2) * (1. - up) * .08;
      gl_FragColor = vec4(c, 1.);
    }`,
})

// Brass and steel lit by the red sky above and the lamps below (no scene lights in Vesper).
const metalMaterial = (base) => new T.ShaderMaterial({
  uniforms: { uBase: { value: new T.Color(base) }, uHot: { value: 0 } },
  vertexShader: `varying vec3 vN, vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uBase; uniform float uHot; varying vec3 vN, vW;
    void main(){
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
      float up = N.y * .5 + .5, fr = pow(1. - clamp(dot(N, V), 0., 1.), 3.);
      vec3 env = mix(vec3(.9, .5, .2) * .35, vec3(.62, .12, .08), smoothstep(-.3, .6, R.y));
      vec3 c = uBase * (.25 + .55 * up) + env * (.35 + .9 * fr) + vec3(1., .85, .6) * pow(max(R.y, 0.), 24.) * .6;
      c += vec3(1., .55, .2) * uHot;
      gl_FragColor = vec4(c, 1.);
    }`,
})

function hookMesh() {
  const g = new T.Group(), brass = metalMaterial(0x8a6a34), steel = metalMaterial(0x4a4c55)
  const shank = new T.Mesh(new T.CylinderGeometry(0.045, 0.055, 0.62, 8), steel)
  g.add(shank)
  const eye = new T.Mesh(new T.TorusGeometry(0.07, 0.022, 6, 12), brass)
  eye.position.y = -0.36; g.add(eye)
  const tip = new T.Mesh(new T.ConeGeometry(0.06, 0.16, 8), brass)
  tip.position.y = 0.39; g.add(tip)
  for (let i = 0; i < 3; i++) { // three tines curling down from the crown, like a grapnel
    const arm = new T.Group(); arm.rotation.y = i * Math.PI * 2 / 3; g.add(arm)
    const tine = new T.Mesh(new T.TorusGeometry(0.17, 0.026, 6, 14, Math.PI * 0.85), brass)
    tine.position.set(0.17, 0.26, 0); tine.rotation.set(0, 0, Math.PI * 0.08)
    arm.add(tine)
    const barb = new T.Mesh(new T.ConeGeometry(0.035, 0.09, 6), brass)
    barb.position.set(0.33, 0.2, 0); barb.rotation.z = Math.PI; arm.add(barb)
  }
  g.scale.setScalar(1.5)
  g.userData.mats = [brass, steel]
  return g
}

function sparks(n = 48) {
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('life', new T.BufferAttribute(life, 1))
  const mat = new T.ShaderMaterial({
    uniforms: { uDust: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `attribute float life; varying float vL; void main(){ vL = life; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = (2. + 6. * life) * 60. / max(-mv.z, 1.); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uDust; varying float vL; void main(){ if (vL <= 0.) discard; vec2 q = gl_PointCoord - .5; float a = smoothstep(.5, .1, length(q)) * vL;
      vec3 hot = mix(vec3(1., .35, .08), vec3(1., .9, .6), vL); gl_FragColor = vec4(mix(hot, vec3(.35, .3, .28) * .6, uDust) * a, 1.); }`,
  })
  const pts = new T.Points(geo, mat)
  pts.frustumCulled = false
  return {
    pts,
    burst(at, dust) {
      mat.uniforms.uDust.value = dust ? 0.6 : 0
      for (let i = 0; i < n; i++) {
        pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z
        const a = Math.random() * Math.PI * 2, up = Math.random() * 2 - 1.3, s = 3 + Math.random() * 7
        vel[i * 3] = Math.cos(a) * s; vel[i * 3 + 1] = up * s * 0.6; vel[i * 3 + 2] = Math.sin(a) * s
        life[i] = 0.6 + Math.random() * 0.4
      }
      geo.attributes.position.needsUpdate = geo.attributes.life.needsUpdate = true
    },
    update(dt) {
      let any = false
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) continue
        any = true
        vel[i * 3 + 1] -= 14 * dt
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt
        life[i] = Math.max(0, life[i] - dt * 1.8)
      }
      if (any) geo.attributes.position.needsUpdate = geo.attributes.life.needsUpdate = true
      pts.visible = any
    },
  }
}

/* --------------------------------------------------------------- sound */

function voice() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!AC) return { cue() {} }
  let ctx = null, out
  const ensure = () => {
    if (ctx) return ctx.state !== 'closed'
    try { ctx = new AC(); out = ctx.createGain(); out.gain.value = 0.7; out.connect(ctx.destination); return true } catch { ctx = null; return false }
  }
  const noise = (len) => {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = ctx.createBufferSource(); s.buffer = b; return s
  }
  const env = (node, at, peak, attack, dec) => {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + dec); node.connect(g); g.connect(out); return g
  }
  return {
    cue(kind, len = 1) {
      if (!ensure()) return
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      const t = ctx.currentTime
      if (kind === 'fire') { // a compressed puff and the line whistling up
        const n = noise(0.5), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4
        bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(3200, t + 0.34)
        n.connect(bp); env(bp, t, 0.35, 0.01, 0.4); n.start(t); n.stop(t + 0.5)
        const th = ctx.createOscillator(); th.frequency.setValueAtTime(140, t); th.frequency.exponentialRampToValueAtTime(60, t + 0.12)
        env(th, t, 0.35, 0.005, 0.15); th.start(t); th.stop(t + 0.2)
      } else if (kind === 'bite') { // the clank: inharmonic metal partials over a gritty tick
        for (const [f, a, d] of [[523, 0.12, 0.35], [1187, 0.07, 0.22], [1931, 0.05, 0.14], [2794, 0.03, 0.09]]) {
          const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f * (0.98 + Math.random() * 0.04)
          env(o, t, a, 0.003, d); o.start(t); o.stop(t + d + 0.05)
        }
        const n = noise(0.08), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500
        n.connect(hp); env(hp, t, 0.25, 0.002, 0.06); n.start(t)
      } else if (kind === 'reel') { // the zip: a ratchet speeding up under a rising whine
        const end = t + len
        let k = 0
        for (let at = t; at < end; k++) {
          const n = noise(0.02), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400 + 600 * Math.random(); bp.Q.value = 6
          n.connect(bp); env(bp, at, 0.09, 0.002, 0.018); n.start(at)
          at += Math.max(0.018, 0.07 * Math.exp(-k * 0.12))
        }
        const w = ctx.createOscillator(); w.type = 'sawtooth'; w.frequency.setValueAtTime(180, t); w.frequency.exponentialRampToValueAtTime(720, end)
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; w.connect(lp)
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.2)
        g.gain.setValueAtTime(0.05, end - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.05)
        lp.connect(g); g.connect(out); w.start(t); w.stop(end + 0.1)
      } else if (kind === 'top') { // the release: a soft clunk and the cape's whump
        const o = ctx.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.2)
        env(o, t, 0.3, 0.004, 0.25); o.start(t); o.stop(t + 0.3)
        const n = noise(0.4), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700
        n.connect(lp); env(lp, t + 0.03, 0.3, 0.04, 0.3); n.start(t + 0.03)
      }
    },
  }
}

/* ------------------------------------------------------------- the rig */

// start(plan, hand) fires it (plan from planGrapple). update(dt, hand) each frame with the world position of the hand holding the launcher (or of the
// glider once it flies). Returns the state for main.js: rise (m above the start), hang 0..1 (arm up
// and hanging), tilt (camera glance, rad), done (true once, on the frame the reel tops out).
export function createGrapple(scene) {
  const G = GRAPPLE
  const cable = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6, 40, true), cableMaterial())
  cable.frustumCulled = false
  const CU = cable.material.uniforms
  const hook = hookMesh(), burst = sparks(), sound = voice()
  const group = new T.Group()
  group.add(cable, hook, burst.pts)
  scene.add(group)
  // Draw once out of sight at boot so the shaders are compiled before the first throw (no hitch),
  // then hide until fired.
  hook.position.set(0, -5000, 0); hook.traverse((o) => { o.frustumCulled = false })
  CU.uA.value.set(0, -5000, 0); CU.uB.value.set(0, -4999, 0)
  burst.pts.visible = true
  cable.onAfterRender = () => {
    cable.onAfterRender = () => {}
    if (phase === 'idle') { group.visible = false; hook.traverse((o) => { o.frustumCulled = true }) }
  }
  let plan = null, t = 0, phase = 'idle', after = 0, topped = false, justTopped = false
  const tip = new T.Vector3(), from = new T.Vector3()

  function start(p, hand) {
    plan = p; t = 0; phase = 'shoot'; topped = false; after = 0
    from.copy(hand); tip.copy(hand)
    CU.uSide.value.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize()
    group.visible = true; hook.visible = cable.visible = true
    sound.cue('fire')
  }

  function update(dt, hand) {
    if (phase === 'idle') { burst.update(dt); if (!burst.pts.visible) group.visible = false; return null }
    t += dt
    CU.uT.value += dt
    burst.update(dt)
    const S = G.SHOOT, B = S + G.BITE, R = B + G.REEL
    let rise = 0, hang = 1, sag = 0, wob = 0, hot = 0
    if (t < S) { // the hook flies: ease-out up the column, the line paying out slack behind it
      const k = t / S, e = 1 - (1 - k) ** 3
      tip.lerpVectors(from, plan.anchor, e)
      sag = 0.9 * (1 - e) + 0.4; wob = 0.6 * (1 - k)
      hang = smooth(k)
    } else if (t < B) { // the bite: sparks or grit, a clank, the line snaps taut
      if (phase === 'shoot') {
        phase = 'bite'; tip.copy(plan.anchor)
        burst.burst(plan.anchor, plan.bite === 'stone'); sound.cue('bite')
      }
      const k = (t - S) / G.BITE
      sag = 0.4 * (1 - smooth(k)) + 0.06 * Math.sin(k * 18) * (1 - k); hot = 1 - k
      rise = -0.12 * Math.sin(Math.PI * k) // a small dip as the weight comes on
    } else if (t < R) { // the reel: in with a will, still climbing at the top (the cape takes it from there)
      if (phase === 'bite') { phase = 'reel'; sound.cue('reel', G.REEL) }
      const k = (t - B) / G.REEL
      rise = plan.rise * k * k * (2 - k)                 // starts gently, tops out at ~rise/REEL m/s
      sag = 0.03 * Math.sin(k * 30)
    } else { // topped out: the line lets go and whips back into the launcher
      if (!topped) { topped = justTopped = true; phase = 'retract'; after = 0; sound.cue('top') }
      rise = plan.rise
      after += dt
      const k = Math.min(1, after / 0.28)
      tip.lerp(hand, smooth(k))
      sag = 0.5 * Math.sin(Math.PI * k); wob = 0.4 * (1 - k); hang = 1 - k
      if (k >= 1) { phase = 'idle'; hook.visible = cable.visible = false }
    }
    CU.uA.value.copy(hand); CU.uB.value.copy(tip)
    CU.uSag.value = sag; CU.uWob.value = wob
    hook.position.copy(tip)
    hook.rotation.set(0, CU.uT.value * (phase === 'shoot' ? 9 : 0), 0)
    for (const m of hook.userData.mats) m.uniforms.uHot.value = hot * 0.6
    const k = t < B ? 0 : Math.min(1, (t - B) / G.REEL)
    const tilt = G.TILT * Math.sin(Math.PI * Math.min(1, t / (R + 0.2)))
    const done = justTopped
    justTopped = false
    return { rise, hang, tilt, done, reel: k, phase }
  }

  return {
    start, update, plan: planGrapple,
    cancel() { phase = 'idle'; plan = null; hook.visible = cable.visible = false },
    get busy() { return phase === 'shoot' || phase === 'bite' || phase === 'reel' },
    get phase() { return phase },
  }
}
