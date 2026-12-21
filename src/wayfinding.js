// Vesper — wayfinding for the courier (feat/wayfinding, 2026-12-21).
// The city is huge and stacked, so the current target answers three questions at a glance:
// which way, how far, and up or down. Four cues, smallest first:
//  1. A lamp-mark on screen (DOM, no draw call). Over the target when it is in view; pinned to
//     the screen edge with a chevron pointing at it when it is not. It carries the distance and,
//     when the climb or drop matters, ▲/▼ and the metres. Ivory hollow diamond = collect,
//     amber filled = deliver, small brass = the courier board (no job yet).
//  2. The light pillar, 1.4 km tall so it shows from anywhere, widened with distance so it never
//     thins below a few pixels; ivory with rising bands for a pickup, amber with falling bands for
//     a drop. A new target's pillar shoots up from the ground (rise()), with createReveal below.
//  3. A trail of lantern motes along a flight route (src/route.js, the atlas planner), pulsing
//     toward the target. It shows the way down through the gaps or up past the towers, which is
//     the hard part here. Planned when the target changes and again only if the courier strays
//     far off it (at most every 7 s); passed motes drop away.
//  4. The hand-over ring: a sunburst ring on the ground at the door, the size of the reach,
//     which brightens once the courier is standing in it.
// Cost: 3 draw calls (pillar, trail, ring); per frame one projection, a few uniforms and one
// style write; text changes about 6 times a second. A route plan is 5–40 ms, once per target and
// on straying.
import * as T from 'three'
import {planRoute} from './route.js'

const LOOK = {
  pickup: { col: new T.Color(1, .86, .6), dir: 1, label: 'Collect' },
  drop: { col: new T.Color(1, .56, .2), dir: -1, label: 'Deliver' },
  board: { col: new T.Color(.9, .75, .42), dir: 1, label: 'Courier board' },
}
const MAX = 160 // trail motes
const NEAR_HIDE = 30 // metres: the trail gives way to the ring and the mark
const TALL = 1400 // the pillar reaches past the tallest tower from any target
const RISE = 1.6 // seconds for a new pillar to shoot up

const CSS = `
#waymark{position:fixed;left:0;top:0;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:2px;font:600 12px "Optima","Avenir Next",system-ui,sans-serif;letter-spacing:.06em;color:#efe6d2;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 8px rgba(0,0,0,.6);will-change:transform;transition:opacity .3s}
#waymark[hidden]{display:none}
#waymark .pin{position:relative;width:18px;height:18px}
#waymark .pin::before{content:"";position:absolute;inset:3px;transform:rotate(45deg);border:2px solid var(--c);background:var(--fill);box-shadow:0 0 10px var(--c),0 0 2px rgba(0,0,0,.8)}
#waymark .pin::after{content:"";position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:var(--c)}
#waymark .dir{position:absolute;left:50%;top:9px;width:0;height:0;pointer-events:none}
#waymark .dir::before,#waymark .dir::after{content:"";position:absolute;left:0;top:0;width:9px;height:9px;border-top:3px solid var(--c);border-left:3px solid var(--c);transform:translate(-50%,-50%) translateY(-27px) rotate(45deg);filter:drop-shadow(0 0 2px rgba(0,0,0,.9))}
#waymark .dir::after{transform:translate(-50%,-50%) translateY(-20px) rotate(45deg);opacity:.55}
#waymark.on .dir{display:none}
#waymark.flip{flex-direction:column-reverse}
#waymark.flip .dir{top:auto;bottom:9px}
#waymark .txt{display:flex;gap:6px;align-items:baseline;white-space:nowrap;padding:1px 6px;background:rgba(10,13,19,.55);border:1px solid rgba(168,138,90,.45);border-radius:2px}
#waymark .txt b{color:var(--c);font-weight:600;text-transform:uppercase;font-size:10px;letter-spacing:.1em}
#waymark .v{color:var(--c)}
#waymark .v.steep{animation:wm-bob 1.1s ease-in-out infinite}
#waymark .v.down.steep{animation-name:wm-sink}
@keyframes wm-bob{50%{transform:translateY(-3px)}}
@keyframes wm-sink{50%{transform:translateY(3px)}}
#waymark.pickup{--c:#f3e2bd;--fill:rgba(10,13,19,.35)}
#waymark.drop{--c:#e8a54b;--fill:#e8a54b}
#waymark.board{--c:#c9a66b;--fill:rgba(10,13,19,.35);opacity:.8}
#waymark.board .pin{transform:scale(.8)}
#waymark.close .txt{display:none}
@media (prefers-reduced-motion:reduce){#waymark .v.steep{animation:none}}
`

