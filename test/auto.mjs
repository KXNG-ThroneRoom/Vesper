// Auto fly long-flight check. Run with node test/auto.mjs (technical director, 2026-12-15).
// Several long seeded flights at 10, 30 and 60 fps: numeric stability, district bounds,
// progress and variety, camera, wall contact, CPU budget, and jump-free entry and takeover.
// Flaneur pass (auto, 2026-12-15): also vertical coverage (abyss to sky), atlas places visited,
// facade skims, sharp turns, and how often the view centre is a near blank wall.
import {strict as assert} from 'node:assert'
import {writeFileSync,mkdirSync} from 'node:fs'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'
import {nightFlight} from '../src/night-flight.js'
import {autoFly} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
let casts=0
const report=[],fails=[]
const finite=(...v)=>v.every(Number.isFinite)
const BOX={x:[-300,300],y:[-320,830],z:[-620,60]} // the district, inside the pilot's soft bounds (ceiling 775)
const places=mergePlaces(stops)
// Lit detail: lamps (halo instances) and lit windows, bucketed in 14 m cells.
scene.updateMatrixWorld(true)
const lit=new Map(),cell=(x,y,z)=>Math.floor(x/14)+','+Math.floor(y/14)+','+Math.floor(z/14)
{const v=new T.Vector3();scene.traverse(o=>{if(!o.isMesh)return;const g=o.geometry,cr=g.getAttribute('centerRadius'),pane=g.getAttribute('paneId')
 if(cr)for(let i=0;i<cr.count;i++){v.set(cr.getX(i),cr.getY(i),cr.getZ(i)).applyMatrix4(o.matrixWorld);const k=cell(v.x,v.y,v.z);lit.set(k,(lit.get(k)||0)+3)}
 if(pane){const q=g.getAttribute('position');for(let i=0;i<q.count;i+=6)if(pane.getZ(i)>=1){v.set((q.getX(i)+q.getX(i+2))/2,(q.getY(i)+q.getY(i+2))/2,(q.getZ(i)+q.getZ(i+2))/2).applyMatrix4(o.matrixWorld);const k=cell(v.x,v.y,v.z);lit.set(k,(lit.get(k)||0)+1)}}})}
const litNear=p=>{let s=0;const x=Math.floor(p.x/14),y=Math.floor(p.y/14),z=Math.floor(p.z/14);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)s+=lit.get((x+a)+','+(y+b)+','+(z+c))||0;return s}
const FAN=[];for(const u of [-.45,-.22,0,.22,.45])for(const w of [-.25,0,.25])FAN.push([u,w])
const AX=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(a=>new T.Vector3(...a))

// Perturbation (robust by design, not tuned to today's geometry): extra solid blocks scattered
// through the district, including a tall "upper city" east of the terrace, stand in for geometry
// other teams will add. The baked graph knows nothing of them; only run-time casts do.
function perturbed(seed){
 let s=seed>>>0||1;const rnd=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 const keep=[[0,0,-10],[0,-10,-59],[0,-21,-114]],boxes=[]
 const add=(x,y,z,w,h,d)=>{const b=[x-w/2,y-h/2,z-d/2,x+w/2,y+h/2,z+d/2];if(keep.some(k=>k.every((v,i)=>v>b[i]-30&&v<b[i+3]+30)))return;boxes.push(b)}
 for(let i=0;i<45;i++)add(-150+400*rnd(),-300+700*rnd(),-470+440*rnd(),12+50*rnd(),12+60*rnd(),12+50*rnd())
 for(let i=0;i<10;i++)add(100+150*rnd(),200+360*rnd(),-400+300*rnd(),20+30*rnd(),40+120*rnd(),20+30*rnd())
 const n=new T.Vector3()
 return {boxes,cast(a,b,r){
  let best=world.cast(a,b,r)
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,o=[a.x,a.y,a.z],u=[dx,dy,dz]
  for(const q of boxes){
   let t0=0,t1=best?best.t:1,ax=-1,inside=true
   for(let k=0;k<3&&t0<=t1;k++){
    const lo=q[k]-r,hi=q[k+3]+r
    if(o[k]<lo||o[k]>hi)inside=false
    if(Math.abs(u[k])<1e-9){if(o[k]<lo||o[k]>hi)t0=2;continue}
    let e=(lo-o[k])/u[k],f=(hi-o[k])/u[k];if(e>f)[e,f]=[f,e]
    if(e>t0){t0=e;ax=k}if(f<t1)t1=f
   }
   if(inside||ax<0||t0>t1)continue
   n.set(0,0,0).setComponent(ax,u[ax]>0?-1:1)
   best={t:t0,normal:n.clone()}
  }
  return best}}
}

