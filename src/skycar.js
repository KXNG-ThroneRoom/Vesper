// r7-sky — the sky limousines: coachbuilt 1930s town cars that fly (Claude, round 7).
// The marque is invented (Aurèle & Vance, coachwork by Halloran); nothing on them is a real badge.
// Long bonnet, an upright chrome radiator, great drum head lamps on a bar, swept wings and running
// boards, a spare wheel in each front wing, two-tone lacquer with a chrome belt, a blind rear
// quarter with landau irons, a formal glasshouse with a chauffeur up front and passengers behind.
// Lift: a brass turbine pod under each running board, glowing amber at intake and exhaust.
// They keep their wheels: they settle onto the landing stages on them.
//
// This module gives src/monorail.js the stage drawing (static, solid) and the craft's geometry,
// lamps and lane tables; the craft are drawn in the Overhead's single transit mesh.
import {STAGES,LIMO,limoRoutes,LANES} from './skycar-route.js'
import {K,add,UP} from './monorail-kit.js'

export const LANE_PLAN=limoRoutes().map(l=>l.R.pts.filter((_,i)=>i%4===0))

// ── landing stages (static) ──────────────────────────────────────────────────────────────────
export function stages(Kt){
 const {obox,face,beam,glow,figure}=Kt
 for(const st of STAGES){
  const {x0,x1,z0,z1,deck}=st,ax=st.face.axis,la=st.lane
  const cx=(x0+x1)/2,cz=(z0+z1)/2,hx=(x1-x0)/2,hz=(z1-z0)/2
  const box=(x,y,z,a,b,c,col,lit)=>obox([x,y,z],[a,0,0],[0,b,0],[0,0,c],col,lit)
  // which side is the tower face (sgn: +1 if the face is at the max end of its axis)
  const fsgn=Math.abs(st.face.at-(ax===0?x1:z1))<Math.abs(st.face.at-(ax===0?x0:z0))?1:-1
  const toFace=ax===0?[fsgn,0,0]:[0,0,fsgn]
  const outerAt=ax===0?(fsgn>0?x0:x1):(fsgn>0?z0:z1)
  // deck: a terrace slab, gilt edge, a slate soffit, stepped corbels back to the face
  box(cx,deck-.35,cz,hx,.35,hz,K.ivory2)
  box(cx,deck-.95,cz,hx-.5,.25,hz-.5,K.slate)
  for(const s of[-1,1]){
   if(la===0){box(cx,deck-.3,cz+s*(hz+.05),hx,.32,.06,K.gilt)}else{box(cx+s*(hx+.05),deck-.3,cz,.06,.32,hz,K.gilt)}
  }
  const span=ax===0?hx*2:hz*2
  for(let k=-1;k<=1;k++){const along=k*(la===0?hx:hz)*.7
   for(let j=0;j<3;j++){const reach=span*(.8-j*.25),c=ax===0?[st.face.at-fsgn*reach/2,deck-1.6-j*1.1,cz+along]:[cx+along,deck-1.6-j*1.1,st.face.at-fsgn*reach/2]
    obox(c,ax===0?[reach/2,0,0]:[.45-j*.08,0,0],[0,.55,0],ax===0?[0,0,.45-j*.08]:[0,0,reach/2],j%2?K.slate:K.ivory2)}}
  // a dark lacquered landing strip with a red carpet to the door, brass studs along its edges
  const lx=la===0?hx:1.5,lz=la===0?1.5:hz
  box(cx,deck+.02,cz,lx,.02,lz,0x16181d)
  for(const s of[-1,1])for(let k=-6;k<=6;k++){const t=k/6*(la===0?hx:hz)*.92
   box(la===0?cx+t:cx+s*1.6,deck+.05,la===0?cz+s*1.6:cz+t,.09,.03,.09,K.gilt)}
  {const [sx,sz]=st.stop,dx=ax===0?st.face.at-sx:0,dz=ax===2?st.face.at-sz:0
   box(sx+dx/2,deck+.03,sz+dz/2,ax===0?Math.abs(dx)/2:.8,.02,ax===2?Math.abs(dz)/2:.8,K.wine)}
  // balustrade along the outer edge, gilt coping
  {const o=outerAt-(ax===0?-fsgn:0)*0
   if(ax===0)for(const zz of[cz]){box(o-fsgn*.0+(fsgn>0?.15:-.15),deck+.55,zz,.14,.55,hz-.2,K.ivory2);box(o+(fsgn>0?.15:-.15),deck+1.12,zz,.2,.05,hz-.1,K.gilt)}
   else{box(cx,deck+.55,o+(fsgn>0?.15:-.15),hx-.2,.55,.14,K.ivory2);box(cx,deck+1.12,o+(fsgn>0?.15:-.15),hx-.1,.05,.2,K.gilt)}}
  // the porte-cochère over the stop: four fluted columns, a stepped roof, a lit soffit, a sunburst
  const [sx,sz]=st.stop,ph=4.6
  const colAt=[];for(const a of[-3.2,3.2])for(const b of[-1,1]){
   const across=b<0?(ax===0?st.face.at-fsgn*1.1:st.face.at-fsgn*1.1):(ax===0?outerAt+fsgn*1.0:outerAt+fsgn*1.0)
   colAt.push(la===0?[sx+a,across]:[across,sz+a])}
  for(const [x,z] of colAt){
   const p=la===0?[x,deck,z]:[x,deck,z]
   box(p[0],deck+.2,p[2],.36,.2,.36,K.slate);box(p[0],deck+ph/2,p[2],.2,ph/2-.25,.2,K.ivory2)
   box(p[0],deck+ph-.15,p[2],.32,.12,.32,K.gilt)}
  {const ex=la===0?3.9:(Math.abs(outerAt-st.face.at)/2+.6),ez=la===0?(Math.abs(outerAt-st.face.at)/2+.6):3.9
   const mx=la===0?sx:(outerAt+st.face.at)/2,mz=la===0?(outerAt+st.face.at)/2:sz
   box(mx,deck+ph+.2,mz,ex,.22,ez,K.lead);box(mx,deck+ph+.5,mz,ex-.6,.1,ez-.6,K.iron2);box(mx,deck+ph+.66,mz,ex-1.4,.07,ez-1.4,K.gilt)
   box(mx,deck+ph+.03,mz,ex+.06,.05,ez+.06,K.gilt)
   const y=deck+ph-.03
   face([mx-ex+.2,y,mz-ez+.2],[mx+ex-.2,y,mz-ez+.2],[mx+ex-.2,y,mz+ez-.2],[mx-ex+.2,y,mz+ez-.2],0x5a3e2a,100.12,[mx,y+1,mz])
   const q=[mx,y-.5,mz];obox(q,[.2,0,0],[0,.2,0],[0,0,.2],K.lamp,100.7);glow(q,4.4,K.warm,.6)}
  // the door in the face, a stepped gilt surround and a sunburst over it
  {const n=toFace,fx=ax===0?st.face.at-fsgn*.04:sx,fz=ax===2?st.face.at-fsgn*.04:sz
   const U=ax===0?[0,0,1]:[1,0,0],c=[fx,deck+1.6,fz],q=(s,t)=>add(add(c,U,s*1.1),UP,t*1.6)
   face(q(-1,-1),q(1,-1),q(1,1),q(-1,1),K.champ,true,add(c,n,1))
   for(let j=0;j<3;j++)obox(add(add(c,UP,1.85+j*.32),n,-.08-j*.03),[U[0]*(1.5-j*.35),0,U[2]*(1.5-j*.35)],[0,.13,0],[n[0]*.1,0,n[2]*.1],j===1?K.gilt:K.ivory2)
   const sc=add(add(c,UP,2.9),n,-.1),N=9
   for(let i=0;i<N;i++){const a0=Math.PI*(i+.1)/N,a1=Math.PI*(i+.9)/N,R=1.9*(i%2?.78:1)
    const pt=(a,r)=>add(add(sc,U,Math.cos(a)*r),UP,Math.sin(a)*r)
    face(pt(a0,.5),pt(a1,.5),pt(a1,R),pt(a0,R),i%2?K.gilt:K.brass,false,add(sc,n,1))}}
  // moon lamps on posts at the outer corners (in the light bake)
  for(const a of[-1,1]){const along=a*((la===0?hx:hz)-1.2),o=outerAt+fsgn*.9
   const p=la===0?[cx+along,deck,o]:[o,deck,cz+along]
   beam(p,add(p,UP,3.2),.14,.14,K.brass);obox(add(p,UP,3.45),[.2,0,0],[0,.2,0],[0,0,.2],0xe4ecff,100.6);glow(add(p,UP,3.45),4.2,K.moon,.42)}
  // a doorman by the carpet, two guests in evening dress waiting
  {const toward=[-toFace[0],0,-toFace[2]],U=ax===0?[0,0,1]:[1,0,0]
   const at=(o,u)=>{const p=la===0?[sx+u,deck,st.face.at-fsgn*o]:[st.face.at-fsgn*o,deck,sz+u];return p}
   figure(at(2.6,-1.6),U,[-U[2],0,U[0]],'coat',0x2a1418)
   figure(at(3.2,1.7),toward,[-toward[2],0,toward[0]],'gown',0x4a1420)
   figure(at(3.5,2.5),toward,[-toward[2],0,toward[0]],'tails',K.ink)}
  // under a mast stage: raking struts back to the shaft
  if(st.name.startsWith('Cordon'))for(const s of[-1,1])beam([st.face.at+.3,deck-12,cz],[st.face.at-fsgn*0-(x1-x0)*.75,deck-.7,cz+s*(hz-1)],.35,.35,K.iron2)
 }
}

