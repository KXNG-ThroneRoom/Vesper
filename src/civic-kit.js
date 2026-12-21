import {surface,finish} from './surface.js'
// r6-civic — the drawing kit for the civic tier (Accord Square and its links).
// One recorder collects everything once; src/civic.js replays it into four batches:
//   stone   BUILDING paint, boxes + quads + halos (dark stone, bronze, glass, paving, lamps)
//   ivory   IVORY paint, boxes + quads (the white marble: honed, lit like stone, broad calm brush)
//   anim    one painted mesh posed in the vertex shader (lift cages, observatory dome, flags, jets)
//   folk    one inked mesh of people and cabs (some walk or drive round the square on the clock)
// World coordinates throughout. Deterministic; no IO.
import {lifeKit} from './life.js'
import {GILT} from './gold.js' // the one city gold

const TAU=Math.PI*2
// Pane code of a sheet-copper roof (paint.js coppered): the shader reads the number of sides back
// from it, bends the light round each facet and lays the seams along the curve.
export const SHEET=n=>.05+1/n
const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
export const lcg=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)

// A free-form painted mesh with per-vertex motion (anim: mode,a,b,c; pivot: x,y,z,w).
function sink(){
  const P=[],N=[],C=[],I=[],A=[],V=[],F=[] // F: finish; only gold is told apart on the moving parts
  let anim=[0,0,0,0],pivot=[0,0,0,0]
  function quad(a,b,c,d,color,window=false){
    const tint=rgb(color),id=window===true?1+Math.abs(Math.sin(a[0]*4.79+a[1]*1.57+a[2]*.31)):+window||0
    const face=(p,q,r)=>{const ax=q[0]-p[0],ay=q[1]-p[1],az=q[2]-p[2],bx=r[0]-p[0],by=r[1]-p[1],bz=r[2]-p[2]
      const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l]}
    const n1=face(a,b,c),n2=face(a,c,d),uv=[0,0,1,0,1,1,0,0,1,1,0,1]
    ;[a,b,c,a,c,d].forEach((v,k)=>{P.push(v[0],v[1],v[2]);N.push(...(k<3?n1:n2));C.push(...tint);I.push(uv[k*2],uv[k*2+1],id);A.push(...anim);V.push(...pivot);F.push(color>>>24===finish.gold?finish.gold:0)})
  }
  return {P,N,C,I,A,V,F,quad,set(a,p){anim=a;pivot=p},cur:()=>anim,curPivot:()=>pivot}
}

