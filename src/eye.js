// r6-eye — the watching city (Claude, 2026-12-17).
//
// The Belfry (district.belfry, x 31 z -386) becomes the city's clock tower: a great backlit dial is
// hung on the south face of its shaft (y 109, under the bell chamber) and in front of the dial, slung
// from an iron girder on the parapet, a mechanical eye turns in a two-axis gimbal. Its iron ball is
// riveted in plates; two brass lids close over it like shutters; a nine-bladed iris opens and shuts in
// front of a Fresnel lens with an arc lamp behind it; gears drive the yaw and the pitch; cables, stays
// and a red recording lamp. The dial is the eye's iris seen from afar: a ring of light with a dark
// ball and a white point in it, readable from the Terrace (dead ahead on the avenue at 380 m) and from
// the whole southern half of the guided circuit.
//
// The searchlight sweeps the city in a patient, deterministic patrol (a pure function of the scene
// clock), lingers on places (the Terrace, the Lamplighters' Bridge, the Loggia of Hours, the Belfry
// Cut, the avenue, a few windows, the express). r7-polish: it never looks for the glider any more. The
// patrol steers clear of the player (the glider in flight, the camera always), so the beam only ever
// crosses him in passing, quickly, and its light on him is a soft wash (eyeGentle). It never lights
// the upper city: the pitch stops at the horizon. Its light lands on every surface that goes through
// bus() (src/bus.js busSpot*), reaching only as far as the first solid the axis meets (one segmented
// march of the collision world per frame, ~0.04 ms).
//
// Cost: 2 draw calls (src/eye.js solid + light), boards included (src/billboard.js writes into the
// same two meshes). Per frame on the CPU: one march, one wall-clock read, a few trig, ~16 uniforms.
// Nothing here is solid: it is added after collision is gathered and sits ≥ 21 m from any auto-fly
// leg and ≥ 95 m from the guided circuit (tools/eye-probe.mjs).
import * as T from 'three'
import {busGLSL,busSpotUniforms} from './bus.js'
import {writer,sprites,PART,MAT,rgb,v3} from './eye-kit.js'
import {billboards,makeAtlas,FLICKER_GLSL} from './billboard.js'
import {blimpPosition} from './blimp.js'
import {rainU} from './rain.js' // r7-polish: the Rain switch dims the rain in the beam

// The eye's centre and the dial behind it (world). The Belfry's south face is at z -375; its
// pilasters stand 1.34 m proud, so the dial drum hangs in front of them.
export const EYE={x:31,y:109,z:-366.8,R:4}
export const DIAL={x:31,y:109,z:-373.3,R:8.2}
const C=[EYE.x,EYE.y,EYE.z],R=EYE.R
const LIMIT={yaw:1.7,down:-1.36,up:-.02} // radians; up stops at the horizon: the eye looks down only
const BEAM={open:.056,r0:1.1,reach:900} // half-angle (rad), lens aperture radius, far reach
// r7-polish: the player keeps out of the beam. Within AVOID.r (rad, seen from the eye) of him the aim is
// pushed off him smoothly; at most it stays AVOID.min away, just outside the cone's edge (BEAM.open).
const AVOID={r:.16,min:.08}
// r7-polish: the beam's light on the glider: a fraction of the city's, never more than a wash.
const GENTLE={k:.22,max:.5}
const COLD=[.88,.94,1] // the eye's light: colder than any lamp in the city

// ── Where it looks ───────────────────────────────────────────────────────────────────────────
// A patrol of places, each held for `hold` seconds with a slow searching drift of `drift` metres,
// joined by slews of `slew` seconds (r7-polish: 2-3 s, smootherstep eased, then a critically damped spring). 'sweep' walks the aim from a to b over the hold. Kinds 'train'
// and 'blimp' follow moving things. Lines of sight measured from the lens (tools/eye-poi.mjs).
const PATROL=[
 // r7-polish: the Terrace hold now lands on the tower ahead and to the right (it used to sit on the
 // opening's camera, 10 m in front of the visitor); the beam still reaches toward the opening frame.
 {at:[52,8,-74],hold:9,drift:3,slew:3,name:'terrace'},
 {at:[0,40.5,21.5],hold:6,drift:1.5,slew:2.4,name:'board-expected'},    // the great board behind the terrace
 {sweep:[[-6,-30,-300],[2,-26,-150]],hold:10,slew:2.6,name:'avenue'},
 {at:[-70,-118,-150],hold:8,drift:4,slew:2.6,name:'lamplighters-bridge'},
 {at:[-50,-28,-161],hold:6,drift:2,slew:2.2,name:'window'},
 {at:[-55,43,-113],hold:7,drift:2,slew:2.6,name:'loggia-of-hours'},
 {kind:'train',hold:9,slew:2.4,name:'express'},
 {at:[26,4,-214],hold:5,drift:2,slew:2.2,name:'window'},
 {at:[30,-111,-300],hold:7,drift:5,slew:2.6,name:'belfry-cut'},
 {sweep:[[-40,63,-249],[-104,93,-298]],hold:8,slew:2.6,name:'facades'},
 {at:[100,17,-210],hold:6,drift:2,slew:2.6,name:'window'},
 {at:[131,97.5,-145],hold:6,drift:1.5,slew:2.6,name:'board-unrecorded'}, // the gilt great board on the circuit
 {at:[-48,-118,-181],hold:7,drift:6,slew:2.6,name:'market'},
 {at:[-171,-32,-323],hold:6,drift:3,slew:3,name:'window'},
]
const CYCLE=PATROL.reduce((s,p)=>s+p.hold+p.slew,0)

