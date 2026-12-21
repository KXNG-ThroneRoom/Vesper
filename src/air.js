// Air pressure: what the courier feels of moving air, from two sources that share one system.
//
//  1. A passing train (the express on the District Loop). Its nose shoves the air aside (the bow
//     wave), the long body draws a little back in toward it, and behind the tail a dragged, turbulent
//     wake follows it along. The field lives in the frame of whichever car body is nearest, so it
//     bends round curves with the train. It scales with closeness and the train's speed.
//  2. His own airspeed in a dive. The rush builds with speed, steepness and how far he has fallen,
//     so a short drop barely registers and a plunge from the tops of the towers gets everything;
//     a hard pull-out at the bottom lands a heavy whump of pressure that eases off.
//
// One update a frame turns both into a handful of outputs, each fed through a small hook:
//  - pilot.air: a gentle velocity (m/s) the pilot adds to each sub-step before its own
//    confinement and wall sweep, so it can never push him through a wall. Near the train the inward
//    part is removed, so it never draws him into the cars (which have no collision).
//  - root.userData.air: extra cape flutter (glider.js).
//  - camera: a smooth wake wobble, a fine high-frequency buffet in a fast dive, a small FOV kick
//    as the nose passes, a widening with dive speed and a squeeze on the whump. Applied after the
//    chase camera has posed (which rebuilds the camera every frame, so nothing accumulates).
//  - lens: edge vignette with dive pressure, and at dive speed the colours blur outward and dance
//    (a red-to-blue run toward the edges, a slow hue and saturation breathing, light smear). All of
//    it keeps growing with the metres fallen, full only for a drop from the ceiling to the floor.
//  - streaks and scraps: soot, grit and mist streaking past near the camera, paper scraps tumbling
//    in a train's wake. One draw call each, hidden (and not updated) when the air is quiet.
//  - sound: rush, whistle, whump and the train's wake shove, read by main.js's listen().
//
// When he is not flying, or the air is calm, every output is zero and the particles are hidden.
import * as T from 'three'
import {trainState} from './railway.js'
import {UNITS,TRAIN_LENGTH} from './railway-train.js'

const {clamp}=T.MathUtils
// GLSL-style: the edges may be given high to low (a falling step), which three's smoothstep does not allow
const smoothstep=(x,a,b)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const damp=(a,b,rate,dt)=>a+(b-a)*(1-Math.exp(-rate*dt))

// ── tuning ───────────────────────────────────────────────────────────────────────────────────
export const AIR={
 // train field (metres, m/s at the train's top speed of 30 m/s)
 BODY_R:2.5,       // effective half-section of the cars
FALLOFF:11,       // e-folding distance from the body
 REACH:45,         // nothing felt beyond this radius
 BOW:6,            // outward shove at the nose
 BOW_FWD:2.2,      // and forward with it
 SUCK:0.9,         // inward draw along the body (never inside SAFE)
 DRAG:2.4,         // air carried along the flanks
 WAKE:7,           // air dragged along behind the tail
 WAKE_LEN:85,      // wake decay length behind the tail
 TURB:3.4,         // turbulent buffeting in the wake
 SAFE:8,           // inside this radius no inward push at all
 CAP:6,            // the whole push never exceeds this
 // dive
 DIVE_SPEED:[34,72],   // the rush builds across this airspeed
 DANCE_SPEED:[48,70],  // the colours start to dance across this
 DANCE_DROP:[60,260],  // ...scaled by how far he has fallen (m): a first part that is all there after
 PRESS_DROP:[15,120],  //    a short drop from the towers,
 // and a second part that grows with every metre of one unbroken fall, and is full only for the
 // whole height of the world: over the clouds (the 820 m ceiling) down to the floor (-321). The
 // last metres of that go to levelling off, so it is full at FULL_DROP.
 FULL_DROP:1060,
 DANCE:[.95,1.55],     // colour blur: strength of the first part and of the second (1 was the old most)
 PRESS:.35,            // pressure (vignette, streaks, rush of air, cape): what the second part adds
 STREAK:.9,            // streaks: how much longer they are at the full depth
 CALM:[.55,.3],        // prefers-reduced-motion: what is left of the pressure and of the colour
}

