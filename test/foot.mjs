// On-foot checks (feat/courier). node test/foot.mjs
// A. Authored starts: stand, walk 8 headings, never pass through geometry.
// C. Browser (built index.html): F on the terrace, the rail holds, Space leaps into a glide, sink and
//    F lands, walk on. Skipped with --node.
// B. Anywhere: drop the courier from the air over a grid of the city; it must land on flat ground or
//    keep falling to the floor, never tunnel through a surface; then walk and leap into a glide.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'
import {createFoot,groundBelow,HIP,canLaunch,findLaunch} from '../src/foot.js'
import {AREAS,clearForGlider} from '../src/walk.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
scene.updateMatrixWorld(true)
const foot=createFoot(world)
const clear=(p,y)=>findLaunch(world,p,y)
const chest=f=>new T.Vector3(f.x,f.y+1.0,f.z)
let tunnels=0
function run(seconds,input,onEvent){
  let prev=chest(foot.feet)
  for(let i=0;i<seconds*60;i++){
    const ev=foot.update(1/60,typeof input==='function'?input(i):input,clear)
    const c=chest(foot.feet)
    if(c.distanceTo(prev)>1e-4&&world.cast(prev,c,.05)){tunnels++;console.log("tunnel",foot.state,prev.toArray().map(v=>v.toFixed(2)).join(","),"->",c.toArray().map(v=>v.toFixed(2)).join(","),JSON.stringify(world.cast(prev,c,.05)))}
    prev=c
    if(ev&&onEvent&&onEvent(ev,i))return ev
  }
}

// A
for(const a of AREAS){
  for(let h=0;h<8;h++){
    foot.enter(new T.Vector3(...a.start),0,{camYaw:h*Math.PI/4})
    assert.equal(foot.state,'ground',a.id+' start not on ground')
    run(12,{forward:1,run:true})
  }
  console.log(a.id,'ok, ended',foot.state,foot.feet.toArray().map(v=>v.toFixed(1)).join(','))
}
assert.equal(tunnels,0,'walker passed through geometry on authored streets')

// B
const pilot=createPilot(new T.PerspectiveCamera(),new T.Group(),world)
const stats={drops:0,landed:0,floor:0,walked:0,glide:0,leapFail:0,stuck:0}
const spots=[]
for(let x=-400;x<=400;x+=40)for(let z=-800;z<=40;z+=40){
  // Start above the city at a random height in the flight band; fall from just above the first hit.
  const top=new T.Vector3(x,700,z),g=groundBelow(world,top,1100)
  if(!g)continue
  stats.drops++
  foot.enter(new T.Vector3(x,g.y+6,z),0,{air:true})
  const ev=run(6,{},e=>e==='landed')
  if(ev!=='landed'){stats.stuck++;continue}
  stats.landed++
  if(foot.feet.y<-320)stats.floor++
  const start=foot.feet.clone()
  // Walk forward for 3 s; walking off an edge is allowed (falls, then may glide).
  let glided=false
  run(3,{forward:1},e=>{if(e==='glide'){glided=true;return true}})
  if(foot.feet.distanceTo(start)>2)stats.walked++
  if(foot.state==='ground'&&!glided){
    // Leap: jump, then ask for the cape near the top.
    foot.update(1/60,{jump:true},clear)
    const e2=run(1.5,i=>({glide:foot.state==='air'&&foot.vel.y<2.5}),e=>e==='glide')
    if(e2==='glide'){
      const f=foot.feet
      if(pilot.launchFrom(foot.glideAt,foot.yaw,.12))stats.glide++
      else stats.leapFail++
    }else stats.leapFail++
  }else if(glided)stats.glide++
  spots.push([x,z,+g.y.toFixed(1)])
}
console.log(JSON.stringify(stats))
console.log('tunnels',tunnels)
assert.equal(tunnels,0,'courier passed through geometry somewhere in the city')
assert.ok(stats.landed/stats.drops>.95,'too many drops never landed')
assert.ok(stats.glide/stats.landed>.5,'too few spots let the courier take off again')
if(process.argv.includes('--node')){console.log('foot ok');process.exit(0)}
const {chromium}=await import('playwright-core')
const {startServer}=await import('../serve.mjs')
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']})
const page=await browser.newPage({viewport:{width:1280,height:760}})
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto(srv.url+'/index.html');await page.waitForSelector('canvas[data-ready]',{timeout:60000})
await page.waitForTimeout(1500)
const shot=n=>page.screenshot({path:'after/foot-'+n+'.jpg',quality:70})
const st=()=>page.evaluate(()=>document.getElementById('view').dataset.walk||'-')
await page.keyboard.press('f');await page.waitForTimeout(1200);await shot('1-terrace-foot');assert.match(await st(),/^ground /,'F did not put the courier on foot')
await page.keyboard.down('w');await page.keyboard.down('Shift');await page.waitForTimeout(1500);await shot('2-running');assert.ok(+(await st()).split(' ')[1].split(',')[2]>=-2.8,'ran through the terrace rail')
await page.keyboard.up('Shift');await page.keyboard.up('w')
await page.keyboard.press('Space');await page.waitForTimeout(250);await shot('3-leap');await page.waitForTimeout(700);assert.equal(await page.locator('#glide').textContent(),'Pause','leap did not open into a glide')
await page.waitForTimeout(2000);await shot('4-glide')
for(let i=0;i<16;i++){await page.keyboard.down('q');await page.waitForTimeout(500);await page.keyboard.up('q');await page.keyboard.press('f');await page.waitForTimeout(150);const s1=await st();if(s1!=='-'){console.log('landed after',i,s1);break}}
await page.waitForTimeout(2000);await shot('5-landed');assert.match(await st(),/^ground /,'did not land');assert.ok(!/No room/.test(await page.locator('#help').textContent()),'stale no-room hint')
await page.keyboard.down('w');await page.waitForTimeout(1500);await page.keyboard.up('w');await shot('6-walk');console.log('6',await st())
assert.deepEqual(errors,[],'page errors')
await browser.close();srv.close?.()
console.log('foot ok');process.exit(0)
