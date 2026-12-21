// Vesper — r6-under: the moving half of the Undercity (src/undercity.js builds the still half).
// Everything here is drawn and animated on the GPU from the shared clock and wind; the CPU does
// nothing per frame. Four draw calls:
//   1. people   one instanced figure (torso, head, cap, two legs, two arms) posed in the vertex
//               shader: walking, standing, queueing, hammering, shovelling, slumped in a doorway,
//               passed out on the cobbles, riding a lift cage up to the day shift.
//   2. motion   one merged mesh of things that move as a whole or flap: washing on the lines,
//               lift cages, the ladle tipping, the crane crab, steam-hammer rams, carts and drays.
//   3. fire     one additive instanced quad: braziers, furnace mouths, the pour, sparks, flare
//               flames, cage lamps. Key lights keep a minimum size so the floor twinkles from above.
//   4. fumes    one blended instanced quad: chimney and stack smoke, furnace fume, hammer steam.
// None of it is solid (added after collision is gathered).
import * as T from 'three'
import {busGLSL} from './bus.js'
import {windGLSL} from './wind.js'

const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]

// The lift timetable, shared by cages, riders and cage lamps (GLSL and JS agree).
// P period s, a phase 0..1, dwell s at each end. Returns [height 0..1, riding 0/1].
export function liftAt(t,P,a,dwell){
  const s=((t/P+a)%1+1)%1*P,half=P/2,tr=half-dwell,ease=k=>k*k*(3-2*k)
  if(s<dwell)return[0,1]
  if(s<half)return[ease((s-dwell)/tr),1]
  if(s<half+dwell)return[1,0]
  return[1-ease((s-half-dwell)/tr),0]
}
const liftGLSL=`
 vec2 liftAt(float t,float P,float a,float dwell){
  float s=fract(t/P+a)*P,half_=P*.5,tr=half_-dwell;
  if(s<dwell)return vec2(0.,1.);
  if(s<half_){float k=(s-dwell)/tr;return vec2(k*k*(3.-2.*k),1.);}
  if(s<half_+dwell)return vec2(1.,0.);
  float k=(s-half_-dwell)/tr;return vec2(1.-k*k*(3.-2.*k),0.);
 }
 float h1(float x){return fract(sin(x*91.345+7.13)*43758.5453);}
`

// Collector: the still builder (undercity.js) registers moving things here as it lays out the floor.
export function lifeCollector(){
  const people=[],motion={P:[],N:[],C:[],A:[],B:[]},fire=[],fumes=[],lamps=[]
  // A light the people and cloth near it take a warm plane from: [x,y,z,reach,colour,strength]
  const lamp=(x,y,z,reach,col,k=1)=>lamps.push([x,y,z,reach,col,k])
  // mode: 0 stand 1 walk 2 queue 3 hammer 4 shovel 5 slump 6 sleep 7 ride 8 sit 9 vend
  // o: {yaw, coat, legs, hat, skin, len, speed, dir:[dx,dz], lift:[P,phase,dwell,rise], seed, scale}
  function person(x,y,z,mode,o={}){people.push({x,y,z,mode,...o})}
  // Motion mesh quads. kind: 0 still, 1 cloth (a: top attach weight 0..1 hanging), 2 lift,
  // 3 tilt about an axis, 4 slide along a vector (ping-pong), 5 path loop, 6 piston, 7 spin.
  // A: [kind, p1, p2, p3]  B: [pivot x, y, z, p4]
  function mquad(a,b,c,d,col,A,B,As){
    const n=normal(a,b,c),col3=rgb(col)
    const corners=[a,b,c,a,c,d],ws=As||[A,A,A,A,A,A]
    corners.forEach((p,i)=>{motion.P.push(...p);motion.N.push(...n);motion.C.push(...col3);motion.A.push(...(As?ws[i]:A));motion.B.push(...B)})
  }
  function mbox(x,y,z,w,h,d,col,A,B,skip=0){
    const x0=x-w/2,x1=x+w/2,y0=y-h/2,y1=y+h/2,z0=z-d/2,z1=z+d/2
    const f=[[[x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0]],[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],
      [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],[[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]],
      [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]]]
    f.forEach((q,i)=>{if(!(skip>>i&1))mquad(...q,col,A,B)})
  }
  // fire kinds: 0 glow (flicker), 1 sparks (fountain), 2 stream (pour), 3 flame (tongue),
  // 4 cage lamp (rides a lift), 5 steady beacon (min size), 6 ember drift, 7 smog glow (only from afar)
  function flame(x,y,z,r,col,k,kind=0,p=[0,0,0,0]){fire.push([x,y,z,r,...rgb(col),k,kind,...p])}
  // fumes kinds: 0 coal smoke, 1 steam, 2 furnace fume (thick, ember-lit at the mouth)
  function fume(x,y,z,scale,kind=0,rate=1){fumes.push([x,y,z,scale,kind,rate])}
  return {people,motion,fire,fumes,lamps,lamp,person,mquad,mbox,flame,fume}
}
function normal(a,b,c){
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
  let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z)||1
  return[x/l,y/l,z/l]
}
// The warm light nearest a point: [dx,dy,dz,k] toward it and [r,g,b]. Lamps are bucketed on a
// 32 m grid once (reach is at most ~30 m), so thousands of cloth quads and figures stay cheap.
const CELL=32,key=(i,j)=>(i+2048)*4096+(j+2048)
function lampGrid(lamps){
  if(lamps.grid)return lamps.grid
  const g=new Map();for(const L of lamps){const k=key(Math.floor(L[0]/CELL),Math.floor(L[2]/CELL));let c=g.get(k);if(!c)g.set(k,c=[]);c.push(L)}
  return lamps.grid=g
}
function nearestLamp(lamps,x,y,z){
  let best=null,bk=0
  const g=lampGrid(lamps),cx=Math.floor(x/CELL),cz=Math.floor(z/CELL)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const c=g.get(key(cx+i,cz+j));if(c)for(const L of c){
    const dx=L[0]-x,dy=L[1]-y,dz=L[2]-z,r=L[3];if(dx*dx+dy*dy+dz*dz>=r*r)continue
    const k=L[5]*(1-Math.sqrt(dx*dx+dy*dy+dz*dz)/r);if(k>bk){bk=k;best=L}}}
  if(!best)return[0,1,0,0,1,.6,.3]
  const dx=best[0]-x,dy=best[1]-y,dz=best[2]-z,l=Math.hypot(dx,dy,dz)||1
  return[dx/l,dy/l,dz/l,bk,...rgb(best[4])]
}