// ── Geometry ─────────────────────────────────────────────────────────────────────────────────
const IRON=rgb(0x15171c),IRON2=rgb(0x1d1f25),BRASS=rgb(0x8a6531),BRASS2=rgb(0xa8803f),GILT=rgb(0xc89a4c)
function buildEye(W,S){
 const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],B=[X,Y,Z]
 const at=(x,y,z)=>[C[0]+x,C[1]+y,C[2]+z]
 // the ball (part 2): riveted iron plates, the lens assembly at the front, pitch gears at the poles
 W.with({part:PART.ball,pivot:C},()=>{
  W.with({mat:MAT.iron,tint:IRON,flag:1},()=>W.patch(C,R,B,-1,1,-Math.PI,Math.PI,18,40))
  const zb=Math.sqrt(R*R-2.1*2.1)-.15
  W.with({mat:MAT.brass,tint:BRASS},()=>{
   W.cyl(at(0,0,zb),Z,2.12,R+.42-zb,32,2.12,false)            // bezel barrel
   W.ring(at(0,0,R+.42),Z,1.5,2.24,32)                          // its lip
   W.cyl(at(0,0,R-.3),Z,1.52,.72,32,1.52,false)                 // the inner throat
   for(let k=0;k<16;k++){const a=k/16*Math.PI*2                 // bolts round the lip
    W.cyl(at(Math.cos(a)*1.9,Math.sin(a)*1.9,R+.42),Z,.075,.09,6)}
  })
  W.with({mat:MAT.lens,tint:[1,1,1]},()=>W.ring(at(0,0,R-.28),Z,0,1.52,48))
  // a sun hood over the lens, so it reads as an instrument and not a face
  W.with({mat:MAT.iron,tint:IRON2},()=>{
   for(let k=0;k<10;k++){const a0=.2+k/10*(Math.PI-.4),a1=.2+(k+1)/10*(Math.PI-.4)
    const p=(a,r,z)=>at(Math.cos(a)*r,Math.sin(a)*r,z)
    W.quad(p(a0,2.3,R+.2),p(a1,2.3,R+.2),p(a1,2.42,R+1.15),p(a0,2.42,R+1.15))}
  })
  W.with({mat:MAT.brass,tint:BRASS2},()=>{
   for(const s of[-1,1]){
    W.gear(at(s*4.62,0,0),X,2.0,30,.26,.22)
    W.with({mat:MAT.iron,tint:IRON},()=>W.cyl(at(s*3.7,0,0),[s,0,0],.46,2.1,12))
   }
  })
 })
 // the lids (parts 3, 4), built closed; the shader opens them about the pitch axis
 const lid=(part,Ro,f0,f1,tint)=>W.with({part,pivot:C,mat:MAT.brass,tint,flag:2},()=>{
  W.patch(C,Ro,B,-1,1,f0,f1,16,26)
  W.patch(C,Ro-.13,B,-1,1,f0,f1,12,20,true)
  // the leading edges, as solid strips between the shells
  for(const f of[f0,f1]){for(let i=0;i<24;i++){
   const s0=Math.sin(-Math.PI/2+Math.PI*i/24),s1=Math.sin(-Math.PI/2+Math.PI*(i+1)/24)
   const pt=(s,r)=>{const q=Math.sqrt(1-s*s);return at(s*r,q*Math.sin(f)*r,q*Math.cos(f)*r)}
   W.quad(pt(s0,Ro-.13),pt(s1,Ro-.13),pt(s1,Ro+.06),pt(s0,Ro+.06))}}
 })
 lid(PART.lidUp,4.62,0,Math.PI,BRASS)
 lid(PART.lidDn,4.47,-Math.PI,0,rgb(0x7a5a2c))
 // the yoke (part 1): crossbar, fork arms, bearing bosses, spindle, yaw gear, pitch motors, cables
 W.with({part:PART.yaw,pivot:C},()=>{
  W.with({mat:MAT.iron,tint:IRON2},()=>{
   W.box(at(0,7.1,0),[5.75,.42,.5])
   for(const s of[-1,1]){
    W.box(at(s*5.35,3.05,0),[.36,4.2,.55])
    W.box(at(s*5.35,7.1,0),[.6,.62,.7])
    W.box(at(s*5.95,2.7,.1),[.32,.45,.55])                 // pitch motor
   }
   W.cyl(at(0,7.4,0),Y,.55,4.0,14)                          // spindle
  })
  W.with({mat:MAT.brass,tint:BRASS},()=>{
   for(const s of[-1,1]){
    W.cyl(at(s*4.92,0,0),[s,0,0],.92,1.05,18)               // bearing boss
    W.cyl(at(s*5.97,0,0),[s,0,0],.62,.18,14)
    W.box(at(s*5.35,6.4,.56),[.42,.06,.04])                 // brass strap on the arm
    W.cyl(at(s*6.27,2.7,.1),[s,0,0],.2,.14,8)               // motor cap
   }
   W.gear(at(0,10.5,0),Y,2.05,40,.3,.2)                     // yaw ring gear
   W.box(at(0,7.1,.52),[1.2,.22,.03])                       // maker's plate (blank brass)
  })
  W.with({mat:MAT.cable,tint:[.02,.02,.025]},()=>{
   for(const s of[-1,1])W.cable(at(s*.4,9.2,.6),at(s*5.9,3.2,.62),.9,.09,9)
  })
 })
 for(const s of[-1,1])W.with({part:PART.pitchGear,pivot:at(s*4.62,2.67,0),mat:MAT.brass,tint:GILT},()=>
  W.gear(at(s*4.62,2.67,0),X,.42,10,.3,.12))
 // the girder from the parapet (y 120) to over the eye, stays to the bell chamber, the yaw drive
 const tip=at(0,11.2,0),root=[C[0],120,-377]
 W.with({part:PART.still,mat:MAT.iron,tint:IRON},()=>{
  for(const s of[-1,1]){
   W.box([C[0]+s*1.05,121.4,(root[2]+tip[2])/2-.2],[.16,1.2,(tip[2]-root[2])/2+.6])
   for(let z=root[2]+.6;z<tip[2];z+=1.55)W.bar([C[0]+s*1.05,120.35,z],[C[0]+s*1.05,122.45,z+1.5],.12,[s,0,0])
  }
  W.box([C[0],122.66,(root[2]+tip[2])/2-.2],[1.25,.07,(tip[2]-root[2])/2+.6])
  W.box([C[0],120.16,(root[2]+tip[2])/2-.2],[1.25,.07,(tip[2]-root[2])/2+.6])
  for(let z=root[2]+.4;z<tip[2]+.6;z+=1.55)W.box([C[0],121.4,z],[.95,.08,.08])
  W.box([C[0],121.2,-376.3],[2.3,1.4,1.3])                  // anchor block on the parapet
  W.cyl([C[0],119.4,C[2]],Y,1.25,1.4,18)                    // spindle housing
  W.box([C[0]+2.85,120.4,C[2]],[.55,.75,.6])                // yaw motor
  for(const s of[-1,1]){
   const a=[C[0]+s*1.1,122.6,C[2]+.4],b=[C[0]+s*9.6,129.3,-377.2]
   W.bar(a,b,.13)
   W.with({mat:MAT.brass,tint:BRASS},()=>W.bar(v3.add(a,v3.mul(v3.sub(b,a),.45)),v3.add(a,v3.mul(v3.sub(b,a),.52)),.26))
  }
  // the red lamp's cage over the tip
  W.cyl([C[0],122.73,C[2]+.5],Y,.36,.2,10)
  for(let k=0;k<4;k++){const a=k*Math.PI/2+.4;W.bar([C[0]+Math.cos(a)*.34,122.9,C[2]+.5+Math.sin(a)*.34],[C[0]+Math.cos(a)*.3,123.75,C[2]+.5+Math.sin(a)*.3],.05)}
 })
 W.with({part:PART.yawGear,pivot:[C[0]+2.85,119.5,C[2]],mat:MAT.brass,tint:GILT},()=>
  W.gear([C[0]+2.85,119.55,C[2]],Y,.5,12,.32,.14))
 W.with({part:PART.still,mat:MAT.bulb,tint:[1,.08,.05],flag:9},()=>W.cyl([C[0],122.93,C[2]+.5],Y,.22,.62,10,.15))
 S.halo([C[0],123.25,C[2]+.5],1.6,[1,.12,.06],4)
 // two cowled work lamps under the girder, aimed at the dial
 for(const s of[-1,1]){
  const p=[C[0]+s*1.85,119.7,-371.6]
  W.with({part:PART.still,mat:MAT.cowl,tint:IRON2},()=>{W.cyl(p,[0,-.6,-.8],.42,.6,10,.28,true);W.bar([C[0]+s*1.15,120.2,-371.6],p,.1)})
  W.with({part:PART.still,mat:MAT.bulb,tint:[1,.78,.5],flag:0},()=>W.cyl(v3.add(p,[0,-.33,-.45]),[0,-.6,-.8],.25,.08,8))
  S.halo(v3.add(p,[0,-.5,-.7]),1.5,[1,.72,.4],2)
 }
 // the lens glare (moves with the ball; the shader places it at the lens)
 S.halo(C,1,COLD,1)
}