export function createWayfinding(scene, { world, camera, avoid } = {}) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style)
  const mark = document.createElement('div'); mark.id = 'waymark'; mark.hidden = true; mark.setAttribute('aria-hidden', 'true')
  mark.innerHTML = '<i class="pin"></i><i class="dir"></i><span class="txt"><b></b><span class="d"></span><span class="v"></span></span>'
  document.body.append(mark)
  const dirEl = mark.querySelector('.dir'), lab = mark.querySelector('b'), dEl = mark.querySelector('.d'), vEl = mark.querySelector('.v')

  // ── the pillar: widened with distance in the vertex shader so it stays a few pixels wide
  const pillarMat = new T.ShaderMaterial({
    uniforms: { c: { value: new T.Color() }, t: { value: 0 }, dir: { value: 1 }, a: { value: 1 }, g: { value: TALL }, head: { value: 0 } },
    vertexShader: `varying float h;varying float far;
void main(){h=uv.y*${TALL}.;vec4 axis=modelMatrix*vec4(0.,position.y,0.,1.);float d=distance(axis.xyz,cameraPosition);
float s=max(1.,d/110.);far=smoothstep(150.,900.,d);
gl_Position=projectionMatrix*viewMatrix*(modelMatrix*vec4(position.x*s,position.y,position.z*s,1.));}`,
    fragmentShader: `uniform vec3 c;uniform float t,dir,a,g,head;varying float h;varying float far;
void main(){if(h>g)discard;
float base=mix(1.,.35,smoothstep(0.,900.,h))*(1.-smoothstep(${TALL - 400}.,${TALL}.,h));
float band=.55+.45*sin(t*2.4-dir*h*.115);
float f=1.5*base*mix(band,.8+.2*band,far)*(1.+far*.6)+head*3.*exp((h-g)/14.);gl_FragColor=vec4(c*f*a,1.);}`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  })
  const pillar = new T.Mesh(new T.CylinderGeometry(1.1, 1.1, TALL, 16, 1, true).translate(0, TALL / 2, 0), pillarMat)
  pillar.name = 'courier-pillar'; pillar.frustumCulled = false; pillar.renderOrder = 12; pillar.visible = false

  // ── the hand-over ring: one flat quad, drawn in the fragment shader (ring, ripple, sunburst ticks)
  const ringMat = new T.ShaderMaterial({
    uniforms: { c: { value: new T.Color() }, t: { value: 0 }, here: { value: 0 }, a: { value: 1 } },
    vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 c;uniform float t,here,a;varying vec2 q;
void main(){float r=length(q);float R=3.2;
float ring=smoothstep(.22,0.,abs(r-R));
float rip=fract(t*.45);float ripple=smoothstep(.3,0.,abs(r-R*(.25+.75*rip)))*(1.-rip)*.7;
float ang=atan(q.y,q.x);float ticks=step(.93,abs(cos(ang*8.)))*smoothstep(.0,.15,r-R-.25)*smoothstep(1.1,.6,r-R);
float fill=smoothstep(R,R*.2,r)*(.08+.18*here);
float f=(ring*(.8+.6*here)+ripple+ticks*.7+fill)*a;if(f<.003)discard;gl_FragColor=vec4(c*f,1.);}`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  })
  const ring = new T.Mesh(new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), ringMat)
  ring.name = 'courier-ring'; ring.renderOrder = 12; ring.visible = false

  // ── the trail: lantern motes along the planned flight route, pulsing toward the target
  const pos = new Float32Array(MAX * 3), arc = new Float32Array(MAX)
  const trailGeo = new T.BufferGeometry()
  trailGeo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage))
  trailGeo.setAttribute('s', new T.BufferAttribute(arc, 1).setUsage(T.DynamicDrawUsage))
  trailGeo.setDrawRange(0, 0)
  const trailMat = new T.ShaderMaterial({
    uniforms: { c: { value: new T.Color() }, t: { value: 0 }, scale: { value: 600 }, px: { value: 1 } },
    vertexShader: `attribute float s;uniform float t,scale,px;varying float a;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=-mv.z;
float wave=pow(.5+.5*sin(s*.16-t*3.2),3.);
a=(.45+.75*wave)*smoothstep(2.,10.,d)*(1.-smoothstep(260.,480.,d));
gl_PointSize=clamp(2.2*scale/max(d,1.),4.5*px,30.*px)*(.8+.35*wave);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 c;varying float a;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float f=(1.-r);f*=f;
gl_FragColor=vec4(c*1.5*(f*a+.8*a*smoothstep(.3,0.,r)),1.);}`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  })
  const trail = new T.Points(trailGeo, trailMat)
  trail.name = 'courier-trail'; trail.frustumCulled = false; trail.renderOrder = 12; trail.visible = false
  const size = new T.Vector2()
  trail.onBeforeRender = (renderer, _s, cam) => {
    const rt = renderer.getRenderTarget()
    const hgt = rt ? rt.height : renderer.getDrawingBufferSize(size).y
    trailMat.uniforms.scale.value = hgt / 2 / Math.tan(T.MathUtils.degToRad(cam.fov || 60) / 2) * (cam.zoom || 1)
    trailMat.uniforms.px.value = renderer.getPixelRatio()
  }
  scene.add(pillar, ring, trail)

  let rectAt = -1, box = null, top = null, grown = RISE, key = '', count = 0, start = 0, plannedAt = -1e9, trimAt = 0, textAt = 0, kind = ''
  const goal = new T.Vector3(), me3 = new T.Vector3(), v = new T.Vector3()

  // Sample the route polyline (from the courier through the route's turns) into evenly spaced motes.
  function plan(from, now) {
    plannedAt = now
    const steps = world && planRoute(world, from, [goal.x, goal.y + 3, goal.z])
    count = start = 0
    if (!steps || !steps.length) { trailGeo.setDrawRange(0, 0); return }
    const pts = [from, ...steps]
    let total = 0
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])
    const gap = Math.max(5, total / MAX)
    let s = gap * .6, run = 0
    for (let i = 1; i < pts.length && count < MAX; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      while (s <= run + len && count < MAX) {
        const f = len ? (s - run) / len : 0
        pos[count * 3] = a[0] + (b[0] - a[0]) * f; pos[count * 3 + 1] = a[1] + (b[1] - a[1]) * f; pos[count * 3 + 2] = a[2] + (b[2] - a[2]) * f
        arc[count] = s; count++; s += gap
      }
      run += len
    }
    trailGeo.attributes.position.needsUpdate = trailGeo.attributes.s.needsUpdate = true
    trailGeo.setDrawRange(0, count)
  }
  // Drop the motes behind the courier; report how far the courier is from the trail.
  function trim() {
    let best = 1e9, bi = start
    for (let i = start; i < count; i++) {
      const d = (pos[i * 3] - me3.x) ** 2 + (pos[i * 3 + 1] - me3.y) ** 2 + (pos[i * 3 + 2] - me3.z) ** 2
      if (d < best) { best = d; bi = i }
    }
    if (count) { start = Math.min(count - 1, bi + (best < 400 ? 1 : 0)); trailGeo.setDrawRange(start, count - start) }
    return Math.sqrt(best)
  }

  const fmt = d => d >= 1000 ? (d / 1000).toFixed(1) + ' km' : (d >= 100 ? Math.round(d / 10) * 10 : Math.round(d)) + ' m'

  // target: {kind:'pickup'|'drop'|'board', point:[x,y,z]} or null. me: {x,y,z,onFoot}. show: the HUD may draw.
  let now = 0 // own time: the shared clock stands still under reduced motion
  function update(dt, me, target, clock, show = true) {
    now += dt
    pillarMat.uniforms.t.value = ringMat.uniforms.t.value = trailMat.uniforms.t.value = clock
    if (!target) { pillar.visible = ring.visible = trail.visible = false; mark.hidden = true; key = ''; return }
    const L = LOOK[target.kind]
    const k = target.kind + target.point.join(',')
    goal.fromArray(target.point)
    me3.set(me.x, me.y + (me.onFoot ? 3.5 : 0), me.z)
    if (k !== key) {
      key = k; kind = target.kind
      pillarMat.uniforms.c.value.copy(L.col); pillarMat.uniforms.dir.value = L.dir
      ringMat.uniforms.c.value.copy(L.col); trailMat.uniforms.c.value.copy(L.col)
      mark.className = kind; lab.textContent = L.label; textAt = 0
      pillar.position.copy(goal); ring.position.set(goal.x, goal.y + .06, goal.z)
      count = start = 0; trailGeo.setDrawRange(0, 0)
      if (kind !== 'board') plan(me3.toArray(), now)
    }
    const dist = Math.hypot(goal.x - me.x, goal.y - me.y, goal.z - me.z)
    const flat = Math.hypot(goal.x - me.x, goal.z - me.z), dy = goal.y - me.y

    // pillar for jobs; the board has its own lamp in src/courier.js
    pillar.visible = kind !== 'board'
    grown = Math.min(RISE, grown + dt)
    const e = grown / RISE
    pillarMat.uniforms.g.value = TALL * (1 - (1 - e) ** 3) // shoots up fast, eases at the top
    pillarMat.uniforms.head.value = 1 - e
    pillarMat.uniforms.a.value = T.MathUtils.smoothstep(dist, 5, 45) // gone up close, where the ring takes over
    // ring: within 140 m, brighter once the courier stands in it
    ring.visible = kind !== 'board' && dist < 140
    if (ring.visible) {
      const inside = me.onFoot && flat < 3.2 && Math.abs(dy) < 2.5 ? 1 : 0
      ringMat.uniforms.here.value += (inside - ringMat.uniforms.here.value) * Math.min(1, dt * 6)
      ringMat.uniforms.a.value = 1 - T.MathUtils.smoothstep(dist, 90, 140)
    }
    // trail: replan if far off it (throttled); trim passed motes a few times a second
    trail.visible = kind !== 'board' && dist > NEAR_HIDE && count > 0
    if (kind !== 'board' && dist > NEAR_HIDE && now - trimAt > .25) {
      trimAt = now
      const off = count ? trim() : 1e9
      if (off > 55 && now - plannedAt > 7) plan(me3.toArray(), now)
    }

    // ── the screen mark
    mark.hidden = !show
    if (!show) return
    camera.updateMatrixWorld()
    v.set(goal.x, goal.y + 2.2, goal.z).applyMatrix4(camera.matrixWorldInverse)
    const behind = v.z > -.1
    v.applyMatrix4(camera.projectionMatrix)
    const W = innerWidth, H = innerHeight
    let x = v.x, y = -v.y
    if (behind) { x = -x; y = -y }
    const on = !behind && Math.abs(x) <= 1 && Math.abs(y) <= 1
    let px, py
    const pad = { l: 40, r: 40, t: 64, b: 150 } // clear of the help line and the bar at the bottom
    if (on) {
      px = (x + 1) / 2 * W; py = (y + 1) / 2 * H
      px = Math.min(W - pad.r, Math.max(pad.l, px)); py = Math.min(H - pad.b, Math.max(pad.t - 30, py))
    } else {
      // from the centre, along the direction to the target, to the inset rectangle
      let dx = x * W / 2, dyS = y * H / 2
      // behind the camera: pin to the side to turn toward, keeping a hint of up or down
      if (behind) { dx = (dx < 0 ? -1 : 1) * W; dyS = Math.max(-.6, Math.min(.6, y)) * H / 2 }
      const hw = W / 2 - (dx > 0 ? pad.r : pad.l), hh = H / 2 - (dyS > 0 ? pad.b : pad.t)
      const s = Math.min(hw / Math.max(Math.abs(dx), 1e-6), hh / Math.max(Math.abs(dyS), 1e-6))
      px = W / 2 + dx * s; py = H / 2 + dyS * s
      px = Math.min(W - 100, Math.max(100, px)) // room for the label beside the edge
      dirEl.style.transform = `rotate(${Math.atan2(dx, -dyS).toFixed(3)}rad)`
    }
    // keep clear of the job panel at the top left
    // and, while the Eye hunts, of its line at the top centre and the location line under it (src/eye-hunt.js)
    if (now - rectAt > .5) { // read twice a second
      rectAt = now; box = avoid ? avoid.getBoundingClientRect() : null; top = null
      const h = document.getElementById('eyehunt')
      if (h?.classList.contains('on')) {
        const a = h.getBoundingClientRect(), wl = document.getElementById('where'), b = wl && !wl.hidden ? wl.getBoundingClientRect() : a
        top = { l: Math.min(a.left, b.left), r: Math.max(a.right, b.right), b: Math.max(a.bottom, b.bottom) }
      }
    }
    if (box && box.width && px < box.right + 30 && py < box.bottom + 14) py = box.bottom + 14 + (on ? 0 : 6)
    if (top && px > top.l - 30 && px < top.r + 30 && py < top.b + 14) py = top.b + 14 + (on ? 0 : 6)
    // pinned to the bottom edge, the label goes above the pin so the chevron has room below
    const flip = !on && py > H / 2 + 20
    mark.classList.toggle('on', on)
    mark.classList.toggle('flip', flip)
    mark.classList.toggle('close', on && dist < 14)
    // the pin's centre sits on the point
    mark.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) translate(-50%,${flip ? 'calc(9px - 100%)' : '-9px'})`
    if (now - textAt > .16) {
      textAt = now
      dEl.textContent = fmt(dist)
      const steep = Math.abs(dy) > Math.max(12, flat * .35)
      const showV = Math.abs(dy) >= 6
      vEl.textContent = showV ? (dy > 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(dy)) + ' m' : ''
      vEl.className = 'v' + (dy > 0 ? ' up' : ' down') + (steep ? ' steep' : '')
    }
  }
  // a new target: the pillar shoots up from the ground into the sky
  const rise = () => { grown = 0 }
  return { update, rise, pillar, ring, trail, get points() { return count - start } }
}

