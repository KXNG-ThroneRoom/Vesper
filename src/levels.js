import {surface,finish} from './surface.js'
// Stacked street levels in the near canyon: ledge streets, cascade stairs and one slender span.
// Everything is keyed to the exact x faces of the near towers and buried into them, so nothing floats.
// life: walkers on the level streets, refilled on every build and read by src/life.js.
export const levelFolk=[]
export function levels({box,quad,glow}){
 levelFolk.length=0
 let seed=7411
 const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296,pick=a=>a[Math.floor(rnd()*a.length)]
 const ink=0x080913,stone=surface(0x12121d,finish.masonry),stone2=surface(0x191724,finish.masonry),iron=surface(0x2c2838,finish.iron),steel=surface(0x4b5a6c,finish.iron),wet=0x2f3646,bronze=surface(0x6a4038,finish.bronze),gold=0xffdb8b
 const roofs=[0x162029,0x1a2431,0x131b26,0x202835],warm=[0xf5ae65,0xffc875,0xc77e4a,0xffda90],spill=0xdc9a5c
 // Wall frame: s runs along the face, t outward from it. zf: the face looks along z.
 const frame=(zf,w,d)=>{
  const p=(s,y,t)=>zf?[s,y,w+d*t]:[w+d*t,y,s]
  return {p,b:(s,y,t,ds,h,dt,c)=>zf?box(s,y,w+d*t,ds,h,dt,c):box(w+d*t,y,s,dt,h,ds,c),g:(s,y,t,r,c,o)=>glow(...p(s,y,t),r,c,o)}
 }
 function rail(F,s0,s1,y,t){
  const n=Math.max(1,Math.round((s1-s0)/1.6)),sm=(s0+s1)/2
  for(let i=0;i<=n;i++)F.b(s0+(s1-s0)*i/n,y+.55,t,.1,1.1,.1,iron)
  F.b(sm,y+1.12,t,s1-s0,.09,.14,steel)
  F.b(sm,y+.6,t,s1-s0,.05,.06,iron)
 }
 // Cantilevered street: deck, bronze kerb, wet gutter line, stepped soffit and deep corbels.
 function shelf(F,s0,s1,y,out,emb=3){
  const L=s1-s0,sm=(s0+s1)/2,n=Math.max(1,Math.round(L/7))
  F.b(sm,y-.5,(out-emb)/2,L,1,out+emb,stone)
  F.b(sm,y-.12,out+.1,L+.4,.24,.4,bronze)
  F.b(sm,y+.03,out-1,L,.06,.18,wet)
  F.b(sm,y-1.7,(out*.7-emb)/2,L,1.4,out*.7+emb,ink)
  F.b(sm,y-3.3,(out*.4-emb)/2,L,1.8,out*.4+emb,stone2)
  for(let i=0;i<=n;i++){
   const s=s0+.8+(L-1.6)*i/n
   F.b(s,y-3,(out*.9-emb)/2,.8,4.2,out*.9+emb,stone2)
   F.b(s,y-6.5,(out*.5-emb)/2,.8,3,out*.5+emb,stone2)
   F.b(s,y-9,(out*.2-emb)/2,.8,2.4,out*.2+emb,ink)
  }
 }
 function lamp(F,s,y,t){
  F.b(s,y+.3,t,.5,.6,.5,stone2);F.b(s,y+2,t,.14,3.4,.14,ink)
  F.b(s,y+3.95,t,.46,.5,.46,gold);F.b(s,y+4.26,t,.7,.1,.7,bronze)
  F.g(s,y+3.6,t,8,0xff8f38,.5)
 }
 // A walker under an umbrella: from above the umbrella is the whole figure.
 // life: no longer a box under a flat diamond. The place, the way the walk runs and the umbrella's
 // colour are recorded (same random draw as before) and src/life.js draws the walker.
 function folk(F,s,y,t){
  const c=pick([0x6b2a22,0x232c3c,iron,0x8a4a2a])
  levelFolk.push([F.p(s,y,t),F.p(s+1,y,t),c])
 }
 // Light thrown across wet paving from an opening at t.
 const pool=(F,s,y,t,e)=>quad(F.p(s-e,y+.06,t),F.p(s+e,y+.06,t),F.p(s+e+.5,y+.06,t+2.5),F.p(s-e-.5,y+.06,t+2.5),spill,-1.5)
 // Shophouse: recessed lit arcade behind two piers, upper storey over it, cool roof with a metal rim.
 function house(F,s,y,t0,t1,ws,h){
  const tm=(t0+t1)/2,dt=t1-t0,e=ws/2,lit=pick(warm),wall=pick([stone,stone2,0x1d1820]),ta=t1-1.15
  F.b(s,y+1.5,tm-.6,ws,3,dt-1.2,ink)
  F.b(s,y+(h+3)/2,tm,ws,h-3,dt,wall)
  for(const m of [-1,1])F.b(s+m*(e-.2),y+1.5,t1-.2,.4,3,.4,wall)
  quad(F.p(s-e+.4,y+.2,ta),F.p(s+e-.4,y+.2,ta),F.p(s+e-.4,y+2.7,ta),F.p(s-e+.4,y+2.7,ta),lit,true)
  pool(F,s,y,t1-1.1,e)
  F.g(s,y+1,t1+.6,4.5,lit,.3)
  F.b(s,y+h+.05,tm+.1,ws+.5,.1,dt+.9,steel)
  F.b(s,y+h+.22,tm+.1,ws+.26,.26,dt+.66,pick(roofs))
  const v=rnd(),a=ws*.16,b=dt*.12,u=y+h+.87
  if(v<.45){
   F.b(s,y+h+.6,tm,ws*.42,.5,dt*.34,ink)
   quad(F.p(s-a,u,tm-b),F.p(s+a,u,tm-b),F.p(s+a,u,tm+b),F.p(s-a,u,tm+b),lit,true)
  }else if(v<.8){F.b(s+e*.5,y+h+.9,t0+.7,.55,1.2,.55,wall);F.b(s+e*.5,y+h+1.55,t0+.7,.75,.1,.75,bronze)}
  if(h>5.4&&rnd()<.7)quad(F.p(s-.5,y+h-2.1,t1+.04),F.p(s+.5,y+h-2.1,t1+.04),F.p(s+.5,y+h-.8,t1+.04),F.p(s-.5,y+h-.8,t1+.04),pick(warm),true)
  if(rnd()<.4)quad(F.p(s-e,y+3,t1),F.p(s+e,y+3,t1),F.p(s+e,y+2.5,t1+1.3),F.p(s-e,y+2.5,t1+1.3),pick([0x642722,0x3a2228,0x1f2a3a]))
 }
 function row(F,s0,s1,y,t0,t1,hmax){
  for(let s=s0;s<s1-2.6;){
   const ws=Math.min(3+rnd()*2.4,s1-s)
   house(F,s+ws/2,y,t0,t1-rnd()*.8,ws-.25,3.9+rnd()*(hmax-3.9))
   s+=ws+(rnd()<.18?1.4:0)
  }
 }
 function stall(F,s,y,t){
  F.b(s,y+1.1,t,2.2,2.2,1.8,stone2)
  F.b(s,y+2.4,t-.2,2.8,.14,2.6,pick([0x642722,0x7e3f27,0x1f2a3a]))
  F.b(s+.9,y+1.95,t-1.2,.25,.3,.25,gold)
  F.g(s,y+1.5,t-1.3,4.5,0xffa544,.4)
 }
 // Flight falling from (s0,y0). yb: solid down to that level, otherwise thick treads corbelled from the wall.
 function stairs(F,s0,y0,dir,n,t0,wd,rise,run,yb){
  for(let i=0;i<n;i++){
   const s=s0+dir*(i+.5)*run,top=y0-(i+1)*rise,h=yb===undefined?1.6:top-yb
   F.b(s,top-h/2,t0+wd/2,run,h,wd,i%2?stone:stone2)
   F.b(s,top+.02,t0+wd/2,run*.3,.05,wd,wet)
   if(i%3===0)F.b(s,top+.55,t0+wd-.08,.1,1.1,.1,iron)
  }
  const s1=s0+dir*n*run,y1=y0-n*rise,t=t0+wd-.08
  quad(F.p(s0,y0+1.1,t),F.p(s1,y1+1.1,t),F.p(s1,y1+.98,t),F.p(s0,y0+.98,t),steel)
 }
 // Lit archway between piers on the face at t, standing on floor f.
 function arch(F,s,f,t){
  const c=pick(warm),p=(a,b)=>F.p(s+a,f+b,t+.05)
  quad(p(-1.1,.3),p(1.1,.3),p(1.1,3.2),p(-1.1,3.2),c,true)
  quad(p(-1.1,3.2),p(1.1,3.2),p(.45,3.9),p(-.45,3.9),c,true)
  for(const m of [-1.6,1.6])F.b(s+m,f+2.2,t+.2,.5,4.4,.4,stone2)
  pool(F,s,f,t+.1,1.1)
  F.g(s,f+1.2,t+1.4,6,0xffa544,.3)
 }
 const O=frame(false,0,1)
 // West high street, y -70, on the east face of the tower at (-81,-64).
 {
  const F=frame(false,-57,1),y=-70
  shelf(F,-82,-46,y,9)
  rail(F,-82,-80.6,y,8.85);rail(F,-77.4,-46,y,8.85)
  row(F,-74,-51,y,0,4.6,7.6)
  for(const s of [-81,-77])lamp(F,s,y,8.3)
  lamp(F,-63,y,8.3)
  folk(F,-66.5,y,6.4);folk(F,-58,y,7.2);folk(F,-57,y,6.5);folk(F,-79.6,y,5)
 }
 // East market, y -82, on the west face of the tower at (75,-49): gatehouse, grand stair, stalls on the brink.
 {
  const F=frame(false,46,-1),y=-82
  shelf(F,-73,-44,y,11)
  rail(F,-73,-44,y,10.85)
  F.b(-54,-76,1.5,8,12,9,stone)
  F.b(-54,-70.1,1.6,8.4,.2,9.3,bronze)
  F.b(-54,-70.02,1.5,7.8,.1,8.7,stone2)
  rail(F,-58,-55.6,-70,5.85);rail(F,-52.4,-50,-70,5.85)
  for(const s of [-56.1,-51.9])arch(F,s,y,6)
  lamp(F,-50.6,-70,5.2)
  stairs(F,-58,-70,-1,18,-2,4.6,12/18,.6,y)
  for(const s of [-70,-64.6])stall(F,s,y,9.4)
  lamp(F,-60.5,y,10.1);lamp(F,-46,y,10.1)
  folk(F,-67,y,6);folk(F,-61.5,y,7.4);folk(F,-48,y,8)
 }
 // The span: skewed footbridge on one lopsided bow, low spring east, high spring west.
 {
  const A=[-57,-79],B=[46,-54],y=-70,N=36,dx=B[0]-A[0],dz=B[1]-A[1],l=Math.hypot(dx,dz),nx=-dz/l,nz=dx/l,uc=.36
  const P=(u,yy,o)=>[A[0]+dx*u+nx*o,yy,A[1]+dz*u+nz*o]
  const yc=u=>y-.5-(u<uc?8*((uc-u)/uc)**2:28*((u-uc)/(1-uc))**2)
  box(-57,-79.5,-79,4,3,4,stone2);box(47,-97.5,-54,6,4,4.5,stone2);box(46.5,-100.5,-54,3,3,3.4,ink)
  for(let i=0;i<N;i++){
   const u=i/N,v=(i+1)/N,g=y-.5-yc(u)
   quad(P(u,y+.1,-1.3),P(v,y+.1,-1.3),P(v,y+.1,1.3),P(u,y+.1,1.3),i%2?stone:stone2)
   for(const o of [-1.3,1.3]){
    quad(P(u,y+.1,o),P(v,y+.1,o),P(v,y-.5,o),P(u,y-.5,o),bronze)
    quad(P(u,y+1.22,o),P(v,y+1.22,o),P(v,y+1.12,o),P(u,y+1.12,o),steel)
    for(const w of [u,(u+v)/2]){const q=P(w,y+.65,o);box(q[0],q[1],q[2],.1,1.1,.1,iron)}
   }
   for(const o of [-.8,.8])quad(P(u,yc(u),o),P(v,yc(v),o),P(v,yc(v)-1,o),P(u,yc(u)-1,o),stone2)
   quad(P(u,yc(u),-.8),P(v,yc(v),-.8),P(v,yc(v),.8),P(u,yc(u),.8),0x242231)
   if(g>1.4&&i%3===0){const q=P(u,0,0);box(q[0],y-.5-g/2,q[2],.22,g,.22,stone2)}
  }
  for(const [u,o] of [[uc,1.05],[uc,-1.05],[.63,1.05],[.85,-1.05]]){const q=P(u,y,o);lamp(O,q[2],y+.1,q[0])}
  for(const u of [.3,.52,.535,.78]){const q=P(u,y,rnd()-.5);folk(O,q[2],y+.1,q[0])}
 }
 // Cascade on the east flank of the tower at (-49,-28): three terraces stepping out, zigzag stairs, arcades in the risers.
 {
  const F=frame(false,-37,1),ys=[-108,-120,-132],os=[4.5,8.5,12.5],s0=-37.5,s1=-18.5,L=s1-s0,sm=(s0+s1)/2
  stairs(F,s0,-97.5,1,18,-2,4.2,10.5/18,.95)
  F.b(-38.6,-98.3,.1,2.2,1.6,4.2,stone);F.b(-38.6,-100.6,-.4,1.2,3,3.2,stone2)
  lamp(F,-38.8,-97.5,1.6)
  ys.forEach((y,k)=>{
   const o=os[k]
   F.b(sm,y-6,(o-3)/2,L,12,o+3,k%2?stone2:stone)
   F.b(sm,y-.12,o+.1,L+.4,.24,.4,bronze)
   F.b(sm,y+.03,o-.9,L,.06,.18,wet)
   rail(F,k===0?s0+1.3:s0,k===1?s1-1.3:s1,y,o-.15)
   if(k<2){
    const f=ys[k+1],dir=k?-1:1
    stairs(F,k?s1:s0,y,dir,20,o,1.7,.6,.6,f)
    F.b(sm,f+4.9,o+.15,L,.5,.3,ink)
    for(let j=0;j<2;j++)arch(F,(k?s0:s1)-dir*(1.9+j*3.2),f,o)
   }else for(let j=0;j<3;j++){
    const q=o*(.72-.24*j)
    F.b(sm,y-14-j*4,(q-3)/2,L-j*1.5,4,q+3,j%2?stone:stone2)
    F.b(sm,y-12.1-j*4,q+.05,L-j*1.5,.2,.3,bronze)
   }
  })
  lamp(F,-19.4,-108,3.7);lamp(F,-36.6,-120,7.8);lamp(F,-19.6,-132,11.8)
  folk(F,-29,-108,3.4);folk(F,-22,-120,7.3);folk(F,-34.5,-132,11.2);folk(F,-33.6,-132,11.6)
 }
 // Prow on the hero tower at (-15,-62): tea pavilion, a stair down its face to a lookout.
 {
  const F=frame(true,-51.4,1),y=-131
  shelf(F,-27,-11,y,5.2,4)
  rail(F,-27,-11,y,5.05)
  house(F,-21.5,y,0,3.3,4.6,4.4)
  lamp(F,-13,y,4.4);folk(F,-16.5,y,4.1)
  stairs(F,-11,y,1,12,-3,5.4,.6,.6)
  F.b(-2.9,y-8,-.3,1.8,1.6,5.4,stone);F.b(-2.9,y-10.2,-1,1.2,3,4,stone2)
  lamp(F,-2.7,y-7.2,1.9)
 }
 // Low quay on the west face of the tower at (42,-22), deep in the blue.
 {
  const F=frame(false,28,-1),y=-150
  shelf(F,-32,-12,y,7.5)
  rail(F,-32,-12,y,7.35)
  row(F,-31.5,-17,y,0,3.7,6.4)
  lamp(F,-14,y,6.7);folk(F,-15.5,y,4.6);folk(F,-24,y,6.2)
 }
}
