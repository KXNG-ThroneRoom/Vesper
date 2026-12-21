// Flight assist survey: scripted and seeded manual flights in the real collision world, with the
// helps on and off (and, with BASE=/path/to/another/src/pilot.js, an older flight model beside them).
//
//   node tools/assist-survey.mjs [feel|knife|dodge|turn|tunnel|street|headon|cost ...]
//
// feel    time to 50% and 90% of bank, turn rate and pitch; radius at several speeds
// knife   real gaps 3.4-7 m wide between two walls, flown from 34 m out, a little off line
// dodge   real building corners, flown so that a wing would clip them
// turn    a hard turn begun late toward a wall, 30-55 m/s
// tunnel  every road tunnel mouth, level and from dives, aimed a little off
// street  an imperfect seeded player threading the streets: contacts a minute
// headon  random flights straight into walls: how many still cling
// cost    CPU of one pilot update in the streets
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {voids} from '../src/collision.js'
import {createPilot} from '../src/pilot.js'
import {pathToFileURL} from 'node:url'

const base=process.env.BASE?(await import(process.env.BASE)).createPilot:null
// Each section prints as it goes and leaves its rates in `res`, so test/assist.mjs can hold them to account.
export const SECTIONS={}
export const {world}=architecture(new T.Scene(),{clock:{value:0}})
const R=2.4,V=(...a)=>new T.Vector3(...a),deg=r=>r*180/Math.PI
const rng=s=>()=>((s=Math.imul(s^(s>>>15),0x2c1b3c6d)+0x6d2b79f5|0)>>>0)/4294967296
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
export const MODES=[...(base?[['before',base,null]]:[]),['assist off',createPilot,0],['assist on',createPilot,null]]
export const make=([,make,assist],w=world)=>{const cam=new T.PerspectiveCamera(62,1.6,.24,4600),root=new T.Group(),p=make(cam,root,w);if(assist!==null)p.assist=assist;p.root=root;p.cam=cam;return p}
const dirOf=(yaw,pitch=0)=>V(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
export function start(mode,at,yaw,pitch=0){
 const p=make(mode)
 if(!p.launchFrom(at.toArray(),yaw,pitch))return null
 return p
}
const pct=(a,b)=>b?Math.round(100*a/b)+'%':'-'
const mean=a=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length)

/* one scripted run: returns {contact, cling, dy, passed, minY...} */
export function run(p,seconds,input,{fps=60,stop,each}={}){
 const o={contacts:0,cling:0,touch:false,lo:p.position.y,hi:p.position.y,roll:0,side:0,kinds:{}}
 let was=false
 for(let i=0;i<seconds*fps;i++){
  p.update(1/fps,typeof input==='function'?input(i/fps,p):input)
  const g=p.root.userData.graze||p.clinging
  if(g&&!was)o.contacts++
  was=g;if(g)o.touch=true
  if(p.clinging)o.cling=1
  o.lo=Math.min(o.lo,p.position.y);o.hi=Math.max(o.hi,p.position.y)
  o.roll=Math.max(o.roll,Math.abs(p.root.rotation.z))
  const k=p.assisting?.kind;if(k)o.kinds[k]=(o.kinds[k]||0)+1
  each?.(p,i/fps)
  if(stop?.(p)){o.stopped=i/fps;break}
  if(p.clinging)break
 }
 return o
}