export function recorder(){
  const stone={b:[],q:[],g:[]},ivory={b:[],q:[]},anim=sink(),folk=sink()
  // Quad with a guaranteed outward normal n (east.js convention).
  const orient=(a,b,c,d,n)=>{
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2]
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
    if(Math.hypot(x,y,z)<1e-7)return null
    return x*n[0]+y*n[1]+z*n[2]<0?[b,a,d,c]:[a,b,c,d]
  }
  const K={stone,ivory,anim,folk,
    B(x,y,z,w,h,d,c){stone.b.push([x,y,z,Math.max(w,.02),Math.max(h,.02),Math.max(d,.02),c])},
    V(x,y,z,w,h,d,c){ivory.b.push([x,y,z,Math.max(w,.02),Math.max(h,.02),Math.max(d,.02),c])},
    Q(a,b,c,d,col,n,lit=false){const o=orient(a,b,c,d,n);if(o)stone.q.push([...o,col,lit])},
    QI(a,b,c,d,col,n){const o=orient(a,b,c,d,n);if(o)ivory.q.push([...o,col,false])},
    QA(a,b,c,d,col,n,lit=false){const o=orient(a,b,c,d,n);if(o)anim.quad(...o,col,lit)},
    G(x,y,z,r,c,k=1){stone.g.push([x,y,z,r,c,k])},
  }
  // Which sink a shape goes to: 's' stone, 'i' ivory, 'a' anim.
  const to=(w)=>w==='i'?K.QI:w==='a'?K.QA:K.Q
  K.to=to
  // Box as six quads (for ivory/anim parts that must sit at an angle or move).
  K.qbox=(w,c,u,v,e,col)=>{ // centre c, half axes u v e (vectors)
    const q=to(w),P=(a,b,d)=>[c[0]+u[0]*a+v[0]*b+e[0]*d,c[1]+u[1]*a+v[1]*b+e[1]*d,c[2]+u[2]*a+v[2]*b+e[2]*d]
    for(const [A,Bv,C] of [[u,v,e],[v,e,u],[e,u,v]])for(const s of[-1,1]){
      const pick=(a,b)=>A===u?P(s,a,b):A===v?P(b,s,a):P(a,b,s)
      q(pick(-1,-1),pick(1,-1),pick(1,1),pick(-1,1),col,[A[0]*s,A[1]*s,A[2]*s])
    }
  }
  // Lathe about a vertical axis: rings [y, r] (r may differ per ring), n sides, optional cap.
  K.lathe=(w,cx,cz,rings,n,col,{cap=false,a0=0,lit=false,inside=false}={})=>{
    const q=to(w)
    for(let j=0;j+1<rings.length;j++){const [y0,r0]=rings[j],[y1,r1]=rings[j+1]
      for(let i=0;i<n;i++){const a=a0+i/n*TAU,b=a0+(i+1)/n*TAU,m=(a+b)/2
        const nn=inside?[-Math.cos(m),0,-Math.sin(m)]:[Math.cos(m),(r0-r1)/Math.max(1e-3,y1-y0)*.5,Math.sin(m)]
        q([cx+r0*Math.cos(a),y0,cz+r0*Math.sin(a)],[cx+r0*Math.cos(b),y0,cz+r0*Math.sin(b)],
          [cx+r1*Math.cos(b),y1,cz+r1*Math.sin(b)],[cx+r1*Math.cos(a),y1,cz+r1*Math.sin(a)],typeof col==='function'?col(j,i):col,nn,lit)}}
    if(cap){const [y,r]=rings[rings.length-1]
      for(let i=0;i<n;i+=2){const p=k=>[cx+r*Math.cos(a0+k/n*TAU),y,cz+r*Math.sin(a0+k/n*TAU)]
        q([cx,y,cz],p(i),p(i+1),p(i+2),typeof col==='function'?col(rings.length-1,i):col,[0,1,0])}}
  }
  // Hemisphere / dome: radius r, springing at y, k rings, n sides. lo..hi is the polar band drawn.
  K.dome=(w,cx,y,cz,r,n,k,col,{lift=1,from=0,skip=null,sheet=false}={})=>{
    const q=to(w),code=sheet?SHEET(n):false
    for(let j=from;j<k;j++){const t0=j/k*Math.PI/2,t1=(j+1)/k*Math.PI/2
      for(let i=0;i<n;i++){if(skip&&skip(i,j))continue
        const a=i/n*TAU,b=(i+1)/n*TAU,m=(a+b)/2,tm=(t0+t1)/2
        const P=(t,s)=>[cx+r*Math.cos(t)*Math.cos(s),y+r*lift*Math.sin(t),cz+r*Math.cos(t)*Math.sin(s)]
        q(P(t0,a),P(t0,b),P(t1,b),P(t1,a),typeof col==='function'?col(j,i):col,[Math.cos(tm)*Math.cos(m),Math.sin(tm),Math.cos(tm)*Math.sin(m)],code)}}
  }
  return K
}

