// Flight assist, response and dive depth. node test/assist.mjs
// Real collision world. Each help must do its job at real sites (found by tools/assist-survey.mjs),
// stay inside its limits (the knife edge adds no turn and no height change, the turn is only ever
// tightened the way he is already turning), let go when he steers against it, leave a head-on flight
// into a wall alone, never run for Auto fly, and be nothing at all when switched off.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {SECTIONS,MODES,world,make,start,run,gaps,corners,mouths} from '../tools/assist-survey.mjs'
import {ASSIST} from '../src/assist.js'
import {createAir,AIR} from '../src/air.js'

const M=MODES.filter(m=>m[0]!=='before'),ON=M.find(m=>m[0]==='assist on'),OFF=M.find(m=>m[0]==='assist off')
const V=(...a)=>new T.Vector3(...a),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),dirOf=(y,p=0)=>V(-Math.sin(y)*Math.cos(p),Math.sin(p),-Math.cos(y)*Math.cos(p))
const go=(k,modes=M)=>{const r={};SECTIONS[k](modes,console,r);return r}

// a. knife edge
{
 const r=go('knife'),wide=r['assist on 4.8'],tight=r['assist on 3.4']
 assert.ok(wide.clean>=.85&&wide.clean>r['assist off 4.8'].clean+.3,'Narrow gaps: the wings still catch')
 assert.ok(tight.through>=.75&&r['assist off 3.4'].through<.3,'Gaps narrower than the wings are still shut')
 assert.ok(Math.max(wide.dy,tight.dy)<.4,'The knife edge changes his height '+Math.max(wide.dy,tight.dy))
 assert.ok(wide.turn<.06&&tight.turn<.06,'The knife edge turns him')
 assert.ok(tight.roll>1.1,'He does not go on edge')
 // it is quick, eased, and over soon after the gap
 let rate=0,back=null,n=0
 for(const g of gaps(20)){const p=start(ON,g.a,g.yaw);if(!p)continue;n++
  let was=0,peak=0,after=0
  run(p,4,{},{each:q=>{const z=q.root.rotation.z;rate=Math.max(rate,Math.abs(wrap(z-was))*60);was=z;peak=Math.max(peak,Math.abs(q.assisting.knife))
   if(q.position.clone().sub(g.c).dot(dirOf(g.yaw))>30&&peak>.5){after+=1/60;if(q.assisting.knife===0&&back===null)back=after}}})}
 assert.ok(n>4&&rate<14,'The roll snaps: '+rate.toFixed(1)+' rad/s')
}
// b. wing dodge
{
 const r=go('dodge')
 for(const k of ['cruise','boost']){assert.ok(r['assist on '+k].clean>=.9&&r['assist on '+k].clean>r['assist off '+k].clean+.2,'Wing dodge at '+k);assert.ok(r['assist on '+k].side<6,'A dodge carries him off')}
 // his heading stays his own, hands off and with the stick held into the corner
 let n=0,stick=0,off=0
 for(const c of corners(40)){
  const p=start(ON,c.a,c.yaw);if(!p)continue
  let v0=null,jump=0
  const T=Math.max(.3,c.dist/24-.5)
  run(p,T,{},{each:q=>{const v=q.assisting.v.length();if(v0!==null)jump=Math.max(jump,Math.abs(v-v0)*60);v0=v}})
  assert.ok(jump<75,'The sidestep starts with a jolt '+jump.toFixed(0)+' m/s²')
  const a=start(ON,c.a,c.yaw),b=start(OFF,c.a,c.yaw);run(a,T,{});run(b,T,{})
  const ya=a.yaw,yb=b.yaw;run(a,.5,{turn:-c.side});run(b,.5,{turn:-c.side})
  if(a.clinging||b.clinging||a.root.userData.graze||b.root.userData.graze)continue
  n++;stick+=wrap(a.yaw-ya)*c.side;off+=wrap(b.yaw-yb)*c.side
 }
 assert.ok(n>8&&stick>.8*off,`Steering toward the corner is overruled: ${(stick/n).toFixed(2)} rad against ${(off/n).toFixed(2)} without the assist`)
 console.log(`  held into the corner for 0.5 s: ${(57.3*stick/n).toFixed(0)}° with the assist, ${(57.3*off/n).toFixed(0)}° without`)
}
// c. turn tightening
{
 const r=go('turn')
 assert.ok(r['assist on'].clean>=.7&&r['assist on'].clean>1.8*r['assist off'].clean,'Turns are not tightened enough')
 // only ever more of the same turn, and none of it in the open
 const p=make(ON);p.launchFrom([0,600,-400],0,0);let m=1;run(p,3,{turn:1,boost:true},{each:q=>{m=Math.max(m,q.assisting.tighten);assert.ok(q.bank>=-1e-6)}})
 assert.ok(m<1.001,'An open-air turn is tightened')
 assert.ok(ASSIST.TURN.TRY.every(([k,v])=>k>=1&&v<=1&&v>=.6),'A tightening try widens or stops him')
}
// d. tunnels
{
 const r=go('tunnel')
 for(const k of ['level','dive 25-35°','dive 45-60°, tucked'])assert.ok(r['assist on '+k].clean>=.9,'Tunnel entry, '+k+': '+r['assist on '+k].clean)
 // steering away wins, at once
 let n=0
 for(const m of mouths())for(const side of [1,-1]){
  const a=m.m.clone().addScaledVector(m.inw,-52),p=start(ON,a,m.yaw),b=start(OFF,a,m.yaw);if(!p||!b)continue
  let led=false;run(p,.5,{},{each:q=>{led||=q.assisting.kind==='tunnel'}});run(b,.5,{});if(!led)continue
  const y=p.yaw,yb=b.yaw;run(p,.6,{turn:side});run(b,.6,{turn:side})
  if(p.root.userData.graze||b.root.userData.graze||p.clinging||b.clinging)continue
  n++;assert.ok(-side*wrap(p.yaw-y)>.7*-side*wrap(b.yaw-yb)&&p.assisting.kind!=='tunnel',`The tunnel line holds on against the stick at ${m.m.toArray().map(Math.round)}`)
 }
 assert.ok(n>5,'Too few tunnel approaches tried '+n);console.log('  steering away from the mouth let go at',n,'approaches')
}
// Head-on is as it was; street contacts are well down.
{const r=go('headon');assert.ok(r.same>=.97,'The assist changes head-on strikes');assert.ok(r.clung>.55)}
{const r=go('street');assert.ok(r['assist on'].contacts<.75*r['assist off'].contacts,'The streets are no easier')
 assert.ok(r['assist on'].touching<.04,'He is caught on something')}
{const r=go('cost');assert.ok(r['assist on'].mean<.3,'The assist costs '+r['assist on'].mean.toFixed(3)+' ms a frame')}

