// Vesper — Auto fly: an endless, unhurried wanderer. It never moves the glider itself.
// It only produces the same {turn, climb} input a player would, so the pilot's flight
// model, collision sliding, bounds and stall recovery all still apply, and takeover or
// entry mid-glide can never jump. Technical director, 2026-12-15.
import {arrival,circuit} from './district.js'

// Open-air waypoints: the validated night-flight circuit, the fixed overlook eyes, and a
// few higher or wider rooms of air. Every choice is still checked by a swept line of sight
// at decision time, so a node that sits inside an edited building is simply never taken.
const NODES=[
 ...circuit,
 [-22,-110,-157],[-24,-50,-66],[83,83,-226],[-94,-126,-140],[-13,38,-311],
 [-60,-20,-120],[40,-60,-200],[60,60,-340],[-60,30,-360],
 [100,120,-300],[0,90,-200],[-80,-100,-240],[120,10,-140],[30,-100,-120]
]
// District centre x, z and half extents of the calm box the wanderer keeps to.
const HOME=[15,-255,175,225]
const PACE=18,MAX_TURN=.72,MAX_PITCH=.3,SEE=3,ARRIVE=26

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const damp=(a,b,r,dt)=>a+(b-a)*(1-Math.exp(-r*dt))
function rng(seed){
 let s=seed>>>0||1
 return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
}

