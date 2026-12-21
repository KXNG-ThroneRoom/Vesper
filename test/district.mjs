// World checks (2026-12-15). Run with node test/district.mjs.
// Measures the tallest modelled geometry (outskirts included), proves manual flight can
// rise well clear of it and come back down, exercises held lift/sink in a tight shaft,
// and checks every supplied stop is collision-clear open air within the soft bounds.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot,BOUNDS} from '../src/pilot.js'
import {stops} from '../src/stops.js'
import {WICK,MARKET_END,MARKET_PATH} from '../src/spine.js'

const scene=new T.Scene()
const {world,south}=architecture(scene,{})
scene.updateMatrixWorld(true)

// 1. Tallest modelled point: every box top and painted-quad vertex, outskirts and south included.
const m=new T.Matrix4(),v=new T.Vector3()
let top=-Infinity,at=null
scene.traverse(o=>{
  if(o.isInstancedMesh&&o.geometry.type==='BoxGeometry')for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);const e=m.elements,y=e[13]+Math.hypot(e[4],e[5],e[6])/2
    if(y>top){top=y;at=[e[12],e[14]]}}
  else if(o.isMesh&&o.geometry.getAttribute('tint')){const p=o.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(v.y>top){top=v.y;at=[v.x,v.z]}}}
})
const soft=BOUNDS[1][1]-BOUNDS[1][2]
console.log(`tallest modelled point y=${top.toFixed(1)} at x=${at[0].toFixed(0)} z=${at[1].toFixed(0)}; soft ceiling ${soft}, margin ${(soft-top).toFixed(0)} m`)
assert.ok(soft-top>=80,'Soft ceiling must clear the tallest spire generously')

for(const [x,y] of[[-72,-118],[-78,-118],[-78,-320],[-70,-320]]){const h=world.cast(new T.Vector3(x,y,-125.5),new T.Vector3(x,y,-170),.05)
  console.log(`north face from x=${x} y=${y}:`,h?(-125.5-44.5*h.t).toFixed(2):'none')}
// 2. Stops: open air in every direction for the glider's body, inside the soft bounds.
const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
for(const s of stops){
  assert.ok(s.id&&s.name&&s.note&&s.point.length===3,'Malformed stop '+s.id)
  const p=new T.Vector3(...s.point)
  for(const d of dirs){const h=world.cast(p,p.clone().add(new T.Vector3(...d).multiplyScalar(4)),2.4)
    assert.ok(!h,`Stop ${s.id} blocked toward ${d}`)}
  // The abyss floor sits inside the low soft margin by design; there, require the hard bound.
  BOUNDS.forEach(([lo,hi,mg],k)=>assert.ok(s.point[k]>lo+(k===1?4:mg)&&s.point[k]<hi-mg,`Stop ${s.id} outside soft bounds`))
}
console.log(`${stops.length} stops clear: ${stops.map(s=>s.id+'@'+s.point[1]).join(', ')}`)

// A pilot placed at a pose through follow(), then flown manually.
function place(point,yaw=0){
  const camera=new T.PerspectiveCamera(60,1.6,.24,4600),bird=new T.Group()
  const pilot=createPilot(camera,bird,world)
  // follow() refuses a blocked hop, so walk in through known-open air: the express corridor,
  // up its clear column, across above the roofs, then straight down the target column.
  const [x,y,z]=point
  for(const p of[[0,-10,-110],[0,330,-110],[x,330,z],point])
    assert.ok(pilot.follow(1/60,{point:new T.Vector3(...p),speed:20,pitch:0,yaw,bank:0}),'Could not place pilot at '+p)
  return {pilot,bird,camera}
}
// Swept-body check between frames: the glider may slide along things but never pass through.
function fly(rig,seconds,input,fps=30,each=()=>{}){
  const prev=new T.Vector3()
  for(let i=0;i<seconds*fps;i++){
    prev.copy(rig.bird.position)
    rig.pilot.update(1/fps,input)
    const hit=world.cast(prev,rig.bird.position,1.6)
    assert.ok(!hit,`Passed through geometry near ${rig.bird.position.toArray().map(Math.round)}`)
    assert.ok(rig.camera.position.distanceTo(rig.bird.position)>.5,'Camera collapsed')
    if(each(rig.bird.position,i/fps))return i/fps
  }
  return seconds
}