// ── the figure ─────────────────────────────────────────────────────────────────────────────────
// parts: 0 coat, 1 head, 2 flat cap, 3 left leg, 4 right leg, 5 left arm, 6 right arm, 7 scarf,
// 8 shawl (over head and shoulders), 9 skirt, 10 long coat tails, 11 bowler. Which garments show is
// chosen per figure (iStyle) in the vertex shader; the rest collapse to nothing.
function figureGeometry(){
  const P=[],N=[],K=[]
  const push=(a,b,c,d,part)=>{const n=normal(a,b,c);for(const v of[a,b,c,a,c,d]){P.push(...v);N.push(...n);K.push(part)}}
  function box(part,x0,x1,y0,y1,z0,z1,skipBottom=true){
    const f=[[[x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0]],[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],
      [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],[[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]],
      [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]]]
    f.forEach((q,i)=>{if(i===5&&skipBottom)return;push(...q,part)})
  }
  const tri=(a,b,c,part)=>{const n=normal(a,b,c);for(const v of[a,b,c]){P.push(...v);N.push(...n);K.push(part)}}
  // a body of revolution-ish: hexagonal rings [y, half width, half depth, z offset], fanned shut on top
  function rings(part,R,cap=true,n=6){
    const V=R.map(([y,w,d,oz=0])=>Array.from({length:n},(_,i)=>{const a=(i+.5)/n*6.2832;return[w*Math.cos(a),y,d*Math.sin(a)+oz]}))
    for(let j=0;j<V.length-1;j++)for(let i=0;i<n;i++){const k=(i+1)%n;push(V[j][k],V[j][i],V[j+1][i],V[j+1][k],part)}
    if(cap){const t=V[V.length-1],c=[0,R[R.length-1][0]+(cap===true?0:cap),R[R.length-1][3]||0];for(let i=0;i<n;i++)tri(c,t[(i+1)%n],t[i],part)}
  }
  rings(0,[[.5,.25,.18],[1.0,.2,.14],[1.33,.25,.15],[1.44,.12,.1]])                       // coat: hem, waist, shoulders, collar
  rings(7,[[1.36,.17,.14],[1.47,.11,.1]],false)                                           // scarf
  rings(1,[[1.46,.07,.075,.01],[1.6,.1,.105,.01]],.1)                                     // head, domed
  box(2,-.12,.12,1.66,1.73,-.11,.18)                                                      // flat cap, peak forward (+z)
  rings(11,[[1.66,.17,.17],[1.68,.1,.1],[1.8,.09,.09]],.03)                               // bowler: brim and crown
  rings(8,[[.98,.28,.2],[1.36,.26,.18],[1.66,.13,.13,-.01]],.17)                          // shawl, drawn up over the head
  rings(9,[[.03,.3,.25],[.5,.25,.19],[.95,.19,.14]],false)                                // skirt
  rings(10,[[.22,.29,.21],[.55,.25,.18]],false)                                           // long coat tails
  box(3,-.14,-.03,0,.9,-.08,.1);box(4,.03,.14,0,.9,-.08,.1)                               // legs and boots
  box(5,-.31,-.22,.78,1.38,-.06,.06);box(6,.22,.31,.78,1.38,-.06,.06)                     // arms to the hand
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(N,3))
  g.setAttribute('part',new T.Float32BufferAttribute(K,1))
  return g
}

