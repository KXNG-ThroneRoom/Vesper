// Vesper — the courier's work (feat/courier, 2026-12-21). One shift of three jobs.
// The courier is the one person who moves between the floor, the civic band and the towers.
// Jobs come from the board on the Terrace. Each is collected and handed over on foot (land, walk
// up, E), pays money and standing with the band it served, and leaves a piece of the city's story.
// Each job has its own pressure: a sealed letter (read it or not), hot food against a clock,
// strike bills the Eye hunts for.
//
// Owns its own DOM (panel, prompt, card) and the board lamp. The way to the target (pillar, screen
// mark, trail, hand-over ring) is src/wayfinding.js. main.js calls update(dt, me) every frame and interact() on E while on foot.
import * as T from 'three'
import {guidance} from './atlas.js'
import {eyeHunt, eyeHuntHeat} from './eye.js'
import {huntHeat, huntLabel, huntCaught} from './eye-hunt.js' // feat/eye-hunt: heat, its feedback, capture without a pause
import {createWayfinding} from './wayfinding.js'

const SAVE = 'vesper.courier'
const REACH = 3.2 // metres: close enough to hand over

export const BOARD = { name: 'Courier board · the Terrace', point: [-10, -1.64, 3] }

// Pickup and drop points stand on collision ground (measured with src/foot.js groundBelow).
export const JOBS = [
  {
    id: 'letter', title: 'The sealed letter', band: 'towers', pay: 40, tip: 20,
    brief: 'A laundress on Washing Lane needs a letter carried to the Orangery, high on Halcyon. Sealed. Private.',
    pickup: { name: 'Washing Lane', who: 'Nell Garrow, laundress', point: [-100, -325, -158],
      text: 'She wipes her hands twice before she gives it to you. The wax is cheap and still soft. "Into his hand. Nobody else\'s." She does not say whose.' },
    drop: { name: 'The Orangery, Halcyon', who: 'a young man in an evening coat', point: [208, 214.62, -110],
      text: 'He takes it among the lemon trees, reads it twice and folds it very small.' },
    letter: 'You were born in the room over the copper on Washing Lane. They paid me to say you died of the fever. I have watched the lights of your tower every night for twenty-two years. I want nothing. I wanted you to know there is someone down here. — N.',
  },
  {
    id: 'supper', title: 'Hot supper', band: 'floor', pay: 30, tip: 30, limit: 150,
    brief: 'Mother Tulley\'s stall in the lower market has an order for the Solace Ballroom. Pies, hot. The kitchen door is on the ballroom prow.',
    pickup: { name: 'Lower market', who: 'Mother Tulley, pie stall', point: [-44, -118, -185],
      text: 'A crate wrapped in sacking, too hot to hold flat against you. "Kitchen door, not the front. The chef says they\'re his. Let him." She laughs.' },
    drop: { name: 'The Solace Ballroom', who: 'the chef at the kitchen door', point: [316, 350.14, -93],
      text: 'The chef lifts a cloth, breathes in, and for a moment looks like someone from the market. Then the band starts again inside and he shuts the door.' },
  },
  {
    id: 'bills', title: 'Strike bills', band: 'floor', pay: 90, tip: 0, hot: true,
    brief: 'A printer in Pump Court has a bundle for the tram driver at the Belfry Loop. Right under the clock tower. The Eye hunts anything it should not see.',
    pickup: { name: 'Pump Court', who: 'a printer in a doorway', point: [-86, -325, -154],
      text: 'Ink to the elbows. The bundle smells of it. "The Eye knows the weight of paper. Keep to the smoke and the arches. If the light finds you, keep moving."' },
    drop: { name: 'Belfry Loop', who: 'the tram driver', point: [30, -325, -353],
      text: 'He slides the bundle under his seat without looking at it, rings the bell, and the tram goes round the loop as if nothing happened. Above you, the clock strikes.' },
    lost: 'The beam holds you. A whistle somewhere below; you let go of the bundle and the bills scatter down into the street. The printer will hear of it.',
  },
]
const BANDS = { floor: 'the floor', civic: 'the civic band', towers: 'the towers' }