// The reveal (owner's design): when a job is taken or its parcel collected, the camera leaves the
// courier, rises (straight up, stopping under any ceiling), turns to the new pillar and leans in on
// it, then hands back. About 4 s; any key or click skips. main.js freezes the glide or the walk
// while it plays, so speed and state resume exactly as they were.
export function createReveal(camera, world) {
  const m = new T.Matrix4(), p = new T.Vector3()
  let r = null
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
  function start(point) {
    const p0 = camera.position.clone(), q0 = camera.quaternion.clone()
    const tgt = new T.Vector3(point[0], point[1] + 14, point[2])
    const p1 = new T.Vector3(p0.x, p0.y + 55, p0.z)
    const hit = world?.cast(p0, p1, 1)
    if (hit) p1.y = p0.y + Math.max(0, 55 * hit.t - 3)
    m.lookAt(p1, tgt, camera.up)
    const q1 = new T.Quaternion().setFromRotationMatrix(m)
    r = { t: 0, p0, q0, p1, q1, z0: camera.zoom, z1: Math.min(3.2, Math.max(1, p1.distanceTo(tgt) / 140)) }
  }
  function apply() {
    const t = r.t
    p.lerpVectors(r.p0, r.p1, ease(t / 1.3)); camera.position.copy(p)
    camera.quaternion.slerpQuaternions(r.q0, r.q1, ease((t - .4) / 1.5))
    camera.zoom = r.z0 + (r.z1 - r.z0) * (ease((t - 1.9) / 1.1) - ease((t - 3.5) / .6))
    camera.updateProjectionMatrix()
  }
  // false once it has finished
  function step(dt) {
    if (!r) return false
    r.t += dt
    if (r.t >= 4.1) { skip(); return false }
    apply(); return true
  }
  function skip() {
    if (!r) return
    camera.zoom = r.z0; camera.updateProjectionMatrix(); r = null
  }
  return { start, step, skip, get active() { return !!r }, get t() { return r ? r.t : 0 } }
}

