// The marquee blimp (blimp agent, 2026-12-15). A dark, segmented airship drifts in a slow loop
// 250-340 m above the district. Its flanks carry a sign of single warm bulbs that spell
// encouraging messages one letter at a time on the music's pulse, and three searchlights under
// the gondola sweep the towers below like a patrol. Everything is world geometry, moved on the
// scene clock; nothing is drawn on the screen.
//
// Draw calls: hull, gondola and fins (1), sign bulbs (1), running lights (1), beams (1), pools (1).
// The hull is solid: blimp() wraps world.cast with three analytic ellipsoids (hull, gondola, fins)
// posed at the current clock, so the glider bounces off it instead of passing into its skin.
import * as T from 'three'

// Original copy. Encouraging on the surface; the city's vertical order underneath. Max 15/line.
export const MESSAGES=[
 ['THE SKY','IS HIRING'],
 ['HIGHER IS','KINDER'],
 ['EVERY STEP','IS COUNTED'],
 ['NEVER LOOK','DOWN'],
 ['STAY BRIGHT','STAY USEFUL'],
 ['THE GROUND','IS FOR LATER'],
 ['ALMOST THERE','ALWAYS'],
 ['YOUR LIGHT','HAS BEEN NOTED'],
 ['ROOM ABOVE','FOR ONE MORE'],
 ['RISE AND','BE SEEN'],
 ['VESPER','BELIEVES IN YOU'],
 ['SLEEP WELL','WE ARE AWAKE'],
 ['GOOD NIGHT','FROM ABOVE']
]

// 5x7 bulb font: seven rows of five, top first.
const FONT={
 A:'01110 10001 10001 11111 10001 10001 10001',B:'11110 10001 10001 11110 10001 10001 11110',
 C:'01110 10001 10000 10000 10000 10001 01110',D:'11110 10001 10001 10001 10001 10001 11110',
 E:'11111 10000 10000 11110 10000 10000 11111',F:'11111 10000 10000 11110 10000 10000 10000',
 G:'01110 10001 10000 10111 10001 10001 01111',H:'10001 10001 10001 11111 10001 10001 10001',
 I:'01110 00100 00100 00100 00100 00100 01110',J:'00111 00010 00010 00010 00010 10010 01100',
 K:'10001 10010 10100 11000 10100 10010 10001',L:'10000 10000 10000 10000 10000 10000 11111',
 M:'10001 11011 10101 10101 10001 10001 10001',N:'10001 10001 11001 10101 10011 10001 10001',
 O:'01110 10001 10001 10001 10001 10001 01110',P:'11110 10001 10001 11110 10000 10000 10000',
 Q:'01110 10001 10001 10001 10101 10010 01101',R:'11110 10001 10001 11110 10100 10010 10001',
 S:'01111 10000 10000 01110 00001 00001 11110',T:'11111 00100 00100 00100 00100 00100 00100',
 U:'10001 10001 10001 10001 10001 10001 01110',V:'10001 10001 10001 10001 10001 01010 00100',
 W:'10001 10001 10001 10101 10101 10101 01010',X:'10001 10001 01010 00100 01010 10001 10001',
 Y:'10001 10001 01010 00100 00100 00100 00100',Z:'11111 00001 00010 00100 01000 10000 11111',
 '.':'00000 00000 00000 00000 00000 01100 01100',"'":'00100 00100 01000 00000 00000 00000 00000'
}

// Hull: +X is the nose, +Y up, +Z starboard. Superelliptic profile, fuller forward.
export const HULL={nose:52,tail:58,radius:14}
function radius(x){
 const a=x>=0?HULL.nose:HULL.tail,p=x>=0?2.4:2.0,s=Math.min(1,Math.abs(x)/a)
 return HULL.radius*Math.pow(Math.max(0,1-Math.pow(s,p)),1/p)
}
// The sign: 15 characters of 6 columns (89), two lines of 7 rows with a 2-row gap (16).
const COLS=89,ROWS=16,PITCH=.74,SIGN_X=-2
const GONDOLA={x:6,y:-15.2,len:11,r:2.7}

// Path: a slow pear-shaped loop, wide and low (270 m) over the open south of the district, high
// (340 m) and narrow through the north channel, then round the far north end where the Terrace
// sees it low over the skyline. Every point keeps the whole airship 30 m clear (test/blimp.mjs).
// Control points are [x, y, z]; the loop runs counter-clockwise seen from above.
export const LAP=300
export const PATH=[[60,328,-628],[-40,336,-655],[-150,330,-640],[-225,312,-540],[-215,298,-400],
 [-185,290,-280],[-70,275,-205],[40,272,-200],[88,288,-300],[80,300,-450],[72,315,-560]]