function load() {
  try { const s = JSON.parse(localStorage.getItem(SAVE)); if (s && typeof s.money === 'number') return s } catch {}
  return { money: 0, standing: { floor: 0, civic: 0, towers: 0 }, done: {}, story: {}, job: null }
}

const CSS = `
#job,#jobcard,#jobprompt{--i:rgba(10,13,19,.8);--iv:#efe6d2;--am:#e8a54b;--br:rgba(168,138,90,.6);font:12px "Optima","Avenir Next",system-ui,sans-serif;letter-spacing:.05em;color:var(--iv)}
#job{position:fixed;left:max(12px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));min-width:220px;max-width:min(320px,70vw);padding:8px 10px;background:var(--i);border:1px solid var(--br);border-radius:2px;line-height:1.45;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
#job .hint{opacity:.6;font-size:10px;letter-spacing:.1em;text-transform:uppercase}
#job:hover{border-color:var(--am)}
#job b{color:var(--am);font-weight:600;letter-spacing:.08em;text-transform:uppercase;font-size:11px}
#job .row{display:flex;justify-content:space-between;gap:12px}
#job .meter{height:3px;background:rgba(239,230,210,.15);margin-top:5px}
#job .meter i{display:block;height:100%;background:var(--am);transition:width .2s}
#job .meter.heat i{background:#e9eef7}
#job[hidden],#jobcard[hidden],#jobprompt[hidden]{display:none}
#jobprompt{position:fixed;left:50%;bottom:calc(max(18px,env(safe-area-inset-bottom)) + 96px);transform:translateX(-50%);padding:6px 12px;background:var(--i);border:1px solid var(--br);border-radius:2px;white-space:nowrap}
#jobprompt kbd{color:var(--am);font:inherit;font-weight:600;margin-right:6px}
#jobcard{position:fixed;inset:0;z-index:6;display:grid;place-items:center;background:rgba(5,7,11,.55);padding:16px}
#jobcard section{max-width:440px;padding:18px 20px;background:rgba(10,13,19,.94);border:1px solid var(--br);border-radius:2px;line-height:1.6}
#jobcard h2{margin:0 0 2px;font-size:15px;font-weight:600;color:var(--am);letter-spacing:.08em}
#jobcard .who{opacity:.7;margin-bottom:10px}
#jobcard p{margin:8px 0}
#jobcard .letter{font-style:italic;border-left:2px solid var(--br);padding-left:10px}
#jobcard .pay{display:grid;grid-template-columns:1fr auto;gap:2px 16px;margin:10px 0;padding-top:8px;border-top:1px solid var(--br)}
#jobcard .pay .total{color:var(--am);font-weight:600}
#jobcard .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
#jobcard button{height:34px;padding:0 12px;background:none;border:1px solid var(--br);color:var(--iv);font:inherit;cursor:pointer}
#jobcard button:hover,#jobcard button:focus-visible{border-color:var(--am);color:var(--am);outline:none}
#jobcard .board button{display:block;width:100%;text-align:left;height:auto;padding:8px 10px;margin:6px 0}
#jobcard .board small{display:block;opacity:.7}
`