SECTIONS.feel=(MODES,console,res)=>{
 console.log('— feel: open air, seconds to 50% / 90% —')
 for(const mode of MODES){
  const row=[]
  for(const [n,inp] of [['cruise',{}],['boost',{boost:true}]]){
   const p=make(mode,null);p.launchFrom([0,300,-700],Math.PI,0)
   for(let i=0;i<480;i++)p.update(1/60,inp)
   const b=[],y=[],r=[];let py=p.yaw
   for(let i=0;i<180;i++){p.update(1/60,{...inp,turn:1});b.push(Math.abs(p.bank));y.push(Math.abs(wrap(p.yaw-py))*60);py=p.yaw;r.push(Math.abs(p.root.rotation.z))}
   const at=(a,k,f=a.at(-1))=>((a.findIndex(v=>v>=k*f)+1)/60).toFixed(2)
   row.push(`${n}: bank ${at(b,.5)}/${at(b,.9)} turn ${at(y,.5)}/${at(y,.9)} body roll ${at(r,.5)}/${at(r,.9)} peak ${deg(Math.max(...r)).toFixed(0)}° settles ${deg(r.at(-1)).toFixed(0)}° rate ${deg(y.at(-1)).toFixed(0)}°/s radius ${(p.speed/y.at(-1)).toFixed(1)} m`)
  }
  const p=make(mode,null);p.launchFrom([0,300,-700],Math.PI,0);for(let i=0;i<480;i++)p.update(1/60,{})
  const a=[];for(let i=0;i<180;i++){p.update(1/60,{climb:1});a.push(p.pitch)}
  const e=[];const q=make(mode,null);q.launchFrom([0,300,-700],Math.PI,0);for(let i=0;i<480;i++)q.update(1/60,{});const y0=q.position.y
  for(let i=0;i<240;i++){q.update(1/60,{vertical:1});e.push(q.position.y-y0)}
  const at=(k)=>((a.findIndex(v=>v>=k*.6)+1)/60).toFixed(2)
  row.push(`pitch ${at(.5)}/${at(.9)}; E held: ${e[59].toFixed(0)} m in 1 s, ${e[119].toFixed(0)} in 2, ${e[239].toFixed(0)} in 4`)
  {const f=make(mode,null);f.launchFrom([0,-300,-500],Math.PI,0);for(let i=0;i<300;i++)f.update(1/60,{});let py=f.yaw,m=0;for(let i=0;i<90;i++){f.update(1/60,{turn:1});m=Math.max(m,Math.abs(wrap(f.yaw-py))*60);py=f.yaw}row.push(`near the floor: ${f.speed.toFixed(0)} m/s, radius ${(f.speed/m).toFixed(1)} m`)}
  console.log(mode[0]+'\n  '+row.join('\n  '))
 }
}

/* ---------------------------------------------------------------- sites */
const beside=(p,yaw,s,reach=12)=>{const h=world.cast(p,p.clone().add(V(Math.cos(yaw)*s*reach,0,-Math.sin(yaw)*s*reach)),.25);return h?h.t*reach+.25:Infinity}
// Gaps: open approach (30 m) and exit (22 m) for a slim body, two walls close on either side.
export function gaps(max=60,lo=3.4,hi=7){
 const out=[],r=rng(11)
 for(let n=0;n<400000&&out.length<max;n++){
  const c=V(-280+600*r(),-300+520*r(),-40-600*r()),yaw=Math.floor(r()*4)*Math.PI/2
  const l=beside(c,yaw,-1,7),k=beside(c,yaw,1,7);if(!(l+k>=lo&&l+k<=hi))continue
  if(out.length>=max/2&&l+k>=4.8&&out.filter(o=>o.w>=4.8).length>=max/2)continue // half of them too tight to fly flat
  c.add(V(Math.cos(yaw)*(k-l)/2,0,-Math.sin(yaw)*(k-l)/2))
  if(out.some(o=>o.c.distanceTo(c)<14))continue
  const d=dirOf(yaw),a=c.clone().addScaledVector(d,-34),b=c.clone().addScaledVector(d,24)
  if(world.cast(a,b,1.62)||world.cast(a,a.clone().addScaledVector(d,18),R+1.2))continue
  if([-1,0,1].some(o=>{const p=a.clone().add(V(Math.cos(yaw)*o,0,-Math.sin(yaw)*o));return [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].some(e=>world.cast(p,p.clone().add(V(...e)),R))}))continue // room to start a metre off line
  if(beside(a.clone().addScaledVector(d,12),yaw,1)+beside(a.clone().addScaledVector(d,12),yaw,-1)<8)continue // open before it
  out.push({c,yaw,w:l+k,a})
 }
 return out
}
// Corners: a vertical edge ahead that the body would clip by `cut` metres on one side, clear beyond it.
export function corners(max=60){
 const out=[],r=rng(23)
 for(let n=0;n<200000&&out.length<max;n++){
  const a=V(-280+600*r(),-290+500*r(),-40-600*r()),yaw=r()*Math.PI*2,d=dirOf(yaw)
  const h=world.cast(a,a.clone().addScaledVector(d,60),R);if(!h||h.t*60<30||Math.abs(h.normal.y)>.2)continue
  const side=Math.sign(h.normal.x*Math.cos(yaw)-h.normal.z*Math.sin(yaw)),across=Math.abs(h.normal.x*Math.cos(yaw)-h.normal.z*Math.sin(yaw))
  if(across<.35||across>.95)continue
  const off=V(Math.cos(yaw)*side,0,-Math.sin(yaw)*side)
  const moved=a.clone().addScaledVector(off,3)
  if(world.cast(moved,moved.clone().addScaledVector(d,h.t*60+26),R+.4)||world.cast(a,moved,R+.3))continue
  if(world.cast(a,a.clone().addScaledVector(d,.1),R+.5))continue
  if(out.some(o=>o.a.distanceTo(a)<14))continue
  out.push({a,yaw,side,dist:h.t*60,across})
 }
 return out
}
const along=(p,c,yaw)=>p.position.clone().sub(c).dot(dirOf(yaw))