let curve=new T.CatmullRomCurve3(PATH.map(p=>new T.Vector3(...p)),true,'centripetal')
export function setPath(points){curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),true,'centripetal')}
const cp=new T.Vector3()
function track(t){
 const f=((t/LAP)%1+1)%1
 curve.getPointAt(f,cp)
 return [cp.x,cp.y+2.5*Math.sin(t*.21),cp.z]
}
// Pose at clock t: position, heading (yaw of +X), gentle pitch with climb and a small roll in turns.
export function blimpPose(t,out={p:new T.Vector3(),q:new T.Quaternion()}){
 const a=track(t),b=track(t+1.5),c=track(t-1.5)
 const dx=b[0]-c[0],dy=b[1]-c[1],dz=b[2]-c[2]
 const yaw=Math.atan2(-dz,dx)
 const pitch=Math.atan2(dy,Math.hypot(dx,dz))*.8
 const b2=track(t+4),c2=track(t-4)
 const turn=Math.atan2(-(b2[2]-a[2]),b2[0]-a[0])-Math.atan2(-(a[2]-c2[2]),a[0]-c2[0])
 const roll=Math.max(-.06,Math.min(.06,-((turn+Math.PI)%(2*Math.PI)-Math.PI)*.6))
 out.p.set(...a)
 out.q.setFromEuler(new T.Euler(roll,yaw,pitch,'YZX'))
 out.yaw=yaw
 return out
}
const latest=new T.Vector3(...track(0))
// The current world position of the blimp, for the sound team (engine drone, distant sirens).
export function blimpPosition(target=new T.Vector3()){return target.copy(latest)}

// Without music the sign keeps its own ~53 bpm pulse with a gentle rubato (always moving forward).
export function fallbackBeat(t){return t*.883+.2*Math.sin(t*.29)+.08*Math.sin(t*.71+1)}

// Message schedule in beats: letters land on eighths (slightly swung), hold, darken, rest.
const HOLD=6,REST=3.5
const schedule=[];let cycle=0
for(const lines of MESSAGES){
 const slots=lines.reduce((n,l)=>n+l.length,0)+1
 schedule.push({start:cycle,lines,reveal:slots*.5});cycle+=slots*.5+HOLD+REST
}
export const CYCLE=cycle
export function messageAt(beat){
 const c=Math.floor(beat/CYCLE),r=beat-c*CYCLE
 let m=schedule.length-1
 while(schedule[m].start>r)m--
 return {...schedule[m],index:m,cycle:c,start:c*CYCLE+schedule[m].start}
}

// Bulb cells: the grid index for each lit cell and the beat at which it lights.
function layout(msg){
 const cues=new Float32Array(COLS*ROWS*2).fill(-1)
 const lines=msg.lines,single=lines.length===1
 let slot=0
 lines.forEach((line,li)=>{
  const row0=single?4:li*9,col0=Math.round((COLS-(line.length*6-1))/2)
  for(let i=0;i<line.length;i++,slot++){
   const g=FONT[line[i]];if(!g)continue
   const on=msg.start+slot*.5+(slot%2)*.07
   const rows=g.split(' ')
   for(let r=0;r<7;r++)for(let c=0;c<5;c++)if(rows[r][c]==='1'){
    const k=(row0+r)*COLS+col0+i*6+c
    cues[k*2]=on;cues[k*2+1]=msg.start+msg.reveal+HOLD
   }
  }
  slot++
 })
 return cues
}

function hash(i){const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s)}