// The dial: a backlit ivory face in a brass bezel on an iron drum, iron lashes along its upper rim,
// and two hands that keep the real local time.
function buildDial(W,rect){
 const D=[DIAL.x,DIAL.y,DIAL.z],Z=[0,0,1]
 W.with({part:PART.still,mat:MAT.iron,tint:IRON},()=>{
  W.cyl([D[0],D[1],-375.05],Z,DIAL.R+.25,1.6,48)
 })
 W.with({part:PART.still,mat:MAT.brass,tint:BRASS},()=>{
  W.ring([D[0],D[1],D[2]+.08],Z,DIAL.R-.05,DIAL.R+.62,64)
  W.cyl([D[0],D[1],-375.05],Z,DIAL.R+.62,1.85,64,DIAL.R+.62,false)
  W.ring([D[0],D[1],D[2]+.12],Z,DIAL.R+.3,DIAL.R+.42,64)
 })
 // the face, mapped onto its square of the atlas
 const [u0,v0,u1,v1]=rect
 W.with({part:PART.still,mat:MAT.dial,tint:[1,1,1]},()=>{
  const n=64,c=[D[0],D[1],D[2]],uvOf=(x,y)=>[u0+(x/DIAL.R*.5+.5)*(u1-u0),v0+(y/DIAL.R*.5+.5)*(v1-v0)]
  for(let k=0;k<n;k++){const a=k/n*Math.PI*2,b=(k+1)/n*Math.PI*2
   const p=[D[0]+Math.cos(a)*DIAL.R,D[1]+Math.sin(a)*DIAL.R,D[2]],q=[D[0]+Math.cos(b)*DIAL.R,D[1]+Math.sin(b)*DIAL.R,D[2]]
   W.tri(c,p,q,[uvOf(0,0),uvOf(p[0]-D[0],p[1]-D[1]),uvOf(q[0]-D[0],q[1]-D[1])])}
 })
 // lashes: iron spikes along the upper rim, longest at the top; studs along the lower rim
 W.with({part:PART.still,mat:MAT.iron,tint:IRON2},()=>{
  for(let k=0;k<17;k++){const a=.2+k/16*(Math.PI-.4),s=Math.sin(a)
   const base=[D[0]+Math.cos(a)*(DIAL.R+.5),D[1]+Math.sin(a)*(DIAL.R+.5),D[2]-.3]
   const dir=v3.norm([Math.cos(a),Math.sin(a),.18])
   W.cyl(base,dir,.34,1.3+2.6*s*s*s,4,.03)}
 })
 W.with({part:PART.still,mat:MAT.brass,tint:GILT},()=>{
  for(let k=0;k<9;k++){const a=Math.PI+.35+k/8*(Math.PI-.7)
   W.cyl([D[0]+Math.cos(a)*(DIAL.R+.75),D[1]+Math.sin(a)*(DIAL.R+.75),D[2]-.2],Z,.2,.35,8,.08)}
 })
 // hands, drawn pointing at twelve; a brass outline behind a black blade
 const hand=(part,z,len,w)=>{
  const pv=[D[0],D[1],z]
  const blade=[[0,-1.2],[w*.6,-.9],[w*.55,0],[w*.3,len*.62],[w*1.1,len*.74],[0,len],[-w*1.1,len*.74],[-w*.3,len*.62],[-w*.55,0],[-w*.6,-.9]]
  const fan=(pts,dz,o)=>{for(let i=1;i+1<pts.length;i++){const p=(q)=>[D[0]+q[0]*o,D[1]+q[1]*(o>1?1.02:1),z+dz];W.tri(p(pts[0]),p(pts[i]),p(pts[i+1]))}}
  W.with({part,pivot:pv,mat:MAT.brass,tint:GILT},()=>fan(blade,-.04,1.25))
  W.with({part,pivot:pv,mat:MAT.iron,tint:[.012,.012,.016]},()=>{fan(blade,.03,1);W.cyl([D[0],D[1],z-.1],Z,.5,.3,12)})
 }
 hand(PART.hour,DIAL.z+.32,5.3,.55)
 hand(PART.minute,DIAL.z+.5,7.5,.4)
}

// ── Materials ────────────────────────────────────────────────────────────────────────────────
const ROT=`
 vec3 rotX(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,v.y*c-v.z*s,v.y*s+v.z*c);}
 vec3 rotY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x*c+v.z*s,v.y,-v.x*s+v.z*c);}
 vec3 rotZ(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x*c-v.y*s,v.x*s+v.y*c,v.z);}
`
const SOLID_VERT=`
 attribute vec3 tint;attribute vec4 info;attribute vec3 pivot;
 uniform vec3 eyeC;uniform vec4 eyeAng;uniform vec2 eyeHands;
 varying vec3 vW,vN,vL,vT,vA;varying vec4 vI;varying vec2 vUv;
 ${ROT}
 void main(){
  vec3 p=position,n=normal;float part=info.x;
  if(part>.5){
   float yaw=eyeAng.x,pitch=eyeAng.y;
   if(part<1.5){p=rotY(p-eyeC,yaw)+eyeC;n=rotY(n,yaw);}
   else if(part<4.5){
    float a=-pitch-(part>2.5&&part<3.5?eyeAng.z:0.)+(part>3.5?eyeAng.w:0.);
    p=rotY(rotX(p-eyeC,a),yaw)+eyeC;n=rotY(rotX(n,a),yaw);
   }else if(part<6.5){float a=-(part<5.5?eyeHands.x:eyeHands.y);p=rotZ(p-pivot,a)+pivot;n=rotZ(n,a);}
   else if(part<7.5){float a=-pitch*4.8;p=rotX(p-pivot,a)+pivot;n=rotX(n,a);p=rotY(p-eyeC,yaw)+eyeC;n=rotY(n,yaw);}
   else{float a=-yaw*4.1;p=rotY(p-pivot,a)+pivot;n=rotY(n,a);}
  }
  vL=position-eyeC;vT=tint;vI=info;vUv=uv;vA=pivot;
  vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=mat3(modelMatrix)*n;
  gl_Position=projectionMatrix*viewMatrix*w;
 }`