// ── Classical parts (ivory) ────────────────────────────────────────────────────────────────────
// A column on a plinth: Attic base, a 12-sided shaft with entasis, an echinus and abacus.
export function column(K,x,z,y0,h,r,{w='i',col=0xa29a8c,base=0x988f81,cap=0xa8a092,n=12}={}){
  const box=w==='i'?K.V:K.B
  box(x,y0+.25,z,r*2.7,.5,r*2.7,base)
  box(x,y0+.62,z,r*2.4,.24,r*2.4,col)
  K.lathe(w,x,z,[[y0+.74,r],[y0+.74+h*.36,r*1.015],[y0+h-1.05,r*.84]],n,col)
  K.lathe(w,x,z,[[y0+h-1.05,r*.84],[y0+h-.62,r*1.18]],n,cap)
  box(x,y0+h-.31,z,r*2.75,.62,r*2.75,cap)
}
// Entablature along x or z: architrave, frieze, dentil course, cornice. y is the underside.
export function entablature(K,x0,x1,z0,z1,y,{w='i',col=0xa29a8c,shade=0x8f877a,gilt=null,frieze=1.6}={}){
  const box=w==='i'?K.V:K.B,cx=(x0+x1)/2,cz=(z0+z1)/2,W=x1-x0,D=z1-z0
  box(cx,y+.7,cz,W,1.4,D,col)
  box(cx,y+1.4+frieze/2,cz,W-.3,frieze,D-.3,shade)
  box(cx,y+1.4+frieze+.25,cz,W+.5,.5,D+.5,col)
  box(cx,y+1.4+frieze+.75,cz,W+1.3,.5,D+1.3,col)
  if(gilt!=null)K.B(cx,y+1.4+frieze/2,cz,W-.2,.12,D-.2,gilt)
  return y+1.4+frieze+1
}
// Triangular pediment facing ±z (axis 'z') or ±x (axis 'x'): centre cx,cz of the front, base y.
export function pediment(K,cx,y,cz,span,rise,depth,face,{col=0xa29a8c,tymp=0x8f877a,roof=0x4b4f55}={}){
  // local u along the span, v back from the front face (face = outward normal [nx,nz])
  const [nx,nz]=face,ux=-nz,uz=nx
  const P=(u,yy,v)=>[cx+ux*u-nx*v,yy,cz+uz*u-nz*v]
  const h=span/2+.6
  K.QI(P(-h,y,0),P(h,y,0),P(0,y+rise,0),P(0,y+rise,0),col,[nx,0,nz])
  K.QI(P(-h+1.6,y+.5,-.05),P(h-1.6,y+.5,-.05),P(0,y+rise-.9,-.05),P(0,y+rise-.9,-.05),tymp,[nx,0,nz])
  K.QI(P(-h,y,depth),P(h,y,depth),P(0,y+rise,depth),P(0,y+rise,depth),col,[-nx,0,-nz])
  for(const s of[-1,1])
    K.Q(P(s*(h+.1),y-.05,-.15),P(0,y+rise+.12,-.15),P(0,y+rise+.12,depth+.1),P(s*(h+.1),y-.05,depth+.1),roof,[ux*s*.5,1,uz*s*.5])
  const c=P(0,y-.3,depth/2)
  K.V(c[0],c[1],c[2],Math.abs(ux)*(2*h+.6)+Math.abs(nx)*depth,.6,Math.abs(uz)*(2*h+.6)+Math.abs(nz)*depth,col)
}
// Monumental steps: n treads rising from y0 by riser, along direction (dx,dz) away from the building.
export function steps(K,cx,cz,y0,width,n,riser,tread,dir,{col=0x9a9284,w='i'}={}){
  const box=w==='i'?K.V:K.B,[dx,dz]=dir
  for(let i=0;i<n;i++){
    const run=(n-i)*tread,c=[cx+dx*run/2,cz+dz*run/2]
    box(c[0],y0+(i+.5)*riser,c[1],Math.abs(dz)*width+Math.abs(dx)*run,riser,Math.abs(dx)*width+Math.abs(dz)*run,col)
  }
}