// 3. Ascent in open air over the terrace corridor: hold lift with a gentle turn, at 30 and 10 fps.
for(const fps of[30,10]){
  const rig=place([0,-10,-160],0)
  let peak=-Infinity
  const t=fly(rig,150,{turn:.35,vertical:1},fps,p=>{peak=Math.max(peak,p.y);return p.y>top+60})
  console.log(`${fps} fps: lift reached y=${peak.toFixed(0)} (spire+${(peak-top).toFixed(0)}) in ${t.toFixed(1)} s`)
  assert.ok(peak>top+60,'Manual lift could not clear the tallest spire')
  // keep holding: the soft ceiling stops the climb without a jolt
  let hi=-Infinity;fly(rig,60,{turn:.35,vertical:1},fps,p=>{hi=Math.max(hi,p.y)})
  assert.ok(hi<BOUNDS[1][1],'Crossed the hard ceiling')
  console.log(`  held at ceiling: max y=${hi.toFixed(0)} (bound ${BOUNDS[1][1]})`)
  // and back down to the terrace streets with sink plus pitch-down
  const down=fly(rig,200,{turn:.35,vertical:-1},fps,p=>p.y<0)
  assert.ok(rig.bird.position.y<0,'Could not sink back below the terrace')
  console.log(`  sank back below terrace in ${down.toFixed(1)} s`)
}

// 4. Tight shaft beside the Wick: brake and hold lift, then sink; slides but never tunnels.
{const rig=place([WICK.x+11,-250,WICK.z-14],Math.PI/2)
  const y0=rig.bird.position.y
  fly(rig,25,{vertical:1,brake:true})
  const y1=rig.bird.position.y
  fly(rig,25,{vertical:-1,brake:true})
  console.log(`shaft: rose ${(y1-y0).toFixed(0)} m then sank to y=${rig.bird.position.y.toFixed(0)} without passing through`)
  assert.ok(y1-y0>60,'Lift stalled in the shaft')}

// 5. Untouched input still glides normally (vertical absent = old behaviour).
{const rig=place([0,-10,-160]);const y=rig.bird.position.y;fly(rig,2,{})
  assert.ok(rig.bird.position.y<=y+1,'Neutral input should not lift')}

// 6. The market bridge's line is not cutting through standing buildings.
for(let L=0;L<MARKET_PATH.length-1;L++){
  const s=new T.Vector3(...MARKET_PATH[L]).setY(-117.3),e=new T.Vector3(...MARKET_PATH[L+1]).setY(-117.3)
  const h=world.cast(s.clone().lerp(e,.08),e.clone().lerp(s,.08),.6)
  console.log(`market bridge leg ${L}`,h?`touches geometry at ${(h.t*100).toFixed(0)}%`:'clear')
  assert.ok(!h,'Market bridge cuts through a building')}
// What does the market end meet? Distance to the nearest solid toward the market point.
{const e=new T.Vector3(...MARKET_END).setY(-117),h=world.cast(e,new T.Vector3(-48,-117,-181),.3)
  console.log('market end to market point',h?`meets geometry after ${(h.t*e.distanceTo(new T.Vector3(-48,-117,-181))).toFixed(1)} m`:'open')}
{const e=new T.Vector3(...MARKET_END),h=world.cast(e,e.clone().setY(-325),.3)
  console.log('below market end: surface at y',h?(e.y-h.t*(e.y+325)).toFixed(1):'ground')}
// 7. r8: the south skyline collides only while it is drawn (main.js binds world.southSolid.follow to
// it). Behind the terrace, its foundation stops a cast while shown and lets it through while hidden.
// It is switched on only by a launch or a walk, so nothing that starts there may sit inside it.
{
  const gate=world.southSolid,cast=(a,b,r)=>world.cast(new T.Vector3(...a),new T.Vector3(...b),r)
  const shown={visible:true},hidden={visible:false}
  gate.follow=shown;const on=cast([0,-100,20],[0,-100,8],.5)
  gate.follow=hidden;const off=cast([0,-100,20],[0,-100,8],.5)
  console.log('south foundation behind the terrace: shown',on?'solid':'open','; hidden',off?'solid':'open')
  assert.ok(on&&!off,'South skyline collision does not follow its visibility')
  assert.ok(south&&gate.follow===hidden,'no south group')
  const {AREAS}=await import('../src/walk.js'),{district}=await import('../src/district.js')
  const starts=[[district.launch,2.4,'launch']]
  for(const a of AREAS){starts.push([[a.start[0],a.start[1]+1,a.start[2]],.32,a.id+' start']);if(a.takeoff)starts.push([a.takeoff,2.4,a.id+' takeoff'])}
  const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
  for(const [p,r,name] of starts){
    const hits=f=>{gate.follow={visible:f};return dirs.some(d=>cast(p,p.map((v,k)=>v+d[k]*.3),r))}
    assert.ok(!(hits(true)&&!hits(false)),name+' lies inside the south skyline')
  }
  gate.follow=null
  console.log('south skyline: clear of the launch and every walk start and takeoff')
}
console.log('District checks passed.')
