// feat/eye-hunt — how the Eye's hunt reads, and how being taken plays out (2026-12-21).
//
// The hunt itself (search, spotted, locked, caught) is the eye's brain in src/eye.js. This module
// is everything the courier feels of it, so src/courier.js only asks three things of it:
//   huntHeat(heat, dt, me, world)  the heat after this frame: once the eye has locked on, the cone
//                                  on him with a clear line from the lens raises it (HEAT.up s to
//                                  full); shade, or the beam off him, cools it (HEAT.down s).
//   huntLabel()                    the line for the courier panel.
//   huntCaught(lines, me)          full heat: no pause. The beam holds on the place, the bills
//                                  scatter from him, a caption comes up and the world drops into
//                                  slow motion (src/slowmo.js) until he dismisses it (E, Enter, Esc
//                                  or a click), then eases back to speed.
// main.js calls initHunt(scene) once and routes keys through huntKey(e) first.
// Top of the screen, centred, top to bottom: the atlas course line (#course, src/page.html), this
// hunt line, then the location line (#where, src/wayfinding.js). The CSS stacks them with sibling
// selectors, so initHunt must run before createLocator appends #where (main.js does). The
// wayfinding screen mark keeps clear of both while the hunt line shows.
//
// What the player sees and hears, by stage:
//   search   a small eye glyph at the top of the screen, lids narrowed, "The Eye is searching";
//            its meter is how close it is to noticing him. A low drone.
//   spotted  the glyph opens and the line reads "It has seen you"; on the tower the lids snap wide
//            and the beam swings onto him over about a second; a mechanical clack and whirr.
//   locked   "In the light": the meter is the heat, the screen's edges go cold and the drone
//            rises with it. Over HEAT.warn it pulses ("break its sight") and the red lamp flutters.
//   caught   a bell tolls; see huntCaught.
// Cost: one instanced mesh (the bills, hidden unless scattered), three DOM nodes, a few audio nodes.
import * as T from 'three'
import {eyeBeam, eyeHuntState, eyeHuntHeat, eyeCaught, eyeFrame, EYE, EYE_HUNT} from './eye.js'
import {slowmo} from './slowmo.js'

export const HEAT = { up: 3.4, down: 5, warn: EYE_HUNT.warn }
const SLOW = .3 // the world's speed while the caption is up
const BILLS = 70