// smooth 1-D value noise (deterministic, no allocation)
function h1(i){i=Math.imul(i^0x5bd1e995,0x27d4eb2d);i^=i>>>15;i=Math.imul(i,0x165667b1);return ((i^(i>>>13))>>>0)/4294967296}
function vn(t,seed){const i=Math.floor(t),f=t-i,u=f*f*(3-2*f),a=h1(i*131+seed),b=h1((i+1)*131+seed);return (a+(b-a)*u)*2-1}

const STREAKS=240,SCRAPS=18,SPHERE=16

// Streaks are thin camera-facing ribbons (lines would be one pixel): each vertex knows the other
// end of its streak and is pushed sideways in screen space, a little wider when near, tapering to
// the tail. Grit and soot catch the lamplight warm; mist and rain are cool.
function streakMaterial(){
 return new T.ShaderMaterial({
  transparent:true,depthWrite:false,fog:false,side:T.DoubleSide,
  uniforms:{opacity:{value:0},grit:{value:new T.Color(.66,.55,.42)},mist:{value:new T.Color(.62,.68,.78)},wet:{value:0},px:{value:720}},
  vertexShader:`attribute vec3 other;attribute float side,head,kind;uniform float px;varying float vHead;varying float vKind;
   void main(){vHead=head;vKind=kind;
    vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.),b=projectionMatrix*modelViewMatrix*vec4(other,1.);
    float asp=projectionMatrix[1][1]/projectionMatrix[0][0];
    vec2 d=(a.xy/max(a.w,1e-3)-b.xy/max(b.w,1e-3))*vec2(asp,1.)*(head*2.-1.);
    d=length(d)>1e-6?normalize(d):vec2(1.,0.);
    float w=clamp(.045*px/max(a.w,.1),1.1,4.5)*mix(.3,1.,head);
    a.xy+=vec2(-d.y/asp,d.x)*side*w/px*a.w;
    gl_Position=a;}`,
  fragmentShader:`uniform float opacity,wet;uniform vec3 grit,mist;varying float vHead;varying float vKind;
   void main(){vec3 c=mix(grit,mist,clamp(vKind+wet,0.,1.));float a=min(1.,opacity*vHead*mix(.75,.55,vKind));
    gl_FragColor=vec4(c,a);}`
 })
}
function scrapMaterial(){
 return new T.ShaderMaterial({
  transparent:true,depthWrite:false,fog:false,
  uniforms:{opacity:{value:0},px:{value:600}},
  vertexShader:`attribute float spin;attribute float size;varying float vSpin;uniform float px;
   void main(){vSpin=spin;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(size*px/-mv.z,1.,48.);}`,
  // a thin card seen tumbling: a rectangle whose width breathes with its spin
  fragmentShader:`uniform float opacity;varying float vSpin;
   void main(){vec2 p=gl_PointCoord-.5;float c=cos(vSpin),s=sin(vSpin);p=mat2(c,-s,s,c)*p;
    float w=.08+.34*abs(cos(vSpin*1.7));if(abs(p.x)>w||abs(p.y)>.3)discard;
    float shade=.55+.45*abs(cos(vSpin*1.7));gl_FragColor=vec4(vec3(.56,.52,.44)*shade,opacity);}`
 })
}

