// r5-smoke (2026-12-17). Run with node test/smoke.mjs. The stacks and plumes (src/smoke.js) are added
// after collision capture, so they are never solid; this checks that every stack actually stands on
// the city (a roof under it, or a wall behind a wall pipe), nothing floats, the opening view stays
// clear, the draw-call budget holds, and the wake ring buffer starts afresh after a teleport.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {wake,WAKE_N} from '../src/smoke.js'
import {BOUNDS} from '../src/pilot.js'

const scene=new T.Scene(),u={}
const t0=performance.now()
const {world}=architecture(scene,u)
console.log('architecture ms',Math.round(performance.now()-t0))
const g=scene.getObjectByName('smoke')
assert.ok(g,'smoke group')
const sites=g.userData.sites
const kinds=[0,1,2,3].map(k=>sites.filter(s=>s.kind===k).length)
console.log('sites',sites.length,'coal/vent/signature/wall',kinds.join('/'))
assert.ok(kinds[0]>=10&&kinds[1]>=10&&kinds[2]>=3&&kinds[3]>=5,'too few sites: '+kinds)

const a=new T.Vector3(),b=new T.Vector3()
for(const s of sites){
 const at=`${s.kind} @ ${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)}`
 for(let i=0;i<3;i++)assert.ok(([s.x,s.y,s.z][i]>BOUNDS[i][0]&&[s.x,s.y,s.z][i]<BOUNDS[i][1]),'outside the flight bounds: '+at)
 assert.ok(Math.hypot(s.x,s.z+5)>30,'crowds the Terrace: '+at)
 if(s.kind<3){
  // stands on a roof: a sphere dropped from above lands on the stack's footing, facing up
  a.set(s.x,s.y+20,s.z);b.set(s.x,s.y-2,s.z)
  const h=world.cast(a,b,.2)
  assert.ok(h&&h.normal.y>.9,'no roof under '+at)
  const y=a.y+(b.y-a.y)*h.t-.2
  assert.ok(Math.abs(y-s.y)<.5,`floats ${(s.y-y).toFixed(2)} m over its roof: `+at)
 }else{
  // a wall pipe: the wall is right behind it
  a.set(s.x+s.nx*2,s.y,s.z+s.nz*2);b.set(s.x-s.nx*1.5,s.y,s.z-s.nz*1.5)
  const h=world.cast(a,b,.2)
  assert.ok(h&&h.normal.x*s.nx+h.normal.z*s.nz>.9,'no wall behind '+at)
  assert.ok(h.t*3.5-.2<2.6,'wall pipe stands off its wall: '+at)
 }
}

// Budget: stacks (one box batch), their ember halos, the puffs.
let calls=0;g.traverse(o=>{if(o.isMesh)calls++})
console.log('draw calls',calls,'puff instances',g.children.at(-1).geometry.instanceCount)
assert.ok(calls<=4,'smoke draw calls '+calls)

// Wake: stamps as it flies, and a teleport (a launch) starts a fresh trail.
const p=new T.Vector3(0,100,-200)
for(let i=0;i<60;i++){p.x+=1;wake(u,p,10+i/60)}
const live=u.wakeP.value.filter(q=>q.w>0).length
assert.ok(live>=7&&live<=WAKE_N,'wake stamps '+live)
p.x+=500;wake(u,p,11.01)
const fresh=u.wakeP.value.filter(q=>q.w>0)
assert.ok(fresh.length<=2&&fresh.every(q=>Math.abs(q.x-p.x)<1e-3),'teleport keeps an old trail')
console.log('test/smoke.mjs passed')