// ── tables and fleet for src/monorail.js ─────────────────────────────────────────────────────
export function limoLoops(){return limoRoutes().map(l=>({P:l.P,L:l.L,kind:1,time:l.time,arc:l.arc}))}
// Liveries: [lower body, upper body and wings, coachline]
const LIVERY=[[0x4a0f16,0x0b0b0e,0xa8854c],[0xb8ab92,0x101014,0x7d5f2c],[0x12203a,0x9aa0a6,0xc9c2b0],
 [0x173327,0x0b0c0d,0xa8854c],[0x8a6a3c,0x2a1810,0xd8c8a0]]
export function limoFleet(){
 const out=[];let k=0
 LANES.forEach((l,li)=>{for(let j=0;j<l.count;j++,k++)out.push({loop:li,phase:j/l.count,back:0,livery:LIVERY[k%LIVERY.length],seed:k})})
 return out
}
// Lamps in the craft frame: [x,y,z, radius, r,g,b, intensity, min px, forward-facing]
export const LIMO_LAMPS=[
 [3.12,-.02,.58,.95,1,.93,.78,1.0,2.2,1],[3.12,-.02,-.58,.95,1,.93,.78,1.0,2.2,1],
 [-3.02,-.2,.86,.3,1,.14,.07,.9,1.4,0],[-3.02,-.2,-.86,.3,1,.14,.07,.9,1.4,0],
 [.05,-.74,.92,1.2,1,.58,.28,.5,1.5,0],[.05,-.74,-.92,1.2,1,.58,.28,.5,1.5,0],
 [0,-1.15,0,3.2,1,.55,.25,.2,1.4,0],
 [-.7,.42,0,1.7,1,.7,.42,.2,1.2,0],
 [1.0,.3,.86,.16,1,.85,.6,.7,1.1,0],[1.0,.3,-.86,.16,1,.85,.6,.7,1.1,0],
]