// ---------------------------------------------------------------- geometry
function shell(){
 const pos=[],nor=[],part=[],idx=[]
 function revolve(x0,x1,n,rf,seg,ox,oy,oz,sy,sz,id){
  const base=pos.length/3
  for(let i=0;i<=n;i++){
   // Denser near the tips.
   const u=i/n,x=x0+(x1-x0)*(.5-.5*Math.cos(Math.PI*u))
   const r=rf(x),dr=(rf(x+.05)-rf(x-.05))/.1
   for(let j=0;j<=seg;j++){
    const a=j/seg*Math.PI*2,cy=Math.sin(a),cz=Math.cos(a)
    pos.push(ox+x,oy+r*cy*sy,oz+r*cz*sz)
    let nx=-dr,ny=cy/sy,nz=cz/sz
    if(r<.02){nx=x>(x0+x1)/2?1:-1;ny=nz=0}
    const l=Math.hypot(nx,ny,nz);nor.push(nx/l,ny/l,nz/l);part.push(id)
   }
  }
  for(let i=0;i<n;i++)for(let j=0;j<seg;j++){
   const a=base+i*(seg+1)+j,b=a+seg+1
   idx.push(a,b,a+1,a+1,b,b+1)
  }
 }
 // A flat-faced prism from a planar outline (counter-clockwise seen from +side), thickness w.
 function slab(pts,side,w,id){
  const h=side.clone().multiplyScalar(w/2),top=pts.map(p=>p.clone().add(h)),bot=pts.map(p=>p.clone().sub(h))
  function face(a,b,c,d,n){
   const base=pos.length/3
   for(const v of[a,b,c,d]){pos.push(v.x,v.y,v.z);nor.push(n.x,n.y,n.z);part.push(id)}
   idx.push(base,base+1,base+2,base,base+2,base+3)
  }
  const n=pts.length
  face(top[0],top[1],top[2],top[3],side)
  face(bot[3],bot[2],bot[1],bot[0],side.clone().negate())
  for(let i=0;i<n;i++){
   const j=(i+1)%n,e=pts[j].clone().sub(pts[i]),out=new T.Vector3().crossVectors(e,side).normalize()
   face(bot[i],bot[j],top[j],top[i],out)
  }
 }
 function box(x,y,z,sx,sy,sz,id){
  const p=[[x-sx/2,y-sy/2],[x+sx/2,y-sy/2],[x+sx/2,y+sy/2],[x-sx/2,y+sy/2]].map(([a,b])=>new T.Vector3(a,b,z))
  slab(p,new T.Vector3(0,0,1),sz,id)
 }
 // Envelope (part 0).
 revolve(-HULL.tail,HULL.nose,72,radius,56,0,0,0,1,1,0)
 // Gondola (part 1): a streamlined car under the forward hull, flattened against the envelope.
 const g=GONDOLA
 revolve(-g.len,g.len,24,x=>{const s=x>0?x/g.len:-x/g.len;return g.r*Math.pow(Math.max(0,1-Math.pow(s,x>0?2.2:1.6)),1/(x>0?2.2:1.6))},28,g.x,g.y,0,1,1.18,1)
 // Engine pods (part 2) on outriggers, and the struts.
 for(const s of[-1,1]){
  revolve(-3.2,2.6,10,x=>.95*Math.sqrt(Math.max(0,1-Math.pow(x>0?x/2.6:-x/3.2,2))),14,g.x-2,g.y+.3,s*7.4,1,1,2)
  box(g.x-2,g.y+.3,s*5,.7,.35,4.2,2)
  box(g.x-2,g.y+1.6,s*6.2,.5,2.4,.4,2)
 }
 // Searchlight drums (part 2) under the gondola.
 for(const [x,z] of LAMPS)box(g.x+x,g.y-g.r*.95-.5,z,1.3,1.1,1.3,2)
 // Tail fins (part 3) in a cross, with brass caps (part 4) on their trailing tips.
 for(let k=0;k<4;k++){
  const a=k*Math.PI/2+Math.PI/4*0,cy=Math.sin(a),cz=Math.cos(a)
  const out=(x,s)=>new T.Vector3(x,cy*s,cz*s)
  const span=k===3?12.5:11
  const pts=[out(-34,radius(-34)-.4),out(-53,radius(-53)-.4),out(-58.5,radius(-53)+span),out(-47,radius(-47)+span*.92)]
  slab(pts,new T.Vector3(0,-cz,cy),.7,3)
  const s0=radius(-53)+span,s1=radius(-47)+span*.92
  const cap=[out(-46.4,s1-.1),out(-58.9,s0-.1),out(-58.9,s0+.5),out(-46.4,s1+.5)]
  slab(cap,new T.Vector3(0,-cz,cy),.9,4)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
 geo.setAttribute('part',new T.Float32BufferAttribute(part,1))
 geo.setIndex(idx)
 return geo
}
// Searchlight housings, relative to the gondola centre: fore, port aft, starboard aft.
const LAMPS=[[8.5,0],[-6,-1.6],[-6,1.6]]

const fogGLSL=`
vec3 air(vec3 c,vec3 w){
 float d=distance(w,cameraPosition);
 float high=smoothstep(-30.,160.,w.y);
 vec3 fog=mix(vec3(.25,.167,.205),vec3(.62,.092,.052),high);
 float ridge=smoothstep(45.,175.,w.y)*(1.-smoothstep(590.,900.,d));
 fog=mix(fog,vec3(.095,.12,.23),ridge*.71);
 float layer=1.-exp(-.00076*max(0.,d-80.));
 return mix(c,fog,layer);
}`

function hullMaterial(u,uni){
 return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{moon:u.moon||{value:new T.Vector3(-.75,1,.42).normalize()},...uni},
 vertexShader:`attribute float part;varying vec3 vL,vW,vN;varying float vP;
 void main(){vL=position;vP=part;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;
  vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform vec3 moon;uniform float signGlow,beat;varying vec3 vL,vW,vN;varying float vP;
 ${fogGLSL}
 float h1(float x){return fract(sin(x*91.7+3.1)*43758.5);}
 void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vW);
  if(dot(N,V)<0.)N=-N;
  float nv=max(0.,dot(N,V));
  vec3 base=vec3(.028,.03,.04);
  float seam=0.;
  if(vP<.5){
   // Doped fabric in gores and rings: each panel its own faint value, seams a shade darker.
   float ang=atan(vL.z,vL.y)/6.2831853*16.;
   float ring=vL.x/7.;
   float panel=h1(floor(ang)+17.*floor(ring));
   base*=.86+.3*panel;
   float wa=fwidth(ang),wr=fwidth(ring);
   seam=max(1.-smoothstep(0.,1.6*wa,abs(fract(ang+.5)-.5)),1.-smoothstep(0.,1.6*wr,abs(fract(ring+.5)-.5)));
   // Nose battens: a stiffened cone of brass-grey ribs.
   float bat=step(${(HULL.nose-8).toFixed(1)},vL.x)*(1.-smoothstep(0.,2.5*fwidth(ang*1.5),abs(fract(ang*1.5+.5)-.5)));
   base=mix(base,vec3(.16,.12,.07),bat*.8);
   // The sign's black backing and a brass pinstripe along each flank below it.
   float flank=step(-34.,vL.x)*step(vL.x,30.);
   base=mix(base,vec3(.012,.011,.013),flank*step(abs(vL.y),6.6));
   float stripe=flank*(1.-smoothstep(0.,.18,abs(abs(vL.y)-7.2)));
   base=mix(base,vec3(.42,.27,.1),stripe);
  }else if(vP<1.5){
   base=vec3(.04,.035,.035);
  }else if(vP<2.5){
   base=vec3(.06,.05,.04);
  }else if(vP>3.5){
   base=vec3(.5,.33,.12);
  }
  base*=1.-.45*seam;
  // Light: red sky from above, the amber city from below, a cool moon sheen on the smooth skin.
  vec3 c=base*(.35+vec3(1.7,.55,.5)*max(0.,N.y)+vec3(1.1,.7,.4)*max(0.,-N.y)*.8+vec3(.9,.95,1.2)*max(0.,dot(N,moon)));
  vec3 R=reflect(-V,N);
  c+=vec3(.5,.55,.7)*pow(max(0.,dot(R,moon)),24.)*.13*(vP<.5?1.:.4);
  c+=vec3(.3,.07,.05)*pow(1.-nv,4.)*.55*max(.2,N.y+.5);
  // Warm spill from the lit bulbs onto the skin around the sign.
  if(vP<.5){
   float near=1.-smoothstep(0.,9.,max(abs(vL.x+2.)-32.,0.)+max(abs(vL.y)-5.5,0.));
   c+=vec3(.5,.24,.08)*near*signGlow*.12*smoothstep(.2,.7,abs(N.z));
  }
  // Gondola windows: a warm band of panes with dark mullions; a few rooms dark.
  if(vP>.5&&vP<1.5){
   float lx=vL.x-${GONDOLA.x.toFixed(1)},ly=vL.y-(${GONDOLA.y.toFixed(1)});
   float pane=floor(lx/.85);
   float band=step(-.55,ly)*step(ly,.45)*step(abs(lx),8.4);
   float mull=smoothstep(.04,.09,abs(fract(lx/.85)-.5)*.85-.5*.85+.42);
   float lit=step(.16,h1(pane+5.));
   vec3 room=mix(vec3(1.,.5,.18),vec3(1.,.66,.32),h1(pane))*(.75+.25*h1(pane+9.));
   c=mix(c,room*1.15,band*mull*lit);
   c=mix(c,vec3(.03,.025,.022),band*(1.-mull*lit));
   // The control-car windscreen glows a cooler white.
   c=mix(c,vec3(.42,.27,.13)+vec3(.1,.12,.16)*pow(1.-nv,2.),step(8.8,lx)*step(-.4,ly)*step(ly,.35));
  }
  gl_FragColor=vec4(air(c,vW),1.);
 }`})
}

