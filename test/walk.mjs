// Walking checks (2026-12-16). node test/walk.mjs [--node]
// A. Collision world: every area start stands on ground, long walks in eight headings never leave
//    the footprint, never fall off an edge and never pass through geometry; walls stop the walker.
// B. Takeoff: the chosen street takeoff is glider-clear, and a TEST SHIM for the flight team's
//    pilot.launchFrom (it is not in this copy's pilot) proves the pilot flies away from it cleanly.
// C. Browser (built Vesper.html, desktop + touch): F / Walk / Places, WASD, look, Space takeoff,
//    walking requested mid-flight, frames to after/walk-*.jpg, no page errors.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'
import {createWalk,AREAS,EYE,clearForGlider,nearby,inside} from '../src/walk.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
scene.updateMatrixWorld(true)
const walk=createWalk(world)
const eye=f=>new T.Vector3(f.x,f.y+EYE,f.z)
const chest=f=>new T.Vector3(f.x,f.y+1.0,f.z)

for(const a of AREAS){
  walk.enter(a)
  const g=walk.ground(a.start[0],a.start[1],a.start[2])
  assert.ok(g!==null,a.id+' start has no ground')
  let worst=0,steps=0,far=0
  for(let h=0;h<8;h++){
    walk.enter(a,{yaw:h*Math.PI/4})
    let prev=chest(walk.feet),y0=walk.feet.y
    for(let i=0;i<60*40;i++){                 // 40 s per heading at 60 fps, running
      walk.update(1/60,{forward:1,run:i%400<200,turn:i%600<30?1:0})
      const f=walk.feet
      assert.ok(inside(a,f.x,f.z),a.id+' left footprint')
      const c=chest(f)
      if(c.distanceTo(prev)>1e-4)assert.ok(!world.cast(prev,c,.05),a.id+' passed through geometry at '+c.toArray().map(v=>v.toFixed(1)))
      worst=Math.max(worst,Math.abs(f.y-y0));prev=c;steps++
      far=Math.max(far,Math.hypot(f.x-a.start[0],f.z-a.start[2]))
    }
  }
  console.log(`${a.id}: ${steps} steps, height range ${worst.toFixed(2)} m, reached ${far.toFixed(0)} m from start`)
  assert.ok(far>8,a.id+' walker barely moved')
}
// Walls: from the terrace start, walk straight at the parapet (south, yaw π... the view faces -z).
const terrace=AREAS[0];walk.enter(terrace,{yaw:0})
for(let i=0;i<600;i++)walk.update(1/60,{forward:1,run:true})
console.log('terrace parapet stop z',walk.feet.z.toFixed(2),'blocked',walk.blocked)
assert.ok(walk.feet.z>=terrace.box[2]&&walk.blocked)

// B. Takeoff + launchFrom shim.
for(const a of AREAS.filter(a=>!a.terrace)){
  walk.enter(a)
  // Survey: clear takeoff points over the footprint, nearest the start first.
  const found=[]
  for(let x=a.box[0];x<=a.box[1];x+=4)for(let z=a.box[2];z<=a.box[3];z+=4)for(const y of[-312,-306,-300])
    for(let k=0;k<8;k++)if(clearForGlider(world,[x,y,z],k*Math.PI/4)){found.push([Math.hypot(x-a.start[0],z-a.start[2],y+323),x,y,z,k]);break}
  found.sort((p,q)=>p[0]-q[0]);console.log(a.id,'clear takeoffs',found.length,'nearest',JSON.stringify(found.slice(0,4)))
  const t=walk.takeoff((p,y)=>clearForGlider(world,p,y))
  assert.ok(t,a.id+' has no safe takeoff')
  assert.ok(clearForGlider(world,t.at,t.yaw),a.id+' takeoff not clear')
  if(a.takeoff)assert.ok(clearForGlider(world,a.takeoff,a.takeoffYaw??a.yaw),a.id+' authored takeoff not clear')
  // Shim: launchFrom(pos,yaw,pitch) = place the pilot there (collision bypassed for that one placement).
  let bypass=false
  const shimWorld={...world,cast:(p,q,r)=>bypass?null:world.cast(p,q,r)}
  const root=new T.Object3D(),cam=new T.PerspectiveCamera()
  const pilot=createPilot(cam,root,shimWorld)
  bypass=true;pilot.follow(0,{point:new T.Vector3(...t.at),speed:9,pitch:0,yaw:t.yaw,bank:0});bypass=false
  let prev=root.position.clone(),hits=0
  const start=prev.clone()
  for(let i=0;i<60*6;i++){pilot.update(1/60,{});const p=root.position;if(world.cast(prev,p,.3))hits++;prev=p.clone()}
  console.log(`${a.id} takeoff at ${t.at.map(v=>v.toFixed(1))} yaw ${t.yaw.toFixed(2)}: flew ${start.distanceTo(prev).toFixed(0)} m in 6 s, ${hits} contacts`)
  assert.equal(hits,0);assert.ok(start.distanceTo(prev)>30)
}
assert.equal(nearby(new T.Vector3(0,0,-10)).id,'terrace')
assert.equal(nearby(new T.Vector3(0,-300,-40)).id,'quarter')
assert.equal(nearby(new T.Vector3(300,200,-500)),null)
// Crescent diagnostics: what lies east of the start at knee and chest height, and the ground there.
for(const k of[.62,1.3]){const h=world.cast(new T.Vector3(171,11.11+k,-260),new T.Vector3(183,11.11+k,-260),.32);console.log('crescent east cast',k,h?(171+12*h.t).toFixed(2)+' n '+h.normal.toArray().map(v=>v.toFixed(2)):'clear')}
console.log('crescent ground x171..181',[171,172,173,174,175,176,178,180].map(x=>walk.ground(x,11.11,-260)?.toFixed(2)).join(' '))
// Crescent: the rondel's north lane (r 11.45) stays out of reach; the walker never nears it.
{const c=AREAS.find(a=>a.id==='crescent');let close=99
 for(let h=0;h<16;h++){walk.enter(c,{yaw:h*Math.PI/8});for(let i=0;i<1200;i++){walk.update(1/60,{forward:1,run:true});const f=walk.feet
   const r=Math.hypot(f.x-174,f.z+262);if(f.z<-262)close=Math.min(close,11.45-r)}}
 console.log('crescent: closest approach to the cab lane',close.toFixed(2),'m');assert.ok(close>1.8)}