const CSS = `
#eyehunt,#eyecaught{--iv:#efe6d2;--cold:#dfe8f6;--br:rgba(168,138,90,.6);font:12px "Optima","Avenir Next",system-ui,sans-serif;letter-spacing:.06em;color:var(--iv)}
#eyehunt{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);display:grid;justify-items:center;gap:3px;padding:6px 14px 7px;background:rgba(10,13,19,.72);border:1px solid rgba(223,232,246,.25);border-radius:2px;pointer-events:none;opacity:0;transition:opacity .6s,border-color .4s;min-width:190px}
#eyehunt.on{opacity:1}
#course:not([hidden]) ~ #eyehunt{top:calc(max(12px,env(safe-area-inset-top)) + 40px)}
#eyehunt.on ~ #where{top:calc(max(12px,env(safe-area-inset-top)) + 72px)}
#course:not([hidden]) ~ #eyehunt.on ~ #where{top:calc(max(12px,env(safe-area-inset-top)) + 112px)}
#eyehunt svg{width:46px;height:20px;overflow:visible}
#eyehunt .t{white-space:nowrap}
#eyehunt .m{width:100%;height:3px;background:rgba(239,230,210,.14)}
#eyehunt .m i{display:block;height:100%;width:0;background:rgba(223,232,246,.55)}
#eyehunt[data-s=spotted],#eyehunt[data-s=locked]{border-color:rgba(223,232,246,.6)}
#eyehunt[data-s=locked] .m i{background:var(--cold)}
#eyehunt.warn{animation:eyewarn .5s ease-in-out infinite alternate}
#eyehunt.warn .t{color:#fff}
@keyframes eyewarn{from{border-color:rgba(223,232,246,.45)}to{border-color:rgba(255,255,255,1);box-shadow:0 0 14px rgba(223,232,246,.35)}}
#eyeveil{position:fixed;inset:0;pointer-events:none;opacity:0;z-index:2;background:radial-gradient(ellipse at 50% 50%,rgba(205,218,242,0) 42%,rgba(210,222,245,.32) 74%,rgba(235,242,255,.78) 100%)}
#eyecaught{position:fixed;right:max(16px,5vw);bottom:calc(max(18px,env(safe-area-inset-bottom)) + 150px);transform:translateY(8px);max-width:min(380px,calc(100vw - 32px));padding:14px 18px;background:rgba(10,13,19,.9);border:1px solid var(--br);border-radius:2px;line-height:1.6;opacity:0;transition:opacity .5s,transform .5s;cursor:pointer;z-index:5}
#eyecaught.on{opacity:1;transform:none}
#eyecaught[hidden]{display:none}
#eyecaught h2{margin:0 0 4px;font-size:14px;font-weight:600;color:#e8a54b;letter-spacing:.08em}
#eyecaught p{margin:6px 0}
#eyecaught .who{opacity:.7}
#eyecaught .hint{margin-top:8px;opacity:.75}
#eyecaught kbd{color:#e8a54b;font:inherit;font-weight:600;margin-right:6px}
`
const EYE_SVG = `<svg viewBox="-23 -10 46 20" aria-hidden="true"><path d="M-21 0Q0 -15 21 0Q0 15 -21 0Z" fill="none" stroke="#dfe8f6" stroke-width="1.3"/>
<clipPath id="eyehuntclip"><path class="lid" d="M-21 0Q0 -15 21 0Q0 15 -21 0Z"/></clipPath>
<g clip-path="url(#eyehuntclip)"><circle class="iris" r="5.6" fill="none" stroke="#dfe8f6" stroke-width="1.2"/><circle class="pupil" r="2.4" fill="#dfe8f6"/></g>
<path class="arrow" d="M0 -14 L3 -10 L-3 -10Z" fill="#e8a54b" opacity="0"/></svg>`

let ui = null, bills = null, sound = null, world = null
const lineOf = { search: 'The Eye is searching', spotted: 'It has seen you', locked: 'In the light', caught: 'Taken' }

export function huntHeat(heat, dt, me, w = world) {
  const b = eyeBeam(), v = tmp.set(me.x, me.y + 1, me.z).sub(b.p)
  const d = v.length()
  // only the Eye holding him heats him: a sweep that crosses him while it searches only alerts it
  const st = eyeHuntState().state
  let lit = (st === 'locked') && d < b.reach + 2 && v.dot(b.d) / d > b.cos
  if (lit && w) { const h = w.cast(b.p, tmp2.set(me.x, me.y + 1, me.z), .01); lit = !h || h.t > .98 } // walls and roofs shade him
  heat = Math.min(1, Math.max(0, heat + (lit ? dt / HEAT.up : -dt / HEAT.down)))
  eyeHuntHeat(heat)
  return heat
}
const tmp = new T.Vector3(), tmp2 = new T.Vector3()

export function huntLabel() {
  const h = eyeHuntState()
  if (h.state === 'locked') return h.heat > HEAT.warn ? 'Held in the light · break its sight' : 'In the light · get out of sight'
  if (h.state === 'spotted') return h.sees ? 'It has seen you · get out of sight' : 'Out of its sight · stay hidden'
  if (h.state === 'caught') return 'Taken'
  return h.aware > .35 ? 'The Eye is searching · close' : 'The Eye is searching'
}