function flight({fps,aspect,seed,seconds,entry,perturb=0,jitter=0}){
 const camera=new T.PerspectiveCamera(60,aspect,.24,4600),bird=new T.Group()
 const solid=perturb?perturbed(perturb):world
 const counted={cast:(a,b,r)=>{casts++;return solid.cast(a,b,r)}}
 const pilot=createPilot(camera,bird,counted),dt=1/fps
 let auto
 const prev=new T.Vector3()
 // Entry: from the terrace, after a manual glide, or during night flight.
 if(entry==='manual')for(let i=0;i<4*fps;i++)pilot.update(dt,{turn:.3,climb:-.1})
 // Jittered entry: a seeded few seconds of manual wandering first, so starts differ.
 if(jitter){let s=jitter;const rnd=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
  for(let leg=0;leg<3;leg++){const turn=rnd()*2-1,climb=rnd()*1.2-.7,vertical=rnd()<.3?(rnd()<.5?-1:1):0
   for(let i=0;i<(1+5*rnd())*fps;i++)pilot.update(dt,{turn,climb,vertical})}}
 if(entry==='night'){const g=nightFlight();for(let i=0;i<20*fps;i++)pilot.follow(dt,g(dt))}
 prev.copy(bird.position)
 auto=autoFly(counted,{seed,fresh:entry==='terrace'})
 pilot.update(dt,auto.steer(dt,bird.position,pilot.yaw,pilot.pitch))
 const entryJump=bird.position.distanceTo(prev)
 assert.ok(entryJump<60*dt+1,`entry jump ${entryJump.toFixed(2)} m (${entry})`)

 const cells=new Set(),targets=new Set(),window=[]
 let skim=0,blank=0,near=0,samples=0,sharp=0,lastBank0=pilot.bank
 const rates=[],bands=[0,0,0,0,0],visited=new Set(),tmp=new T.Vector3(),dir=new T.Vector3()
 let contact=0,closeCam=0,minCam=Infinity,maxBankRate=0,lastBank=pilot.bank,ms=0
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 casts=0
 const N=seconds*fps
 for(let i=0;i<N;i++){
  prev.copy(bird.position)
  const t0=performance.now()
  pilot.update(dt,auto.steer(dt,bird.position,pilot.yaw,pilot.pitch))
  ms+=performance.now()-t0
  const p=bird.position,where=`${(i/fps).toFixed(1)}s at ${p.toArray().map(Math.round)} seed ${seed} ${fps}fps`
  assert.ok(finite(p.x,p.y,p.z,pilot.yaw,pilot.pitch,pilot.bank,pilot.speed,camera.position.x,camera.position.y,camera.position.z),'NaN at '+where)
  assert.ok(p.x>BOX.x[0]&&p.x<BOX.x[1]&&p.y>BOX.y[0]&&p.y<BOX.y[1]&&p.z>BOX.z[0]&&p.z<BOX.z[1],'Left the district at '+where+' target '+auto.state.target+' escapes '+auto.state.escapes+' speed '+pilot.speed.toFixed(1)+' pitch '+pilot.pitch.toFixed(2)+' path '+window.map(w=>w.toArray().map(Math.round).join(' ')).join(' | '))
  ;['x','y','z'].forEach((k,j)=>{lo[j]=Math.min(lo[j],p[k]);hi[j]=Math.max(hi[j],p[k])})
  const moved=p.distanceTo(prev)
  if(moved<.6*pilot.speed*dt)contact++
  const cam=camera.position.distanceTo(p)
  minCam=Math.min(minCam,cam);if(cam<3)closeCam++
  maxBankRate=Math.max(maxBankRate,Math.abs(pilot.bank-lastBank)/dt);lastBank=pilot.bank
  cells.add([p.x,p.y,p.z].map(v=>Math.floor(v/40)).join())
  if(auto.state.target)targets.add(auto.state.target.join())
  // Every 6th frame: skim (a solid within 2 m of the glider's skin) and the view (below).
  if(i%6===0){
   samples++
   if(AX.some(d=>world.cast(p,tmp.copy(p).add(d),4.4)))skim++
   // The view: 15 rays across the middle of the frame, 70 m deep. A frame counts as a blank
   // wall when 40% or more of them end on unlit stone (no lamp or lit window within ~14 m).
   let dead=0,wall=0;camera.updateMatrixWorld()
   for(const [u,w] of FAN){
    dir.set(u,w,-1).normalize().transformDirection(camera.matrixWorld)
    const hit=world.cast(camera.position,tmp.copy(camera.position).addScaledVector(dir,70),.2)
    if(hit){wall++;if(litNear(tmp.copy(camera.position).addScaledVector(dir,70*hit.t))<4)dead++}
   }
   if(wall>=6)near++
   if(dead>=6)blank++
  }
  const bankRate=Math.abs(pilot.bank-lastBank0)/dt;lastBank0=pilot.bank;rates.push(bankRate);if(bankRate>2.5)sharp++
  const band=p.y<-200?0:p.y<-50?1:p.y<150?2:p.y<400?3:4;bands[band]+=1/N
  for(const pl of places)if(p.distanceTo(tmp.fromArray(pl.point))<(pl.kind==='stop'?45:60))visited.add(pl.id)
  if(i%fps===0){
   window.push(p.clone());if(window.length>21)window.shift()
   if(window.length===21)assert.ok(Math.max(...window.map(w=>w.distanceTo(window[0])))>40,'Stuck for 20 s at '+where+' target '+auto.state.target+' escapes '+auto.state.escapes+' speed '+pilot.speed.toFixed(1)+' yaw '+pilot.yaw.toFixed(2)+' path '+window.map(w=>w.toArray().map(Math.round).join(' ')).join(' | '))
  }
 }
 const r={seed,fps,entry,seconds,entryJump:+entryJump.toFixed(2),cells:cells.size,targets:targets.size,legs:auto.state.legs,escapes:auto.state.escapes||0,
  contactPct:+(100*contact/N).toFixed(2),closeCamPct:+(100*closeCam/N).toFixed(2),minCam:+minCam.toFixed(2),
  maxBankRate:+maxBankRate.toFixed(2),castsPerFrame:+(casts/N).toFixed(2),msPerFrame:+(ms/N).toFixed(3),
  extent:lo.map((v,j)=>[Math.round(v),Math.round(hi[j])]),
  bandsPct:bands.map(v=>+(100*v).toFixed(1)),places:visited.size,placeIds:[...visited],
  skimPct:+(100*skim/samples).toFixed(2),wallViewPct:+(100*near/samples).toFixed(1),blankViewPct:+(100*blank/samples).toFixed(2),
  sharpPct:+(100*sharp/N).toFixed(2),bankRateP99:+rates.sort((a,b)=>a-b)[Math.floor(rates.length*.99)].toFixed(2)}
 // Takeover: the player's first input continues from the current pose.
 const before=bird.position.clone()
 pilot.update(dt,{turn:-.6,climb:.3})
 r.takeoverJump=+bird.position.distanceTo(before).toFixed(2)
 report.push(r);console.log(JSON.stringify(r))
 const check=(ok,msg)=>{if(!ok)fails.push(msg)}
 if(perturb){
  // Unknown geometry: it must stay safe and keep moving; style metrics are not judged.
  check(r.takeoverJump<6,'Jump on manual takeover (perturbed)')
  check(r.contactPct<5,`Too much wall contact ${r.contactPct}% perturbed seed ${seed}`)
  check(r.cells>=15,`Too little exploration (${r.cells} cells) perturbed seed ${seed}`)
  return
 }
 check(r.takeoverJump<6,'Jump on manual takeover')
 check(r.cells>=25,`Too little exploration (${r.cells} cells) seed ${seed}`)
 check(r.targets>=8,`Too few destinations (${r.targets}) seed ${seed}`)
 check(r.contactPct<3,`Too much wall contact ${r.contactPct}% seed ${seed}`)
 check(r.closeCamPct<3,`Camera crowded ${r.closeCamPct}% seed ${seed}`)
 check(r.castsPerFrame<12,'Collision budget exceeded')
 // Flaneur: the whole vertical range, many places, close but clean passes, calm turns.
 check(r.extent[1][0]<-200,`Never went down into the abyss (min y ${r.extent[1][0]}) seed ${seed}`)
 check(r.extent[1][1]>400,`Never climbed above the towers (max y ${r.extent[1][1]}) seed ${seed}`)
 check(r.places>=(seconds>=600?7:5),`Too few places visited (${r.places}) seed ${seed}`)
 check(r.skimPct<4,`Too many facade skims ${r.skimPct}% seed ${seed}`)
 check(r.blankViewPct<3,`Too much blank wall in view ${r.blankViewPct}% seed ${seed}`)
 check(r.sharpPct<1,`Too many sharp turns ${r.sharpPct}% seed ${seed}`)
 check(r.bankRateP99<2,`Banking too brisk (p99 ${r.bankRateP99} rad/s) seed ${seed}`)
}

flight({fps:60,aspect:1.6,seed:1,seconds:600,entry:'terrace'})
flight({fps:30,aspect:.5,seed:7,seconds:600,entry:'manual'})
flight({fps:10,aspect:1.6,seed:42,seconds:600,entry:'night'})
flight({fps:60,aspect:.5,seed:2026,seconds:420,entry:'terrace'})
// Robustness: eight more seeds (AUTO_PERTURB=n for more) with jittered starts in a district
// full of unknown blocks.
for(let k=0;k<(+process.env.AUTO_PERTURB||8);k++)flight({fps:[20,30,45,60][k%4],aspect:1.6,seed:100+k*37,seconds:240,entry:k%3?'manual':'terrace',perturb:11+k,jitter:k%3?5+k:0})
mkdirSync('after',{recursive:true})
writeFileSync('after/auto-test.json',JSON.stringify({fails,report},null,1))
assert.deepEqual(fails,[])
console.log('Auto fly: long flights stay in the district, keep exploring, and hand over without jumps.')
