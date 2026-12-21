// r6-civic — skyways: the links that make Accord Square continuous ground in the air (Chongqing).
//   1. The Lookout Bridge (y 72): a glazed gallery from the Crown's Lookout to the square's south
//      approach, on a bowstring arch over the shaft (85 m).
//   2. The Ostrander escalators (y 91 → 150): two glazed escalator galleries hugging the Ostrander's
//      east face, climbing from the west range's roof terrace in a switchback.
//   3. The High Walk (y 150): a covered bridge from the top of the escalators across the square to
//      the stepped tower's 150 m ledge, where a pavilion and a lit door take it into the tower.
//   4. The Reserve Lift (y 100 → 300): an open brass shaft up the Exchange's south face from the
//      Sterling Reserve's roof to the underside of the Exchange gondola station (cages move in civicLife).
// Draws into the shared civic recorder (src/civic-kit.js). World coordinates.
import {GILT} from './gold.js' // the one city gold
const C={stone:0x1d222b,stone2:0x272c36,dark:0x14171e,bronze:0x3d2f1d,brass:0x7d5f2c,gilt:GILT,
  glass:0x1d2733,lit:0xe6c58c,litCool:0xcdd6dc,pave:0x2b2e36,lamp:0xffe4b0,warm:0xffd492,white:0xa59d8f,white2:0x9c9486,lead:0x3f454c}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]
const len=a=>Math.hypot(...a),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

export const LOOKOUT_BRIDGE=[[222,72,-321.2],[262,72,-397.6]]
export const ESCALATORS={x:212.6,zS:-454,zN:-509.5,y0:91.6,y1:123.4,y2:150}
export const HIGH_WALK=[[219.6,150,-451.5],[289.4,150,-390.2]]

// A glazed gallery from p0 to p1 (floor line), width w, clear height h. Sloped if y differs.
// Solid floor and roof (quads big enough for collision); glazing between brass mullions.
function gallery(K,p0,p1,w,h,{lit=.7,rnd,roof=C.lead,lamps=9,glass=C.lit,deck=C.pave,keel=1.2,mull=2.6}={}){
  const d=sub(p1,p0),L=len(d),t=unit(d),flat=unit([d[0],0,d[2]]),n=[-flat[2],0,flat[0]],up=unit(cross(n,t))
  const P=(s,u,v)=>add(add(add(p0,t,s),n,u),up,v) // s along, u across, v up (perpendicular to the floor)
  // floor slab and keel
  K.qbox('s',P(L/2,0,-.3),[t[0]*L/2,t[1]*L/2,t[2]*L/2],[n[0]*(w/2+.3),0,n[2]*(w/2+.3)],[up[0]*.3,up[1]*.3,up[2]*.3],C.stone2)
  K.qbox('s',P(L/2,0,-.6-keel/2),[t[0]*L/2,t[1]*L/2,t[2]*L/2],[n[0]*(w/2-.6),0,n[2]*(w/2-.6)],[up[0]*keel/2,up[1]*keel/2,up[2]*keel/2],C.stone)
  K.Q(P(0,-w/2,.01),P(L,-w/2,.01),P(L,w/2,.01),P(0,w/2,.01),deck,up)
  // gilt line along the fascia
  for(const s of[-1,1])K.Q(P(0,s*(w/2+.32),-.45),P(L,s*(w/2+.32),-.45),P(L,s*(w/2+.32),-.3),P(0,s*(w/2+.32),-.3),C.gilt,[n[0]*s,0,n[2]*s])
  // roof: a shallow pitched lead roof on a cornice
  const ridge=.9
  for(const s of[-1,1]){
    K.Q(P(0,s*(w/2+.45),h),P(L,s*(w/2+.45),h),P(L,0,h+ridge),P(0,0,h+ridge),roof,[n[0]*s*.6+up[0],up[1],n[2]*s*.6+up[2]])
    K.Q(P(0,s*(w/2+.45),h),P(L,s*(w/2+.45),h),P(L,s*(w/2+.45),h-.5),P(0,s*(w/2+.45),h-.5),C.stone2,[n[0]*s,0,n[2]*s])}
  K.Q(P(0,-w/2-.45,h-.5),P(L,-w/2-.45,h-.5),P(L,w/2+.45,h-.5),P(0,w/2+.45,h-.5),C.dark,[-up[0],-up[1],-up[2]])
  // glazing bays and mullions
  const bays=Math.max(1,Math.round(L/mull)),bl=L/bays
  for(let i=0;i<bays;i++){const s0=i*bl,s1=s0+bl
    for(const s of[-1,1]){const on=rnd()<lit
      K.Q(P(s0+.1,s*w/2,.9),P(s1-.1,s*w/2,.9),P(s1-.1,s*w/2,h-.55),P(s0+.1,s*w/2,h-.55),on?glass:C.glass,[n[0]*s,0,n[2]*s],on)
      // dado panel under the glass
      K.Q(P(s0,s*w/2,0),P(s1,s*w/2,0),P(s1,s*w/2,.9),P(s0,s*w/2,.9),C.stone2,[n[0]*s,0,n[2]*s])}
    for(const s of[-1,1]){const q=P(s0,s*(w/2+.06),h/2)
      K.qbox('s',q,[t[0]*.08,t[1]*.08,t[2]*.08],[n[0]*.08,0,n[2]*.08],[up[0]*h/2,up[1]*h/2,up[2]*h/2],C.brass)}}
  // lamps hung inside, glowing through the glass
  for(let s=lamps/2;s<L;s+=lamps){const q=P(s,0,h-1.1);K.B(q[0],q[1],q[2],.4,.5,.4,C.lamp);K.G(q[0],q[1],q[2],2.6,C.warm,.55)}
  return {P,L,t,n,up}
}