// world: collision world with cast(a,b,r). fresh: true when launched from the terrace,
// so the first legs follow the known approach over the express.
export function autoFly(world,{seed=Date.now(),fresh=false}={}){
 const random=rng(seed)
 const nodes=NODES.map(p=>({p,visits:0,banned:0}))
 const queue=fresh?arrival.slice(1).map(p=>({p,visits:0,banned:0,scripted:true})):[]
 const a={x:0,y:0,z:0},b={x:0,y:0,z:0}
 const v3=(o,x,y,z)=>(o.x=x,o.y=y,o.z=z,o)
 const cast=(p,q,r)=>world&&world.cast?world.cast(p,q,r):null
 const feel=[0,0],mark={t:-1,x:0,y:0,z:0,far:0}
 let escapes=0,calm=0,front=0,lift=0,rise=0,pinned=0
 const last={x:NaN,z:NaN}
 let target=null,turn=0,climb=0,clock=0,legTime=0,best=Infinity,sinceGain=0,whisk=0,bias=0,decisions=0,casts=0
 const state={input:{turn:0,climb:0,pace:PACE},target:null,decisions:0,casts:0,legs:0}

 function choose(pos,yaw,escaping=false){
  decisions++
  if(!escaping&&queue.length){target=queue.shift();return}
  if(escaping)return openAir(pos,yaw,16)
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw)
  // Score: unvisited, ahead, a comfortable distance, with a little whimsy.
  const ranked=[]
  for(const n of nodes){
   if(n===target||n.banned>clock)continue
   const dx=n.p[0]-pos.x,dy=n.p[1]-pos.y,dz=n.p[2]-pos.z,d=Math.hypot(dx,dz)
   // Only targets reachable on a calm straight slope: no spiralling up or down to them.
   if(d<40||Math.abs(dy)>.28*d)continue
   const ahead=(dx*fx+dz*fz)/d
   const score=ahead*1.4-n.visits*1.1-Math.abs(d-110)/90-Math.abs(dy)/120+random()*1.2
   ranked.push([score,n])
  }
  ranked.sort((p,q)=>q[0]-p[0])
  // Small CPU budget: at most six swept sight lines per decision.
  for(let i=0;i<Math.min(6,ranked.length);i++){
   const n=ranked[i][1];casts++
   if(!cast(pos,v3(b,...n.p),SEE)){target=n;n.visits++;state.legs++;return}
  }
  openAir(pos,yaw,8)
 }
 // Nothing in sight, or pinned: head for the most open of a fan of bearings for a short leg.
 function openAir(pos,yaw,count){
  let open=-1,mid=(count-1)/2
  for(let j=0;j<count;j++){
   // Escapes also try steep climbs, for light wells and courtyards.
   const ang=yaw+(j-mid)*2*Math.PI/count*(count>8?1:.8),tilt=count>8&&j%2?.55:(j%3-1)*.14+(pos.y<-60?.1:0)
   v3(b,pos.x-Math.sin(ang)*60,pos.y+Math.tan(tilt)*60,pos.z-Math.cos(ang)*60);casts++
   const hit=cast(pos,b,SEE),t=(hit?hit.t:1)-.02*Math.abs(j-mid)/mid
   if(t>open){open=t;v3(a,b.x,b.y,b.z)}
  }
  const k=Math.max(.4,open)
  target={p:[clamp(pos.x+(a.x-pos.x)*k,HOME[0]-HOME[2],HOME[0]+HOME[2]),clamp(pos.y+(a.y-pos.y)*k,-180,130),
   clamp(pos.z+(a.z-pos.z)*k,HOME[1]-HOME[3],HOME[1]+HOME[3])],visits:0,banned:0,scratch:true}
 }

 function steer(dt,pos,yaw,pitch){
  dt=clamp(+dt||0,0,.15);clock+=dt;legTime+=dt
  if(!target)choose(pos,yaw),legTime=0,best=Infinity,sinceGain=0
  let [tx,ty,tz]=target.p
  let dx=tx-pos.x,dy=ty-pos.y,dz=tz-pos.z,d=Math.hypot(dx,dz)
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw)
  // Behind, or abeam and close (an orbit), both count as passed.
  const passed=d<55&&(dx*fx+dz*fz)<.35*d,near=Math.hypot(d,dy)<ARRIVE
  // Progress watchdog: a leg that stops closing in is abandoned and its node rests a minute.
  const gap=Math.hypot(d,dy)
  if(gap<best-8){best=gap;sinceGain=0}else sinceGain+=dt
  // Net-travel watchdog: circling or pinned in a pocket for 12 s means rest every node
  // nearby and leave along the most open bearing.
  if(mark.t<0){mark.t=clock;mark.x=pos.x;mark.y=pos.y;mark.z=pos.z}
  // Pinned: barely moving across the ground for two seconds (sliding up or along a wall).
  const flat=Math.hypot(pos.x-last.x,pos.z-last.z)/Math.max(dt,1e-3)
  last.x=pos.x;last.z=pos.z
  pinned=dt>0&&flat<5?pinned+dt:0
  state.input.exit=false
  if(pinned>1.5&&calm<=0){
   pinned=0;escapes++;state.escapes=escapes;state.input.exit=true
   if(!target.scratch)target.banned=clock+120
   choose(pos,yaw,true);legTime=0;best=Infinity;sinceGain=0;calm=4
   ;[tx,ty,tz]=target.p;dx=tx-pos.x;dy=ty-pos.y;dz=tz-pos.z;d=Math.hypot(dx,dz)
  }
  mark.far=Math.max(mark.far,Math.hypot(pos.x-mark.x,pos.y-mark.y,pos.z-mark.z))
  if(clock-mark.t>12){
   // Judge by how far it strayed, so a wide loop home is not mistaken for a pocket.
   if(mark.far<50){
    for(const n of nodes)if(Math.hypot(n.p[0]-pos.x,n.p[1]-pos.y,n.p[2]-pos.z)<120)n.banned=clock+90
    escapes++;state.escapes=escapes
    if(!target.scratch)target.banned=clock+90
    choose(pos,yaw,true);legTime=0;best=Infinity;sinceGain=0;calm=5
    ;[tx,ty,tz]=target.p;dx=tx-pos.x;dy=ty-pos.y;dz=tz-pos.z;d=Math.hypot(dx,dz)
   }
   mark.t=clock;mark.x=pos.x;mark.y=pos.y;mark.z=pos.z;mark.far=0
  }
  if(calm>0)calm-=dt
  else if(near||passed||sinceGain>9||legTime>40){
   if((sinceGain>9||legTime>40)&&!target.scratch)target.banned=clock+60
   target=null;choose(pos,yaw);legTime=0;best=Infinity;sinceGain=0
   ;[tx,ty,tz]=target.p;dx=tx-pos.x;dy=ty-pos.y;dz=tz-pos.z;d=Math.hypot(dx,dz)
  }
  // Whiskers: one swept feeler per frame in rotation (right, left, ahead), so the
  // collision budget is one cast per frame whatever the frame rate.
  whisk=(whisk+1)%3;casts++
  if(whisk<2){
   const ang=yaw+(whisk?.42:-.42)
   v3(b,pos.x-Math.sin(ang)*36,pos.y+Math.sin(pitch)*24,pos.z-Math.cos(ang)*36)
   const hit=cast(pos,b,2.6)
   feel[whisk]=hit?(1-hit.t):0
  }else{
   const c=Math.cos(pitch),L=48
   v3(b,pos.x+fx*c*L,pos.y+Math.sin(pitch)*L,pos.z+fz*c*L)
   const hit=cast(pos,b,2.6)
   if(hit){
    const n=hit.normal,u=(1-hit.t)*Math.max(.2,-(n.x*fx*c+n.y*Math.sin(pitch)+n.z*fz*c))
    front=(n.x*Math.cos(yaw)-n.z*Math.sin(yaw)>=0?1:-1)*u*Math.hypot(n.x,n.z)*1.6
    lift=u*n.y*1.4
   }else front=lift=0
  }
  // Left feeler (yaw+) blocked → turn right (positive turn), and vice versa.
  bias=damp(bias,(feel[1]-feel[0])*1.3+front,4,dt)
  rise=damp(rise,lift,4,dt)

  // Soft district fence: past the central box the heading blends toward home, so the
  // wanderer never drifts into the outskirts for long.
  const out=Math.max(0,Math.abs(pos.x-HOME[0])-HOME[2])+Math.max(0,Math.abs(pos.z-HOME[1])-HOME[3])
  const w=Math.min(1,out/35)
  let hx=dx/(d||1),hz=dz/(d||1)
  if(w>0){
   const cx=HOME[0]-pos.x,cz=HOME[1]-pos.z,cd=Math.hypot(cx,cz)||1
   hx=hx*(1-w)+cx/cd*w;hz=hz*(1-w)+cz/cd*w
  }
  const wantYaw=Math.atan2(-hx,-hz)
  // Navigation is smoothed for calm banking; avoidance rides on top without that lag.
  turn=damp(turn,clamp(wrap(yaw-wantYaw)*1.3,-MAX_TURN,MAX_TURN),1.6,dt)
  const wantPitch=clamp(Math.atan2(dy,Math.max(d,20)),-MAX_PITCH,calm>0?.5:MAX_PITCH)
  climb=damp(climb,wantPitch>0?wantPitch/.6:wantPitch/.9,1.4,dt)
  // Soft floor and ceiling: the old streets yes, the bare ground and empty sky no.
  const fence=clamp((-200-pos.y)/40,0,1)-clamp((pos.y-140)/40,0,1)
  const T=clamp(turn+bias,-.95,.95),C=clamp(climb+Math.max(-.3,rise)+fence,-.6,.8)
  // Keep both axes off exactly zero so the pilot's launch approach hands over at once.
  state.input.turn=Math.abs(T)<1e-4?1e-4:T
  state.input.climb=Math.abs(C)<1e-4?1e-4:C
  // Slower while escaping a pocket: the glider turns tighter at low speed.
  state.input.pace=damp(state.input.pace,calm>0?12:PACE,1,dt)
  state.target=target.p;state.decisions=decisions;state.casts=casts
  return state.input
 }
 return {steer,state}
}