// Where am I (owner's request): a quiet line at the top of the screen naming the nearest place
// (atlas landmarks, stops, courier doors) and the band of the city, e.g. "Washing Lane · the floor".
// Away from any named place it gives the band alone. Checked twice a second; a change cross-fades.
const BAND = y => y < -150 ? 'the floor' : y < 150 ? 'the civic band' : 'the towers'
const WHERE_CSS = `
#where{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);pointer-events:none;display:flex;align-items:center;gap:10px;font:600 11px "Optima","Avenir Next",system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#efe6d2;text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 10px rgba(0,0,0,.6);white-space:nowrap;transition:opacity .45s ease,top .3s}
#where::before,#where::after{content:"";width:28px;height:1px;background:linear-gradient(90deg,transparent,rgba(232,165,75,.75))}
#where::after{transform:scaleX(-1)}
#where small{font:inherit;font-weight:400;color:#c9a66b;letter-spacing:.16em;text-transform:none;font-style:italic}
#where.out{opacity:0}
#where[hidden]{display:none}
#course:not([hidden]) ~ #where{top:calc(max(12px,env(safe-area-inset-top)) + 40px)}
`
export function createLocator(places) {
  const style = document.createElement('style'); style.textContent = WHERE_CSS; document.head.append(style)
  const el = document.createElement('div'); el.id = 'where'; el.setAttribute('aria-live', 'polite'); document.body.append(el)
  const list = places.filter(p => p && Array.isArray(p.point) && p.name)
  let at = -1, now = 0, shown = '', current = null, swap = 0
  const score = (p, x, y, z) => {
    const flat = Math.hypot(p.point[0] - x, p.point[2] - z), dy = Math.abs(p.point[1] - y)
    return flat < 110 && dy < 55 ? flat + dy * 1.5 : Infinity
  }
  function update(dt, me, show = true) {
    now += dt
    el.hidden = !show
    if (!show || now - at < .5) return
    at = now
    let best = null, bs = Infinity
    for (const p of list) { const s = score(p, me.x, me.y, me.z); if (s < bs) { bs = s; best = p } }
    // keep the current name unless it is out of range or another is clearly nearer
    if (current && best !== current) { const cs = score(current, me.x, me.y, me.z); if (cs < Infinity && cs < bs + 25) best = current }
    current = best
    const band = BAND(me.y)
    const text = best ? best.name + '\u0000' + band : band
    if (text === shown) return
    shown = text
    el.classList.add('out'); clearTimeout(swap)
    swap = setTimeout(() => {
      el.innerHTML = ''
      if (best) { el.append(best.name); const s = document.createElement('small'); s.textContent = '· ' + band; el.append(' ', s) }
      else { const s = document.createElement('small'); s.textContent = band.replace(/^t/, 'T'); el.append(s) }
      el.classList.remove('out')
    }, 450)
  }
  return { update, get text() { return el.textContent } }
}