// Livery tints. The transit builds one limousine with LIMO_SENTINEL (negative codes in the red
// channel: -1 lower body, -2 upper, -1.6 roof = upper x .8, -3 coachline) and swaps each craft's in.
export function limoTints(l){const A=lin(l[0]).map(x=>x*1.25),B=lin(l[1]),line=lin(l[2]);return {A,B,line,10:A,20:B,16:B.map(x=>x*.8),30:line}}
export const LIMO_SENTINEL={A:[-1,0,0],B:[-2,0,0],line:[-3,0,0]}
const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
const lin=c=>rgb(c).map(v=>Math.pow(v,2.2))
// The craft: x forward, y up, z right; wheel bottoms at y=-LIMO.hover.
export function limoModel(G,veh,v,shaper){
 const S=shaper(G,veh)
 const {A,B,line}=v.tints??limoTints(v.livery),chrome=[.78,.76,.72],dark=[.025,.025,.03],tyre=[.03,.03,.032]
 const gY=-LIMO.hover,wr=.44,wy=gY+wr
 // body: a loft of rounded sections from the radiator to the tail
 const M=22
 const sect=(x,w,yb,yt,r,crown=0)=>{const pts=[]
  for(let j=0;j<M;j++){const t=j/M*Math.PI*2,c=Math.cos(t),s=Math.sin(t),e=2/(2+6*r)
   let z=Math.sign(c)*Math.pow(Math.abs(c),e)*w,y=(yb+yt)/2+Math.sign(s)*Math.pow(Math.abs(s),e)*(yt-yb)/2
   if(s>0)y+=crown*(1-Math.abs(z)/w)*s
   pts.push([x,y,z])}
  return pts}
 const st=[ // x, half-width, bottom, top, roundness, crown
  [3.06,.38,-.42,.12,.25,.0],[3.0,.46,-.44,.15,.3,.02],[2.6,.5,-.45,.17,.35,.04],[1.8,.51,-.46,.19,.35,.05],[1.0,.53,-.47,.21,.35,.05],
  [.86,.7,-.55,.3,.45,.03],[.74,.8,-.6,.66,.5,.03],[.45,.81,-.6,.72,.55,.05],[-.4,.82,-.6,.74,.55,.06],[-1.4,.82,-.6,.74,.55,.06],
  [-2.05,.81,-.6,.7,.55,.05],[-2.4,.78,-.58,.52,.6,.03],[-2.6,.72,-.56,.3,.6,.02],[-2.7,.6,-.5,.08,.6,.0]]
 const rings=st.map(s=>sect(...s))
 const partOf=(k,j)=>{
  const x=(st[k][0]+st[k+1][0])/2,a=rings[k][j],b=rings[k][(j+1)%M],y=(a[1]+b[1])/2,z=Math.abs((a[2]+b[2])/2)
  if(x>.95)return y>.12&&z<.25?10:y<-.38?9:0                         // bonnet: lacquer, a darker top centre strip
  if(x>.7)return y>.28?6:y<-.5?9:0                                   // the cowl and the upright windscreen
  if(y>.64)return 2                                                  // roof
  if(y>.24&&y<=.64)return x<-1.55?10:6                               // glasshouse, blind rear quarter
  if(y>.18)return 11                                                 // chrome belt
  return y<-.52?9:0
 }
 const tintOf=(k,j)=>{const p=partOf(k,j);return p===0?A:p===10?B:p===2?B.map(x=>x*.8):p===11?chrome:p===9?dark:[1,1,1]}
 S.loft(rings,partOf,tintOf)
 S.cap(rings[rings.length-1],[-2.74,-.2,0],10,B)
 // trunk on the tail, a chrome bumper fore and aft
 S.box([-2.86,-.22,0],.22,.3,.62,10,B);S.box([-2.88,.1,0],.24,.03,.64,11,chrome)
 S.box([3.32,-.45,0],.05,.06,.92,11,chrome);S.box([-3.14,-.42,0],.05,.06,.9,11,chrome)
 for(const s of[-1,1]){S.box([3.22,-.45,s*.55],.12,.05,.04,11,chrome);S.box([-3.04,-.42,s*.55],.12,.05,.04,11,chrome)}
 // the radiator: a tall chrome shell, slats, a cap and a small mascot (an original winged star)
 S.box([3.1,-.14,0],.06,.33,.4,11,chrome)
 for(let i=-5;i<=5;i++)S.box([3.165,-.15,i*.065],.012,.28,.012,9,dark)
 S.box([3.1,.24,0],.05,.05,.07,11,chrome);S.box([3.1,.33,0],.03,.05,.03,11,chrome)
 S.box([3.1,.38,0],.03,.012,.16,11,chrome)
 // drum head lamps on a bar between the wings, and a pair of small scuttle lamps
 S.beam([2.95,-.12,-.62],[2.95,-.12,.62],.05,11,chrome)
 for(const s of[-1,1]){
  const c=[2.98,-.02,s*.58]
  const R=.17,N=10,ringA=[],ringB=[]
  for(let i=0;i<N;i++){const a=i/N*Math.PI*2;ringA.push([c[0]-.14,c[1]+Math.cos(a)*R*.85,c[2]+Math.sin(a)*R*.85]);ringB.push([c[0]+.1,c[1]+Math.cos(a)*R,c[2]+Math.sin(a)*R])}
  S.loft([ringA,ringB],()=>11,()=>chrome);S.cap(ringB,[c[0]+.13,c[1],c[2]],4,[1,1,1]);S.cap(ringA,[c[0]-.18,c[1],c[2]],11,chrome)
  S.box([1.0,.3,s*.86],.06,.06,.06,11,chrome)
 }
 // wings: swept arcs over the wheels, running boards between them
 const wing=(pts,s)=>{const rings2=pts.map(([x,y])=>{const r=[];for(let j=0;j<=6;j++){const u=j/6,z=s*(.5+.52*u),yy=y+.07*Math.sin(Math.PI*u)-.05*u;r.push([x,yy,z])}return r})
  // two skins (top and underside) so the thin wing is solid from both sides
  for(let k=0;k+1<rings2.length;k++)for(let j=0;j<6;j++){const a=rings2[k][j],b=rings2[k][j+1],c=rings2[k+1][j+1],d=rings2[k+1][j]
   S.quad(a,b,c,d,10,B,[0,1,0]);S.quad([a[0],a[1]-.04,a[2]],[b[0],b[1]-.04,b[2]],[c[0],c[1]-.04,c[2]],[d[0],d[1]-.04,d[2]],9,dark,[0,-1,0])}
  // the wing's outer lip
  const lip=rings2.map(r=>r[6]);for(let k=0;k+1<lip.length;k++){const a=lip[k],b=lip[k+1];S.quad(a,b,[b[0],b[1]-.12,b[2]],[a[0],a[1]-.12,a[2]],10,B,[0,0,s])}}
 const arc=(cx,cy,r,a0,a1,n)=>{const o=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;o.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r])}return o}
 for(const s of[-1,1]){
  wing([[3.12,-.3],...arc(1.95,wy,.62,.25,Math.PI*.92,9),[.9,-.5],[.55,-.58]],s)
  wing([[-1.1,-.58],[-1.25,-.45],...arc(-1.75,wy,.6,Math.PI*.15,Math.PI*.95,8),[-2.72,-.3]],s)
  S.box([-.3,-.6,s*.94],.9,.035,.17,9,dark);S.box([-.3,-.565,s*1.1],.9,.012,.012,11,chrome)
  // a spare wheel in the front wing, chrome-capped
  {const c=[.75,-.18,s*.96],N=12,ra=[],rb=[]
   for(let i=0;i<N;i++){const a=i/N*Math.PI*2;ra.push([c[0]+Math.cos(a)*.42,c[1]+Math.sin(a)*.42,c[2]-s*.09]);rb.push([c[0]+Math.cos(a)*.42,c[1]+Math.sin(a)*.42,c[2]+s*.09])}
   S.loft([ra,rb],()=>12,()=>tyre);S.cap(rb,[c[0],c[1],c[2]+s*.15],10,B);S.cap(ra,[c[0],c[1],c[2]-s*.1],9,dark)
   const rc=rb.map(q=>[c[0]+(q[0]-c[0])*.35,c[1]+(q[1]-c[1])*.35,c[2]+s*.15]);S.cap(rc,[c[0],c[1],c[2]+s*.19],11,chrome)}
  // tail lamps on the rear wings, door handles, a coachline along the waist
  S.box([-2.6,-.2,s*.86],.08,.07,.07,5,[1,1,1])
  for(const x of[.2,-.9])S.box([x,.08,s*.835],.08,.015,.015,11,chrome)
  S.box([-.6,-.05,s*.832],1.35,.012,.004,1,line)
  // landau irons on the blind quarter
  S.beam([-1.65,.5,s*.835],[-2.05,.32,s*.835],.04,11,chrome);S.beam([-2.05,.32,s*.835],[-2.2,.48,s*.835],.04,11,chrome)
  // wheels: tyres with white walls, chrome hub caps
  for(const x of[1.95,-1.75]){const N=14,ra=[],rb=[]
   for(let i=0;i<N;i++){const a=i/N*Math.PI*2;ra.push([x+Math.cos(a)*wr,wy+Math.sin(a)*wr,s*.68]);rb.push([x+Math.cos(a)*wr,wy+Math.sin(a)*wr,s*.88])}
   S.loft([ra,rb],()=>12,()=>tyre);S.cap(rb,[x,wy,s*.92],12,tyre);S.cap(ra,[x,wy,s*.64],9,dark)
   const hc=[];for(let i=0;i<10;i++){const a=i/10*Math.PI*2;hc.push([x+Math.cos(a)*.15,wy+Math.sin(a)*.15,s*.925])}S.cap(hc,[x,wy,s*.98],11,chrome)}
  // the lift gear: a brass turbine pod under the running board, glowing at both ends
  {const N=12,P=[],xs=[[1.05,.07],[.95,.16],[.6,.19],[-.6,.19],[-.95,.15],[-1.05,.09]]
   for(const [x,r] of xs){const ring=[];for(let i=0;i<N;i++){const a=i/N*Math.PI*2;ring.push([x,-.74+Math.cos(a)*r,s*.92+Math.sin(a)*r])}P.push(ring)}
   S.loft(P,(k)=>k===0||k===4?7:1,(k)=>k===0||k===4?[1,1,1]:lin(0x8a6a34))
   S.cap(P[0],[1.12,-.74,s*.92],7,[1,1,1]);S.cap(P[P.length-1],[-1.12,-.74,s*.92],7,[1,1,1])
   for(const x of[.6,-.6])S.box([x,-.6,s*.92],.04,.08,.03,1,lin(0x8a6a34))}
 }
 // chassis and floor between the wheels
 S.box([.2,-.62,0],2.4,.06,.66,9,dark)
}