const SOLID_FRAG=`
 uniform vec3 eyeC;uniform vec4 eyeLook;uniform float clock;uniform sampler2D atlas;uniform vec2 atlasSlot;
 varying vec3 vW,vN,vL,vT,vA;varying vec4 vI;varying vec2 vUv;
 ${busGLSL}
 ${FLICKER_GLSL}
 float h1(float n){return fract(sin(n*91.345)*43758.5453);}
 const vec3 DIALC=vec3(${DIAL.x.toFixed(2)},${DIAL.y.toFixed(2)},${(DIAL.z+.6).toFixed(2)});
 // Night light on metal: dull red sky above, amber city below, the dial's glow from behind the
 // ball (a rim on its edges), two warm work lamps under the girder.
 vec3 lit(vec3 base,vec3 N,vec3 V,float spec,float gloss){
  vec3 amb=mix(vec3(.05,.03,.032),vec3(.11,.045,.035),.5+.5*N.y)+vec3(.09,.055,.03)*max(-N.y,0.);
  vec3 c=base*amb*1.3;
  vec3 L=DIALC-vW;float d=length(L);L/=d;
  float front=smoothstep(-1.,1.,vW.z-DIALC.z+.6);
  vec3 dl=vec3(1.,.8,.52)*40./(d*d+40.)*front;
  vec3 H=normalize(L+V);
  c+=dl*(base*max(dot(N,L),0.)*1.3+spec*pow(max(dot(N,H),0.),gloss));
  for(int i=0;i<2;i++){
   vec3 lp=vec3(eyeC.x+(i==0?-1.85:1.85),119.2,-372.3);
   vec3 l=lp-vW;float dd=length(l);l/=dd;
   vec3 wl=vec3(1.,.72,.42)*9./(dd*dd+4.);
   c+=wl*(base*max(dot(N,l),0.)+spec*pow(max(dot(N,normalize(l+V)),0.),gloss));
  }
  // the eye's own fill: the lamplit city to the south and below finds its front (only near the eye)
  float nearEye=1.-smoothstep(9.,14.,distance(vW,eyeC));
  vec3 F=normalize(vec3(.15,-.35,1.));
  c+=nearEye*(base*vec3(.55,.32,.2)*max(dot(N,F),0.)*1.6+spec*vec3(.6,.35,.2)*pow(max(dot(N,normalize(F+V)),0.),gloss)*.6);
  // the city glow catches the brass from below and beside
  c+=spec*vec3(.5,.22,.1)*.12*pow(max(dot(reflect(-V,N),vec3(0.,-.4,.9)),0.),4.);
  return c;
 }
 void main(){
  vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
  vec3 V=normalize(cameraPosition-vW);
  float mat=vI.y,flag=vI.w;
  vec3 base=vT,c;
  if(mat<.5||mat>5.5){                                    // iron, cable, frame, cowl
   float sp=mat<.5?.35:mat<6.5?.08:mat<7.5?.15:.3;
   if(flag>.5&&flag<1.5){                                 // the ball: riveted plates
    vec3 l=normalize(vL);float th=acos(clamp(l.z,-1.,1.)),ph=atan(l.y,l.x);
    float u=th*${R.toFixed(1)},v=ph*${R.toFixed(1)}*sin(th);
    float sr=fract(u/1.45),ds=min(sr,1.-sr)*1.45;
    float sm=fract(ph/.7854),dm=min(sm,1.-sm)*.7854*${R.toFixed(1)}*sin(th);
    float seam=1.-smoothstep(.0,.05,min(ds,dm));
    float riv=1.-smoothstep(.045,.075,length(vec2(ds-.14,(fract(v/.38)-.5)*.38)));
    riv=max(riv,1.-smoothstep(.045,.075,length(vec2(dm-.14,(fract(u/.38)-.5)*.38))));
    float plate=h1(floor(u/1.45)*7.+floor(ph/.7854));
    base*=.8+.45*plate;base=mix(base,vec3(.005),seam*.8);base=mix(base,vec3(.5,.36,.16),riv*.85);
    sp=mix(sp,.9,riv);
   }
   c=lit(base,N,V,sp,mat<.5?24.:12.);
  }else if(mat<1.5){                                      // brass
   vec3 b=base;
   if(flag>1.5){                                          // lids: ribs and a riveted leading edge
    float up=vL.y>0.?1.:-1.;float f=atan(up*vL.y,vL.z);
    float e=min(abs(f),abs(3.1416-abs(f)))*4.6;
    float rib=1.-smoothstep(.03,.07,abs(fract(vL.x/.85)-.5)*.85);
    b*=1.-.35*rib*step(.5,e);
    float band=1.-smoothstep(.35,.42,e);
    float riv=band*(1.-smoothstep(.05,.08,length(vec2(e-.2,(fract(vL.x/.42)-.5)*.42))));
    b=mix(b,b*1.4,band);b=mix(b,vec3(.75,.55,.25),riv);
   }
   c=lit(b,N,V,.9,40.)+b*.04;
  }else if(mat<2.5){                                      // the backlit dial
   vec4 t=texture2D(atlas,vUv);
   vec2 q=(vW.xy-DIALC.xy)/${DIAL.R.toFixed(1)};
   float glow=.95-.25*dot(q,q);
   c=t.rgb*glow*vec3(1.,.9,.74)*1.25;
  }else if(mat<3.5){                                      // the lens behind a nine-bladed iris
   vec2 q=vL.xy/1.52;float r=length(q),a=atan(q.y,q.x);
   float ap=eyeLook.y,seg=.69813,tw=ap*1.9;
   float aa=mod(a-tw,seg)-seg*.5;
   float rp=ap*.9397/cos(aa);
   float open=1.-smoothstep(rp-.02,rp+.02,r);
   float rings=.72+.28*sin(r*70.-clock*.5);
   vec3 glass=vec3(${COLD.join(',')})*eyeLook.x*(1.8+2.6*(1.-smoothstep(0.,max(rp,.05),r)))*rings;
   float k=(a-tw+(r-ap)*2.4)/seg,sf=fract(k);
   float seam=1.-smoothstep(.0,.06,min(sf,1.-sf)*r);
   vec3 blade=vec3(.035,.04,.05)*(.75+.5*h1(floor(k)));
   blade=lit(blade,N,V,.6,30.)+vec3(.4,.28,.12)*seam*.25;
   blade=mix(blade,vec3(.6,.42,.18)*.5,1.-smoothstep(.0,.05,r-rp)); // the aperture's brass edge
   c=mix(blade,glass,open);
   gl_FragColor=vec4(bus(c,vW,N),1.);return;
  }else if(mat<4.5){                                      // bulbs
   float f=flag>8.5?eyeLook.z:flag>.5?vesperFlicker(vI.z,flag-1.,clock):1.;
   c=base*(1.5+2.5*f)*(.08+.92*f);
   gl_FragColor=vec4(bus(c,vW,N),1.);return;
  }else{                                                  // a board face
   vec2 loc=(vUv-vA.xy)/atlasSlot;
   vec4 t=texture2D(atlas,vUv);
   float style=flag;
   if(style>2.5&&t.a<.5)discard;
   vec3 amb=mix(vec3(.05,.035,.032),vec3(.1,.05,.035),.5+.5*N.y);
   float f=style<2.5?vesperFlicker(vI.z,style,clock):0.;
   float wash=f*(.35+.8*smoothstep(-.15,1.05,loc.y))*(1.-.3*pow(abs(loc.x-.5)*2.,3.));
   vec3 lamp=style<.5?vec3(1.,.86,.62):style<1.5?vec3(1.,.8,.56):vec3(1.,.7,.42);
   // painted signs take the floor's lamp-glow; an unlit bill still shows by the city's light
   vec3 street=style>2.5?vec3(.42,.3,.19)*(1.-smoothstep(-280.,-200.,vW.y))+vec3(.12,.09,.07):vec3(.07,.05,.045);
   c=t.rgb*(amb*(style>2.5?2.:2.4)+street+lamp*wash*1.15);
   if(style<.5)c+=t.rgb*pow(max(dot(reflect(-V,N),vec3(0.,.6,.8)),0.),6.)*.25*f; // gilt catches the lamps
  }
  gl_FragColor=vec4(bus(c,vW,N),1.);
 }`