// Full heat. lines: {title, text, note}; me: where he stands (x, y, z, onFoot).
export function huntCaught(lines, me) {
  const p = new T.Vector3(me.x, me.y + 1, me.z)
  eyeCaught(p)
  eyeHuntHeat(0)
  bills?.scatter(p, me.onFoot ? me.y : null)
  sound?.cue('caught')
  if (!ui) return
  const c = ui.cap
  c.innerHTML = `<h2>${esc(lines.title)}</h2><p>${esc(lines.text)}</p>${lines.note ? `<div class="who">${esc(lines.note)}</div>` : ''}<div class="hint"><kbd>E</kbd>carry on</div>`
  c.hidden = false; void c.offsetWidth; c.classList.add('on')
  ui.capOpen = performance.now()
  slowmo.set(SLOW)
}
export function huntDismiss() {
  if (!ui || ui.cap.hidden || !ui.capOpen) return false
  ui.capOpen = 0; ui.cap.classList.remove('on')
  setTimeout(() => { if (!ui.capOpen) ui.cap.hidden = true }, 520)
  slowmo.set(1)
  return true
}
// Keys while the caption is up: E, Enter or Escape put it away (and nothing else sees that key).
export function huntKey(e) {
  if (!ui?.capOpen) return false
  const k = e.key.toLowerCase()
  if (k === 'e' || k === 'enter' || k === 'escape') { e.preventDefault(); if (!e.repeat) huntDismiss(); return true }
  return false
}
export const huntCaptionOpen = () => !!ui?.capOpen
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

export function initHunt(scene, w) {
  world = w
  if (typeof document !== 'undefined') {
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style)
    const box = document.createElement('div'); box.id = 'eyehunt'; box.setAttribute('role', 'status')
    box.innerHTML = EYE_SVG + '<div class="t"></div><div class="m"><i></i></div>'
    const veil = document.createElement('div'); veil.id = 'eyeveil'
    const cap = document.createElement('div'); cap.id = 'eyecaught'; cap.hidden = true; cap.setAttribute('role', 'alert')
    cap.onclick = () => huntDismiss()
    document.body.append(veil, box, cap)
    ui = { box, veil, cap, capOpen: 0, t: box.querySelector('.t'), m: box.querySelector('.m i'), lid: box.querySelector('.lid'),
      iris: box.querySelector('.iris'), pupil: box.querySelector('.pupil'), arrow: box.querySelector('.arrow'), shown: '', aware: 0, heat: 0 }
  }
  bills = scatterer(scene)
  sound = hum()
  eyeFrame(frame)
}

const fwd = new T.Vector3()
function frame(dt, camera, t) {
  bills?.update(dt, t, camera)
  const h = eyeHuntState(), on = h.state !== 'idle'
  sound?.update(h, slowmo.scale)
  if (!ui) return
  // the caption can't be left up for ever: it puts itself away after 20 s
  if (ui.capOpen && performance.now() - ui.capOpen > 20000) huntDismiss()
  ui.box.classList.toggle('on', on)
  ui.veil.style.opacity = on ? (Math.min(1, .3 * h.lock + .7 * h.heat) * (h.heat > HEAT.warn ? .8 + .2 * Math.sin(t * 14) : 1)).toFixed(3) : '0'
  if (!on) return
  const warn = h.state === 'locked' && h.heat > HEAT.warn
  const line = h.state === 'caught' ? lineOf.caught : huntLabel()
  if (ui.shown !== line) { ui.t.textContent = line; ui.shown = line }
  ui.box.dataset.s = h.state; ui.box.classList.toggle('warn', warn)
  // meter: how close it is to noticing him while it searches; the heat once it has him
  const k = Math.min(1, dt * 8)
  ui.aware += (h.aware - ui.aware) * k; ui.heat += (h.heat - ui.heat) * k
  const m = h.state === 'search' ? ui.aware * .6 : h.state === 'caught' ? 1 : ui.heat
  ui.m.style.width = (m * 100).toFixed(1) + '%'
  // the glyph: lids narrowed while it searches, wide once it has seen him; the pupil tightens with heat
  const open = h.state === 'search' ? .42 : 1
  ui.lid.setAttribute('transform', `scale(1 ${open})`)
  ui.pupil.setAttribute('r', (2.6 - 1.2 * h.heat).toFixed(2))
  ui.iris.setAttribute('r', (h.state === 'search' ? 5.2 : 5.8).toFixed(1))
  // where the tower is, relative to where the camera looks (a small mark over the glyph)
  if (camera) {
    camera.getWorldDirection(fwd)
    const rel = Math.atan2(EYE.x - camera.position.x, EYE.z - camera.position.z) - Math.atan2(fwd.x, fwd.z)
    const a = Math.atan2(Math.sin(rel), Math.cos(rel))
    ui.arrow.setAttribute('opacity', Math.abs(a) > .5 ? '.9' : '0')
    ui.arrow.setAttribute('transform', `rotate(${(-a * 180 / Math.PI).toFixed(1)})`)
  }
}