// Off is off; automatic flight never asks. No frame rate takes him through a wall.
{
 for(const [mode,inp] of [[OFF,{}],[ON,{pace:22}]])for(const g of gaps(8)){
  const p=start(mode,g.a,g.yaw);if(!p)continue
  run(p,2,inp,{each:q=>{const h=q.assisting;assert.ok(!h.v.length()&&!h.knife&&!h.yaw&&h.tighten===1&&!h.brake&&!h.guide&&q.body.radius===2.4,'The assist acts when it should not')}})
 }
 for(const fps of [10,30])for(const s of [...gaps(16).map(g=>[g.a,g.yaw,{boost:true}]),...corners(16).map(c=>[c.a,c.yaw,{turn:-.6*c.side}])]){
  const p=start(ON,s[0],s[1]);if(!p)continue
  const prev=p.position.clone()
  run(p,4,s[2],{fps,each:q=>{assert.equal(world.cast(prev,q.position,ASSIST.KNIFE.SLIM*.9),null,`Through a wall at ${fps} fps`);prev.copy(q.position)
   assert.ok([q.yaw,q.pitch,q.speed,q.position.x,q.root.rotation.z].every(Number.isFinite))}})
 }
}
// Straight up is as easy as it was (74 m in 4 s before this pass).
{
 const p=make(ON);p.launchFrom([0,300,-700],Math.PI,0);run(p,6,{});const y=p.position.y;run(p,4,{vertical:1})
 assert.ok(p.position.y-y>74,'E lifts less than it did: '+(p.position.y-y).toFixed(0));console.log('E held 4 s: +'+(p.position.y-y).toFixed(0),'m')
}
// Dive: every metre fallen adds to it, and only the whole height of the world is the whole of it.
{
 const dive=(from,to,calm=false)=>{
  const p=make(ON),lens={value:new T.Vector2()},air=createAir(new T.Scene(),{},{film:{air:{lens,time:{value:0}}}}),log=[]
  assert.ok(p.launchFrom([-172,from,-90],0,0))
  for(let i=0;i<60*26&&p.position.y>to;i++){p.update(1/60,{climb:-1});air.update(1/60,true,p,p.root,{calm});log.push({drop:air.state().drop,colour:lens.value.y,press:lens.value.x})}
  return log
 }
 const all=dive(812,-240),at=d=>all.find(e=>e.drop>=d)
 for(let i=1;i<all.length;i++)assert.ok(all[i].colour>=all[i-1].colour-1e-4&&all[i].press>=all[i-1].press-1e-4,'The dive eases off at '+all[i].drop.toFixed(0)+' m')
 const full=AIR.DANCE[0]+AIR.DANCE[1],end=all.at(-1)
 console.log('dive, metres fallen → colour, pressure:',[150,300,500,700,900,1050].map(d=>`${d}: ${at(d)?.colour.toFixed(2)}, ${at(d)?.press.toFixed(2)}`).join(' | '),'full',full)
 assert.ok(end.colour>.94*full,'Ceiling to floor never reaches full: '+end.colour);assert.ok(at(500).colour<.7*full&&at(900).colour<.93*full,'Full too soon')
 // what the old curve gave at the same depth in this same dive (0.50 at 288 m, 0.84 at 408, 0.97 at 534)
 for(const [d,old] of [[179,.05],[232,.25],[288,.5],[408,.84],[534,.97]])assert.ok(at(d).colour>=old,`A ${d} m drop is weaker than it was`)
 const calm=dive(812,-240,true).at(-1);assert.ok(calm.colour<.35*end.colour&&calm.press<.6*end.press,'Reduced motion is not calm')
}
console.log('Assist: knife edge, wing dodge, turn, tunnels, limits, vetoes, off switch, lift and dive depth pass.')