const COATS=[0x231d1c,0x2a2420,0x1e2226,0x302620,0x2c2a26,0x3a2a22,0x1f1f24,0x40302a,0x2b2e2c,0x4a3326]
const LEGS=[0x16171a,0x1d1b1a,0x24211e,0x1a1c20,0x2a241d]
const HATS=[0x1a1716,0x24201c,0x2e2925,0x1c1d22,0x3a3028]
const SKIN=[0x8a6a52,0x7a5a44,0x9a7a5e,0x6a4c3a,0x5a4030]

export function peopleMesh(L,u){
  const n=L.people.length,g=figureGeometry()
  const root=new Float32Array(n*4),anim=new Float32Array(n*4),path=new Float32Array(n*4),
    c0=new Float32Array(n*4),c1=new Float32Array(n*4),lit=new Float32Array(n*4),lc=new Float32Array(n*3),sty=new Float32Array(n*2)
  let seed=4711;const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  L.people.forEach((p,i)=>{
    root.set([p.x,p.y,p.z,p.yaw??R()*6.283],i*4)
    anim.set([p.mode,p.seed??R(),p.speed??(1.15+R()*.4),p.len??0],i*4)
    const d=p.lift??(p.dir?[p.dir[0],p.dir[1],0,0]:[0,0,0,0])
    path.set(d,i*4)
    const coat=rgb(p.coat??COATS[(R()*COATS.length)|0]),legs=rgb(p.legs??LEGS[(R()*LEGS.length)|0])
    const hat=p.hat===null?-1:p.hat??((R()*HATS.length)|0)
    c0.set([...coat,p.scale??(.92+R()*.16)],i*4)
    c1.set([...legs,hat],i*4)
    // lamp side, taken at the figure's middle (riders take the cage lamp)
    // dress: 0 coat and trousers, 1 shawl and skirt, 2 long coat; hat: 0 flat cap, 1 bowler, 2 bare
    const work=p.mode===3||p.mode===4,r1=R(),r2=R()
    const dress=p.dress??(work?0:r1<.36?1:r1<.56?2:0),hat2=dress===1?2:(work?(r2<.8?0:2):r2<.55?0:r2<.82?1:2)
    sty.set([dress,hat2],i*2)
    const lt=nearestLamp(L.lamps,p.x,p.y+1,p.z)
    lit.set(p.mode===7?[0,1,0,.6]:lt.slice(0,4),i*4);lc.set(p.mode===7?rgb(0xffc070):lt.slice(4),i*3)
  })
  const at=(name,arr,k)=>g.setAttribute(name,new T.InstancedBufferAttribute(arr,k))
  at('iRoot',root,4);at('iAnim',anim,4);at('iPath',path,4);at('iCoat',c0,4);at('iLegs',c1,4);at('iLamp',lit,4);at('iLampC',lc,3);at('iStyle',sty,2)
  g.instanceCount=n
  const mat=new T.ShaderMaterial({uniforms:u,
   vertexShader:liftGLSL+`
   uniform float clock;
   attribute float part;
   attribute vec4 iRoot,iAnim,iPath,iCoat,iLegs,iLamp;
   attribute vec3 iLampC;
   attribute vec2 iStyle;
   varying vec3 world,vN,col,lampD,lampC;
   varying float lampK,vPart;
   mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
   mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
   mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
   void main(){
    float mode=iAnim.x,seed=iAnim.y,spd=iAnim.z,len=iAnim.w,t=clock+seed*97.;
    vec3 p=position,n=normal;
    float legL=0.,legR=0.,armL=0.,armR=0.,lean=0.,nod=0.,bob=0.,vis=1.,armOut=0.;
    vec3 base=iRoot.xyz;float yaw=iRoot.w;
    if(mode<.5||mode>8.5){                       // stand / vend: weight shifts, an arm moves now and then
     float s=sin(t*.7);lean=.03*s;nod=.06*sin(t*.37);
     armR=mode>8.5?-.5-.4*max(0.,sin(t*1.3)):-.08*max(0.,sin(t*.23));
    }else if(mode<1.5){                          // walk a line and back out of sight at the ends
     float L=max(len,1.),T_=L/spd,ph=fract(t/(2.*T_)),dirS=ph<.5?1.:-1.,f=ph<.5?ph*2.:2.-ph*2.;
     base+=vec3(iPath.x,0.,iPath.y)*(f-.5)*L;
     yaw+=ph<.5?0.:3.14159;
     float w=t*spd*3.1;legL=.48*sin(w);legR=-legL;armL=-.36*sin(w);armR=-armL;bob=.035*abs(cos(w));lean=.06;
     vis=smoothstep(0.,.05,f)*smoothstep(1.,.95,f);
    }else if(mode<2.5){                          // queue: shuffle, stamp the cold off
     float s=step(.8,fract(t*.23));legL=.25*s*sin(t*9.);legR=-legL;nod=.1+.05*sin(t*.5);lean=.02;
    }else if(mode<3.5){                          // hammer: both hands raise and fall, uneven rhythm
     float beat=t*1.05+.35*sin(t*.31),k=fract(beat),up=smoothstep(0.,.55,k)*(1.-smoothstep(.62,.7,k));
     armL=armR=-.4-2.3*up;lean=.18-.22*up;legL=.12;legR=-.12;
    }else if(mode<4.5){                          // shovel coal: bend and swing
     float k=.5+.5*sin(t*1.4);lean=.35+.35*k;armL=armR=-.9+.8*k;legL=.25;legR=-.2;
    }else if(mode<5.5){                          // slumped against a wall: sitting, head on the chest
     legL=legR=-1.45;lean=-.18;nod=.55+.05*sin(t*.4);armL=armR=-.25;bob=-.78;
    }else if(mode<6.5){                          // passed out on the cobbles, a slow breath
     legL=.05;legR=-.12;armL=-.5;armR=-2.8;nod=.3;
    }else if(mode<7.5){                          // ride a lift cage: path = P, phase, dwell, rise
     vec2 l=liftAt(clock,iPath.x,iPath.y,iPath.z);
     base.y+=l.x*iPath.w;vis=l.y;nod=.15;armL=-.15;armR=-.15;
    }else{                                       // sit on a step: knees out, elbows on knees
     legL=legR=-1.4;lean=.25;armL=armR=-.9;nod=.25;bob=-.45;
    }
    float dress=iStyle.x,hatK=iStyle.y;
    if(dress>.5&&dress<1.5){legL*=.55;legR*=.55;}
    float show=1.;
    if(part>7.5&&part<9.5)show=step(.5,dress)*step(dress,1.5);
    else if(part>9.5&&part<10.5)show=step(1.5,dress);
    else if(part>1.5&&part<2.5)show=step(hatK,.5)*(1.-step(.5,dress)*step(dress,1.5));
    else if(part>10.5)show=step(.5,hatK)*step(hatK,1.5)*(1.-step(.5,dress)*step(dress,1.5));
    else if(part>6.5&&part<7.5)show=1.-step(.5,dress)*step(dress,1.5);
    p*=show;
    // limbs about their joints (hip y .9, shoulder y 1.4), then the body leans at the hip
    if(part>2.5&&part<3.5){p.y-=.9;p=rx(legL)*p;n=rx(legL)*n;p.y+=.9;}
    else if(part>3.5&&part<4.5){p.y-=.9;p=rx(legR)*p;n=rx(legR)*n;p.y+=.9;}
    else{
     if(part>4.5&&part<5.5){p.y-=1.4;p.x+=.27;p=rx(armL)*p;n=rx(armL)*n;p.x-=.27;p.y+=1.4;}
     if(part>5.5&&part<6.5){p.y-=1.4;p.x-=.27;p=rx(armR)*p;n=rx(armR)*n;p.x+=.27;p.y+=1.4;}
     if((part>.5&&part<2.5)||part>10.5){p.y-=1.45;p=rx(nod)*p;n=rx(nod)*n;p.y+=1.45;}
     p.y-=.9;p=rx(lean)*p;n=rx(lean)*n;p.y+=.9;
    }
    p.y+=bob;
    if(mode>5.5&&mode<6.5){                      // lie on the back, along the local x axis
     p.y-=.12;p=rz(1.5708)*p;n=rz(1.5708)*n;p.y+=.13+.012*sin(t*1.6)*step(.5,part)*step(part,2.5);
    }
    p*=iCoat.w*vis;
    p=ry(yaw)*p;n=ry(yaw)*n;
    world=base+p;vN=n;
    // colour by part
    vec3 skin=vec3(.36,.26,.2)*(.8+.4*h1(seed*7.));
    vec3 hat=iLegs.w<0.?skin*.6:mix(vec3(.07,.065,.06),vec3(.2,.17,.14),fract(iLegs.w*.37));
    float hs=h1(seed*5.);
    vec3 shawl=hs<.25?vec3(.22,.08,.07):hs<.45?vec3(.12,.14,.1):hs<.65?vec3(.2,.17,.12):hs<.8?vec3(.1,.1,.13):vec3(.26,.2,.16);
    col=part<.5?iCoat.rgb:part<1.5?skin:part<2.5?hat:part<4.5?iLegs.rgb:part<6.5?iCoat.rgb*.92:part<7.5?mix(iCoat.rgb,vec3(.3,.08,.06),step(.6,h1(seed*3.))):
      part<8.5?shawl:part<9.5?iLegs.rgb*1.4+vec3(.03,.02,.01):part<10.5?iCoat.rgb*.95:hat;
    vPart=part;lampD=iLamp.xyz;lampK=iLamp.w;lampC=iLampC;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
   fragmentShader:busGLSL+`
   varying vec3 world,vN,col,lampD,lampC;
   varying float lampK,vPart;
   void main(){
    vec3 N=normalize(vN);
    // drawn two-tone: ink body, a hard plane of lamp colour on the facets that face the lamp
    float k=dot(N,lampD),facing=smoothstep(.15,.45,k)+.25*smoothstep(-.1,.1,k);
    vec3 c=col*(.55+.25*N.y)+col*lampC*facing*min(lampK,1.)*1.5+lampC*.04*lampK*max(N.y,0.);
    c=bus(c,world,N);
    gl_FragColor=vec4(c,1.);
   }`})
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.name='undercity-people'
  return m
}

// ── things that move ────────────────────────────────────────────────────────────────────────────
export function motionMesh(L,u){
  const M=L.motion,g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(M.P,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(M.N,3))
  g.setAttribute('tint',new T.Float32BufferAttribute(M.C,3))
  g.setAttribute('anim',new T.Float32BufferAttribute(M.A,4))
  g.setAttribute('pivot',new T.Float32BufferAttribute(M.B,4))
  // the lamp plane for cloth and carts, per vertex
  const LA=new Float32Array(M.P.length/3*4),LC=new Float32Array(M.P.length)
  for(let i=0;i<M.P.length/3;i+=6){const l=nearestLamp(L.lamps,M.P[i*3],M.P[i*3+1],M.P[i*3+2])
    for(let k=0;k<6;k++){LA.set(l.slice(0,4),(i+k)*4);LC.set(l.slice(4),(i+k)*3)}}
  g.setAttribute('lamp',new T.Float32BufferAttribute(LA,4))
  g.setAttribute('lampC',new T.Float32BufferAttribute(LC,3))
  const mat=new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,
   vertexShader:windGLSL+liftGLSL+`
   uniform float clock;
   attribute vec3 tint,lampC;
   attribute vec4 anim,pivot,lamp;
   varying vec3 world,vN,vTint,vLampC;
   varying vec4 vLamp;
   varying float vKind;
   vec3 rotA(vec3 v,vec3 a,float ang){return v*cos(ang)+cross(a,v)*sin(ang)+a*dot(a,v)*(1.-cos(ang));}
   void main(){
    vec3 p=position,n=normal;float kind=anim.x;
    if(kind>.5&&kind<1.5){
     // washing: hangs from its line; the free edge swings downwind on the gusts and flutters
     float hang=anim.y,seed=anim.z;
     vec3 w=windAt(pivot.xyz,clock);float g=windGust(pivot.xyz,clock);
     float sw=windSway(pivot.xyz,clock,seed);
     vec3 push=w*(1.4+.9*g)+vec3(w.z,0.,-w.x)*.35*sw;
     float drop=pivot.y-p.y;
     p+=push*hang*min(drop,1.6)*(.55+.25*sw);
     p.y+=.12*hang*length(push)*min(drop,1.6);
    }else if(kind<2.5&&kind>1.5){
     vec2 l=liftAt(clock,anim.y,anim.z,anim.w);p.y+=l.x*pivot.w;
    }else if(kind<3.5&&kind>2.5){
     // tilt about the x-parallel axis through the pivot: a ladle that pours, rests, rights itself
     float P=anim.y,k=fract(clock/P+anim.z),ang=anim.w*smoothstep(.1,.3,k)*(1.-smoothstep(.65,.85,k));
     vec3 q=p-pivot.xyz;q=rotA(q,vec3(0.,0.,1.),ang);n=rotA(n,vec3(0.,0.,1.),ang);p=pivot.xyz+q;
    }else if(kind<4.5&&kind>3.5){
     // slide back and forth along the vector stored in pivot.xyz (crane crab, cart at work)
     float k=.5-.5*cos(6.2832*clock/anim.y+anim.z*6.2832);p+=pivot.xyz*k;
    }else if(kind<5.5&&kind>4.5){
     // a dray on a long loop: out along pivot.xyz, unseen turn, back on the far side
     float P=anim.y,f=fract(clock/P+anim.z);p+=pivot.xyz*(f-.5)*2.;
    }else if(kind<6.5&&kind>5.5){
     // steam hammer ram: lift slow, drop hard, irregular beat
     float b=clock*anim.y+.4*sin(clock*.29+anim.z*9.),k=fract(b);
     p.y+=anim.w*(smoothstep(0.,.7,k)-smoothstep(.86,.9,k)*smoothstep(0.,.7,k));
    }else if(kind<7.5&&kind>6.5){
     // spin about the axis (pivot.w selects x or z) through pivot.xyz
     vec3 ax=pivot.w>.5?vec3(0.,0.,1.):vec3(1.,0.,0.);
     float ang=clock*anim.y;vec3 q=p-pivot.xyz;p=pivot.xyz+rotA(q,ax,ang);n=rotA(n,ax,ang);
    }
    world=p;vN=n;vTint=tint;vLamp=lamp;vLampC=lampC;vKind=kind;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
   fragmentShader:busGLSL+`
   varying vec3 world,vN,vTint,vLampC;
   varying vec4 vLamp;
   varying float vKind;
   void main(){
    vec3 N=normalize(vN);
    if(!gl_FrontFacing)N=-N;
    float m=max(vTint.r,max(vTint.g,vTint.b));
    if(m>.97){gl_FragColor=vec4(bus(vTint*1.4,world),1.);return;}   // lit glass of a cage, hot iron
    float k=abs(dot(N,vLamp.xyz));
    vec3 c=vTint*(.6+.25*abs(N.y))+vTint*vLampC*vLamp.w*(.6*k+.35);
    // washing glows when the lamp is behind it
    if(vKind>.5&&vKind<1.5){
     // floor-clarity: hung cloth, not card. Soft folds run down it, the light catches their crests, the
     // hem gathers shadow and grime, and the weave breaks up close by.
     vec2 along=normalize(vec2(-N.z,N.x)+1e-4);float s=dot(world.xz,along);
     float f1=sin(s*5.3+1.7*sin(world.y*.9+s*.6)),f2=sin(s*12.7+world.y*1.3);
     float fold=.62*f1+.38*f2,near=1.-smoothstep(18.,70.,distance(world,cameraPosition));
     float weave=(fract(sin(dot(floor(vec2(s,world.y)*38.),vec2(12.99,78.23)))*43758.5)-.5)*(1.-smoothstep(3.,14.,distance(world,cameraPosition)));
     c=vTint*vec3(.5,.52,.58)*(.78+.34*fold*near)+vTint*vLampC*min(vLamp.w,1.)*(.62*k+.3)*(.85+.4*fold*near);
     c*=1.+.04*weave;
    }
    gl_FragColor=vec4(bus(c,world,N),1.);
   }`})
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.name='undercity-motion'
  return m
}

// ── fire, sparks, the pour ──────────────────────────────────────────────────────────────────────
export function fireMesh(L,u){
  const n=L.fire.length,g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const A=new Float32Array(n*4),B=new Float32Array(n*4),C=new Float32Array(n*4)
  L.fire.forEach((f,i)=>{A.set(f.slice(0,4),i*4);B.set([...f.slice(4,7),f[7]],i*4);C.set([f[8],...f.slice(9,12)],i*4)})
  g.setAttribute('iC',new T.InstancedBufferAttribute(A,4));g.setAttribute('iCol',new T.InstancedBufferAttribute(B,4))
  g.setAttribute('iK',new T.InstancedBufferAttribute(C,4));g.instanceCount=n
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   vertexShader:liftGLSL+`
   uniform float clock;
   attribute vec4 iC,iCol,iK;
   varying vec2 q;varying vec4 tint;varying vec3 wc;varying float kind,heat,beacon,broad,ground;
   void main(){
    vec3 c=iC.xyz;float r=iC.w,k=iK.x,seed=iK.y;kind=k;
    float a=iCol.a;vec2 stretch=vec2(1.);heat=1.;
    if(k<.5){                                       // glow: a fire breathing
     a*=.75+.25*sin(clock*7.3+seed*40.)*sin(clock*3.1+seed*9.)+.1*sin(clock*17.+seed*3.);
    }else if(k<1.5){                                // spark: one of a fountain, ballistic, short-lived
     float P=iK.z,life=.6+.8*h1(seed*13.),t=mod(clock+seed*P,P);
     float on=step(t,life);float tt=t/life;
     vec3 v=vec3(h1(seed*3.)-.5,0.,h1(seed*5.)-.5)*iK.w*2.+vec3(0.,iK.w*(.5+h1(seed*7.)),0.);
     c+=v*t+vec3(0.,-4.9*t*t,0.);
     a*=on*(1.-tt)*(1.-tt);heat=1.-tt;stretch=vec2(.35,1.6);
    }else if(k<2.5){                                // stream: a falling column of molten iron
     float P=iK.z,ph=fract(clock/P+iK.w),pour=smoothstep(.2,.3,ph)*(1.-smoothstep(.62,.7,ph));
     a*=pour*(.85+.15*sin(clock*23.+c.y*4.));stretch=vec2(.16,1.);
    }else if(k<3.5){                                // flame: a tall tongue, licking
     a*=.8+.2*sin(clock*11.+seed*30.);stretch=vec2(.55,1.25+.15*sin(clock*5.3+seed*7.));
     c.y+=r*.35;
    }else if(k<4.5){                                // cage lamp riding a lift: P, phase, dwell in iK.yzw, rise in iC...
     vec2 l=liftAt(clock,iK.y,iK.z,iK.w);c.y+=l.x*iCol.a;a=1.2;
    }else if(k<5.5){                                // steady beacon
    }else if(k>6.5){                                // smog glow: firelight caught in the floor's haze, seen from afar
     a*=2.6*(.85+.15*sin(clock*1.7+seed*20.))*smoothstep(r*1.2,r*4.,length(cameraPosition-c));
    }else{                                          // embers drifting up from a fire
     float P=iK.z,t=mod(clock+seed*P,P),tt=t/P;
     c+=vec3(sin(seed*31.+t*1.3)*.6,t*1.6,cos(seed*17.+t)*.6);a*=sin(3.1416*tt)*(.6+.4*sin(clock*13.+seed*50.));heat=1.-tt*.6;
    }
    vec4 mv=viewMatrix*vec4(c,1.);
    // key lights never shrink below ~2.5 px, so the floor twinkles from far above
    // px: world size of ~3 screen pixels at this depth (viewport ~720 px tall)
    float px=3.*(-mv.z)/(projectionMatrix[1][1]*360.);
    float key=((k>4.5&&k<5.5)||k<.5||(k>2.5&&k<3.5))?1.:0.;
    float rr=key>.5?max(r,px):r;
    // beacons, and the broad glow round a fire (light scattered in the smog), carry through the gloom
    broad=k<.5?smoothstep(2.,6.,r):0.;
    beacon=k>6.5?1.:max(max(key*smoothstep(1.,1.6,rr/r),(k>4.5&&k<5.5)?.6:0.),broad);
    if(k>6.5)broad=1.;
    if(k<.5)a*=1.+smoothstep(2.,8.,r)*2.2;
    q=position.xy;
    // floor-clarity: a glow dies away before its flat card meets the street (it used to end in a hard line)
    ground=(c.y+325.+dot(viewMatrix[1].xyz,vec3(q*stretch,.3)*rr))/min(rr*.7,3.);
    mv.xy+=q*rr*stretch;mv.z+=rr*.3;
    tint=vec4(iCol.rgb,a);wc=c;
    gl_Position=projectionMatrix*mv;
   }`,
   fragmentShader:busGLSL+`
   varying vec2 q;varying vec4 tint;varying vec3 wc;varying float kind,heat,beacon,broad,ground;
   void main(){
    float d=length(q),f=max(0.,1.-d);
    float shape=kind>1.5&&kind<3.5?max(0.,1.-length(q*vec2(1.,.8)))*(kind>2.5?smoothstep(1.,-.2,q.y):1.):f*f*f;
    if(kind>.5&&kind<1.5)shape=f*f;
    if(kind<.5)shape=mix(f*f*f,f*f*(.6+.4*f),broad);
    if(kind>6.5)shape=f*(.35+.65*f);
    vec3 c=tint.rgb*mix(vec3(1.,.55,.3),vec3(1.2,1.05,.85),heat*f);
    // far, small lights cut through the floor gloom a little more than the air would allow
    float air=1.-busAir(wc,distance(wc,cameraPosition)).a;air=kind>6.5?pow(air,.12):mix(air,pow(air,.35),clamp(beacon,0.,1.));
    gl_FragColor=vec4(busLamp(c),tint.a*shape*air*smoothstep(0.,1.,ground));
   }`})
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.name='undercity-fire'
  return m
}