// Billboard glows. Instance attributes: local centre, outward normal, size, and per-kind data.
function glowGeometry(count){
 const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
 g.instanceCount=count
 return g
}
const billboard=`
uniform float px;
vec4 place(vec3 c,float r,out vec2 q,out float gain){
 vec4 v=modelViewMatrix*vec4(c,1.);
 // Keep at least ~1.4 px of radius. Far away the light spreads but is not fully conserved,
 // so a distant sign still reads as glowing strokes rather than vanishing into sub-pixel dots.
 float pr=r*projectionMatrix[1][1]*px/max(.1,-v.z);
 float k=max(1.,1.4/max(pr,1e-3));
 gain=1./k;q=position.xy;
 v.xy+=q*r*k;v.z+=r*.4;
 return projectionMatrix*v;
}`

function bulbMaterial(uni){
 return new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`attribute vec3 at,facing;attribute vec4 cue;uniform float beat,border;uniform vec3 camLocal;${billboard}
 varying vec2 q;varying float lit,glow,fil;
 float h(float x){return fract(sin(x*78.23+1.7)*43758.5);}
 void main(){
  float gain;gl_Position=place(at,.62,q,gain);
  vec3 cam=camLocal;
  float face=smoothstep(-.05,.35,dot(facing,normalize(cam-at)));
  float l=0.;
  if(cue.w<.5){
   if(cue.x>=0.){
    l=smoothstep(0.,.14,beat-cue.x)*(1.-smoothstep(0.,1.,beat-cue.y));
    // While held, the sign breathes with each beat.
    float held=step(cue.y-6.,beat)*step(beat,cue.y);
    l*=1.-held*.14*(1.-pow(1.-fract(beat),3.));
   }
  }else{
   // The frame: a slow chase, one step per beat, dim.
   float s=floor(beat*1.);
   l=border*(step(mod(cue.x-s,4.),.5)*.8+.2);
  }
  // A few dead bulbs, and one or two that stutter.
  if(cue.z<.018)l=0.;
  if(cue.z>.992)l*=step(.35,h(floor(beat*9.)+cue.z*99.));
  lit=l*face*gain*(.88+.24*h(cue.z*31.));
  fil=face*gain;
  vec4 v=modelViewMatrix*vec4(at,1.);
  glow=exp(-max(0.,-v.z-300.)*.0009);
 }`,
 fragmentShader:`varying vec2 q;varying float lit,glow,fil;
 void main(){
  float d=length(q);if(d>1.)discard;
  float core=exp(-d*d*30.),halo=exp(-d*3.6)*(1.-d);
  vec3 c=vec3(1.,.9,.7)*core*2.4+vec3(1.,.55,.2)*halo*.55;
  vec3 col=c*lit*glow+vec3(.18,.07,.02)*core*fil*.09*(1.-lit);
  gl_FragColor=vec4(col,1.);
 }`})
}