// The beam, the lens glare and the halos. Additive, depth-tested, no depth writes.
const LIGHT_VERT=`
 attribute vec4 corner,colour;
 uniform vec4 beamA,beamD;uniform float beamL,eyeStare;uniform vec3 lensP;
 varying vec3 vW;varying vec4 vK,vC;varying float vIn;
 void main(){
  float kind=corner.z;vK=corner;vC=colour;vIn=0.;
  vec3 p;
  if(kind<.5){
   vec3 D=beamD.xyz,up=abs(D.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.);
   vec3 X=normalize(cross(up,D)),Y=cross(D,X);
   float s=mix(beamA.w,beamL,corner.w);
   p=beamA.xyz+D*s+(X*corner.x+Y*corner.y)*s*beamD.w*1.12;
  }else{
   vec3 c=kind<1.5?lensP:position;float size=corner.w,dc=distance(cameraPosition,c);
   if(kind<1.5){
    vec3 toCam=normalize(cameraPosition-lensP);
    vIn=smoothstep(.985,.9995,dot(toCam,beamD.xyz));
    size=clamp(dc*.03,1.2,9.)*(1.+1.8*eyeStare*vIn); // r7-polish: never swells when it points your way; feat/eye-hunt: unless it has found you
   }
   vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
   p=c+(R*corner.x+U*corner.y)*size+normalize(cameraPosition-c)*(kind<1.5?min(2.5,dc*.1):.3);
  }
  vW=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`
const LIGHT_FRAG=`
 uniform vec4 beamA,beamD,eyeLook;uniform float beamL,beamI,beamInside,beamNear,clock,rainAir,eyeStare;uniform vec3 lensP;
 varying vec3 vW;varying vec4 vK,vC;varying float vIn;
 ${busGLSL}
 ${FLICKER_GLSL}
 float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
 float vnoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
 float h1(float n){return fract(sin(n*91.345)*43758.5453);}
 const vec3 COLD=vec3(${COLD.join(',')});
 // beam light at a point: radial profile and distance falloff
 float beamAt(vec3 X,vec3 A,vec3 D,float tn){
  vec3 v=X-A;float s=dot(v,D);
  float rho=length(v-D*s),Rr=max(s*tn,1e-3);
  float prof=max(1.-(rho*rho)/(Rr*Rr),0.);
  prof*=prof*(.6+.4*prof);
  return prof*smoothstep(beamA.w-.5,beamA.w+3.,s)*(1.-smoothstep(beamL*.9,beamL,s))/(1.+s*s*4e-6);
 }
 void main(){
  float kind=vK.z;
  vec3 c;
  if(kind<.5){
   if(gl_FrontFacing!=(beamInside<.5))discard;
   vec3 O=cameraPosition,r=normalize(vW-O),D=beamD.xyz;
   float tn=beamD.w,cs2=1./(1.+tn*tn);
   vec3 A=beamA.xyz,co=O-A;
   float rd=dot(r,D),cd=dot(co,D);
   float qa=rd*rd-cs2,qb=2.*(rd*cd-dot(r,co)*cs2),qc=cd*cd-dot(co,co)*cs2;
   float disc=qb*qb-4.*qa*qc;
   // the axial slab [start of the lens, end of the reach] in ray distance
   float ta=-1e6,tb=1e6;
   if(abs(rd)>1e-5){ta=(beamA.w-cd)/rd;tb=(beamL-cd)/rd;if(ta>tb){float x=ta;ta=tb;tb=x;}}
   else if(cd<beamA.w||cd>beamL)discard;
   float t0,t1;
   if(disc<0.){if(qa<0.)discard;t0=ta;t1=tb;}
   else{
    float sq=sqrt(disc),e0=(-qb-sq)/(2.*qa),e1=(-qb+sq)/(2.*qa);
    if(e0>e1){float x=e0;e0=e1;e1=x;}
    if(qa<0.){t0=max(e0,ta);t1=min(e1,tb);}
    else{ // outside [e0,e1]: the forward nappe is whichever part the slab keeps
     float a0=max(ta,-1e6),a1=min(e0,tb),b0=max(e1,ta),b1=min(tb,1e6);
     if(a1-a0>b1-b0){t0=a0;t1=a1;}else{t0=b0;t1=b1;}
    }
   }
   t0=max(t0,0.);
   if(t1<=t0)discard;
   float L=t1-t0,sum=0.;
   for(int i=0;i<4;i++){
    float t=t0+L*(float(i)+.5)*.25;
    vec3 X=O+r*t;
    float dust=.45+1.1*vnoise(X*.07+vec3(clock*.13,-clock*.5,clock*.07))*vnoise(X*.21-vec3(0.,clock*.9,0.));
    sum+=beamAt(X,A,D,tn)*dust;
   }
   sum*=L*.25;
   // rain falling through it: thin dashes on a few layers at fixed eye distances
   float rain=0.;
   vec3 Rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
   for(int k=0;k<5;k++){
    float Dk=5.*pow(2.,float(k));
    if(Dk<t0||Dk>t1)continue;
    vec3 X=O+r*Dk;
    float hx=dot(X,Rt)+X.y*.14,cw=Dk*.028;
    float cell=floor(hx/cw),h=h1(cell+float(k)*17.);
    float fx=abs(fract(hx/cw)-(.15+.7*h))*cw;
    float w=max(.01,Dk*.0012);
    float across=1.-smoothstep(w*.5,w*1.4,fx);
    float along=fract((X.y+clock*(9.+4.*h))/(.9+.025*Dk)+h*7.);
    float dash=smoothstep(0.,.05,along)*(1.-smoothstep(.16,.24,along));
    rain+=across*dash*beamAt(X,A,D,tn)*1.1/(1.+Dk*.03);
   }
   // Forward scatter brightens the shaft seen back toward the lens; in or near the cone (beamNear)
   // most of that bloom goes, the rain dims, and a soft clip keeps the whole shaft under a ceiling
   // that drops from 1.1 to .6 there, so the glider and the frame stay readable when it locks on.
   // r7-polish: near the cone the bloom all but goes (was 65%), the rain dims more, the ceiling drops to .4.
   float ph=.55+2.6*(1.-.92*beamNear)*pow(max(dot(-r,D),0.),8.);
   c=COLD*beamI*(sum*.05*ph+rain*rainAir*min(.5+ph*.5,1.4)*(1.-.65*beamNear));
   float cap=mix(1.1,.4,beamNear);
   c=cap*(1.-exp(-c/cap));
   vec3 mid=O+r*(.5*(t0+t1));
   c*=1.-.75*busAir(mid,distance(mid,O)).a;
  }else{
   vec2 q=vK.xy;float r2=dot(q,q);
   if(r2>1.)discard;
   if(kind<1.5){
    // a hard white core with a soft-clipped rim: dazzling straight down the beam, never a white-out
    float core=exp(-r2*40.),halo=exp(-r2*6.)*.3*(1.-.5*vIn),streak=exp(-q.y*q.y*900.)*exp(-abs(q.x)*3.)*(.2+.5*vIn);
    float g=eyeLook.x*(core*2.+halo*.8+streak)*(.45+vIn*.9);
    g*=(1.-beamNear*(1.-eyeStare))*(1.+1.2*eyeStare*vIn); // r7-polish: no glare sprite when the camera is in or near the cone; feat/eye-hunt: unless it has found you
    c=COLD*1.4*(1.-exp(-g/1.4));
   }else{
    float f=kind<2.5?1.:kind<3.5?vesperFlicker(floor(vC.w/8.),mod(vC.w,8.),clock):eyeLook.z;
    c=vC.rgb*exp(-r2*5.)*(1.-r2)*.55*f;
   }
   c*=1.-busAir(vW,distance(vW,cameraPosition)).a;
  }
  gl_FragColor=vec4(busLamp(c),1.);
 }`