export function createAir(scene,u,{film}={}){
 const push=new T.Vector3(),want=new T.Vector3(),tmp=new T.Vector3(),ex=new T.Vector3(),n=new T.Vector3()
 const vel=new T.Vector3(),prevP=new T.Vector3(),flow=new T.Vector3(),fwd=new T.Vector3(),flank=new T.Vector3()
 let primed=false,clock=0
 // eased outputs
 let train=0,bow=0,wake=0,press=0,dance=0,whump=0,flutter=0,fovKick=0,drop=0,prevPitch=0,diving=0,cool=0,deep=0,calmed=false
 const out={push,flutter:0,press:0,dance:0,deep:0,whump:0,train:0,bow:0,wake:0,rush:0,cost:0}

 // ── streaks: each is a segment head..tail; tails trail along the air's motion past the camera
 // four vertices a streak: head (0,1) and tail (2,3), each side of the ribbon
 const sPos=new Float32Array(STREAKS*12),sOther=new Float32Array(STREAKS*12),sHead=new Float32Array(STREAKS*4),sKind=new Float32Array(STREAKS*4),sSide=new Float32Array(STREAKS*4)
 const sP=new Float32Array(STREAKS*3),sV=new Float32Array(STREAKS*3),sLife=new Float32Array(STREAKS),sIdx=[]
 for(let i=0;i<STREAKS;i++){const k=h1(i*7+3)<.5?1:0,v=i*4
  sHead.set([1,1,0,0],v);sSide.set([-1,1,-1,1],v);sKind.fill(k,v,v+4);sLife[i]=-1
  sIdx.push(v,v+2,v+1,v+1,v+2,v+3)}
 const sg=new T.BufferGeometry()
 sg.setAttribute('position',new T.BufferAttribute(sPos,3).setUsage(T.DynamicDrawUsage))
 sg.setAttribute('other',new T.BufferAttribute(sOther,3).setUsage(T.DynamicDrawUsage))
 sg.setAttribute('head',new T.BufferAttribute(sHead,1))
 sg.setAttribute('side',new T.BufferAttribute(sSide,1))
 sg.setAttribute('kind',new T.BufferAttribute(sKind,1))
 sg.setIndex(sIdx)
 const streaks=new T.Mesh(sg,streakMaterial());streaks.frustumCulled=false;streaks.visible=false;streaks.renderOrder=5
 // ── paper scraps in the wake
 const pPos=new Float32Array(SCRAPS*3),pSpin=new Float32Array(SCRAPS),pSize=new Float32Array(SCRAPS),pV=new Float32Array(SCRAPS*3),pRate=new Float32Array(SCRAPS),pLife=new Float32Array(SCRAPS).fill(-1)
 for(let i=0;i<SCRAPS;i++){pSize[i]=.14+.16*h1(i*13+1);pRate[i]=(h1(i*17+5)-.5)*14}
 const pg=new T.BufferGeometry()
 pg.setAttribute('position',new T.BufferAttribute(pPos,3).setUsage(T.DynamicDrawUsage))
 pg.setAttribute('spin',new T.BufferAttribute(pSpin,1).setUsage(T.DynamicDrawUsage))
 pg.setAttribute('size',new T.BufferAttribute(pSize,1))
 const scraps=new T.Points(pg,scrapMaterial());scraps.frustumCulled=false;scraps.visible=false;scraps.renderOrder=5
 scene.add(streaks,scraps)

 // ── the train field at p → writes world velocity (m/s) into `flow`; returns the cues
 const cue={bow:0,wake:0,near:0,r:99,nx:0,ny:0,nz:0}
 function trainField(p,o=flow,withTurb=true,seed=0){
  o.set(0,0,0);cue.bow=cue.wake=cue.near=0;cue.r=99
  const M=u.railCars?.value,v=trainState.v
  if(!M||v<.5||trainState.hidden>.95)return cue
  // quick reject: beyond the train's length plus reach from its middle
  const dx0=p.x-trainState.x,dy0=p.y-trainState.y,dz0=p.z-trainState.z
  if(dx0*dx0+dy0*dy0+dz0*dz0>(TRAIN_LENGTH+AIR.WAKE_LEN*2+AIR.REACH)**2)return cue
  // nearest car body (its own frame: x along, y up, z right; layout x: nose 0, tail -216)
  let best=Infinity,bk=0,bx=0,by=0,bz=0
  for(let k=0;k<UNITS.length;k++){
   const q=k*16,X=p.x-M[q+12],Y=p.y-M[q+13],Z=p.z-M[q+14]
   const lx=M[q]*X+M[q+1]*Y+M[q+2]*Z,ly=M[q+4]*X+M[q+5]*Y+M[q+6]*Z-3,lz=M[q+8]*X+M[q+9]*Y+M[q+10]*Z
   const [b1,b0]=UNITS[k],front=k===0?0:b1+3,back=k===UNITS.length-1?-TRAIN_LENGTH:b0-3
   const cx=lx>front?lx-front:lx<back?lx-back:0
   // the tail car's wake reaches back: measure it by the cross-section only
   const d=(k===UNITS.length-1&&lx<back?0:cx*cx)+ly*ly+lz*lz
   if(d<best){best=d;bk=k;bx=lx;by=ly;bz=lz}
  }
  const q=bk*16,r=Math.hypot(by,bz)||1e-3
  if(r>AIR.REACH)return cue
  const vk=clamp(v/22,0,1.2),xa=bx,behind=-TRAIN_LENGTH-xa
  ex.set(M[q],M[q+1],M[q+2])
  n.set(M[q+4]*by+M[q+8]*bz,M[q+5]*by+M[q+9]*bz,M[q+6]*by+M[q+10]*bz).divideScalar(r) // outward
  const near=Math.exp(-Math.max(0,r-AIR.BODY_R)/AIR.FALLOFF)*(1-smoothstep(r,AIR.REACH*.7,AIR.REACH))
  const bowK=Math.exp(-(((xa-4)/11)**2))*near
  const body=smoothstep(xa,-4,-20)*(1-smoothstep(xa,-TRAIN_LENGTH+10,-TRAIN_LENGTH))*near
  const wideR=AIR.FALLOFF+Math.max(0,behind)*.12
  const nearW=Math.exp(-Math.max(0,r-AIR.BODY_R)/wideR)*(1-smoothstep(r,AIR.REACH*.7,AIR.REACH))
  const wakeK=behind>0?Math.exp(-behind/AIR.WAKE_LEN)*nearW:smoothstep(xa,-TRAIN_LENGTH+60,-TRAIN_LENGTH)*near*.6
  let radial=vk*(AIR.BOW*bowK-AIR.SUCK*body*smoothstep(r,AIR.SAFE,AIR.SAFE+5))
  const along=vk*(AIR.BOW_FWD*bowK+AIR.DRAG*body*.5+AIR.WAKE*wakeK)
  o.copy(ex).multiplyScalar(along)
  if(withTurb){
   const turb=vk*AIR.TURB*(wakeK+.25*body),tt=clock*1.4
   if(turb>.01){
    tmp.set(vn(tt+xa*.04,11+seed),vn(tt*1.1+xa*.05,23+seed)*.7,vn(tt*.9+xa*.04,37+seed)).multiplyScalar(turb)
    o.add(tmp)
   }
  }
  o.addScaledVector(n,radial)
  // never toward the cars when close: strip any inward component inside SAFE
  if(r<AIR.SAFE+4){const into=o.dot(n),guard=1-smoothstep(r,AIR.SAFE,AIR.SAFE+4);if(into<0)o.addScaledVector(n,-into*guard)}
  cue.bow=bowK*vk;cue.wake=1.6*wakeK*vk+.3*body*vk;cue.near=near*vk;cue.r=r;cue.nx=n.x;cue.ny=n.y;cue.nz=n.z
  return cue
 }

 function quiet(dt){
  const k=1-Math.exp(-dt*4)
  train+=(0-train)*k;bow+=(0-bow)*k;wake+=(0-wake)*k;press+=(0-press)*k;dance+=(0-dance)*k;whump+=(0-whump)*k;flutter+=(0-flutter)*k;deep+=(0-deep)*k;fovKick+=(0-fovKick)*k
  push.multiplyScalar(1-k);if(push.lengthSq()<1e-4)push.set(0,0,0)
  if(press<1e-3&&dance<1e-3&&whump<1e-3&&wake<1e-3&&bow<1e-3){press=dance=whump=wake=bow=train=flutter=fovKick=deep=0;streaks.visible=scraps.visible=false}
 }

 // dt: world dt. live: flying and not paused. pilot: speed, pitch, position. root: glider.
 // calm: prefers-reduced-motion.
 function update(dt,live,pilot,root,{rain=0,calm=false}={}){
  const t0=performance.now()
  calmed=calm
  clock+=dt
  if(!live||dt<=0){quiet(Math.max(dt,1/60));writeOut(root);return out}
  const p=pilot.position
  if(!primed||p.distanceTo(prevP)>60){prevP.copy(p);vel.set(0,0,0);primed=true;drop=0;prevPitch=pilot.pitch}
  tmp.subVectors(p,prevP).divideScalar(dt);prevP.copy(p);vel.lerp(tmp,1-Math.exp(-dt*12))
  const speed=pilot.speed||0,pitch=pilot.pitch||0
  fwd.set(-Math.sin(pilot.yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(pilot.yaw)*Math.cos(pitch))

  // ── the train
  const c=trainField(p,want,true,0)
  flank.set(-c.nx,-c.ny,-c.nz).multiplyScalar(c.r) // from him to the nearest car body
  const m=want.length();if(m>AIR.CAP)want.multiplyScalar(AIR.CAP/m)
  push.lerp(want,1-Math.exp(-dt*5))
  train=damp(train,c.near,6,dt);bow=damp(bow,c.bow,9,dt);wake=damp(wake,c.wake,5,dt)

  // ── the dive: how steep, how fast, how far he has fallen
  const sink=-vel.y
  if(sink>10)drop+=sink*dt;else drop=Math.max(0,drop-dt*(sink>2?20:90))
  const steep=smoothstep(-pitch,.15,.75)
  const far=clamp(drop/AIR.FULL_DROP,0,1),fast=smoothstep(speed,...AIR.DIVE_SPEED)
  const pW=fast*((.3+.7*steep)*(.4+.6*smoothstep(drop,...AIR.PRESS_DROP))+steep*AIR.PRESS*far)
  press=damp(press,pW,pW>press?2.2:1.4,dt)
  deep=damp(deep,fast*steep*far,steep>.3?3:1.2,dt)
  const dW=smoothstep(speed,...AIR.DANCE_SPEED)*smoothstep(-pitch,.35,.85)*(AIR.DANCE[0]*smoothstep(drop,...AIR.DANCE_DROP)+AIR.DANCE[1]*far)
  dance=damp(dance,dW,dW>dance?1.2:.9,dt)
  // the pull-out: a hard nose-up at speed after a real dive lands a whump
  const pr=(pitch-prevPitch)/dt;prevPitch=pitch
  diving=damp(diving,steep*smoothstep(speed,40,64)*smoothstep(drop,25,120),steep>.3?3:1.2,dt)
  cool=Math.max(0,cool-dt)
  const load=speed*Math.max(0,pr)
  if(cool<=0&&diving>.25&&load>45){whump=Math.max(whump,clamp(.35+diving*.65,0,1)*smoothstep(load,45,140)*(1+.25*far));cool=1.6}
  whump=damp(whump,0,1.6,dt)
  flutter=clamp(1.1*bow+1.3*wake+1.6*press*press+.8*whump,0,2.2)
  fovKick=damp(fovKick,3.5*bow,8,dt)

  // ── streaks and scraps
  const sVis=Math.max(smoothstep(press,.05,.6),clamp(train*1.6+wake*2.+bow*2.,0,1))
  if(sVis>.01)stepStreaks(dt,p,speed,sVis,rain);else streaks.visible=false
  if(wake>.04)stepScraps(dt,p,clamp(wake*1.8,0,1));else{scraps.visible=false;pLife.fill(-1)}
  writeOut(root)
  out.cost=performance.now()-t0
  return out
 }

 function writeOut(root){
  out.flutter=flutter;out.press=press;out.dance=dance;out.deep=deep;out.whump=whump;out.train=train;out.bow=bow;out.wake=wake
  out.rush=clamp(press*1.1+.5*bow+.45*wake,0,1.4)
  if(root)root.userData.air=flutter
  if(film?.air){film.air.lens.value.set(press*(calmed?AIR.CALM[0]:1),dance*(calmed?AIR.CALM[1]:1));if(!calmed)film.air.time.value=clock} // calm: the colours hold still
 }

 // respawn ahead of the glider (inside the forward half of a sphere) so they stream past the camera
 function spawn(i,p,speed){
  const a=h1(i*31+(clock*97|0)),b=h1(i*57+(clock*61|0)),c=h1(i*13+(clock*71|0))
  const r=SPHERE*(.35+.65*Math.cbrt(a)),th=b*Math.PI*2,ph=Math.acos(1-2*c)
  tmp.set(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th)).multiplyScalar(r)
  if(tmp.dot(fwd)<0&&speed>12)tmp.addScaledVector(fwd,-2*tmp.dot(fwd)) // ahead, to come at us
  // beside a train, most of the grit is kicked up off its flank, between him and the cars
  if(train>.05&&h1(i*19+(clock*53|0))<.7)tmp.multiplyScalar(.25).addScaledVector(flank,.45+.45*a).addScaledVector(fwd,4+SPHERE*.7*b)
  sP[i*3]=p.x+tmp.x;sP[i*3+1]=p.y+tmp.y;sP[i*3+2]=p.z+tmp.z
  sV[i*3]=sV[i*3+1]=sV[i*3+2]=0;sLife[i]=.6+1.4*h1(i*3+(clock*13|0))
 }
 function stepStreaks(dt,p,speed,vis,rain){
  streaks.visible=true
  streaks.material.uniforms.opacity.value=vis*(calmed?.5:1)
  streaks.material.uniforms.wet.value=rain*.6
  streaks.material.uniforms.px.value=globalThis.innerHeight??720
  const R2=SPHERE*SPHERE*1.3
  for(let i=0;i<STREAKS;i++){
   const j=i*3
   let dx=sP[j]-p.x,dy=sP[j+1]-p.y,dz=sP[j+2]-p.z
   sLife[i]-=dt
   if(sLife[i]<0||dx*dx+dy*dy+dz*dz>R2){spawn(i,p,speed);dx=sP[j]-p.x;dy=sP[j+1]-p.y;dz=sP[j+2]-p.z}
   // the air at the particle: the train's flow (cheap, no turbulence) plus a per-mote swirl
   tmp.set(sP[j],sP[j+1],sP[j+2])
   let fx=0,fy=0,fz=0
   if(train>.01){trainField(tmp,flow,false);fx=flow.x*2.6;fy=flow.y*2.6;fz=flow.z*2.6 // the eye needs more than the body feels
    const sw=2.2*wake;fx+=sw*vn(clock*2.1+i,i*3+1);fy+=sw*vn(clock*2.3+i,i*3+2);fz+=sw*vn(clock*1.9+i,i*3+3)}
   sV[j]+=(fx-sV[j])*Math.min(1,dt*3);sV[j+1]+=(fy-sV[j+1])*Math.min(1,dt*3);sV[j+2]+=(fz-sV[j+2])*Math.min(1,dt*3)
   sP[j]+=sV[j]*dt;sP[j+1]+=sV[j+1]*dt;sP[j+2]+=sV[j+2]*dt
   // the streak: motion relative to the camera over ~1/40 s, so it reads as a blur of speed
   const rx=sV[j]-vel.x,ry=sV[j+1]-vel.y,rz=sV[j+2]-vel.z,L=.026*(1+(calmed?0:AIR.STREAK*deep))
   const o=i*12,hx=sP[j],hy=sP[j+1],hz=sP[j+2],tx=hx-rx*L,ty=hy-ry*L,tz=hz-rz*L
   sPos[o]=sPos[o+3]=hx;sPos[o+1]=sPos[o+4]=hy;sPos[o+2]=sPos[o+5]=hz
   sPos[o+6]=sPos[o+9]=tx;sPos[o+7]=sPos[o+10]=ty;sPos[o+8]=sPos[o+11]=tz
   sOther[o]=sOther[o+3]=tx;sOther[o+1]=sOther[o+4]=ty;sOther[o+2]=sOther[o+5]=tz
   sOther[o+6]=sOther[o+9]=hx;sOther[o+7]=sOther[o+10]=hy;sOther[o+8]=sOther[o+11]=hz
  }
  sg.attributes.position.needsUpdate=true;sg.attributes.other.needsUpdate=true
 }
 function stepScraps(dt,p,vis){
  scraps.visible=true
  scraps.material.uniforms.opacity.value=vis*.85
  scraps.material.uniforms.px.value=(globalThis.innerHeight??720)*.9
  for(let i=0;i<SCRAPS;i++){
   const j=i*3
   pLife[i]-=dt
   const dx=pPos[j]-p.x,dy=pPos[j+1]-p.y,dz=pPos[j+2]-p.z
   if(pLife[i]<0||dx*dx+dy*dy+dz*dz>SPHERE*SPHERE*1.6){
    const a=h1(i*5+(clock*37|0)),b=h1(i*9+(clock*29|0)),c=h1(i*11+(clock*43|0))
    pPos[j]=p.x+(a-.5)*22+fwd.x*8;pPos[j+1]=p.y+(b-.5)*10+fwd.y*8;pPos[j+2]=p.z+(c-.5)*22+fwd.z*8
    pV[j]=pV[j+1]=pV[j+2]=0;pLife[i]=2+2*a
   }
   tmp.set(pPos[j],pPos[j+1],pPos[j+2]);trainField(tmp,flow,false)
   const sw=3.2*wake,tt=clock*1.6+i*7
   flow.x+=sw*vn(tt,i*5+1);flow.y+=sw*(vn(tt*1.2,i*5+2)*.8+.15);flow.z+=sw*vn(tt*.9,i*5+3)
   for(let a=0;a<3;a++){pV[j+a]+=(flow.getComponent(a)-pV[j+a])*Math.min(1,dt*1.8);pPos[j+a]+=pV[j+a]*dt}
   pPos[j+1]-=dt*.6 // paper settles
   pSpin[i]+=pRate[i]*dt*(.4+wake)
  }
  pg.attributes.position.needsUpdate=true;pg.attributes.spin.needsUpdate=true
 }

 // After the chase camera posed this frame: wobble, buffet and lens. Never accumulates.
 function view(camera){
  if(train<1e-3&&press<1e-3&&whump<1e-3&&bow<1e-3)return
  const t=clock
  // the train's wake: a slow roll wobble and a little pitch, 1.5-4 Hz, smooth noise
  const w=wake*.9+bow*.4
  let roll=w*(.03*vn(t*3.1,101)+.012*vn(t*5.3,103))
  let pitch=w*(.008*vn(t*2.7,107)+.004*vn(t*6.1,109))
  // the dive: a fine, high-frequency buffet (small angles, 9-17 Hz, smooth)
  // The buffet stops growing where it always did: a longer fall brings more colour, not more shake.
  const b=Math.min(1,press)**2*.0042+Math.min(1,dance*.8)*.0018
  roll+=b*(vn(t*13,211)+.5*vn(t*17.3,213))
  pitch+=b*(vn(t*11.2,217)+.5*vn(t*15.7,219))
  // the whump: the view sags a touch under the load, then settles
  pitch-=.035*Math.min(1,whump)**2
  camera.rotateX(pitch);camera.rotateZ(roll)
  // lens: a tiny kick as the nose passes, a widening with dive pressure, a squeeze on the whump
  const df=fovKick+4.5*press+1.5*dance-5*whump
  if(Math.abs(df)>.01){camera.fov+=df;camera.updateProjectionMatrix()}
 }

 return {update,view,out,trainField,streaks,scraps,state:()=>({train,bow,wake,press,dance,whump,flutter,deep,drop,push:push.toArray()})}
}