function lampMaterial(uni){
 return new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`attribute vec3 at;attribute vec4 tint,blink;uniform float time;${billboard}
 varying vec2 q;varying vec4 c;
 void main(){
  float gain;gl_Position=place(at,blink.w,q,gain);
  float on=1.;
  if(blink.x>0.){float p=fract(time/blink.x+blink.y);on=.04+exp(-p*blink.z);}
  vec4 v=modelViewMatrix*vec4(at,1.);
  c=tint;c.a*=on*gain*exp(-max(0.,-v.z-260.)*.0015);
 }`,
 fragmentShader:`varying vec2 q;varying vec4 c;
 void main(){float d=length(q);if(d>1.)discard;
  float f=exp(-d*d*22.)*1.6+exp(-d*4.)*(1.-d)*.5;
  gl_FragColor=vec4(c.rgb*c.a*f,1.);}`})
}

const BEAM=560
function beamMaterial(){
 return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
 vertexShader:`varying float t;varying vec3 vn,vv;varying float far;
 void main(){
  float s=length(instanceMatrix[1].xyz);t=position.y/${BEAM}.*s;
  vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);vv=-p.xyz;
  vn=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);far=-p.z;
  gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying float t;varying vec3 vn,vv;varying float far;
 void main(){
  float f=abs(dot(normalize(vn),normalize(vv)));
  float a=pow(f,1.6)*pow(1.-t,1.2)*smoothstep(0.,.03,t)*.13;
  a*=exp(-max(0.,far-300.)*.0012)*smoothstep(2.,25.,far);
  gl_FragColor=vec4(vec3(.82,.9,1.)*a,1.);
 }`})
}
function poolMaterial(){
 return new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,
 vertexShader:`varying vec2 q;varying float k;
 void main(){q=position.xy;k=instanceColor.r;
  vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
  k*=exp(-max(0.,-p.z-300.)*.0015);gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec2 q;varying float k;
 void main(){float d=length(q);if(d>1.)discard;
  float f=exp(-d*d*3.2)*(1.-d*d)*(.75+.25*exp(-d*d*14.));
  gl_FragColor=vec4(vec3(.8,.88,1.)*f*k*.42,1.);}`})
}