// A lit portal on a wall: door opening (ink), lit transom, canopy, two lamps. n: outward normal.
function portal(K,c,n,w=4,h=5){
  const ux=-n[2],uz=n[0],P=(u,y,o=0)=>[c[0]+ux*u+n[0]*o,y,c[2]+uz*u+n[2]*o]
  K.Q(P(-w/2,c[1],.05),P(w/2,c[1],.05),P(w/2,c[1]+h,.05),P(-w/2,c[1]+h,.05),0xc79a62,n,true)
  K.Q(P(-w/2-.7,c[1],.03),P(w/2+.7,c[1],.03),P(w/2+.7,c[1]+h+1.6,.03),P(-w/2-.7,c[1]+h+1.6,.03),C.bronze,n)
  const q=P(0,c[1]+h+.9,1.4);K.B(q[0],q[1],q[2],Math.abs(ux)*(w+2.4)+Math.abs(n[0])*2.8,.35,Math.abs(uz)*(w+2.4)+Math.abs(n[2])*2.8,C.gilt)
  for(const s of[-1,1]){const l=P(s*(w/2+1.2),c[1]+h*.7,.5);K.B(l[0],l[1],l[2],.4,.7,.4,C.lamp);K.G(l[0],l[1],l[2],2.4,C.warm,.6)}
  K.G(...P(0,c[1]+h*.5,2.2),3.4,C.warm,.45)
}