// ── Behaviour ────────────────────────────────────────────────────────────────────────────────
const smooth=t=>t*t*(3-2*t),smoother=t=>t*t*t*(t*(6*t-15)+10)
const clampv=(v,a,b)=>Math.min(b,Math.max(a,v))
const hash=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)}
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a))
function anglesTo(p){
 const dx=p[0]-C[0],dy=p[1]-C[1],dz=p[2]-C[2]
 return [clampv(Math.atan2(dx,dz),-LIMIT.yaw,LIMIT.yaw),clampv(Math.atan2(dy,Math.hypot(dx,dz)),LIMIT.down,LIMIT.up)]
}
let watched=null,watchOn=()=>false
// src/main.js tells the eye who to keep its beam off: the glider's root, and whether he is in flight.
export function eyeWatch(root,active){watched=root;watchOn=active}
// feat/courier: the hunt. While `hunted()` returns a world point (the courier carrying contraband),
// the eye leaves its patrol and hunts for it. feat/eye-hunt: in three readable stages.
//  search  it knows roughly where the paper is (a rumour that creeps toward him) and sweeps the beam
//          round that place, lids narrowed. It can only notice him near its aim (HUNT.notice) and
//          with a clear line of sight from the lens; awareness builds over about a second there.
//  spotted the lids snap wide, the iris clenches, the red lamp burns steady, and the beam swings
//          onto him (about a second). Out of sight for HUNT.lost seconds and it goes back to searching.
//  locked  the beam is on him; src/eye-hunt.js raises the heat. Heat over HUNT.warn: the lamp pulses.
// eyeCaught() holds the beam on the place he was taken for a few seconds, then lets go.
// eyeBeam() is the live cone, eyeHuntState() the stage for the feedback (src/eye-hunt.js).
let hunted=null
const HUNT={notice:.24,lost:1.6,warn:.55,hold:3.5,dwell:1}
const hunt={k:0,seen:null,off:[0,0],spread:.3,lostT:0,state:'idle',aware:0,ev:0,lock:0,heat:0,caught:0,angle:9,sees:false,cue:null}
export function eyeHunt(fn){hunted=fn||null}
export function eyeHuntHeat(h){hunt.heat=h}
export function eyeCaught(p){hunt.caught=HUNT.hold;hunt.state='caught';hunt.ev=0;if(p)hunt.seen=[p.x,p.y,p.z]}
// state: idle | search | spotted | locked | caught; aware 0..1 (search); angle: rad between the beam
// axis and him; cue: the last stage change ('spotted', 'locked', 'lost', 'caught'), cleared by the reader
export function eyeHuntState(){return hunt}
export const EYE_HUNT=HUNT
let frameHook=null
// src/eye-hunt.js draws the hunt's feedback once per eye update: fn(dt, camera, t)
export function eyeFrame(fn){frameHook=fn}
const beamNow={p:new T.Vector3(...[31,109,-366.8]),d:new T.Vector3(0,-.3,1).normalize(),cos:Math.cos(.056),reach:300}
export function eyeBeam(){return beamNow}
// r7-polish: the glider's own copy of the spot colour (GENTLE: a soft wash, never a glare). eyeGentle(root)
// swaps it into every bus() material under root; call it after busLink (src/main.js does).
const gentleC={value:new T.Vector4(0,0,0,.9995)}
export function eyeGentle(root){
 let n=0
 root?.traverse(o=>{for(const m of [].concat(o.material||[])){
  if(!m.isShaderMaterial||!m.uniforms?.busSpotC||m.uniforms.busSpotC===gentleC)continue
  m.uniforms.busSpotC=gentleC;m.needsUpdate=true;n++
 }})
 return n
}