// ── the bills: paper thrown from his hands, tumbling slowly down through the beam
function scatterer(scene) {
  const geo = new T.PlaneGeometry(.15, .21)
  const mat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, transparent: true, opacity: 1, depthWrite: true })
  const mesh = new T.InstancedMesh(geo, mat, BILLS)
  mesh.name = 'strike-bills'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 11
  const col = new T.Color()
  for (let i = 0; i < BILLS; i++) mesh.setColorAt(i, col.setRGB(.5 + .07 * Math.random(), .46 + .06 * Math.random(), .38 + .05 * Math.random()))
  scene.add(mesh)
  const P = Array.from({ length: BILLS }, () => ({ p: new T.Vector3(), v: new T.Vector3(), q: new T.Quaternion(), ax: new T.Vector3(), spin: 0, ph: 0, rest: false }))
  const m4 = new T.Matrix4(), dq = new T.Quaternion(), one = new T.Vector3(1, 1, 1), sc = new T.Vector3()
  let age = -1, ground = null, origin = new T.Vector3()
  return {
    scatter(p, groundY) {
      age = 0; ground = groundY; origin.copy(p); mesh.visible = true
      for (const b of P) {
        const a = Math.random() * Math.PI * 2, s = .8 + Math.random() * 2.2
        b.p.copy(p).add(tmp.set((Math.random() - .5) * .5, (Math.random() - .3) * .5, (Math.random() - .5) * .5))
        b.v.set(Math.cos(a) * s, 1 + Math.random() * 3, Math.sin(a) * s)
        b.q.setFromEuler(new T.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6))
        b.ax.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize()
        b.spin = 2 + Math.random() * 6; b.ph = Math.random() * 6; b.rest = false
      }
    },
    update(dt, t, camera) {
      if (age < 0) return
      age += dt
      const life = 16, fade = age > life - 3 ? Math.max(0, (life - age) / 3) : 1
      if (age > life) { age = -1; mesh.visible = false; return }
      for (let i = 0; i < BILLS; i++) {
        const b = P[i]
        if (!b.rest) {
          // paper: gravity against a lot of drag (falls at ~1.5 m/s), a flutter side to side
          b.v.y -= 9.8 * dt
          const drag = Math.exp(-dt * 4.5)
          b.v.multiplyScalar(drag)
          b.v.x += Math.sin(t * 3.1 + b.ph) * dt * 4; b.v.z += Math.cos(t * 2.3 + b.ph * 1.7) * dt * 4
          b.p.addScaledVector(b.v, dt)
          b.q.multiply(dq.setFromAxisAngle(b.ax, b.spin * dt * (b.v.length() * .4 + .3)))
          if (ground !== null && b.p.y < ground + .02 && Math.hypot(b.p.x - origin.x, b.p.z - origin.z) < 9) {
            b.p.y = ground + .02 + i * .0004; b.rest = true
            b.q.setFromEuler(new T.Euler(-Math.PI / 2, 0, b.ph))
          }
        }
        // the ones that drift into the lens shrink away rather than fill the frame
        const near = camera ? Math.min(1, Math.max(0, (b.p.distanceTo(camera.position) - .7) / 1.3)) : 1
        m4.compose(b.p, b.q, sc.copy(one).multiplyScalar(fade * near))
        mesh.setMatrixAt(i, m4)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

// ── the hunt's sound: a low drone that rises with the heat, a clack when it sees him, a bell when
// it takes him. Its own small audio graph, made on the first cue (after the player's keys have
// unlocked audio); it slows and drops in pitch with the world.
function hum() {
  if (typeof window === 'undefined' || !(window.AudioContext || window.webkitAudioContext)) return null
  let ctx = null, out, droneG, lp, oscs = []
  function ensure() {
    if (ctx) return ctx.state !== 'closed'
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)()
      out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination)
      droneG = ctx.createGain(); droneG.gain.value = 0
      lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 2
      lp.connect(droneG); droneG.connect(out)
      for (const [f, ty] of [[49, 'sawtooth'], [49.6, 'sawtooth'], [98.3, 'triangle']]) {
        const o = ctx.createOscillator(); o.type = ty; o.frequency.value = f; o.connect(lp); o.start(); oscs.push(o)
      }
      return true
    } catch { ctx = null; return false }
  }
  const now = () => ctx.currentTime
  function noise(len) {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = ctx.createBufferSource(); s.buffer = b; return s
  }
  function env(node, at, peak, dec) { const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + .01); g.gain.exponentialRampToValueAtTime(.0001, at + dec); node.connect(g); g.connect(out); return g }
  function cue(kind, rate = 1) {
    if (!ensure()) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    const t = now()
    if (kind === 'spotted') {
      // the lids and the gimbal: a dry iron clack, a thump, a short rising whirr
      const n = noise(.12), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 3
      n.connect(bp); env(bp, t, .22, .12); n.start(t)
      const th = ctx.createOscillator(); th.frequency.setValueAtTime(90, t); th.frequency.exponentialRampToValueAtTime(42, t + .25); env(th, t, .3, .35); th.start(t); th.stop(t + .4)
      const wh = ctx.createOscillator(); wh.type = 'sawtooth'; wh.frequency.setValueAtTime(110 * rate, t + .05); wh.frequency.exponentialRampToValueAtTime(190 * rate, t + .7)
      const wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 600; wh.connect(wl); env(wl, t + .05, .05, .8); wh.start(t + .05); wh.stop(t + .9)
    } else if (kind === 'lost') {
      const wh = ctx.createOscillator(); wh.type = 'sawtooth'; wh.frequency.setValueAtTime(170, t); wh.frequency.exponentialRampToValueAtTime(95, t + .9)
      const wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 500; wh.connect(wl); env(wl, t, .04, 1); wh.start(t); wh.stop(t + 1.1)
    } else if (kind === 'caught') {
      // a bell somewhere above, slowed; and a whistle below
      const base = 82 * rate
      for (const [r, a, d] of [[1, .22, 6], [2.4, .12, 4], [3, .08, 3.2], [4.4, .05, 2.4], [5.9, .03, 1.6]]) {
        const o = ctx.createOscillator(); o.frequency.value = base * r; env(o, t, a, d); o.start(t); o.stop(t + d + .1)
      }
      const w = ctx.createOscillator(); w.frequency.setValueAtTime(2300, t + .6)
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 26; vg.gain.value = 60; vib.connect(vg); vg.connect(w.frequency)
      env(w, t + .6, .025, 1.1); w.start(t + .6); vib.start(t + .6); w.stop(t + 1.8); vib.stop(t + 1.8)
    }
  }
  return {
    cue(kind) { cue(kind, kind === 'caught' ? .8 : 1) },
    update(h, scale) {
      if (h.cue) { if (h.cue === 'spotted' || h.cue === 'lost') cue(h.cue); h.cue = null }
      const on = h.state !== 'idle'
      if (!ctx) { if (!on) return; if (!ensure()) return }
      if (on && ctx.state === 'suspended') ctx.resume().catch(() => {})
      const t = now(), heat = h.heat, warn = Math.max(0, (heat - HEAT.warn) / (1 - HEAT.warn))
      const g = on ? .02 + .06 * h.lock + .1 * heat : 0
      droneG.gain.setTargetAtTime(g * (warn > 0 ? .75 + .25 * Math.sin(t * 18) : 1), t, .12)
      lp.frequency.setTargetAtTime(200 + 900 * heat + 250 * h.lock, t, .15)
      const det = -900 * (1 - scale) + 400 * heat
      for (const o of oscs) o.detune.setTargetAtTime(det, t, .2)
    },
  }
}