export function skyways(K,rnd){
  // 1. The Lookout Bridge — glazed gallery on a bowstring arch.
  {
    const [p0,p1]=LOOKOUT_BRIDGE,w=5.2,h=4.2
    const g=gallery(K,p0,p1,w,h,{rnd,lit:.8,lamps:8})
    // the arch ribs under the deck and the hangers
    const sag=11,N=16
    for(const s of[-1,1]){
      for(let i=0;i<N;i++){const a=i/N,b=(i+1)/N,ya=-1.8-sag*Math.sin(a*Math.PI),yb=-1.8-sag*Math.sin(b*Math.PI)
        const A=g.P(a*g.L,s*(w/2-.4),ya),Bq=g.P(b*g.L,s*(w/2-.4),yb)
        K.qbox('s',[(A[0]+Bq[0])/2,(A[1]+Bq[1])/2,(A[2]+Bq[2])/2],[(Bq[0]-A[0])/2,(Bq[1]-A[1])/2,(Bq[2]-A[2])/2],[g.n[0]*.45,0,g.n[2]*.45],[0,.7,0],C.stone2)
        if(i>0){const q=g.P(a*g.L,s*(w/2-.4),(ya-1.8)/2);K.B(q[0],q[1],q[2],.25,-ya-1.8,.25,C.brass)}}
      // lamp line on the fascia (reads from the circuit)
      for(let i=1;i<10;i++){const q=g.P(i/10*g.L,s*(w/2+.6),-.38);K.G(q[0],q[1],q[2],1.4,C.warm,.5)}}
    // gilt keystone medallions under the arch crown
    const m=g.P(g.L/2,0,-2.2-sag);K.B(m[0],m[1],m[2],1.4,1.4,1.4,C.gilt)
    // landing canopy at the square end
    portal(K,[p1[0],p1[1],p1[2]+.3],[0,0,1],4,4)
  }
  // 2. The Ostrander escalators — switchback galleries on the east face.
  {
    const {x,zS,zN,y0,y1,y2}=ESCALATORS,w=4
    gallery(K,[x+w/2+.1,y0,zS],[x+w/2+.1,y1,zN],w,3.8,{rnd,lit:.85,lamps:7,glass:C.litCool})
    gallery(K,[x+w*1.5+.7,y1,zN],[x+w*1.5+.7,y2,zS],w,3.8,{rnd,lit:.85,lamps:7,glass:C.litCool})
    // the turn landing at the north end, the foot on the roof terrace, the head at the High Walk
    K.B(x+w+.5,y1-.3,zN-1.6,2*w+1.2,.6,3.4,C.stone2);K.B(x+w+.5,y1-1.4,zN-1.6,2*w,1.6,3,C.stone)
    K.B(x+w+.5,y1+4.1,zN-1.6,2*w+1.4,.5,3.8,C.lead)
    portal(K,[x+.05,y1,zN-1.6],[1,0,0],3,3.4)
    K.B(x+w/2+.1,y0-.3,zS+2.2,w+.8,.6,4.4,C.stone2)
    K.B(x+w*1.5+.7,y2-.3,zS+3,w+1,.6,6,C.stone2)
    // the face bracket the galleries hang on (one stepped corbel per flight)
    for(const [z,y] of[[-470,y0+9.2],[-495,y0+17.4],[-470,y1+21],[-495,y1+8.8]])
      for(let j=0;j<3;j++)K.B(x+1.8-j*.4,y-2-j*1.4,z,3.6-j*.8,1.4,2.4-j*.4,j%2?C.stone2:C.stone)
  }
  // 3. The High Walk at 150 m, with a pavilion on the stepped tower's ledge.
  {
    const [p0,p1]=HIGH_WALK,w=4.6,h=4
    const g=gallery(K,p0,p1,w,h,{rnd,lit:.75,lamps:9})
    // a lattice truss on each side below the deck (it spans 94 m between the two towers)
    const N=12
    for(const s of[-1,1])for(let i=0;i<N;i++){const a=i/N*g.L,b=(i+1)/N*g.L,dz=i%2?-3.2:-.8,ez=i%2?-.8:-3.2
      const A=g.P(a,s*(w/2-.2),dz),Bq=g.P(b,s*(w/2-.2),ez)
      K.qbox('s',[(A[0]+Bq[0])/2,(A[1]+Bq[1])/2,(A[2]+Bq[2])/2],[(Bq[0]-A[0])/2,(Bq[1]-A[1])/2,(Bq[2]-A[2])/2],[g.n[0]*.18,0,g.n[2]*.18],[0,.2,0],C.brass)}
    for(const s of[-1,1]){const A=g.P(0,s*(w/2-.2),-3.2),Bq=g.P(g.L,s*(w/2-.2),-3.2)
      K.qbox('s',[(A[0]+Bq[0])/2,(A[1]+Bq[1])/2,(A[2]+Bq[2])/2],[(Bq[0]-A[0])/2,0,(Bq[2]-A[2])/2],[g.n[0]*.25,0,g.n[2]*.25],[0,.25,0],C.bronze)
      for(let i=1;i<12;i++){const q=g.P(i/12*g.L,s*(w/2+.6),-.38);K.G(q[0],q[1],q[2],1.5,C.warm,.55)}}
    // pavilion on the 150 m ledge (x 286..294, z -391.4..-385.2): ivory piers, lead roof, a lit door
    const px=290.2,pz=-388.4
    for(const [dx,dz] of[[-3.4,-2.6],[3.4,-2.6],[-3.4,2.4],[3.4,2.4]])K.V(px+dx,152.2,pz+dz,.8,4.4,.8,C.white)
    K.V(px,154.7,pz,8.2,.7,6.4,C.white);K.lathe('s',px,pz,[[155.05,4.6],[157.4,.2]],4,C.lead,{a0:Math.PI/4})
    K.B(px,155.6,pz,.5,.6,.5,C.lamp);K.G(px,153.8,pz,3,C.warm,.6)
    portal(K,[294.05,150,-388.3],[-1,0,0],2.6,3.4) // door into the stepped tower's upper face (west face of tier 1)
    portal(K,[OSTR+.05,150,-452],[1,0,0],3,3.6)
  }
  // 4. The Reserve Lift: an open brass shaft on the Exchange face.
  {
    const x0=299.4,x1=310.6,zf=-553.45,zo=-549,yb=98,yt=304
    // back plate on the tower face (solid), corner posts, girth frames every 8 m
    K.B((x0+x1)/2,(yb+yt)/2,zf+.25,x1-x0,yt-yb,.5,C.stone2)
    for(const x of[x0,x1,(x0+x1)/2])K.B(x,(yb+yt)/2,zo,.35,yt-yb,.35,C.brass)
    for(let y=yb+4;y<yt;y+=8){K.B((x0+x1)/2,y,zo,x1-x0,.25,.25,C.brass);for(const x of[x0,x1])K.B(x,y,(zf+zo)/2,.25,.25,zo-zf,C.brass)}
    // cross-braces (one diagonal per bay on the front)
    for(let y=yb+4;y<yt-8;y+=8)for(const [a,b] of[[x0,(x0+x1)/2],[(x0+x1)/2,x1]]){
      const hx=(b-a)/2,l=Math.hypot(hx,4)
      K.qbox('s',[(a+b)/2,y+4,zo],[hx,4,0],[0,0,.08],[-4/l*.07,hx/l*.07,0],C.bronze)}
    // lamps up the shaft: a warm thread rising from the Reserve to the gondolas
    for(let y=yb+10;y<yt;y+=16)K.G((x0+x1)/2,y,zo+.4,1.5,C.warm,.55)
    // lift house on the Reserve's roof, and the head under the station keel
    K.V((x0+x1)/2,yb+3,(zf+zo)/2-1.5,x1-x0+2,6,zo-zf+5,C.white2)
    K.Q([x0,yb,zo+3.6],[x1,yb,zo+3.6],[x1,yb+5,zo+3.6],[x0,yb+5,zo+3.6],0xe0bf88,[0,0,1],true)
    K.B((x0+x1)/2,yt+.6,(zf+zo)/2,x1-x0+1,1.2,zo-zf+1.2,C.stone2)
    K.G((x0+x1)/2,yt-1,zo+1,2.8,C.warm,.6)
  }
}
const OSTR=212.5