export function eye(scene,u,world,{track}={}){
 const t0=typeof performance!=='undefined'?performance.now():0
 const W=writer(),S=sprites()
 buildEye(W,S)
 const atlas=makeAtlas()
 buildDial(W,atlas.rect('dial'))
 const boards=billboards(W,S,atlas)
 S.cone(28)
 const uni={
  ...busSpotUniforms,
  clock:u.clock||{value:0},
  eyeC:{value:new T.Vector3(...C)},
  eyeAng:{value:new T.Vector4(0,-.3,1,1)},
  eyeHands:{value:new T.Vector2(0,0)},
  eyeLook:{value:new T.Vector4(1,.8,0,0)},
  atlas:{value:atlas.texture},
  atlasSlot:{value:new T.Vector2(...atlas.slot)},
  beamA:{value:new T.Vector4(...C,0)},
  beamD:{value:new T.Vector4(0,0,1,.05)},
  beamL:{value:100},beamI:{value:1},beamInside:{value:0},beamNear:{value:0},eyeStare:{value:0},
  rainAir:rainU.rainAir, // r7-polish
  lensP:{value:new T.Vector3(...C)},
 }
 const solid=new T.Mesh(W.geometry(),new T.ShaderMaterial({uniforms:uni,vertexShader:SOLID_VERT,fragmentShader:SOLID_FRAG,side:T.DoubleSide}))
 solid.name='eye';solid.frustumCulled=false;solid.renderOrder=-1e6 // drawn first: it sets the shared spot uniforms
 const light=new T.Mesh(S.geometry(),new T.ShaderMaterial({uniforms:uni,vertexShader:LIGHT_VERT,fragmentShader:LIGHT_FRAG,
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}))
 light.name='eye-light';light.frustumCulled=false;light.renderOrder=10
 scene.add(solid,light)

 // ── the brain: patrol (pure function of t) that steers clear of the player, springs on the angles.
 // r7-polish: no noticing, no lock, no tracking. `lock` stays 0 (kept in the state for old tools).
 const st={t:null,yaw:0,pitch:-.3,vy:0,vp:0,mode:'patrol',lock:0,reach:300}
 const tmp=new T.Vector3(),pl=new T.Vector3()
 const trainAt=(t)=>{
  if(!track)return [0,-40,-200]
  const x=((t*32+299)%800)-260-28 // the express (src/main.js), aimed at its middle carriages
  track.updateMatrixWorld();tmp.set(x,4,0).applyMatrix4(track.matrixWorld);return tmp.toArray()
 }
 function patrolTarget(t){
  let m=((t%CYCLE)+CYCLE)%CYCLE,i=0
  while(m>PATROL[i].hold+PATROL[i].slew){m-=PATROL[i].hold+PATROL[i].slew;i++}
  const prev=PATROL[(i+PATROL.length-1)%PATROL.length],cur=PATROL[i]
  const aim=(p,tt,phase)=>{
   if(p.kind==='train')return anglesTo(trainAt(tt))
   if(p.kind==='blimp'){blimpPosition(tmp);return anglesTo(tmp.toArray())}
   if(p.sweep){const k=smooth(clampv(phase,0,1)),a=p.sweep[0],b=p.sweep[1];return anglesTo([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k])}
   // lingering: a slow searching drift around the place
   const d=p.drift||0,w=tt*.37+i*2.1
   return anglesTo([p.at[0]+d*Math.sin(w)*1.3,p.at[1]+d*.5*Math.sin(w*1.7+1),p.at[2]+d*Math.cos(w*.83)])
  }
  if(m<cur.slew){ // slewing from the end of the previous place to the start of this one
   const k=smoother(m/cur.slew)
   const a=aim(prev,t,1),b=aim(cur,t,0)
   return {yaw:a[0]+wrapA(b[0]-a[0])*k,pitch:a[1]+(b[1]-a[1])*k,settle:0,name:cur.name}
  }
  const ph=(m-cur.slew)/cur.hold,b=aim(cur,t,ph)
  return {yaw:b[0],pitch:b[1],settle:m-cur.slew,name:cur.name}
 }
 // r7-polish: push an aim off a point the eye must not dwell on. Works in angles seen from the eye
 // (yaw scaled by cos pitch). Smooth in the aim and the point: inside AVOID.r the distance d becomes
 // d+(r-d)^2*(1-min/r)/r, which is min at d=0 and meets d with matching slope at r.
 function avoid(g,p){
  const dx=p.x-C[0],dy=p.y-C[1],dz=p.z-C[2],h=Math.hypot(dx,dz)
  if(h<12)return g
  const py=Math.atan2(dx,dz),pp=Math.atan2(dy,h),cp=Math.cos(pp)
  if(Math.abs(py)>LIMIT.yaw+AVOID.r||pp>LIMIT.up+AVOID.r)return g // out of the beam's reach anyway
  const ax=wrapA(g[0]-py)*cp,ay=g[1]-pp,d=Math.hypot(ax,ay)
  if(d>=AVOID.r)return g
  const r=AVOID.r,d2=d+(r-d)*(r-d)*(1-AVOID.min/r)/r
  const nx=d>1e-5?ax/d:0,ny=d>1e-5?ay/d:-1 // dead on: slide down, in front of him
  return [py+nx*d2/Math.max(cp,.2),Math.max(LIMIT.down,Math.min(LIMIT.up,pp+ny*d2))]
 }
 function march(o,dir,max){
  if(!world)return max
  for(let s=0;s<max;s+=40){
   const e=Math.min(max,s+40)
   const a={x:o.x+dir.x*s,y:o.y+dir.y*s,z:o.z+dir.z*s},b={x:o.x+dir.x*e,y:o.y+dir.y*e,z:o.z+dir.z*e}
   const h=world.cast(a,b,.01);if(h)return s+h.t*(e-s)
  }
  return max
 }
 const lensDir=new T.Vector3(),lensP=new T.Vector3(),cam=new T.Vector3()
 function update(t,camera){
  const jump=st.t===null||Math.abs(t-st.t)>1.5
  const dt=jump?0:Math.min(t-st.t,1.5)
  if(!jump&&dt<=0){inside(camera);return}
  st.t=t
  const pt=patrolTarget(t)
  // r7-polish: keep the beam off the player: the camera always, and the glider while he flies.
  let g=[pt.yaw,pt.pitch]
  const prey=hunted?.()
  hunt.ev+=dt
  const set=s=>{if(hunt.state!==s){hunt.state=s;hunt.ev=0;hunt.cue=s==='search'&&prey?'lost':s}}
  if(hunt.caught>0){
   // eyeCaught: the beam stays on the place he was taken, then lets go
   hunt.caught-=dt;hunt.k=1;hunt.spread=0;hunt.off=[0,0]
   if(hunt.caught<=0){hunt.caught=0;set('idle');hunt.seen=null;hunt.aware=0;hunt.k=.999}
  }else hunt.k=clampv(hunt.k+(prey?dt/2.5:-dt/4),0,1)
  if(prey&&hunt.caught<=0){
   // Can it see him? From the lens, through the collision world, inside the gimbal's reach.
   const dx=prey.x-C[0],dy=prey.y-C[1],dz=prey.z-C[2],len=Math.hypot(dx,dy,dz)||1
   const [py,pp]=[Math.atan2(dx,dz),Math.atan2(dy,Math.hypot(dx,dz))]
   const inReach=Math.abs(py)<LIMIT.yaw+BEAM.open&&pp<LIMIT.up+BEAM.open&&pp>LIMIT.down-BEAM.open
   const sees=len<BEAM.reach&&inReach&&march({x:C[0]+dx/len*(R+1),y:C[1]+dy/len*(R+1),z:C[2]+dz/len*(R+1)},{x:dx/len,y:dy/len,z:dz/len},len-R-2)>=len-R-2.5
   // how far the beam's axis (last frame) is from him, seen from the lens
   const ox=prey.x-lensP.x,oy=prey.y-lensP.y,oz=prey.z-lensP.z,ol=Math.hypot(ox,oy,oz)||1
   const angle=Math.acos(clampv((ox*lensDir.x+oy*lensDir.y+oz*lensDir.z)/ol,-1,1))
   hunt.sees=sees;hunt.angle=angle
   if(!hunt.seen){hunt.seen=[prey.x,prey.y,prey.z];hunt.aware=0;hunt.spread=.3;set('search')} // it knows roughly where the paper is
   if(hunt.state==='search'||hunt.state==='idle'){
    if(hunt.state==='idle')set('search')
    const noticing=sees&&angle<HUNT.notice
    hunt.aware=clampv(hunt.aware+(noticing?dt/(.5+1.2*angle/HUNT.notice):-dt/3),0,1)
    // the rumour: the search creeps toward where he really is, unhurried
    const f=1-Math.exp(-dt/7)
    for(let i=0;i<3;i++)hunt.seen[i]+=([prey.x,prey.y,prey.z][i]-hunt.seen[i])*f
    hunt.spread+=(.3-hunt.spread)*(1-Math.exp(-dt*.5))
    if(hunt.aware>=1){set('spotted');hunt.seen=[prey.x,prey.y,prey.z]}
   }else{
    if(sees){hunt.seen=[prey.x,prey.y,prey.z];hunt.lostT=0}else hunt.lostT+=dt
    hunt.spread=Math.max(0,hunt.spread-dt*.4)
    if(hunt.lostT>HUNT.lost){set('search');hunt.aware=.45;hunt.spread=.14;hunt.lostT=0}
    else if(hunt.state==='locked')set(sees&&angle<BEAM.open*2?'locked':'spotted')
    else if(hunt.ev>HUNT.dwell&&sees&&angle<BEAM.open*1.15)set('locked') // spotted always reads for a moment first
   }
  }else if(hunt.caught<=0){if(hunt.state!=='idle')set('idle');hunt.seen=null;hunt.spread=.3;hunt.aware=0;hunt.lostT=0}
  if(hunt.seen&&hunt.k>0){
   // searching sweeps slowly round the place; spotted closes the sweep onto him
   const a=anglesTo(hunt.seen),w=t*.55
   hunt.off=[Math.sin(w)*hunt.spread,Math.sin(w*1.37+1)*hunt.spread*.6]
   const h=[a[0]+hunt.off[0],clampv(a[1]+hunt.off[1],LIMIT.down,LIMIT.up)]
   g=[g[0]+wrapA(h[0]-g[0])*hunt.k,g[1]+(h[1]-g[1])*hunt.k]
  }
  const lockTo=hunt.state==='locked'||hunt.state==='caught'?1:hunt.state==='spotted'?.6:0
  hunt.lock+=(lockTo-hunt.lock)*(1-Math.exp(-dt*4))
  if(camera&&!prey)g=avoid(g,camera.position)
  if(!prey&&watched&&watchOn()&&watched.visible)g=avoid(g,watched.getWorldPosition(pl))
  let gy=g[0],gp=g[1]
  const om=3 // a critically damped spring after the eased slews: no overshoot, no jerk
  if(jump){st.yaw=gy;st.pitch=gp;st.vy=st.vp=0}
  else{ // critically damped springs on yaw and pitch
   const n=Math.min(90,Math.ceil(dt/.02)),h=dt/n,k=om*om,c2=2*om
   for(let i=0;i<n;i++){
    st.vy+=(k*wrapA(gy-st.yaw)-c2*st.vy)*h;st.yaw=clampv(st.yaw+st.vy*h,-LIMIT.yaw,LIMIT.yaw)
    st.vp+=(k*(gp-st.pitch)-c2*st.vp)*h;st.pitch=clampv(st.pitch+st.vp*h,LIMIT.down,LIMIT.up)
   }
  }
  // lids: wide open on patrol; a blink now and then
  const bp=Math.floor(t/11),bt=bp*11+hash(bp)*8
  const blink=Math.max(0,1-Math.abs(t-bt)/.17)
  const settle=pt.settle
  const focus=.06*Math.exp(-settle*1.6)*Math.sin(settle*9) // the iris hunts for focus at each new place
  // feat/eye-hunt: the hunt shows in the instrument. Searching, the lids narrow and the iris roams;
  // spotted, the lids snap wide and the iris clenches, then settles a little; locked, it stares.
  const hs=hunt.state,hunting=hs!=='idle',L=hunt.lock
  const snap=(hs==='spotted'||hs==='caught')&&hunt.ev<.5?1-hunt.ev/.5:0
  const open=hunting&&hs!=='search'?1:1-smooth(Math.min(1,blink*1.4))
  const squint=hs==='search'?.32+.06*Math.sin(t*2.3):0
  const lidUp=(1.08-squint+.14*L+.12*snap)*open+.01,lidDn=(.98-squint*.8+.1*L+.1*snap)*open+.01
  const warn=hunting?smooth(clampv((hunt.heat-HUNT.warn)/(1-HUNT.warn),0,1)):0
  const iris=hunting?clampv((hs==='search'?.62+.08*Math.sin(t*1.9):hs==='caught'?.3:.5-.12*warn)-.25*snap,.18,.95):clampv(.8+focus,.18,.95)
  const lamp=smooth(clampv((Math.min(lidUp,lidDn)-.08)/.35,0,1))*(1+.3*L+.25*snap)
  const red=hunting&&hs!=='search'?(warn>0?.55+.45*Math.max(0,Math.sin(t*(7+5*warn)))**2:.9):.25+.75*Math.max(0,Math.sin(t*1.6))**8
  uni.eyeStare.value=L*(hs==='search'?0:1)
  // pose
  uni.eyeAng.value.set(st.yaw,st.pitch,lidUp,lidDn)
  uni.eyeLook.value.set(lamp,iris,red,st.lock)
  lensDir.set(Math.sin(st.yaw)*Math.cos(st.pitch),Math.sin(st.pitch),Math.cos(st.yaw)*Math.cos(st.pitch))
  lensP.set(...C).addScaledVector(lensDir,R+.3)
  uni.lensP.value.copy(lensP)
  // the reach: march the collision world along the axis (segments keep each query small)
  const reach=march(lensP,lensDir,BEAM.reach)
  st.reach=reach
  const half=BEAM.open+(iris-.8)*.01
  const tn=Math.tan(half),a0=BEAM.r0*(.5+.6*iris)/tn
  beamNow.p.copy(lensP);beamNow.d.copy(lensDir);beamNow.cos=Math.cos(half);beamNow.reach=reach
  uni.beamD.value.set(lensDir.x,lensDir.y,lensDir.z,tn)
  uni.beamA.value.set(lensP.x-lensDir.x*a0,lensP.y-lensDir.y*a0,lensP.z-lensDir.z*a0,a0)
  uni.beamL.value=a0+st.reach
  uni.beamI.value=lamp
  // the shared spot every bus() surface reads
  const I=lamp*2.4
  busSpotUniforms.busSpotP.value.set(lensP.x,lensP.y,lensP.z,st.reach)
  busSpotUniforms.busSpotD.value.set(lensDir.x,lensDir.y,lensDir.z,Math.cos(half))
  busSpotUniforms.busSpotC.value.set(COLD[0]*I,COLD[1]*I,COLD[2]*I,Math.cos(half*.7))
  // feat/eye-hunt: while it holds him the light lands cold and plain, not only as more of the red floor
  busSpotUniforms.busSpotW.value=hunting&&hs!=='search'?.09*L:0
  // r7-polish: the glider's share (eyeGentle); feat/eye-hunt: when it has him, the full light
  const Ig=Math.min(I*GENTLE.k,GENTLE.max)+(I*.85-Math.min(I*GENTLE.k,GENTLE.max))*(hunting?L:0)
  gentleC.value.set(COLD[0]*Ig,COLD[1]*Ig,COLD[2]*Ig,Math.cos(half*.7))
  // the clock: real local time; the minute hand creeps
  const ms=typeof globalThis.vesperWall==='number'?globalThis.vesperWall:Date.now()
  const d=new Date(ms),mins=d.getMinutes()+d.getSeconds()/60
  uni.eyeHands.value.set(((d.getHours()%12)+mins/60)/12*Math.PI*2,mins/60*Math.PI*2)
  inside(camera)
  frameHook?.(dt,camera,t)
  if(typeof globalThis!=='undefined')globalThis.vesperEye={hunt:hunting?{state:hs,aware:+hunt.aware.toFixed(2),angle:+(hunt.angle*180/Math.PI).toFixed(1),sees:hunt.sees,lock:+L.toFixed(2)}:null,mode:st.mode,lock:+st.lock.toFixed(2),yaw:+st.yaw.toFixed(3),pitch:+st.pitch.toFixed(3),reach:Math.round(st.reach),place:pt.name,near:+uni.beamNear.value.toFixed(2),hit:[0,1,2].map(i=>Math.round(lensP.getComponent(i)+lensDir.getComponent(i)*st.reach))}
 }
 function inside(camera){
  // which faces of the cone to draw: the near ones from outside, the far ones from inside
  if(!camera)return
  cam.copy(camera.position).sub(uni.beamA.value)
  const s=cam.x*uni.beamD.value.x+cam.y*uni.beamD.value.y+cam.z*uni.beamD.value.z
  const rho=Math.sqrt(Math.max(0,cam.lengthSq()-s*s))
  uni.beamInside.value=s>uni.beamA.value.w&&s<uni.beamL.value&&rho<s*uni.beamD.value.w*1.12?1:0
  // how close the camera is to the shaft: 1 inside, 0 beyond three radii (or behind the lens)
  const along=s>uni.beamA.value.w&&s<uni.beamL.value+30
  uni.beamNear.value=along?1-smooth(clampv((rho/(Math.max(s,1)*uni.beamD.value.w*1.12)-1)/2,0,1)):0
 }
 solid.onBeforeRender=(r,sc,camera)=>{if(u.clock)update(u.clock.value,camera)}
 globalThis.vesperEyeStep=()=>{if(u.clock)update(u.clock.value,null)} // inspection tools: step the brain without drawing
 if(typeof performance!=='undefined')eye.bootMs=performance.now()-t0
 globalThis.vesperEyeBoot={ms:+(performance.now()-t0).toFixed(1),atlasMs:+(makeAtlas.ms||0).toFixed(1),vertices:W.count}
 eye.stats={vertices:W.count,sprites:S.geometry().getAttribute('position').count,boards}
 return {solid,light}
}