export function createCourier(scene, { world, camera, onCard, onReveal } = {}) {
  const st = load()
  const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(st)) } catch {} }
  const el = (tag, id) => { const e = document.createElement(tag); if (id) e.id = id; document.body.append(e); return e }
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style)
  const panel = el('div', 'job'), prompt = el('div', 'jobprompt'), card = el('div', 'jobcard')
  panel.setAttribute('role', 'status'); card.hidden = prompt.hidden = true
  panel.title = 'Jobs (J)'; panel.onclick = () => openDispatch()
  const hint = () => '<span class="hint">' + (matchMedia('(pointer:coarse)').matches ? 'tap · jobs' : 'J · jobs') + '</span>'

  // A lamp over the board. The target's pillar and the rest of the way are src/wayfinding.js.
  const pillarMat = new T.ShaderMaterial({
    uniforms: { c: { value: new T.Color(1, .62, .25) }, t: { value: 0 }, a: { value: 1 } },
    vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 c;uniform float t,a;varying float h;void main(){float f=(1.-h)*(1.-h)*(.55+.45*sin(t*2.4-h*30.));gl_FragColor=vec4(c*f*a,1.);}',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  })
  const boardMat = pillarMat; boardMat.uniforms.c.value = new T.Color(.9, .75, .4)
  const boardLamp = new T.Mesh(new T.CylinderGeometry(.35, .35, 3.2, 12, 1, true).translate(0, 1.6, 0), boardMat)
  boardLamp.position.fromArray(BOARD.point); boardLamp.name = 'courier-board'
  scene.add(boardLamp)
  const way = camera ? createWayfinding(scene, { world, camera, avoid: panel }) : null

  const job = () => st.job && JOBS.find(j => j.id === st.job.id)
  const target = () => { const j = job(); return j ? (st.job.stage === 'pickup' ? j.pickup : j.drop) : null }
  let near = null, heatShown = 0, shownKey = null // null: the first frame (a saved job) shows nothing

  // ── cards
  function show(html, acts) {
    card.innerHTML = '<section>' + html + '<div class="acts"></div></section>'
    const box = card.querySelector('.acts')
    for (const [label, fn] of acts) {
      const b = document.createElement('button'); b.textContent = label
      b.onclick = () => { close(); fn?.() }; box.append(b)
    }
    card.hidden = false; onCard?.(true)
    card.querySelector('button')?.focus()
  }
  function close() { card.hidden = true; onCard?.(false) }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

  // The same list comes as dispatch slips wherever the courier is (J, or tap the panel); the board
  // on the Terrace keeps it too. With a job in hand, dispatch shows it and offers to cancel.
  function openBoard(title = 'Courier board', note = '') {
    const rows = JOBS.map(j => {
      const done = st.done[j.id] ? ' · done ' + st.done[j.id] + '×' : ''
      return `<button data-id="${j.id}">${esc(j.title)} · ${j.pay}${j.tip ? '+' : ''} crowns${done}<small>${esc(j.brief)}</small></button>`
    }).join('')
    show(`<h2>${title}</h2>${note ? `<p>${note}</p>` : ''}<div class="who">${st.money} crowns · standing: floor ${st.standing.floor}, civic ${st.standing.civic}, towers ${st.standing.towers}</div><div class="board">${rows}</div>`,
      [['Not now']])
    card.querySelectorAll('.board button').forEach(b => b.onclick = () => { close(); take(b.dataset.id) })
  }
  function openDispatch() {
    if (!card.hidden) return false
    const j = job()
    if (!j) { openBoard('Dispatch', 'Slips find you wherever you are. Take one and the way to it lights up.'); return true }
    const carry = st.job.stage === 'carry'
    show(`<h2>${esc(j.title)}</h2><div class="who">${carry ? 'Deliver to ' + esc(j.drop.name) : 'Collect at ' + esc(j.pickup.name)}</div><p>${esc(j.brief)}</p>`,
      [['Carry on'], ['Cancel job', confirmCancel]])
    return true
  }
  function confirmCancel() {
    const j = job(), carry = st.job.stage === 'carry'
    show(`<h2>Cancel ${esc(j.title)}?</h2><p>${carry ? `It goes back to ${esc(j.pickup.who)}, no pay. Standing with ${BANDS[j.band]} −1.` : 'Nothing collected yet, so it costs nothing.'} The job goes back on the list.</p>`,
      [['Keep the job'], ['Cancel it', cancel]])
  }
  function cancel() {
    const j = job()
    if (!j) return
    if (st.job.stage === 'carry') st.standing[j.band] = Math.max(-5, st.standing[j.band] - 1)
    st.job = null; save(); eyeHunt(null); eyeHuntHeat(0) // a hunt in progress just ends: the Eye goes back to its patrol
  }
  function take(id) {
    st.job = { id, stage: 'pickup', t: 0, heat: 0, read: false }
    save(); eyeHunt(null)
  }
  function collect() {
    const j = job()
    st.job.stage = 'carry'; st.job.t = 0; save()
    const acts = [['Take it']]
    if (j.letter) {
      acts.length = 0
      acts.push(['Keep it sealed'], ['Read it', () => {
        st.job.read = true; st.story.readLetter = true; save()
        show(`<h2>${esc(j.title)}</h2><p class="letter">${esc(j.letter)}</p><p>You press the wax back as well as you can.</p>`, [['Carry on']])
      }])
    }
    show(`<h2>${esc(j.title)}</h2><div class="who">${esc(j.pickup.who)} · ${esc(j.pickup.name)}</div><p>${esc(j.pickup.text)}</p>` +
      (j.limit ? `<p>You have ${Math.round(j.limit / 60 * 10) / 10} minutes before it goes cold.</p>` : '') +
      `<p>Deliver to <b>${esc(j.drop.name)}</b>.</p>`, acts)
  }
  function deliver() {
    const j = job(), lines = [['Fee', j.pay]]
    let tip = 0
    if (j.limit) {
      const left = Math.max(0, 1 - st.job.t / j.limit)
      tip = Math.round(j.tip * left)
      if (st.job.t > j.limit) { lines[0] = ['Fee (cold, half)', Math.round(j.pay / 2)]; tip = 0 }
      lines.push(['Tip for speed', tip])
    } else if (j.letter) {
      tip = st.job.read ? 0 : j.tip
      lines.push([st.job.read ? 'Tip (he saw the seal)' : 'Tip for discretion', tip])
    }
    const total = lines.reduce((s, l) => s + l[1], 0)
    st.money += total
    const gain = j.letter && st.job.read ? 0 : (j.hot ? 2 : 1)
    st.standing[j.band] += gain
    st.done[j.id] = (st.done[j.id] || 0) + 1
    st.job = null; save(); eyeHunt(null)
    const pay = lines.map(([k, v]) => `<span>${esc(k)}</span><span>${v}</span>`).join('') + `<span class="total">Paid</span><span class="total">${total} crowns</span>`
    const after = JOBS.every(x => st.done[x.id]) && !st.story.shiftOver
    if (after) st.story.shiftOver = true, save()
    show(`<h2>${esc(j.title)} · delivered</h2><div class="who">${esc(j.drop.who)} · ${esc(j.drop.name)}</div><p>${esc(j.drop.text)}</p><div class="pay">${pay}</div>` +
      `<div class="who">Standing with ${BANDS[j.band]} ${gain ? '+' + gain : 'unchanged'} · purse ${st.money} crowns</div>` +
      (after ? '<p>That is the shift. Three doors that never open to each other opened to you tonight. The board will have more.</p>' : ''),
      [['Back to work'], ['Next slip', openDispatch]])
  }
  // feat/eye-hunt: no card and no pause: the loss plays out in the world (src/eye-hunt.js)
  function fail(text, me) {
    const j = job()
    st.standing[j.band] = Math.max(-5, st.standing[j.band] - 1)
    st.job = null; save(); eyeHunt(null)
    huntCaught({ title: j.title + ' · lost', text, note: 'Standing with ' + BANDS[j.band] + ' −1' }, me)
  }

  // E on foot: whatever is in reach.
  function interact() {
    if (!card.hidden) return false
    if (near === 'board') { openBoard(); return true }
    if (near === 'pickup') { collect(); return true }
    if (near === 'drop') { deliver(); return true }
    return false
  }

  const v = new T.Vector3(), w = new T.Vector3()
  // me: {x,y,z,yaw, onFoot, flying, paused}
  function update(dt, me, clock) {
    boardMat.uniforms.t.value = clock
    const j = job(), tg = target()
    // a new target (job taken, parcel collected): once the card is away, show the player where it is
    const tk = j ? j.id + st.job.stage : ''
    if (tk !== shownKey && card.hidden) { if (tk && shownKey !== null) { way?.rise(); onReveal?.(tg.point) } shownKey = tk }
    way?.update(dt, me, j ? { kind: st.job.stage === 'pickup' ? 'pickup' : 'drop', point: tg.point } : { kind: 'board', point: BOARD.point }, clock, card.hidden)
    boardLamp.visible = !j
    // running clocks only while the world runs
    if (j && st.job.stage === 'carry' && !me.paused && card.hidden) {
      st.job.t += dt
      if (j.hot) {
        // the Eye: lit by the cone with a clear line of sight raises the heat; shadow cools it
        st.job.heat = huntHeat(st.job.heat, dt, me, world)
        if (st.job.heat >= 1) { fail(j.lost, me); return }
      }
    }
    if (j?.hot && st.job.stage === 'carry') eyeHunt(() => v.set(me.x, me.y + 1, me.z)); else eyeHunt(null)
    // what is in reach (on foot only)
    near = null
    const close = p => Math.hypot(me.x - p[0], me.z - p[2]) < REACH && Math.abs(me.y - p[1]) < 2.5
    if (me.onFoot) {
      if (!j && close(BOARD.point)) near = 'board'
      else if (j && st.job.stage === 'pickup' && close(j.pickup.point)) near = 'pickup'
      else if (j && st.job.stage === 'carry' && close(j.drop.point)) near = 'drop'
    }
    prompt.hidden = !near || !card.hidden
    if (near) prompt.innerHTML = '<kbd>E</kbd>' + (near === 'board' ? 'Read the courier board' : near === 'pickup' ? 'Collect from ' + esc(j.pickup.who) : 'Hand over to ' + esc(j.drop.who))
    // the panel
    if (!j) {
      panel.innerHTML = `<div class="row"><b>Courier</b>${hint()}</div><div class="row"><span>${st.money} crowns</span><span>floor ${st.standing.floor} · civic ${st.standing.civic} · towers ${st.standing.towers}</span></div><div>No job · open the slips, or the board on the Terrace</div>`
      return
    }
    const g = guidance({ point: tg.point }, me)
    const m = g.dist >= 1000 ? (g.dist / 1000).toFixed(1) + ' km' : Math.round(g.dist) + ' m'
    const vert = Math.abs(g.dy) < 4 ? 'level' : (g.dy > 0 ? 'up ' : 'down ') + Math.abs(Math.round(g.dy)) + ' m'
    const arrow = `<i style="display:inline-block;font-style:normal;color:#e8a54b;transform:rotate(${(-g.rel).toFixed(2)}rad)">↑</i>`
    let extra = ''
    if (j.limit && st.job.stage === 'carry') {
      const left = j.limit - st.job.t
      extra += `<div class="row"><span>${left > 0 ? 'Hot for' : 'Cold'}</span><span>${left > 0 ? Math.ceil(left) + ' s' : 'half fee'}</span></div><div class="meter"><i style="width:${Math.max(0, left / j.limit * 100).toFixed(0)}%"></i></div>`
    }
    if (j.hot && st.job.stage === 'carry') {
      heatShown += (st.job.heat - heatShown) * Math.min(1, dt * 8)
      extra += `<div class="row"><span>${huntLabel()}</span><span>${Math.round(heatShown * 100)}%</span></div><div class="meter heat"><i style="width:${(heatShown * 100).toFixed(0)}%"></i></div>`
    }
    panel.innerHTML = `<div class="row"><b>${esc(j.title)}</b>${hint()}</div><div>${st.job.stage === 'pickup' ? 'Collect at ' : 'Deliver to '}${esc(tg.name)}</div>` +
      `<div class="row"><span>${arrow} ${m}</span><span>${vert}</span></div>` + extra +
      (st.job.stage === 'pickup' || g.dist > 40 ? '' : '<div style="opacity:.7">Land and walk to the light</div>')
  }

  return { update, interact, openBoard, openDispatch, get state() { return st }, get way() { return way }, get busy() { return !card.hidden }, close }
}