// A patrol: each lamp turns in slow steps with pauses, nodding between 14 and 36 degrees.
// Direction in the ship's frame.
function aim(i,t,out){
  const P=[23,29,31][i],ph=[0,.37,.71][i]
  const s=t/P+ph,stair=Math.floor(s)+.5-.5*Math.cos(Math.PI*Math.min(1,(s-Math.floor(s))/.6))
  const az=[0,2.3,-2.1][i]+stair*1.15+.25*Math.sin(t*.13+i)
  const tilt=.44+.2*Math.sin(t*.071+i*2.1)+.06*Math.sin(t*.23+i)
  return out.set(Math.sin(tilt)*Math.cos(az),-Math.cos(tilt),Math.sin(tilt)*Math.sin(az))
 }
// World origin and direction of each searchlight at clock t (also for tests and the sound team).
export function searchlights(t){
 const p=blimpPose(t),m=new T.Matrix4().compose(p.p,p.q,new T.Vector3(1,1,1))
 return LAMPS.map(([x,z],i)=>({origin:new T.Vector3(GONDOLA.x+x,GONDOLA.y-GONDOLA.r*.95-1.15,z).applyMatrix4(m),
  dir:aim(i,t,new T.Vector3()).applyQuaternion(p.q).normalize()}))
}
// ---------------------------------------------------------------- the airship
export function blimp(scene,u,world){
 const root=new T.Group(),ship=new T.Group()
 root.name='blimp';root.add(ship);scene.add(root)
 const uni={camLocal:{value:new T.Vector3()},beat:{value:0},signGlow:{value:0},border:{value:0},px:{value:300},time:{value:0}}
 const hull=new T.Mesh(shell(),hullMaterial(u,uni))
 ship.add(hull)

 // Sign bulbs on both flanks; the text reads left to right from either side.
 const cells=[],B=[]
 for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)cells.push([r,c])
 for(const side of[1,-1]){
  for(const [r,c] of cells){
   const x=SIGN_X+side*(c-(COLS-1)/2)*PITCH,y=((ROWS-1)/2-r)*PITCH
   B.push({x,y,side,cell:r*COLS+c})
  }
  // The frame: one bulb row outside the field, walked as a loop for the chase.
  const W=(COLS+1)/2*PITCH,H=(ROWS+1)/2*PITCH
  let k=0
  const n=Math.round(W*2/PITCH),m=Math.round(H*2/PITCH)
  for(let i=0;i<n;i++)B.push({x:SIGN_X+side*(-W+i*PITCH),y:H,side,frame:k++})
  for(let i=0;i<m;i++)B.push({x:SIGN_X+side*W,y:H-i*PITCH,side,frame:k++})
  for(let i=0;i<n;i++)B.push({x:SIGN_X+side*(W-i*PITCH),y:-H,side,frame:k++})
  for(let i=0;i<m;i++)B.push({x:SIGN_X-side*W,y:-H+i*PITCH,side,frame:k++})
 }
 const bulbs=new T.Mesh(glowGeometry(B.length),bulbMaterial(uni))
 const at=new Float32Array(B.length*3),out=new Float32Array(B.length*3),cue=new Float32Array(B.length*4)
 B.forEach((b,i)=>{
  const r=radius(b.x),z=Math.sqrt(Math.max(1,r*r-b.y*b.y))
  const dr=(radius(b.x+.05)-radius(b.x-.05))/.1
  const n=new T.Vector3(-dr*r/ (r||1),b.y/r,z/r).normalize()
  at.set([b.x+n.x*.22,b.y+n.y*.22,b.side*(z+n.z*.22)],i*3)
  out.set([n.x,n.y,b.side*n.z],i*3)
  cue.set([b.frame??-1,-1,hash(i*1.31+(b.frame!==undefined?500:0)),b.frame!==undefined?1:0],i*4)
 })
 const cueAttr=new T.InstancedBufferAttribute(cue,4)
 bulbs.geometry.setAttribute('at',new T.InstancedBufferAttribute(at,3))
 bulbs.geometry.setAttribute('facing',new T.InstancedBufferAttribute(out,3))
 bulbs.geometry.setAttribute('cue',cueAttr)
 ship.add(bulbs)

 // Running lights: port red, starboard green, white tail, slow red beacons, the searchlight lenses.
 const g=GONDOLA,L=[
  [[g.x+2,g.y,-g.r*1.18-.15],[1,.12,.06,1.3],[0,0,0,.9]],
  [[g.x+2,g.y,g.r*1.18+.15],[.25,1,.45,1.1],[0,0,0,.9]],
  [[-HULL.tail-2.4,0,0],[1,.92,.8,.9],[0,0,0,.8]],
  [[-4,HULL.radius+.35,0],[1,.08,.04,1.6],[2.6,0,9,1.6]],
  [[g.x-4,g.y-g.r*1.0-.2,0],[1,.08,.04,1.4],[2.6,.5,9,1.4]],
  [[-HULL.tail+4.5,radius(-53)+12.7,0],[1,.1,.05,1.2],[2.6,.25,9,1.1]],
  ...LAMPS.map(([x,z])=>[[g.x+x,g.y-g.r*.95-1.15,z],[.85,.92,1,2.2],[0,0,0,1.5]])
 ]
 const lamps=new T.Mesh(glowGeometry(L.length),lampMaterial(uni))
 lamps.geometry.setAttribute('at',new T.InstancedBufferAttribute(new Float32Array(L.flatMap(l=>l[0])),3))
 lamps.geometry.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(L.flatMap(l=>l[1])),4))
 lamps.geometry.setAttribute('blink',new T.InstancedBufferAttribute(new Float32Array(L.flatMap(l=>l[2])),4))
 ship.add(lamps)

 // Searchlights: open cones in world space, apex at each lens; and a soft pool where each lands.
 const cone=new T.CylinderGeometry(26,.5,BEAM,24,1,true);cone.translate(0,BEAM/2,0)
 const beams=new T.InstancedMesh(cone,beamMaterial(),LAMPS.length)
 const pools=new T.InstancedMesh(new T.CircleGeometry(1,32),poolMaterial(),LAMPS.length)
 pools.instanceColor=new T.InstancedBufferAttribute(new Float32Array(LAMPS.length*3),3)
 root.add(beams,pools)
 for(const m of[bulbs,lamps,beams,pools])m.frustumCulled=false

 const pose={p:new T.Vector3(),q:new T.Quaternion()}
 const px2=new T.Vector2(),mat=new T.Matrix4(),v=new T.Vector3(),d=new T.Vector3(),up=new T.Vector3(0,1,0),qq=new T.Quaternion()
 const reach=LAMPS.map(()=>({t:1,n:new T.Vector3(0,1,0),hit:false}))
 root.userData.reach=reach
 let posed=NaN,cued=null,music=false,offset=0
 const solid=world&&world.cast
 const now=()=>u.clock?.value??0
 function setPose(t){
  if(t===posed)return
  posed=t;blimpPose(t,pose)
  ship.position.copy(pose.p);ship.quaternion.copy(pose.q);ship.updateMatrixWorld(true)
  latest.copy(pose.p)
 }
 function signBeat(){
  const mb=typeof u.beat==='function'?u.beat():undefined,fb=fallbackBeat(now())
  if(Number.isFinite(mb)){
   if(!music){offset=Math.round(uni.beat.value-mb);music=true}
   return mb+offset
  }
  if(music){offset=uni.beat.value-fb;music=false}
  return fb+(music?0:offset)
 }
 // Pose, sign and beams update before the renderer projects the scene, so this frame's cues upload.
 const prev=scene.onBeforeRender
 scene.onBeforeRender=function(renderer,sc,camera,target){
  prev.call(this,renderer,sc,camera,target)
  const t=now()
  setPose(t)
  const beat=signBeat()
  uni.beat.value=beat;uni.time.value=t
  uni.px.value=renderer.getDrawingBufferSize(px2).y/2
  uni.camLocal.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(mat.copy(ship.matrixWorld).invert())
  // Cue the sign for the message playing at this beat.
  const msg=messageAt(beat),key=msg.cycle+':'+msg.index
  if(key!==cued){
   cued=key
   const cells=layout(msg)
   B.forEach((b,i)=>{if(b.cell!==undefined){cue[i*4]=cells[b.cell*2];cue[i*4+1]=cells[b.cell*2+1]}})
   cueAttr.needsUpdate=true
  }
  const into=beat-msg.start,off=msg.reveal+HOLD
  uni.signGlow.value=Math.min(1,into/msg.reveal)*(1-Math.min(1,Math.max(0,into-off)))
  uni.border.value=into<off+.5?.32:.12
  // Beams and pools: each lamp casts (in legs, ~0.05 ms) to find where its light lands.
  LAMPS.forEach(([x,z],i)=>{
   v.set(GONDOLA.x+x,GONDOLA.y-GONDOLA.r*.95-1.15,z).applyMatrix4(ship.matrixWorld)
   aim(i,t,d).applyQuaternion(pose.q).normalize()
   const r=reach[i]
   if(solid){
    r.hit=false;r.t=1
    // Cast in short legs so the bounding-volume query stays small in open air.
    for(let s=0;s<8;s++){
     const a=v.clone().addScaledVector(d,BEAM*s/8),b=v.clone().addScaledVector(d,BEAM*(s+1)/8)
     const h=solid(a,b,.2)
     if(h){r.hit=true;r.t=(s+h.t)/8;r.n.copy(h.normal);break}
    }
   }
   qq.setFromUnitVectors(up,d)
   mat.compose(v,qq,new T.Vector3(1,1,1).multiplyScalar(r.hit?Math.max(.04,r.t):1))
   beams.setMatrixAt(i,mat)
   if(r.hit){
    const dist=r.t*BEAM,rad=.5+25.5*r.t,hp=v.clone().addScaledVector(d,dist).addScaledVector(r.n,.35)
    // Stretch the pool along the beam's slant across the surface.
    const along=d.clone().addScaledVector(r.n,-d.dot(r.n)),cos=Math.max(.3,Math.abs(d.dot(r.n)))
    if(along.lengthSq()<1e-6)along.set(1,0,0).cross(r.n)
    along.normalize()
    const side=new T.Vector3().crossVectors(r.n,along)
    mat.makeBasis(along.multiplyScalar(rad*1.8/cos),side.multiplyScalar(rad*1.8),r.n).setPosition(hp)
    pools.setMatrixAt(i,mat)
    pools.instanceColor.setX(i,Math.min(1.4,900/(dist+150)))
   }else{mat.makeScale(0,0,0);pools.setMatrixAt(i,mat);pools.instanceColor.setX(i,0)}
  })
  beams.instanceMatrix.needsUpdate=pools.instanceMatrix.needsUpdate=pools.instanceColor.needsUpdate=true
 }

 // Solid hull: ellipsoids in the ship frame, inflated by the caster's radius.
 if(solid){
  const parts=[[[-3,0,0],[56,15.2,15.2]],[[GONDOLA.x,GONDOLA.y,0],[GONDOLA.len+.5,3,3.4]],
   [[-48,0,0],[9.5,radius(-53)+12.5,1.4]],[[-48,0,0],[9.5,1.4,radius(-53)+11]]]
  const inv=new T.Matrix4(),o=new T.Vector3(),e=new T.Vector3(),n=new T.Vector3()
  world.still=solid
  world.cast=(start,end,rad)=>{
   const hit=solid(start,end,rad)
   setPose(now())
   // Quick reject: the whole airship fits in a 75 m sphere.
   const P=pose.p,len=Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z)
   if(Math.hypot(start.x-P.x,start.y-P.y,start.z-P.z)>75+len+rad)return hit
   inv.copy(ship.matrixWorld).invert()
   let best=hit?hit.t:Infinity,normal=null
   for(const [c,s] of parts){
    o.set(start.x,start.y,start.z).applyMatrix4(inv).sub(v.set(...c));e.set(end.x,end.y,end.z).applyMatrix4(inv).sub(v)
    const A=[s[0]+rad,s[1]+rad,s[2]+rad]
    const ox=o.x/A[0],oy=o.y/A[1],oz=o.z/A[2],dx=(e.x-o.x)/A[0],dy=(e.y-o.y)/A[1],dz=(e.z-o.z)/A[2]
    const a=dx*dx+dy*dy+dz*dz,b=ox*dx+oy*dy+oz*dz,cc=ox*ox+oy*oy+oz*oz-1
    let t=null
    if(cc<0){if(b<0)t=0}
    else if(a>0&&b<0){const disc=b*b-a*cc;if(disc>=0){const r=(-b-Math.sqrt(disc))/a;if(r<=1)t=r}}
    if(t!==null&&t<best){
     best=t
     n.set((ox+dx*t)/A[0],(oy+dy*t)/A[1],(oz+dz*t)/A[2]).transformDirection(ship.matrixWorld)
     normal=n.clone()
    }
   }
   return normal?{t:best,normal}:hit
  }
 }
 return root
}