SECTIONS.knife=(MODES,console,res)=>{
 const G=gaps(),band=[[3.4,4.8],[4.8,7]]
 console.log(`— knife edge: ${G.length} real gaps, 4 approaches each (centred; ±1 m off; 3° off), 26 m/s —`)
 for(const mode of MODES){
  for(const [lo,hi] of band){
   let ok=0,clean=0,n=0,dy=[],roll=[],turn=[]
   for(const g of G.filter(g=>g.w>=lo&&g.w<hi))for(const [o,dy0] of [[0,0],[1,0],[-1,0],[0,.05]]){
    const a=g.a.clone().add(V(Math.cos(g.yaw)*o,0,-Math.sin(g.yaw)*o)),p=start(mode,a,g.yaw+dy0,0);if(!p)continue
    n++
    const r=run(p,4,{},{stop:p=>along(p,g.c,g.yaw)>16})
    const passed=r.stopped!==undefined
    ok+=passed;clean+=passed&&!r.touch
    if(passed&&!r.touch){dy.push(Math.max(r.hi-g.a.y,g.a.y-r.lo));roll.push(r.roll);turn.push(Math.abs(wrap(p.yaw-g.yaw-dy0)))}
   }
   res[`${mode[0]} ${lo}`]={through:ok/n,clean:clean/n,n,dy:Math.max(0,...dy),roll:mean(roll),turn:mean(turn)}
   console.log(`  ${mode[0].padEnd(11)} ${lo}-${hi} m: through ${pct(ok,n)}, without a touch ${pct(clean,n)} of ${n}; clean passes: height change ${mean(dy).toFixed(2)} (max ${Math.max(0,...dy).toFixed(2)}) m, body roll ${deg(mean(roll)).toFixed(0)}°, heading change ${deg(mean(turn)).toFixed(1)}°`)
  }
 }
}
SECTIONS.dodge=(MODES,console,res)=>{
 const C=corners()
 console.log(`— wing dodge: ${C.length} real corners a wing would clip, hands off —`)
 for(const mode of MODES)for(const boost of [false,true]){
  let clean=0,n=0,side=[],kinds={}
  for(const c of C){
   const p=start(mode,c.a,c.yaw,0);if(!p)continue;n++
   const a=c.a.clone(),r=run(p,3.5,{boost},{stop:p=>along(p,a,c.yaw)>c.dist+8})
   if(r.stopped!==undefined&&!r.touch){clean++;side.push(Math.abs(p.position.clone().sub(a).dot(V(Math.cos(c.yaw),0,-Math.sin(c.yaw)))))}
  }
  res[`${mode[0]} ${boost?'boost':'cruise'}`]={clean:clean/n,n,side:mean(side)}
  console.log(`  ${mode[0].padEnd(11)} ${boost?'boost ':'cruise'}: past without a touch ${pct(clean,n)} of ${n}, moved over ${mean(side).toFixed(1)} m`)
 }
}
SECTIONS.turn=(MODES,console,res)=>{
 const r=rng(37),S=[]
 for(let n=0;n<60000&&S.length<150;n++){
  const a=V(-200+440*r(),-290+560*r(),-150-400*r()),yaw=r()*Math.PI*2,d=dirOf(yaw),h=world.cast(a,a.clone().addScaledVector(d,150),R)
  if(!h||h.t*150<95||Math.abs(h.normal.y)>.2||-h.normal.dot(d)<.5||Math.abs(a.x+d.x*h.t*150)>300||a.z+d.z*h.t*150<-690)continue
  S.push({a,yaw,dist:h.t*150,side:r()<.5?-1:1,gap:.62+.5*r()})
 }
 console.log(`— turn tightening: ${S.length} walls ahead, a full turn begun late, holding boost —`)
 for(const mode of MODES){
  let clean=0,n=0,v=[],cl=0
  for(const s of S){
   const p=start(mode,s.a,s.yaw,0);if(!p)continue
   let t0=null
   // straight until the wall is a chosen fraction of the open-air radius away, then the turn is held
   const o=run(p,7,(t,p)=>{if(t0===null&&s.dist-along(p,s.a,s.yaw)<s.gap*84*(p.speed/55)**2)t0=t;return{boost:true,turn:t0===null?0:s.side}},{stop:p=>t0!==null&&Math.abs(wrap(p.yaw-s.yaw))>1.7})
   if(t0===null)continue
   n++;clean+=o.stopped!==undefined&&!o.touch;cl+=o.cling;v.push(p.speed)
  }
  res[mode[0]]={clean:clean/n,cling:cl,n}
  console.log(`  ${mode[0].padEnd(11)}: turned away without a touch ${pct(clean,n)} of ${n}, clung ${cl}, speed after ${mean(v).toFixed(0)} m/s`)
 }
}
export function mouths(){
 const out=[]
 for(const v of voids){if(v.only)continue
  for(const sg of [1,-1]){
   const inw=V(v.dir[0]*sg,v.slope*sg,v.dir[1]*sg),m=V(v.c[0]-v.dir[0]*sg*v.hl,v.c[1]-v.slope*sg*v.hl+(Math.max(0,v.lo)+v.hi)/2,v.c[2]-v.dir[1]*sg*v.hl)
   if(Math.abs(m.x)>420||m.z<-740||m.z>40)continue
   if(world.cast(m.clone().addScaledVector(inw,-34),m.clone().addScaledVector(inw,Math.min(30,v.hl)),R))continue
   out.push({m,inw,v,yaw:Math.atan2(-inw.x,-inw.z)})
  }}
 return out
}
SECTIONS.tunnel=(MODES,console,res)=>{
 const M=mouths(),r=rng(5)
 console.log(`— tunnel entry: ${M.length} mouths, aimed a little off (heading ±8°, up to 5 m wide, 4 m high or low) —`)
 for(const [name,pitches,dist,inp] of [['level',[0,-.12],45,{}],['dive 25-35°',[-.44,-.6],65,{climb:-.58}],['dive 45-60°, tucked',[-.8,-1.02],85,{climb:-1}]]){
  const runs=[]
  for(const m of M)for(let k=0;k<10;k++){
   const pitch=pitches[0]+(pitches[1]-pitches[0])*r(),yaw=m.yaw+(r()-.5)*.28,side=(r()-.5)*10,up=(r()-.5)*8
   const aim=m.m.clone().add(V(Math.cos(m.yaw)*side,up,-Math.sin(m.yaw)*side)),a=aim.clone().addScaledVector(dirOf(yaw,pitch),-dist)
   if(world.cast(a,aim.clone().addScaledVector(dirOf(m.yaw),-8),R)||world.cast(a,a.clone().add(V(0,.1,0)),R+.3))continue
   runs.push({m,a,yaw,pitch})
  }
  for(const mode of MODES){
   let ok=0,clean=0,n=0,v=[]
   for(const s of runs){
    const p=start(mode,s.a,s.yaw,s.pitch);if(!p)continue;n++
    const inside=()=>p.position.clone().sub(s.m.m).dot(s.m.inw)
   // as the mouth comes up a player lets the dive go and pulls up until he is level, a little late
   const o=run(p,7,()=>inside()<=-24||!inp.climb?inp:p.pitch<-.12?{climb:.5}:{},{stop:()=>inside()>Math.min(24,s.m.v.hl*1.2)&&Math.abs(p.position.clone().sub(s.m.m).dot(V(Math.cos(s.m.yaw),0,-Math.sin(s.m.yaw))))<s.m.v.hw&&Math.abs(p.position.y-s.m.m.y)<9})
    const got=o.stopped!==undefined;ok+=got;clean+=got&&!o.touch;if(got)v.push(p.speed)
   }
   res[`${mode[0]} ${name}`]={in:ok/n,clean:clean/n,n}
   console.log(`  ${name.padEnd(20)} ${mode[0].padEnd(11)}: in ${pct(ok,n)}, without a touch ${pct(clean,n)} of ${n}, speed inside ${mean(v).toFixed(0)}`)
  }
 }
}
SECTIONS.street=(MODES,console,res)=>{
 // An imperfect player: looks ahead every 0.35 s, picks the longest clear heading near his own,
 // answers late and in key presses, sometimes boosts. Seeded, so every mode meets the same player.
 console.log('— street threading: 24 seeded flights of 60 s —')
 for(const mode of MODES){
  let contacts=0,touch=0,cl=0,minutes=0,dist=0
  for(let seed=1;seed<=24;seed++){
   const r=rng(seed*977);let p=null
   for(let k=0;k<400&&!p;k++){const a=V(-240+480*r(),-280+330*r(),-60-520*r()),yaw=r()*6.28;if(!world.cast(a,a.clone().addScaledVector(dirOf(yaw),40),R+1))p=start(mode,a,yaw,0)}
   if(!p)continue
   const q=[];let turn=0,climb=0,boost=false,was=false
   for(let i=0;i<3600;i++){
    if(i%21===0){
     let best=-1,by=0,bp=0
     for(const y of [0,.25,-.25,.5,-.5,.85,-.85,1.3,-1.3])for(const e of [0,.25,-.25]){
      const h=world.cast(p.position,p.position.clone().addScaledVector(dirOf(p.yaw+y,e),70),1.2),s=(h?h.t:1)-.16*Math.abs(y)-.3*Math.abs(e)+.1*(r()-.5)
      if(s>best){best=s;by=y;bp=e}
     }
     if(p.position.y<-280)bp=.25;if(p.position.y>90)bp=-.25
     q.push([i+10,Math.abs(by)<.1?0:-Math.sign(by)*(Math.abs(by)>.3?1:.5),bp>0?.6:bp<0?-.5:0,r()<.25])
    }
    if(q[0]&&q[0][0]<=i)[,turn,climb,boost]=q.shift()
    const from=p.position.clone()
    p.update(1/60,p.clinging?{turn:i%40<20?1:0}:{turn,climb,boost})
    dist+=from.distanceTo(p.position)
    const g=p.root.userData.graze||p.clinging;if(g){touch++;if(!was)contacts++;if(p.clinging&&!was)cl++}was=g
   }
   minutes++
  }
  res[mode[0]]={contacts:contacts/minutes,touching:touch/(minutes*3600)}
  console.log(`  ${mode[0].padEnd(11)}: contacts ${(contacts/minutes).toFixed(2)} a minute, touching ${(100*touch/(minutes*3600)).toFixed(2)}% of the time, clings ${cl}, average ${(dist/minutes/60).toFixed(1)} m/s`)
 }
}
SECTIONS.headon=(MODES,console,res)=>{
 const r=rng(71),S=[]
 for(let n=0;n<60000&&S.length<200;n++){
  const a=V(-280+600*r(),-280+560*r(),-40-600*r()),yaw=r()*Math.PI*2,d=dirOf(yaw),h=world.cast(a,a.clone().addScaledVector(d,60),R)
  if(h&&h.t*60>28&&Math.abs(h.normal.y)<.1&&-h.normal.dot(d)>.92)S.push({a,yaw})
 }
 console.log(`— straight at a wall: ${S.length} random strikes —`)
 const all=MODES.map(mode=>{const o=S.map(s=>{const p=start(mode,s.a,s.yaw,0);return p?run(p,4,{}).cling:0});console.log(`  ${mode[0].padEnd(11)}: clung ${pct(o.reduce((a,b)=>a+b,0),o.length)}`);return o})
 res.same=all.at(-1).filter((v,i)=>v===all.at(-2)[i]).length/S.length;res.clung=all.at(-1).reduce((a,b)=>a+b,0)/S.length
 console.log('  same answer with the assist on and off:',pct(all.at(-1).filter((v,i)=>v===all.at(-2)[i]).length,S.length))
}
SECTIONS.cost=(MODES,console,res)=>{
 for(const mode of [...MODES,...MODES]){
  const r=rng(3),ms=[]
  for(let k=0;k<40;k++){let p=null;while(!p){const a=V(-240+480*r(),-280+330*r(),-60-520*r()),yaw=r()*6.28;if(!world.cast(a,a.clone().addScaledVector(dirOf(yaw),30),R+1))p=start(mode,a,yaw,0)}
   for(let i=0;i<300;i++){const t=performance.now();p.update(1/60,{turn:Math.sin(i*.03),boost:i%200>100});ms.push(performance.now()-t)}}
  ms.sort((a,b)=>a-b)
  res[mode[0]]={mean:mean(ms),p99:ms[ms.length*.99|0]}
  console.log(`cost ${mode[0].padEnd(11)}: pilot update mean ${mean(ms).toFixed(3)} ms, median ${ms[ms.length>>1].toFixed(3)}, 99% ${ms[ms.length*.99|0].toFixed(3)}`)
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const pick=process.argv.slice(2)
 for(const k of pick.length?pick:Object.keys(SECTIONS))SECTIONS[k](MODES,console,{})
}