// ── Street furniture (stone batch) ─────────────────────────────────────────────────────────────
const BRONZE=surface(0x3d2f1d,finish.bronze),LAMP=0xffe4b0
// A civic lamp standard: fluted bronze post, three globes on a crossarm.
export function lampStandard(K,x,y,z,{h=6.2,globes=3,c=0xfff0cf,k=.9,r=3.4}={}){
  K.B(x,y+.35,z,.9,.7,.9,0x2b2620);K.B(x,y+.78,z,.6,.16,.6,GILT)
  K.B(x,y+h/2,z,.2,h,.2,BRONZE);K.B(x,y+h*.62,z,.34,.3,.34,GILT)
  if(globes===3){K.B(x,y+h-.2,z,1.9,.12,.12,BRONZE);K.B(x,y+h-.2,z,.12,.12,1.9,BRONZE)
    for(const [ox,oz] of[[.95,0],[-.95,0],[0,.95],[0,-.95]]){K.B(x+ox,y+h-.45,z+oz,.36,.36,.36,LAMP)}
    K.B(x,y+h+.35,z,.5,.6,.5,LAMP);K.B(x,y+h+.72,z,.3,.14,.3,GILT)
    K.G(x,y+h,z,r,c,k)}
  else{K.B(x,y+h+.3,z,.48,.7,.48,LAMP);K.B(x,y+h+.72,z,.62,.12,.62,GILT);K.G(x,y+h+.3,z,r*.8,c,k*.9)}
}
// An ivory planter with a clipped tree: 'cone' (cypress), 'ball' (standard), 'tier' (layered).
export function planter(K,x,y,z,s=1,kind='ball',seed=1){
  const LEAF=[0x1a3a2e,0x1d4234,0x173328][seed%3],TRUNK=0x2a1d14
  K.V(x,y+.45*s,z,1.7*s,.9*s,1.7*s,0x968d7f);K.V(x,y+.95*s,z,1.9*s,.12*s,1.9*s,0xa29a8c)
  K.B(x,y+1.02*s,z,1.5*s,.04,1.5*s,0x1c1712)
  if(kind==='cone'){K.lathe('s',x,z,[[y+1,.55*s],[y+2.2*s,.95*s],[y+4.6*s,.7*s],[y+6.6*s,.08*s]],8,LEAF,{a0:seed})}
  else if(kind==='tier'){K.B(x,y+2.2*s,z,.16*s,2.4*s,.16*s,TRUNK)
    for(const [yy,r] of[[2.3,1.25],[3.3,1],[4.2,.7]])K.lathe('s',x,z,[[y+yy*s,.15*s],[y+(yy+.25)*s,r*s],[y+(yy+.6)*s,r*.85*s],[y+(yy+.8)*s,.12*s]],8,LEAF,{a0:seed+yy})}
  else{K.B(x,y+1.9*s,z,.16*s,2*s,.16*s,TRUNK)
    K.lathe('s',x,z,[[y+2.4*s,.3*s],[y+2.8*s,1.05*s],[y+3.6*s,1.25*s],[y+4.4*s,.95*s],[y+4.8*s,.2*s]],10,LEAF,{a0:seed,cap:true})}
}
// A run of lit windows on a wall plane. o: origin corner, u along the wall, n outward normal.
// Bays every `pitch` metres, each w x h, floors at the listed heights (y above origin).
export function windows(K,o,u,n,len,floors,{pitch=4,w=1.8,h=3,col=0xd9b07a,dark=0x1d2430,frame=0x2b2620,lit=.7,rnd=Math.random,off=.04}={}){
  const L=Math.hypot(u[0],u[2]),ux=u[0]/L,uz=u[2]/L
  const bays=Math.max(1,Math.floor(len/pitch)),start=(len-bays*pitch)/2+pitch/2
  for(const fy of floors)for(let i=0;i<bays;i++){
    const s=start+i*pitch,on=rnd()<lit
    const p=(a,b)=>[o[0]+ux*(s+a)+n[0]*off,o[1]+fy+b,o[2]+uz*(s+a)+n[2]*off]
    K.Q(p(-w/2,0),p(w/2,0),p(w/2,h),p(-w/2,h),on?col:dark,n,on)
    K.Q(p(-w/2-.18,-.25),p(w/2+.18,-.25),p(w/2+.18,0),p(-w/2-.18,0),frame,n)
  }
}

// ── People and cabs (folk sink) through life.js's figure kit ───────────────────────────────────
// mode 0 static; orbit(cx,cz,w,phase): the figure was built at angle 0 and turns about (cx,cz).
export function folkKit(K){
  const glows=K.stone.g
  let mute=false
  const draw={quad:K.folk.quad,glow:(x,y,z,r,c,k)=>{if(!mute)glows.push([x,y,z,r,c,k])}}
  const kit=lifeKit(draw)
  return {...kit,
    still(){K.folk.set([0,0,0,0],[0,0,0,0]);mute=false},
    // Walkers alternate two stride poses (variant 1 and 2) on a step clock.
    orbit(cx,cz,w,phase,variant=0){K.folk.set([4,w,phase,variant],[cx,0,cz,0]);mute=true}}
}