// ── smoke and steam ─────────────────────────────────────────────────────────────────────────────
const PUFFS=10
export function fumesMesh(L,u){
  const n=L.fumes.length*PUFFS,g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const A=new Float32Array(n*4),B=new Float32Array(n*4)
  L.fumes.forEach((f,i)=>{for(let k=0;k<PUFFS;k++){A.set(f.slice(0,4),(i*PUFFS+k)*4);B.set([f[4],k/PUFFS,f[5],i*.618],(i*PUFFS+k)*4)}})
  g.setAttribute('iE',new T.InstancedBufferAttribute(A,4));g.setAttribute('iF',new T.InstancedBufferAttribute(B,4));g.instanceCount=n
  const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
   vertexShader:windGLSL+liftGLSL+`
   uniform float clock;
   attribute vec4 iE,iF;
   varying vec2 q;varying vec3 wp;varying vec4 info;
   void main(){
    float kind=iF.x,life=kind<.5?11.:kind<1.5?4.5:14.,sc=iE.w;
    float t=fract(clock/life*iF.z+iF.y+fract(iF.w))*1.,age=t*life;
    vec3 E=iE.xyz;
    float rise=(kind<1.5?1.1:1.8)*age+(kind>1.5?3.*(1.-exp(-age*.8)):0.);
    vec3 W=windAt(E+vec3(0.,rise,0.),clock);
    vec3 c=E+vec3(0.,rise*sc,0.)+W*(age-1.2*(1.-exp(-age/1.2)))*(kind<1.5?3.2:2.4)
      +vec3(sin(iF.w*40.+age*.7),0.,cos(iF.w*23.+age*.6))*.4*age*sc;
    float r=sc*(kind<.5?.45+.75*sqrt(age):kind<1.5?.35+.6*sqrt(age):1.4+1.2*sqrt(age));
    vec4 mv=viewMatrix*vec4(c,1.);
    q=position.xy;mv.xy+=q*r;
    wp=c;info=vec4(t,iF.w,kind,smoothstep(0.,.08,t)*(1.-t)*(1.-t));
    gl_Position=projectionMatrix*mv;
   }`,
   fragmentShader:busGLSL+`
   varying vec2 q;varying vec3 wp;varying vec4 info;
   float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
   void main(){
    float d=length(q);if(d>1.)discard;
    float nz=vn(q*2.3+info.y*17.+info.x*1.5)*.6+vn(q*5.1-info.y*9.)*.4;
    float body=smoothstep(1.,.25,d+.45*(nz-.5)*(.6+info.x));
    float kind=info.z;
    vec3 c=kind<.5?vec3(.13,.125,.12):kind<1.5?vec3(.36,.33,.31):vec3(.2,.15,.12);
    // ember light from below on furnace fume and young coal smoke; the floor's amber on everything
    c+=vec3(.5,.2,.06)*(1.-info.x)*(1.-info.x)*(kind>1.5?1.:.35)*smoothstep(.2,-1.,q.y);
    c+=BUS_BOUNCE*.12*smoothstep(-.2,-1.,q.y);
    vec4 air=busAir(wp,distance(wp,cameraPosition));
    c=mix(busLamp(c),air.rgb,air.a*.7);
    float a=body*info.w*(kind<1.5?.55:.7);
    gl_FragColor=vec4(c,a);
   }`})
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.name='undercity-fumes'
  return m
}