console.log('node checks passed')

// C. Browser. feat/courier replaced the first-person walk in the game with third person anywhere
// (src/foot.js); its browser checks live in test/foot.mjs. Run this part only against the old mode.
if(!process.argv.includes('--first-person')){console.log('walk ok (browser part: see test/foot.mjs)');process.exit(0)}
const {chromium}=await import('playwright-core')
const {pathToFileURL}=await import('node:url')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu']})
const state=async p=>(await p.getAttribute('canvas','data-walk'))||''
try{
 for(const phone of [false,true]){
  const p=await browser.newPage({viewport:phone?{width:390,height:800}:{width:1180,height:760},hasTouch:phone})
  const errors=[],tag=phone?'phone':'desktop'
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,130))})
  p.on('request',r=>{const u=r.url();if(!/^(file|blob|data):/.test(u))errors.push('external '+u)})
  await p.goto(pathToFileURL('Vesper.html').href);await p.waitForSelector('canvas[data-ready]')
  const snap=s=>p.screenshot({path:`after/walk-${tag}-${s}.jpg`,quality:82})
  const tap=s=>phone?p.tap(s):p.click(s)
  // Terrace: Walk button, a few steps, a look up.
  if(phone)await tap('#walk');else await p.keyboard.press('f')
  await p.waitForTimeout(1200)
  assert.match(await state(p),/^terrace/,'Walk button did not start walking')
  const s0=await state(p)
  if(phone){await p.dispatchEvent('#right','pointerdown');await p.waitForTimeout(500);await p.dispatchEvent('#right','pointerup')
    assert.ok(await p.isVisible('#stroll'),'touch pad hidden')}
  else{await p.keyboard.down('d');await p.waitForTimeout(900);await p.keyboard.up('d')}
  await p.waitForTimeout(400);await snap('terrace')
  assert.notEqual(await state(p),s0,'did not move on the terrace')
  // Old Quarter via Places.
  await p.selectOption('#places','w:quarter');await p.waitForTimeout(1300)
  assert.match(await state(p),/^quarter/)
  await snap('quarter-0')
  const q0=await state(p)
  if(phone){await p.dispatchEvent('#ahead','pointerdown')}else await p.keyboard.down('w')
  for(let i=1;i<=3;i++){await p.waitForTimeout(1400);await snap('quarter-'+i)}
  if(phone)await p.dispatchEvent('#ahead','pointerup');else await p.keyboard.up('w')
  assert.notEqual(await state(p),q0,'did not walk in the Old Quarter')
  if(!phone){await p.keyboard.down('ArrowUp');await p.waitForTimeout(1100);await p.keyboard.up('ArrowUp')}
  else{await p.mouse.move(195,300);await p.mouse.down();await p.mouse.move(195,560,{steps:8});await p.mouse.up()}
  await p.waitForTimeout(500);await snap('quarter-up')
  const pitch=Number((await state(p)).split(' ')[3])
  console.log(tag,'quarter',await state(p))
  assert.ok(pitch>.3,'look up failed')
  // Space / Glide takes off. With the dive pilot's real launchFrom, this launches from the Quarter takeoff.
  if(phone)await tap('#glide');else await p.keyboard.press('Space')
  await p.waitForTimeout(700);await snap('takeoff')
  assert.equal(await p.textContent('#glide'),'Pause');assert.equal(await state(p),'')
  const note=await p.textContent('#help');console.log(tag,'takeoff help:',note)
  // Walk requested from the air near the Old Quarter sets down at the nearest supported area.
  await p.waitForTimeout(600)
  if(phone)await tap('#walk');else await p.keyboard.press('f')
  await p.waitForTimeout(1300)
  assert.match(await state(p),/^quarter/,'mid-flight walk did not set down on a supported area')
  // The Crescent: arrive facing the Garnet, stroll toward it, then Space / Glide.
  await p.selectOption('#places','w:crescent');await p.waitForTimeout(1300)
  assert.match(await state(p),/^crescent/);await snap('crescent-0')
  if(phone)await p.dispatchEvent('#ahead','pointerdown');else await p.keyboard.down('w')
  await p.waitForTimeout(2200);await snap('crescent-1')
  if(phone)await p.dispatchEvent('#ahead','pointerup');else await p.keyboard.up('w')
  await p.waitForTimeout(600);await snap('crescent-2');console.log(tag,'crescent',await state(p))
  assert.ok(Number((await state(p)).split(' ')[1].split(',')[0])>173,'did not walk toward the Garnet')
  if(phone)await tap('#glide');else await p.keyboard.press('Space')
  await p.waitForTimeout(500);assert.equal(await p.textContent('#glide'),'Pause');await snap('crescent-takeoff')
  // R returns to the standing view.
  if(phone)await tap('#home');else await p.keyboard.press('r')
  await p.waitForTimeout(300);assert.equal(await state(p),'')
  console.log(tag,'errors',errors);assert.equal(errors.length,0)
  await p.close()
 }
}finally{await browser.close()}
console.log('walk browser checks passed')
