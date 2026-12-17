// Vesper — r6-under: the Undercity, the floor of the city (y -325 to about -150).
// Old industrial brick under the towers, and a shanty town grown over it: back-to-back terraces
// with chimney pots, makeshift sheds stacked on their roofs and up the tower bases, a rag market
// under the Undercroft road, the workers' tram halt, three cage lifts carrying the shift up to
// the rich, an ironworks with a blast furnace and a casting yard, and a refinery with flare stacks.
// Nothing here moves an existing building; it fills the open floor between them.
//
// Site plan (world metres, ground y -325; see notes/r6-under.md for the full map):
//   The Courts        x -330..-168, z -440..-389  back-to-back terrace rows, courts and shanties
//   Long Street       x -160..-55,  z -445..-413  a terrace row each side, shanties up the towers
//   Rag Fair          x -100..-12,  z -408..-338  the market square under the Undercroft deck
//   Shift Halt        x -22..4,     z -444..-414  the tram terminus at the head of the avenue
//   Lifts             hotel north face (x -128 and -64, z -336) and tower C south face (x -38, z -447)
//   Crucible Works    x 60..215,    z -449..-358  forge, casting hall and yard, blast furnace
//   The Retort        x 218..300,   z -466..-396  refinery columns, flare stacks, tanks
//   Back Lane         x -205..215,  z -552..-526  terraces and washing behind the tower row
// Draw calls: 3 (one assemble batch) + 4 (src/undercity-life.js) = 7. Collision: a separate set
// of proxy boxes wrapped into world.cast, so nothing added here can change what earlier surveys
// (facades, smoke, cloth) found.
import * as T from 'three'
import {assemble} from './batch.js'
import {createWorld} from './collision.js'
import {lifeCollector,peopleMesh,motionMesh,fireMesh,fumesMesh} from './undercity-life.js'

const G=-325
// Sound and inspection anchors (score.js reads these).
export const UNDERCITY={
  ground:G,
  forge:[92,-323.5,-383],          // the smithy: hammers on iron
  foundry:[150,-318,-405],         // casting yard and furnace: the roar and the pour
  furnace:[196,-300,-413],
  market:[-58,-323,-372],
  station:[-9,-322,-430],
  refinery:[262,-300,-430],
  lifts:[],                        // [x, y0, z, y1] filled at build
}

export function undercity(scene,u,world){
  const t0=(globalThis.performance??Date).now()
  const L=lifeCollector(),solids=[]
  UNDERCITY.lifts.length=0                   // rebuilt with each city (tests build several)
  const g=assemble(d=>build(d,L,solids),u,'BUILDING')
  g.name='undercity';scene.add(g)
  const moving=new T.Group();moving.name='undercity-life'
  if(L.people.length)moving.add(peopleMesh(L,u))
  if(L.motion.P.length)moving.add(motionMesh(L,u))
  if(L.fire.length)moving.add(fireMesh(L,u))
  if(L.fumes.length)moving.add(fumesMesh(L,u))
  scene.add(moving)
  if(world)solidify(world,solids)
  const ms=(globalThis.performance??Date).now()-t0
  g.userData.stats={ms,people:L.people.length,fire:L.fire.length,fumes:L.fumes.length,motionVerts:L.motion.P.length/3,solids:solids.length}
  return {group:g,life:moving,solids}
}

// The Undercity's solid masses join collision without touching the city's own survey: a second
// collision world of proxy boxes, consulted after a cheap bounds test.
function solidify(world,solids){
  if(!solids.length)return
  const sc=new T.Scene(),m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),solids.length)
  const mat=new T.Matrix4(),lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
  solids.forEach(([x,y,z,w,h,d],i)=>{mat.makeScale(w,h,d).setPosition(x,y,z);m.setMatrixAt(i,mat)
    lo[0]=Math.min(lo[0],x-w/2);lo[1]=Math.min(lo[1],y-h/2);lo[2]=Math.min(lo[2],z-d/2)
    hi[0]=Math.max(hi[0],x+w/2);hi[1]=Math.max(hi[1],y+h/2);hi[2]=Math.max(hi[2],z+d/2)})
  sc.add(m)
  const mine=createWorld(sc).cast,prev=world.cast,still=world.still
  const near=(a,b,r)=>!(Math.max(a.x,b.x)+r<lo[0]||Math.min(a.x,b.x)-r>hi[0]||Math.max(a.y,b.y)+r<lo[1]||
    Math.min(a.y,b.y)-r>hi[1]||Math.max(a.z,b.z)+r<lo[2]||Math.min(a.z,b.z)-r>hi[2])
  const join=base=>(a,b,r)=>{const h=base(a,b,r);if(!near(a,b,r))return h
    const k=mine(a,b,r);return k&&(!h||k.t<h.t)?k:h}
  world.cast=join(prev)
  if(still)world.still=join(still)
  world.undercity=mine
}

// ── palette ────────────────────────────────────────────────────────────────────────────────────
const BRICK=[0x3e2820,0x46291f,0x37241e,0x4c2e22,0x3f2b25,0x42261c,0x332220,0x4a3226]
const SLATE=[0x1d1f26,0x23252c,0x2a2a31,0x1b1c22,0x26282b]
const SOOT=0x141418,IRON=0x23252c,DARK=0x0c0d11,WOOD=0x35281d,PLANK=0x4a3524,STONE=0x4a4540,CLAY=0x7a4a32
const TIN=[0x4a3a30,0x5a4030,0x3c4044,0x6a3a22,0x464a48,0x55453a,0x3a3430,0x2e3536]
const TARP=[0x2c4c52,0x5a2a2a,0x4a4a3a,0x3a2f45,0x6b5a3a,0x2a3a2c,0x552f22]
const AWN=[0x7a2e24,0x8a6a32,0x2c4c52,0x5a3a2a,0x8c7a5a,0x6b2a2e,0x3e4a2a]
const LINEN=[0x8a8478,0x6f6a64,0x9a8c76,0x5a5e66,0x7a5a50,0x8c8070,0x4e4a52,0x9a9286,0x6a3a34]
const LIT=[0xd8a86a,0xe8b46a,0xd09a5a,0xf0c27a,0xe2b070,0xe0a060]
const AMBER=0xffd492,EMBER=0xff7a30,MOLTEN=0xffa040,COBBLE=0x1f1d1d,WET=0x2a2c34

function build({box,quad,glow},L,solids){
  let seed=60613
  const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const rr=(a,b)=>a+(b-a)*R(),pick=a=>a[Math.floor(R()*a.length)],chance=p=>R()<p
  const dim=(c,k)=>{const f=s=>Math.min(255,(c>>s&255)*k)|0;return f(16)<<16|f(8)<<8|f(0)}
  const solid=(x,y,z,w,h,d)=>solids.push([x,y,z,w,h,d])
  // A quad facing n (front side matters only for its normal; batch quads are double sided).
  function oq(a,b,c,d,n,col,lit=false){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2]
    const m=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]
    if(m[0]*n[0]+m[1]*n[1]+m[2]*n[2]>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)
  }
  const flat=(x0,z0,x1,z1,y,c,lit=false)=>oq([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],[0,1,0],c,lit)
  // Wall frame on an axis-aligned face: origin (x,z) on the face plane, n=(nx,nz) outward, u along.
  function frame(x,z,nx,nz){
    const tx=-nz,tz=nx,p=(u,y,t=0)=>[x+tx*u+nx*t,y,z+tz*u+nz*t]
    return{nx,nz,p,
      b:(u,y,t,du,h,dt,c)=>box(x+tx*u+nx*t,y,z+tz*u+nz*t,nx?dt:du,h,nx?du:dt,c),
      s:(u,y,t,du,h,dt)=>solid(x+tx*u+nx*t,y,z+tz*u+nz*t,nx?dt:du,h,nx?du:dt),
      r:(u,y,w,h,c,lit=false,t=.04)=>oq(p(u-w/2,y,t),p(u+w/2,y,t),p(u+w/2,y+h,t),p(u-w/2,y+h,t),[nx,0,nz],c,lit),
      q:(a,b,c,d,col,n=[nx,0,nz])=>oq(p(...a),p(...b),p(...c),p(...d),n,col)}
  }
  // light on the cobbles: a warm diamond with a brighter heart (it is what reads from above)
  function pool(x,z,r,c=0xb8743a,y=G+.06){
    quad([x-r,y,z],[x,y,z-r],[x+r,y,z],[x,y,z+r],dim(c,.5),-1.2);quad([x-r*.5,y+.02,z],[x,y+.02,z-r*.5],[x+r*.5,y+.02,z],[x,y+.02,z+r*.5],dim(c,.85),-1.8)
  }
  function puddle(x,z,w,d,turn=0){
    const c=Math.cos(turn),s=Math.sin(turn),P=(a,b)=>[x+a*c-b*s,G+.07,z+a*s+b*c]
    quad(P(-w/2,-d*.3),P(-w*.2,-d/2),P(w/2,-d*.15),P(w*.35,d/2),0x0a0b12)
    quad(P(-w*.3,-d*.12),P(w*.3,-d*.2),P(w*.34,d*.12),P(-w*.26,d*.16),0x6a2418)
  }
  // ── street furniture ──────────────────────────────────────────────────────────────────────────
  function gasLamp(x,z,h=4.6,y=G){
    box(x,y+.25,z,.42,.5,.42,SOOT);box(x,y+h/2,z,.13,h,.13,0x15121a);box(x,y+h-.7,z,.5,.08,.08,0x15121a)
    box(x,y+h+.15,z,.44,.62,.44,0xffd785);box(x,y+h+.52,z,.62,.1,.62,0x15131e);box(x,y+h+.66,z,.16,.2,.16,0x15131e)
    glow(x,y+h+.1,z,4.5,0xff9a48,.55);L.flame(x,y+h+.15,z,.5,0xffc070,.5,5);L.flame(x,y+h,z,2.4,0xff9040,.35,0,[R(),0,0,0])
    L.lamp(x,y+h,z,14,0xffb070,1);pool(x,z,3.2)
  }
  function brazier(x,z,y=G,people=3){
    box(x,y+.45,z,.75,.9,.75,0x2a1c16);box(x,y+.92,z,.85,.06,.85,0x6a3a22)
    for(const [a,b] of[[-.3,-.3],[.3,-.3],[-.3,.3],[.3,.3]])box(x+a,y+.1,z+b,.08,.2,.08,IRON)
    box(x,y+.98,z,.6,.08,.6,0xffa040)
    L.flame(x,y+1.25,z,.55,0xff8a30,1.1,3,[R(),0,0,0]);L.flame(x,y+1.1,z,2.6,0xff6a20,.7,0,[R(),0,0,0])
    for(let k=0;k<3;k++)L.flame(x,y+1.2,z,.06,0xffb060,1.6,6,[R(),4+R()*2,0,0])
    glow(x,y+1.2,z,5,0xff7a30,.5);L.flame(x,y+1.5,z,6.5,0xff6a28,.3,0,[R(),0,0,0]);L.lamp(x,y+1.2,z,9,0xff8a40,1.3);pool(x,z,4,0xc86a2a)
    for(let i=0;i<people;i++){const a=i/people*6.283+R(),r=rr(1.1,1.5)
      L.person(x+Math.cos(a)*r,y,z+Math.sin(a)*r,chance(.2)?8:0,{yaw:Math.atan2(-Math.cos(a),-Math.sin(a))})}
  }
  function crates(x,z,n=3,y=G){for(let i=0;i<n;i++){const s=rr(.45,.85);box(x+rr(-.7,.7),y+s/2+(i>2?.75:0),z+rr(-.6,.6),s,s,s,pick([0x4a3524,0x5a4028,0x3a2c22,0x3d4a44,0x47331f]))}}
  function barrels(x,z,n=3,y=G){for(let i=0;i<n;i++){const bx=x+rr(-.8,.8),bz=z+rr(-.8,.8);cyl(bx,y,bz,.33,.9,6,pick([0x3a2a1e,0x2a2c30,0x4a2a1a]),true)}}
  // a handcart, left where it stopped
  function cart(x,z,along=1,y=G){
    const ax=along>0;box(x,y+.75,z,ax?2:1.2,.12,ax?1.2:2,PLANK);
    box(x+(ax?0:.58),y+.95,z+(ax?.58:0),ax?2:.06,.35,ax?.06:2,WOOD);box(x-(ax?0:.58),y+.95,z-(ax?.58:0),ax?2:.06,.35,ax?.06:2,WOOD)
    for(const s of[-1,1]){const wx=x+(ax?0:s*.66),wz=z+(ax?s*.66:0);disc(wx,y+.45,wz,.45,ax?'z':'x',0x2a2018,10)}
    box(x+(ax?1.6:0),y+.6,z+(ax?0:1.6),ax?1.4:.08,.06,ax?.08:1.4,WOOD)
    crates(x,z,chance(.5)?2:1,y+.8)
  }
  // a flat n-gon (wheels, sheaves) facing x or z
  function disc(cx,cy,cz,r,axis,col,n=10){
    const P=Array.from({length:n},(_,i)=>{const a=i/n*6.283,u=r*Math.cos(a),v=r*Math.sin(a);return axis==='x'?[cx,cy+v,cz+u]:[cx+u,cy+v,cz]})
    const c=[cx,cy,cz];for(let i=0;i<n;i+=2)quad(c,P[i],P[(i+1)%n],P[(i+2)%n],col)
  }
  // ── solids of revolution, built from quads ────────────────────────────────────────────────────
  function cyl(x,y,z,r,h,n,col,cap=false,r1=r,band=null){
    const P=k=>{const a=k/n*6.283;return[Math.cos(a),Math.sin(a)]}
    for(let k=0;k<n;k++){const [c0,s0]=P(k),[c1,s1]=P(k+1),sh=.78+.22*Math.cos((k+.5)/n*6.283-.8)
      quad([x+c0*r,y,z+s0*r],[x+c1*r,y,z+s1*r],[x+c1*r1,y+h,z+s1*r1],[x+c0*r1,y+h,z+s0*r1],dim(typeof col==='function'?col(k):col,sh))}
    if(cap)for(let k=0;k<n;k+=2){const [c0,s0]=P(k),[c1,s1]=P(k+1),[c2,s2]=P(k+2);quad([x,y+h,z],[x+c0*r1,y+h,z+s0*r1],[x+c1*r1,y+h,z+s1*r1],[x+c2*r1,y+h,z+s2*r1],dim(typeof col==='function'?col(k):col,.9))}
    if(band)for(const [by,bh,bc] of band)cyl(x,y+by,z,r*1.04+(r1-r)*by/h,bh,n,bc,false,r*1.04+(r1-r)*(by+bh)/h)
  }
  function dome(x,y,z,r,rise,n,col){
    const rings=4,P=(j,k)=>{const f=j/rings,rad=r*Math.cos(f*1.5708),a=k/n*6.283;return[x+Math.cos(a)*rad,y+rise*Math.sin(f*1.5708),z+Math.sin(a)*rad]}
    for(let j=0;j<rings;j++)for(let k=0;k<n;k++)quad(P(j,k),P(j,k+1),P(j+1,k+1),P(j+1,k),dim(col,.8+.2*j/rings))
  }
  // a lattice tower: corner posts, girts every `step` metres, crossed diagonals on each face
  function lattice(x,z,w,d,y0,y1,col=IRON,step=5,post=.32){
    const H=y1-y0
    for(const [a,b] of[[-1,-1],[1,-1],[-1,1],[1,1]])box(x+a*w/2,y0+H/2,z+b*d/2,post,H,post,col)
    for(let y=y0+step;y<y1;y+=step){box(x,y,z-d/2,w,.18,.18,col);box(x,y,z+d/2,w,.18,.18,col);box(x-w/2,y,z,.18,.18,d,col);box(x+w/2,y,z,.18,.18,d,col)}
    const t=.07
    for(let y=y0;y<y1-1;y+=step){const ya=y,yb=Math.min(y1,y+step)
      for(const s of[-1,1]){
        quad([x-w/2,ya,z+s*d/2],[x-w/2,ya+t*3,z+s*d/2],[x+w/2,yb,z+s*d/2],[x+w/2,yb-t*3,z+s*d/2],col)
        quad([x+s*w/2,ya,z-d/2],[x+s*w/2,ya+t*3,z-d/2],[x+s*w/2,yb,z+d/2],[x+s*w/2,yb-t*3,z+d/2],col)}}
  }
  // ── terraces ──────────────────────────────────────────────────────────────────────────────────
  // A row of houses along a frame F: front face at t=0, depth D behind it. Back-to-back rows
  // (back=true) show doors and windows on the far side too; each house has its own eave, so the
  // roofline steps the way an old row does. Chimney stacks stand on the party walls.
  function row(F,u0,u1,D,o={}){
    const {back=false,storeys=2,gaps=.06,shacks=.3,shops=.15,y=G}=o
    let u=u0,i=0
    while(u<u1-3){
      const w=Math.min(u1-u,rr(4.2,5.2)),uc=u+w/2;u+=w;i++
      if(chance(gaps)){rubble(F,uc,w,D,y);continue}
      const st=storeys+(chance(.12)?1:0),h=st*3.05+rr(.3,1.1),brick=pick(BRICK),rise=rr(2.3,3)
      F.b(uc,y+h/2,-D/2,w-.04,h,D,brick);F.s(uc,y+h/2,-D/2,w,h,D)
      // roof: two slate slopes meeting over the middle of the row
      const sl=pick(SLATE),e=y+h,ov=.35
      F.q([uc-w/2,e,ov],[uc+w/2,e,ov],[uc+w/2,e+rise,-D/2],[uc-w/2,e+rise,-D/2],sl,[F.nx,1,F.nz])
      F.q([uc-w/2,e,-D-ov],[uc+w/2,e,-D-ov],[uc+w/2,e+rise,-D/2],[uc-w/2,e+rise,-D/2],dim(sl,.85),[-F.nx,1,-F.nz])
      F.b(uc,e+rise+.06,-D/2,w,.14,.24,SOOT)
      // gable-end chimney stack on the party wall, two to four pots
      if(i%2===0||chance(.3)){const sh=rr(1.6,2.6),pots=1+Math.floor(R()*3)
        F.b(uc-w/2,e+rise+sh/2-.4,-D/2,.95,sh,.75,dim(brick,.85));F.b(uc-w/2,e+rise+sh-.35,-D/2,1.08,.14,.88,SOOT)
        for(let p=0;p<pots;p++){const pu=uc-w/2+(p-(pots-1)/2)*.3;F.b(pu,e+rise+sh-.05,-D/2,.2,.48,.2,pick([CLAY,0x6a3a28,0x8a5a3a]))
          if(chance(.18))L.fume(...F.p(pu,e+rise+sh+.25,-D/2),.8,0,rr(.8,1.2))}}
      face(F,uc,w,h,0,st,y,shops)
      if(back)face(F,uc,w,h,-D,st,y,shops*.5,true)
      // drainpipe and a soot streak
      F.b(uc+w/2-.12,y+h/2,.08,.1,h,.1,0x1a1b20)
      if(chance(.35))F.r(uc+rr(-1,1),y+h*.4,rr(.8,1.6),h*.55,dim(brick,.55),false,.03)
      // a shanty on the roof: someone built up when there was nowhere left to build out
      if(chance(shacks)){const sw=rr(2.4,Math.min(4.2,w+.6)),sd=rr(2.2,3.2)
        shack(F,uc+rr(-.6,.6),e+rise*.55,-D*rr(.2,.75),sw,rr(2,2.6),sd,{stilts:rise*.6})}
    }
  }
  // windows and doors on one face of a house (t: the face plane, flip: the back face)
  function face(F,uc,w,h,t,st,y,shops,flip=false){
    const n=flip?-1:1,G2=F.p(0,0,0)
    const Fx=flip?{...F,p:(u,yy,tt=0)=>F.p(u,yy,t-tt)}:F
    const R2=(u,yy,ww,hh,c,lit,off=.04)=>oq(F.p(u-ww/2,yy,t+n*off),F.p(u+ww/2,yy,t+n*off),F.p(u+ww/2,yy+hh,t+n*off),F.p(u-ww/2,yy+hh,t+n*off),[F.nx*n,0,F.nz*n],c,lit)
    const B2=(u,yy,tt,du,hh,dt,c)=>F.b(u,yy,t+n*tt,du,hh,dt,c)
    const door=chance(.5)?-1:1,shop=chance(shops)
    if(shop){
      R2(uc,y+.5,w-1,2.2,pick(LIT),true);B2(uc,y+2.85,.3,w-.6,.3,.5,pick([0x2a1f18,0x1f2a28,0x3a1f1c]))
      const a=pick(AWN);F.q([uc-w/2+.3,y+3,t+n*.1],[uc+w/2-.3,y+3,t+n*.1],[uc+w/2-.3,y+2.5,t+n*1.6],[uc-w/2+.3,y+2.5,t+n*1.6],a,[F.nx*n,1,F.nz*n])
      L.lamp(...F.p(uc,y+1.5,t+n*1.5),7,0xffb070,.8)
      R2(uc,y+.06,w-.8,.06,STONE,false,.5)
    }else{
      // door: dark, or open with a lit hall; a step; the window on the other side
      const lit=chance(.25)
      R2(uc+door*w*.25,y+.12,1,2.1,lit?pick(LIT):0x120f0e,lit)
      B2(uc+door*w*.25,y+.08,.25,1.3,.16,.5,STONE)
      R2(uc-door*w*.22,y+1.05,1.15,1.35,chance(.45)?pick(LIT):0x16181f,chance(.55))
      R2(uc-door*w*.22,y+.95,1.35,.1,STONE,false,.08)
      if(lit)pool(...(([px,,pz])=>[px,pz])(F.p(uc+door*w*.25,0,t+n*1.6)),1.6,0xa86a34)
    }
    for(let s=1;s<st;s++){const yy=y+s*3.05+.9
      for(const k of(w>4.8?[-.25,.25]:[0]))R2(uc+k*w,yy,1.05,1.45,chance(.4)?pick(LIT):0x16181f,chance(.45))
      R2(uc,yy-.18,w-.2,.1,dim(STONE,.8),false,.06)}
  }
  function rubble(F,uc,w,D,y){
    for(let k=0;k<6;k++)F.b(uc+rr(-w/2,w/2),y+rr(.1,.6),-rr(.5,D-.5),rr(.5,1.4),rr(.2,1),rr(.5,1.4),pick(BRICK))
    shack(F,uc,y,-rr(1,2.5),Math.min(w-.4,rr(3,4.2)),rr(2.2,2.8),rr(3,4.2),{})
  }
  // ── shanties ──────────────────────────────────────────────────────────────────────────────────
  // A shed of whatever came to hand. In frame F, centred at u, floor y, front at t (facing out).
  function shack(F,u,y,t,w,h,d,o={}){
    const tin=pick(TIN),tc=t-d/2
    F.b(u,y+h/2,tc,w,h,d,tin)
    if(w>2.4&&d>2.4&&h>2)F.s(u,y+h/2,tc,w,h,d)
    // a patched wall: tarp or a sheet of a different metal
    if(chance(.6))F.r(u+rr(-w/4,w/4),y+rr(.2,.8),w*rr(.3,.6),h*rr(.4,.7),chance(.5)?pick(TARP):pick(TIN),false,.03+.0)
    // lean-to roof, overhanging and tipped
    const tip=rr(.3,.7),rc=pick([...TIN,...TARP])
    F.q([u-w/2-.25,y+h+tip,t+.45],[u+w/2+.25,y+h+tip,t+.45],[u+w/2+.25,y+h-.1,t-d-.2],[u-w/2-.25,y+h-.1,t-d-.2],rc,[F.nx,2,F.nz])
    // a lit window or a curtained door
    if(chance(.62)){const ww=rr(.6,1.1);F.r(u+rr(-w/4,w/4),y+rr(1,1.3),ww,rr(.5,.8),pick(LIT),true,.03-t)}
    else{F.r(u+rr(-w/4,w/4),y+.05,.85,1.75,pick(TARP),false,.03-t)}
    // a stovepipe, sometimes smoking
    if(chance(.45)){const pu=u+rr(-w/3,w/3),pt=tc+rr(-d/4,d/4);F.b(pu,y+h+.8,pt,.16,1.8,.16,0x1a1a1e)
      if(chance(.35))L.fume(...F.p(pu,y+h+1.8,pt),.6,0,rr(.7,1.1))}
    if(o.stilts){for(const s of[-1,1])F.b(u+s*(w/2-.2),y-o.stilts/2,tc,.14,o.stilts,.14,WOOD)}
  }
  // Tiers of sheds clinging to a wall (frame F, face at t=0), with plank walks and ladders.
  function climb(F,u0,u1,tiers,y=G,o={}){
    const {depth=[2.4,3.4],stepY=2.9,thin=.18}=o
    for(let k=0;k<tiers;k++){
      const yy=y+k*stepY,narrow=k*(u1-u0)*thin
      let u=u0+narrow*rr(.2,.8)+rr(0,2),end=u1-narrow*rr(.2,.8)
      const D=rr(...depth)
      if(k>0)F.b((u+end)/2,yy-.08,D+.55,end-u,.12,1.1,PLANK)                // the walk in front of the tier
      if(k>0)for(let pu=u+.5;pu<end;pu+=rr(2.5,4))F.b(pu,yy-stepY/2,D+1,.12,stepY,.12,WOOD)
      if(k>0)F.b((u+end)/2,yy+.9,D+1.05,end-u,.06,.06,WOOD)
      let made=0
      while(u<end-2){
        const w=rr(2.2,4.4);if(u+w>end)break
        if(chance(.82)){shack(F,u+w/2,yy,D,w,rr(2.1,stepY-.15),D-rr(0,.6),{});made++
          if(chance(.18))L.person(...F.p(u+w/2,yy,D+.6),chance(.5)?5:0,{yaw:Math.atan2(F.nx,F.nz)})}
        u+=w+rr(.05,.6)
      }
      if(k>0&&made){const lu=rr(u0+narrow,end-1);ladder(F,lu,yy-stepY,yy,D+1.4)}
      if(made)F.s((u0+u1)/2,yy+1.3,D/2,(u1-u0)-narrow*2,2.6,D)
      // washing from the walk rail out to the next post
      if(k>0&&chance(.6)){const a=rr(u0+narrow,end-4),b=a+rr(2.5,4.5);washLine(F.p(a,yy+2.1,D+1.05),F.p(b,yy+2.2,D+1.05),.25)}
    }
  }
  function ladder(F,u,y0,y1,t){
    F.b(u-.22,(y0+y1)/2,t,.06,y1-y0,.06,WOOD);F.b(u+.22,(y0+y1)/2,t,.06,y1-y0,.06,WOOD)
    for(let y=y0+.3;y<y1;y+=.35)F.b(u,y,t,.44,.04,.05,WOOD)
  }
  // ── washing (moves in the wind; src/undercity-life.js) ────────────────────────────────────────
  function washLine(a,b,sag=.4,cols=LINEN){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],Ln=Math.hypot(dx,dz),ux=dx/Ln,uz=dz/Ln
    const P=f=>[a[0]+dx*f,a[1]+dy*f-sag*Math.sin(Math.PI*f),a[2]+dz*f]
    const N=Math.max(3,Math.round(Ln/2))
    for(let i=0;i<N;i++){const p=P(i/N),q=P((i+1)/N);quad(p,q,[q[0],q[1]+.03,q[2]],[p[0],p[1]+.03,p[2]],0x0c0d12)}
    for(let f=rr(.05,.14);f<.92;){
      const w=rr(.5,1.1)/Ln,h=rr(.55,1.2),p=P(f),q=P(f+w),c=pick(cols),A=[1,1,R(),0],A0=[1,0,R(),0]
      const mid=[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2],B=[...mid,0]
      if(!chance(.15)){
        const pl=[p[0],p[1]-h,p[2]],ql=[q[0],q[1]-h*rr(.85,1),q[2]]
        L.mquad(p,q,ql,pl,c,A,B,[A0,A0,A,A0,A,A])
      }
      f+=w+rr(.02,.12)
    }
  }
  // ── market ────────────────────────────────────────────────────────────────────────────────────
  function stall(x,z,nx,nz,o={}){
    const F=frame(x,z,nx,nz),w=o.w??rr(2.4,3.4),d=rr(1.5,2),a=dim(pick(AWN),.85),a2=dim(a,.7)
    for(const s of[-1,1]){F.b(s*w/2,G+1.15,0,.1,2.3,.1,WOOD);F.b(s*w/2,G+1.05,-d,.1,2.1,.1,WOOD)}
    F.b(0,G+.85,-.3,w,.12,.7,PLANK);F.b(0,G+.42,-.3,w-.1,.8,.6,dim(PLANK,.7))
    // striped canvas, tipped toward the aisle
    const n=Math.max(3,Math.round(w/.55))
    for(let i=0;i<n;i++){const ua=-w/2-.15+(w+.3)*i/n,ub=-w/2-.15+(w+.3)*(i+1)/n
      oq(F.p(ua,G+2.35,.55),F.p(ub,G+2.35,.55),F.p(ub,G+2.65,-d-.2),F.p(ua,G+2.65,-d-.2),[F.nx,2,F.nz],i%2?a:a2)
      F.q([ua,G+2.35,.55],[ub,G+2.35,.55],[ub,G+2.05,.62],[ua,G+2.05,.62],i%2?a:a2)}
    // goods: produce, tins, cloth, scrap
    const goods=pick([[0x8a3a22,0x9a6a2a,0x5a6a2a],[0x6a6a70,0x4a4a52,0x8a7a5a],[0x5a2a3a,0x2a4a5a,0x8a7a6a],[0x3a2a1e,0x4a3a2e,0x6a5a4a]])
    for(let i=0;i<5;i++)F.b(rr(-w/2+.3,w/2-.3),G+1,rr(-.55,-.1),rr(.2,.45),rr(.12,.3),rr(.2,.35),pick(goods))
    crates(...(([px,,pz])=>[px,pz])(F.p(rr(-w/2,w/2),0,-d-.4)),2)
    // a lantern under the canvas
    const lp=F.p(0,G+2.05,-.2);box(lp[0],lp[1],lp[2],.26,.36,.26,0xffd785);glow(lp[0],lp[1],lp[2],2.6,0xffa858,.55)
    L.flame(lp[0],lp[1],lp[2],1.3,0xffb060,.55,0,[R(),0,0,0]);L.flame(lp[0],lp[1],lp[2],.18,0xffc880,.9,5);L.lamp(lp[0],lp[1],lp[2],8,0xffb070,1.2)
    pool(lp[0]+F.nx*.8,lp[2]+F.nz*.8,2.4,0xb07038)
    L.person(...F.p(rr(-w/4,w/4),G,-d*.55),9,{yaw:Math.atan2(F.nx,F.nz)})
    for(let i=0;i<(o.crowd??2);i++)if(chance(.75))L.person(...F.p(rr(-w/2,w/2),G,rr(.9,2.2)),chance(.25)?1:0,
      {yaw:Math.atan2(-F.nx,-F.nz)+rr(-.6,.6),len:rr(4,9),dir:[F.nz,-F.nx]})
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════
  // THE COURTS — back-to-back terraces between tower A (z ≤ -445) and tower 14 (z ≥ -385).
  // Rows E–W, 11 m deep, with 7 m streets; cross courts break them.
  {
    const rowsZ=[-439.5,-421.5,-403.5]          // front (north) faces; rows run 11 m to the south
    for(const zf of rowsZ){
      for(const [x0,x1] of[[-328,-292],[-287,-246],[-241,-205],[-200,-170]]){
        const F=frame(0,zf,0,-1)                  // front faces north (-z); u runs along +x
        row(F,x0,x1,11,{back:true,shacks:.32})
      }
    }
    // streets: cobbles, lamps, puddles, washing across, people
    for(const zs of[-442.5,-424.5,-406.5,-388.5]){
      quad([-330,G+.04,zs-3],[-166,G+.04,zs-3],[-166,G+.04,zs+3],[-330,G+.04,zs+3],COBBLE)
      for(let x=-322;x<-170;x+=rr(16,24)){gasLamp(x,zs+(chance(.5)?2.4:-2.4))
        if(chance(.5))puddle(x+rr(3,8),zs+rr(-1.5,1.5),rr(1.2,2.4),rr(.8,1.4),R()*3)}
      if(zs>-440&&zs<-390)for(let x=-325;x<-172;x+=rr(5,9))if(chance(.55))
        washLine([x,G+rr(6.2,7.2),zs-3.4],[x+rr(-1,1),G+rr(6.2,7.2),zs+3.4],.35)
      for(let k=0;k<9;k++){const x=rr(-320,-175),m=R()
        L.person(x,G,zs+rr(-2,2),m<.45?1:m<.6?6:m<.8?0:5,{len:rr(6,18),dir:[1,0],yaw:m<.45?1.5708:R()*6.28})}
    }
    // cross courts: braziers and handcarts where a row breaks
    for(const [x,z] of[[-289.5,-415],[-243.5,-433],[-202.5,-397],[-289.5,-397],[-243.5,-415]]){
      quad([x-2.5,G+.04,z-9],[x+2.5,G+.04,z-9],[x+2.5,G+.04,z+9],[x-2.5,G+.04,z+9],COBBLE)
      brazier(x,z+rr(-3,3),G,2+Math.floor(R()*3));if(chance(.6))cart(x+rr(-1,1),z+rr(4,7),-1)
      washLine([x-2.4,G+6.5,z-6],[x+2.4,G+6.8,z-4],.3);washLine([x-2.4,G+6.4,z+3],[x+2.4,G+6.6,z+5],.3)
    }
    // shanties up tower A's south face and tower 14's north face
    climb(frame(-280,-445.2,0,1),-48,48,6)        // face z -445, out +z: u runs toward -x... (frame u = -nz,nx)
    climb(frame(-250,-384.8,0,-1),-30,30,5)
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // LONG STREET — between the north tower row and tower 15; a terrace each side.
  {
    const F1=frame(0,-436,0,1)                    // north row, front faces south (+z) at z -436
    row(F1,108,158,8,{shacks:.45,shops:.3}) ;row(F1,56,102,8,{shacks:.45,shops:.35})   // u runs along -x
    const F2=frame(0,-424,0,-1)                   // south row, front faces north, backs on tower 15
    row(F2,-158,-104,10,{shacks:.4,shops:.3})
    quad([-160,G+.04,-436],[-50,G+.04,-436],[-50,G+.04,-424],[-160,G+.04,-424],COBBLE)
    for(let x=-155;x<-55;x+=rr(14,20))gasLamp(x,chance(.5)?-434.6:-425.4)
    for(let x=-154;x<-58;x+=rr(4,8))if(chance(.6))washLine([x,G+rr(6,7.5),-436.3],[x+rr(-1.5,1.5),G+rr(6,7.5),-423.7],.4)
    for(let k=0;k<16;k++){const m=R();L.person(rr(-155,-60),G,rr(-433,-427),m<.5?1:m<.62?6:m<.75?5:0,{len:rr(8,26),dir:[1,0],yaw:1.5708})}
    brazier(-131,-430,G,4)
    // behind the north row: the alley against towers B and B2, solid with sheds
    climb(frame(-117,-463.8,0,1),-30,30,5,G,{depth:[2.4,3]})
    climb(frame(-66.5,-453.8,0,1),-12,12,4,G,{depth:[2.2,2.8]})
    // tower 15 north face above the south row's roofs, and its east face onto the market
    climb(frame(-132,-412,0,-1),-26,26,4,G+10.5,{depth:[2,2.6]})
    climb(frame(-103.8,-392,1,0),-18,18,6,G,{depth:[2.6,3.4]})
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // RAG FAIR — the market square under the Undercroft deck (x -104..4, z -412..-332).
  {
    flat(-100,-410,-10,-336,G+.04,0x23201d)
    // stall rows: aisles run E-W, stalls face the aisles
    for(const z of[-402,-389,-376,-363,-350]){
      for(let x=-96;x<-18;){const w=rr(2.4,3.4);if(chance(.86))stall(x+w/2,z-2.6,0,1,{w,crowd:2});if(chance(.8))stall(x+w/2,z+2.6,0,-1,{w,crowd:1});x+=w+rr(.2,1.4)}
      for(let x=-90;x<-20;x+=rr(10,16))if(chance(.6))washLine([x,G+3.4,z-3.2],[x+rr(4,7),G+3.6,z+3.2],.4)
    }
    for(const [x,z] of[[-72,-395.5],[-38,-382.5],[-56,-369.5],[-84,-356.5],[-30,-356.5]])brazier(x,z,G,3+Math.floor(R()*2))
    // festoons of lamps strung from the hotel shanties to the stall poles
    for(let k=0;k<7;k++){const x=-96+k*12+rr(-2,2),y0=G+7.5
      for(let i=0;i<9;i++){const f=i/8,lx=x+rr(-.5,.5),lz=-338-f*66,ly=y0-2.5*Math.sin(Math.PI*f)
        box(lx,ly,lz,.2,.28,.2,0xffd785);glow(lx,ly,lz,1.4,0xffb060,.45);L.flame(lx,ly,lz,.25,pick([0xffc070,0xffa050,0xff8060,0xffd890]),.8,5)}}
    // people milling in the aisles
    for(let k=0;k<46;k++){const z=pick([-395.5,-382.5,-369.5,-356.5,-343.5])+rr(-1.2,1.2),m=R()
      L.person(rr(-96,-20),G,z,m<.5?1:m<.58?6:0,{len:rr(6,22),dir:[1,0],yaw:m<.5?1.5708:R()*6.28})}
    for(const [x,z] of[[-14,-405],[-16,-344],[-98,-360]])cart(x,z,chance(.5)?1:-1)
    // the hotel's north face: shanty tiers climbing its rusticated base
    climb(frame(-130,-332.2,0,-1),-20,14,7,G,{depth:[2.4,3.2],thin:.08})
    climb(frame(-34,-332.2,0,-1),-16,14,6,G,{depth:[2.4,3.2],thin:.1})
    climb(frame(4.2,-392,-1,0),-15,15,5,G,{depth:[2.2,3]})        // Belfry tower west face
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // SHIFT HALT — the workers' tram terminus at the head of the avenue (x -22..4, z -444..-414).
  {
    const x0=-21,x1=3,z0=-444,z1=-414,H=11,xc=(x0+x1)/2,span=x1-x0
    // platforms either side of the track (track at x 0 runs on from the avenue)
    box(-6,G+.5,-429,5.4,1,29,STONE);box(-16.5,G+.5,-429,7,1,29,STONE);box(2.2,G+.5,-429,1.6,1,29,STONE)
    flat(-8.7,z0,-3.3,z1,G+1.02,0x2a2622);for(const xx of[-.72,.72])box(xx,G+.12,-428,.1,.12,30,0x55504a)
    box(0,G+.7,z0+.6,2.4,.9,.6,0x6a2a20)                         // buffer stop
    // cast-iron columns and an arched roof of iron ribs and glass, open at the south end
    for(let z=z0+2;z<=z1;z+=5)for(const x of[x0+.4,x1-.4,-10.5]){box(x,G+H/2,z,.36,H,.36,IRON);box(x,G+H-.4,z,.7,.4,.7,0x3a2a22)}
    const arc=(f)=>[x0+span*f,G+H+5.5*Math.sin(Math.PI*f)]
    for(let i=0;i<10;i++){const [ax,ay]=arc(i/10),[bx,by]=arc((i+1)/10)
      quad([ax,ay,z0],[bx,by,z0],[bx,by,z1],[ax,ay,z1],i%3===1?0x3a4048:0x26282e,i%3===1)
      for(let z=z0;z<=z1;z+=5)quad([ax,ay-.05,z-.12],[bx,by-.05,z-.12],[bx,by-.4,z+.12],[ax,ay-.4,z+.12],IRON)
      quad([ax,ay,z0],[bx,by,z0],[bx,G+H,z0],[ax,G+H,z0],0x2a1e1a)}
    solid(xc,G+H+2.8,(z0+z1)/2,span,5.6,z1-z0)
    // the end screen: a lit clock and the halt's board
    box(xc,G+H-1.5,z0+.3,span-1,3,.3,0x2a1e1a);disc(xc,G+H-1.6,z0+.5,1.1,'z',0xeed8a0,12);glow(xc,G+H-1.6,z0+.8,3,0xffd090,.5)
    box(xc,G+3.2,z1+.5,7,1,.2,0x1a2a2a);flat(xc-3.2,z1+.6,xc+3.2,z1+.62,G+3.2,0xd8c070)
    for(let z=z0+4;z<z1;z+=6){gasLamp(-6,z,3.6,G+1);gasLamp(-16.5,z+3,3.6,G+1)}
    // the workers' tram: three lit cars at the platform
    for(let c=0;c<3;c++){const zc=z0+5.5+c*8.6
      box(0,G+1.9,zc,2.6,2.8,8.2,0x3a1e1a);box(0,G+3.45,zc,2.3,.3,8,0x2a2c30);box(0,G+.55,zc,2,.5,7,DARK)
      for(const s of[-1,1]){for(let k=-3;k<=3;k++)oq([s*1.32,G+2,zc+k*1.1-.4],[s*1.32,G+2,zc+k*1.1+.4],[s*1.32,G+2.9,zc+k*1.1+.4],[s*1.32,G+2.9,zc+k*1.1-.4],[s,0,0],0xf0c27a,true)
        glow(s*1.5,G+2.4,zc,4,0xffb361,.35)}
      L.person(-4.2+rr(-.4,.4),G+1,zc+rr(-2,2),2);L.person(-6.5,G+1,zc+rr(-3,3),1,{len:6,dir:[0,1]})}
    box(0,G+4.2,z0+5,.1,1.6,.1,IRON);glow(0,G+2.2,z1-1,5,0xffe0a0,.4)
    for(let z=z0+5;z<z1;z+=10)L.flame(-8,G+6,z,9,0xffb060,.22,0,[R(),0,0,0])
    // shift change: a crowd down the platform, toward the lift
    for(let k=0;k<26;k++){const m=R()
      L.person(rr(-19,-4),G+1,rr(z0+2,z1-2),m<.55?1:m<.85?2:0,{len:rr(6,20),dir:[0,1],yaw:R()*6.28})}
    L.person(-12,G+1,-416,6);L.person(-19.5,G+1,-420,5,{yaw:1.57})
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // LIFTS — cage lifts carrying the shift up to the rich. [x, z, face n, top y, landing]
  function liftShaft(x,z,nx,nz,top,P,name){
    const w=3.6,d=3.6,y0=G,ax=x+nx*(d/2+.4),az=z+nz*(d/2+.4)
    lattice(ax,az,w,d,y0,top+4,IRON,5)
    solid(ax,(y0+top+4)/2,az,w+.4,top+4-y0,d+.4)
    // headframe and sheave wheel
    box(ax,top+5,az,w+1,.5,d+1,0x2a1e1a);box(ax,top+6.6,az,.3,3,.3,IRON)
    const wheelY=top+7.6
    for(let k=0;k<12;k++){const a=k/12*6.283,b=(k+1)/12*6.283
      L.mquad([ax+Math.cos(a)*1.5,wheelY+Math.sin(a)*1.5,az-.1],[ax+Math.cos(b)*1.5,wheelY+Math.sin(b)*1.5,az-.1],[ax+Math.cos(b)*1.2,wheelY+Math.sin(b)*1.2,az-.1],[ax+Math.cos(a)*1.2,wheelY+Math.sin(a)*1.2,az-.1],0x5a4a3a,[7,.9,0,0],[ax,wheelY,az,1])
      if(k%3===0)L.mquad([ax,wheelY-.08,az-.1],[ax,wheelY+.08,az-.1],[ax+Math.cos(a)*1.25,wheelY+Math.sin(a)*1.25+.08,az-.1],[ax+Math.cos(a)*1.25,wheelY+Math.sin(a)*1.25,az-.1],0x5a4a3a,[7,.9,0,0],[ax,wheelY,az,1])}
    glow(ax,top+5.6,az,3,0xff4030,.6);L.flame(ax,top+5.6,az,.4,0xff5040,.8,5)
    for(let y=y0+18;y<top;y+=16){const s=(y/16|0)%2?1:-1;glow(ax+s*w/2,y,az+d/2,1.6,0xffa050,.5);L.flame(ax+s*w/2,y,az+d/2,.3,0xffb060,.8,5)
      L.flame(ax+s*w/2,y,az+d/2,2.2,0xff8a40,.3,0,[R(),0,0,0])}
    // the cage: an open iron box with a lit lamp, riding the timetable
    const rise=top-y0-.2,A=[2,P,0,8],cy=y0+1.3
    for(const s of[-1,1]){
      L.mbox(ax+s*(w/2-.35),cy,az,.08,2.4,d-.6,IRON,A,[ax,y0,az,rise]);L.mbox(ax,cy,az+s*(d/2-.35),w-.6,2.4,.08,IRON,A,[ax,y0,az,rise])}
    L.mbox(ax,cy-1.15,az,w-.6,.12,d-.6,0x2a2622,A,[ax,y0,az,rise]);L.mbox(ax,cy+1.2,az,w-.5,.1,d-.5,0x2a2622,A,[ax,y0,az,rise])
    L.mbox(ax,cy+1.05,az,.3,.2,.3,0xffe2a0,A,[ax,y0,az,rise])
    L.flame(ax,cy+.95,az,.9,0xffc070,1,4,[P,0,8,0]);L.fire[L.fire.length-1][7]=rise
    for(let i=0;i<6;i++)L.person(ax+rr(-1.1,1.1),y0+.2,az+rr(-1.1,1.1),7,{lift:[P,0,8,rise],yaw:R()*6.28})
    // the second cage, half a turn behind (counterweighted pair on the far rails)
    const A2=[2,P,.5,8],bx=ax+nz*0,bz=az
    L.mbox(bx,cy-1.15,bz,w-.8,.12,d-.8,0x2a2622,A2,[bx,y0,bz,rise]);L.mbox(bx,cy+1.2,bz,w-.7,.1,d-.7,0x2a2622,A2,[bx,y0,bz,rise])
    for(const s of[-1,1])L.mbox(bx+s*(w/2-.5),cy,bz,.06,2.3,d-.8,0x3a3a40,A2,[bx,y0,bz,rise])
    L.flame(bx,cy+.95,bz,.8,0xffc070,.8,4,[P,.5,8,0]);L.fire[L.fire.length-1][7]=rise
    for(let i=0;i<5;i++)L.person(bx+rr(-1,1),y0+.2,bz+rr(-1,1),7,{lift:[P,.5,8,rise],yaw:R()*6.28})
    // bottom gate, a queue, the gateman's lamp
    const gx=ax+nx*(d/2+1.2),gz=az+nz*(d/2+1.2)
    box(gx,G+1.2,gz,nx?.2:w+1,2.4,nx?w+1:.2,0x2a2622);gasLamp(gx+nz*2.6+nx*1.5,gz+nx*2.6+nz*1.5,4)
    for(let i=0;i<9;i++)L.person(gx+nx*(1+i*.75)+nz*rr(-.6,.6),G,gz+nz*(1+i*.75)+nx*rr(-.6,.6),2,{yaw:Math.atan2(-nx,-nz)})
    // top landing: a railed platform back to the building, a lit service door
    const lx=x+nx*.2,lz=z+nz*.2
    box((lx+ax)/2,top-.2,(lz+az)/2,nx?Math.abs(ax-lx)+w:w+1.4,.3,nx?w+1.4:Math.abs(az-lz)+d,0x2a2622)
    oq([x-nz*1+nx*.06,top,z-nx*1+nz*.06],[x+nz*1+nx*.06,top,z+nx*1+nz*.06],[x+nz*1+nx*.06,top+2.6,z+nx*1+nz*.06],[x-nz*1+nx*.06,top+2.6,z-nx*1+nz*.06],[nx,0,nz],0xf0c27a,true)
    glow(x+nx*.8,top+2.9,z+nz*.8,3,0xffc070,.55);L.flame(x+nx*.8,top+2.9,z+nz*.8,.4,0xffd090,.8,5)
    UNDERCITY.lifts.push([ax,G,az,top,name])
  }
  liftShaft(-128,-332,0,-1,-40,110,'hotel')                   // the tall one: up the hotel to the kitchens
  liftShaft(-64,-332,0,-1,-226.5,46,'undercroft')            // to the Undercroft footway
  liftShaft(-36,-445,0,1,-150,66,'tower-c')                   // from the halt up tower C to the works gallery
  // the Undercroft lift's landing reaches the road's south footway
  box(-62,-226.7,-344.5,2.4,.3,5,0x2a2622)

  // ════════════════════════════════════════════════════════════════════════════════════════════
  // CRUCIBLE WORKS — the ironworks east of the Belfry tower (x 60..215, z -449..-358).
  {
    flat(60,-449,216,-357,G+.03,0x1e1a18)
    // ── the smithy: an open-fronted forge shed facing the street, hammers on iron ──
    {const x0=80,x1=104,z0=-394,z1=-372,h=6.5
     box((x0+x1)/2,G+h/2,z0+.3,x1-x0,h,.6,pick(BRICK));box(x1-.3,G+h/2,(z0+z1)/2,.6,h,z1-z0,pick(BRICK));box((x0+x1)/2,G+h/2,z1-.3,x1-x0,h,.6,pick(BRICK))
     for(let z=z0+3;z<z1;z+=5.5)box(x0+.3,G+h/2,z,.4,h,.4,IRON)
     oq([x0-.6,G+h,z0],[x1,G+h,z0],[x1,G+h+2.4,(z0+z1)/2],[x0-.6,G+h+2.4,(z0+z1)/2],[0,1,-1],pick(SLATE))
     oq([x0-.6,G+h,z1],[x1,G+h,z1],[x1,G+h+2.4,(z0+z1)/2],[x0-.6,G+h+2.4,(z0+z1)/2],[0,1,1],pick(SLATE))
     solid((x0+x1)/2+1,G+h/2+1,(z0+z1)/2,x1-x0-2,h+2,z1-z0)
     for(let k=0;k<4;k++){const z=z0+3+k*5
       // hearth with its fire, a hood and flue, an anvil, a smith at the hammer and his striker
       box(x1-2,G+.5,z,1.8,1,1.8,0x2a2220);box(x1-2,G+1.05,z,1.2,.1,1.2,0xff8a30);box(x1-2,G+3.4,z,1.6,1.4,1.6,0x2a2220);box(x1-2,G+6,z,.6,4,.6,SOOT)
       L.flame(x1-2,G+1.3,z,.5,0xff7a28,1.2,3,[R(),0,0,0]);L.flame(x1-2,G+1.2,z,2.4,0xff6a20,.9,0,[R(),0,0,0]);L.lamp(x1-2,G+1.4,z,7,0xff7a30,1.6)
       box(x1-5.2,G+.4,z,.5,.8,.4,IRON);box(x1-5.2,G+.85,z,.9,.2,.3,0x3a3a40)
       L.person(x1-5.2,G,z-.9,3,{yaw:0,seed:k*.37});L.person(x1-5.2,G,z+.95,3,{yaw:3.14,seed:k*.37+.5})
       L.flame(x1-5.2,G+1,z,.08,0xffc060,1.8,1,[R(),1.05,2.2,0]);L.flame(x1-5.2,G+1,z,.08,0xffb050,1.8,1,[R(),.95,2,0])
       glow(x1-5.2,G+1,z,1.8,0xff8a40,.4)
       if(chance(.5))L.fume(x1-2,G+8.2,z,.7,0,1)}
     // the steam hammer at the north end, its ram on the beat
     box(x0+3,G+3.5,z0+2.5,.8,7,.8,IRON);box(x0+6,G+3.5,z0+2.5,.8,7,.8,IRON);box(x0+4.5,G+7.2,z0+2.5,4,.8,1,IRON);box(x0+4.5,G+.5,z0+2.5,2,1,1.6,0x2a2a2e)
     L.mbox(x0+4.5,G+2.4,z0+2.5,1.1,1.3,1.1,0x3a3a40,[6,.55,.3,1.6],[0,0,0,0])
     L.fume(x0+4.5,G+7.8,z0+2.5,.9,1,1.3);glow(x0+4.5,G+1.1,z0+2.5,2.2,0xff8a30,.6)
     L.flame(x0+4.5,G+1.1,z0+2.5,.1,0xffc060,2,1,[R(),.55,2.6,0])
     for(let k=0;k<5;k++)barrels(rr(x0-6,x0-2),rr(z0,z1),2)
     pool(x0-2,(z0+z1)/2,7,0xc8642a)}
    // ── the casting hall: brick walls, a long roof with a glowing monitor ridge ──
    {const x0=112,x1=172,z0=-447,z1=-421,h=17,xc=(x0+x1)/2,zc=(z0+z1)/2
     for(const z of[z0+.5,z1-.5]){box(xc,G+h/2,z,x1-x0,h,1,pick(BRICK))}
     for(const x of[x0+.5,x1-.5])box(x,G+h/2,zc,1,h,z1-z0,pick(BRICK))
     // tall arched windows full of fire light along the yard side
     for(let x=x0+4;x<x1-2;x+=5){oq([x-1.2,G+3,z1+.04],[x+1.2,G+3,z1+.04],[x+1.2,G+12,z1+.04],[x-1.2,G+12,z1+.04],[0,0,1],0xff9a50,-2.6)
       box(x,G+12.4,z1+.2,2.8,.5,.4,STONE);box(x+2.5,G+h/2,z1+.4,.7,h,.6,dim(pick(BRICK),.8))}
     const rise=6,mon=3
     oq([x0-.5,G+h,z0-.6],[x1+.5,G+h,z0-.6],[x1+.5,G+h+rise,zc-mon],[x0-.5,G+h+rise,zc-mon],[0,1,-1],0x24262c)
     oq([x0-.5,G+h,z1+.6],[x1+.5,G+h,z1+.6],[x1+.5,G+h+rise,zc+mon],[x0-.5,G+h+rise,zc+mon],[0,1,1],0x24262c)
     // the monitor: louvred sides lit orange from the pour beneath, its own little roof
     for(const s of[-1,1])oq([x0,G+h+rise,zc+s*mon],[x1,G+h+rise,zc+s*mon],[x1,G+h+rise+2,zc+s*mon],[x0,G+h+rise+2,zc+s*mon],[0,0,s],0xff8a40,-2.4)
     oq([x0-.3,G+h+rise+2,zc-mon-.5],[x1+.3,G+h+rise+2,zc-mon-.5],[x1+.3,G+h+rise+3.2,zc],[x0-.3,G+h+rise+3.2,zc],[0,1,-1],0x1e2026)
     oq([x0-.3,G+h+rise+2,zc+mon+.5],[x1+.3,G+h+rise+2,zc+mon+.5],[x1+.3,G+h+rise+3.2,zc],[x0-.3,G+h+rise+3.2,zc],[0,1,1],0x1e2026)
     for(let x=x0+6;x<x1;x+=12){glow(x,G+h+rise+1,zc,6,0xff7a30,.45);L.fume(x,G+h+rise+3.4,zc,1.2,2,.6)}
     solid(xc,G+(h+rise)/2,zc,x1-x0,h+rise,z1-z0)
     // gable end open to the street: the interior glow
     oq([x0+.02,G,z0+1],[x0+.02,G,z1-1],[x0+.02,G+11,z1-1],[x0+.02,G+11,z0+1],[-1,0,0],0x1a0e0a)
     oq([x0-.02,G+2,zc-6],[x0-.02,G+2,zc+6],[x0-.02,G+10,zc+6],[x0-.02,G+10,zc-6],[-1,0,0],0xff7a30,-2.8)
     glow(x0-2,G+5,zc,12,0xff6a20,.4);L.lamp(x0-4,G+4,zc,26,0xff7a30,1.4)
    }
    // ── the casting yard: a gantry crane carries the ladle; the iron pours into the moulds ──
    {const x0=114,x1=170,z0=-416,z1=-392,gy=G+13
     for(const x of[x0,x1])for(const z of[z0,z1])box(x,G+gy/2-G/2,z,.6,gy-G,.6,IRON)
     for(const z of[z0,z1])box((x0+x1)/2,gy,z,x1-x0,.9,.6,0x2e2a26)
     for(const x of[x0,x1])box(x,gy,(z0+z1)/2,.6,.9,z1-z0,0x2e2a26)
     // the crab runs along the gantry; the ladle hangs below, tipping into the moulds
     const cx=142,cz=(z0+z1)/2,slide=[0,0,0],P=26
     L.mbox(cx,gy+.7,cz,2.6,.8,z1-z0-.2,0x3a3430,[4,40,.25,0],[8,0,0,0])
     L.mbox(cx-2,gy-3.5,cz,.1,7,.1,0x1a1a1e,[4,40,.25,0],[8,0,0,0]);L.mbox(cx+2,gy-3.5,cz,.1,7,.1,0x1a1a1e,[4,40,.25,0],[8,0,0,0])
     // the ladle (pours on its own clock); a lip glow and the stream
     const ly=G+4.6,lx=cx
     cylM(lx,ly-1.4,cz,1.5,2.6,10,0x2a2422,[3,P,0,.9],[lx,ly+1,cz,0])
     L.mbox(lx,ly+1.25,cz,3.4,.2,.2,0x2a2422,[3,P,0,.9],[lx,ly+1,cz,0])
     for(let k=0;k<10;k++){const a=k/10*6.283,b=(k+1)/10*6.283
       L.mquad([lx+Math.cos(a)*1.3,ly+1.15,cz+Math.sin(a)*1.3],[lx+Math.cos(b)*1.3,ly+1.15,cz+Math.sin(b)*1.3],[lx,ly+1.15,cz],[lx,ly+1.15,cz],0xffd070,[3,P,0,.9],[lx,ly+1,cz,0])}
     L.flame(lx+1.6,ly-1,cz,.9,0xffb040,2.2,2,[R(),P,0,0]);L.flame(lx+1.6,ly-2.3,cz,.9,0xffb040,2.2,2,[R(),P,0,0])
     for(let k=0;k<26;k++)L.flame(lx+1.7,G+.8,cz,.07,0xffc060,2,1,[R(),5,3.4,0])
     L.flame(lx+1.7,G+.6,cz,4,0xff6a20,1.1,0,[R(),0,0,0]);L.lamp(lx+1.7,G+1,cz,24,0xff7a30,1.6)
     // the moulds: rows of sand boxes, a few still glowing
     for(let x=x0+3;x<x1-2;x+=3.4)for(const z of[z0+3,z0+7,z1-7,z1-3]){box(x,G+.4,z,2.4,.8,2.4,0x2a2420)
       if(chance(.35)){box(x,G+.82,z,1.4,.05,1.4,pick([0xff7a28,0xd85a20,0xa04018]));L.flame(x,G+1,z,1.4,0xff5a18,.5,0,[R(),0,0,0])}}
     pool(lx+1.7,cz,10,0xd86a28);pool(142,-404,16,0x8a4a24)
     L.flame(lx+1.7,G+2,cz,14,0xff5a18,.35,0,[R(),0,0,0]);L.flame(128,G+2,-404,10,0xff5a18,.2,0,[R(),0,0,0]);L.flame(160,G+2,-404,10,0xff5a18,.2,0,[R(),0,0,0])
     for(let k=0;k<10;k++){const m=R();L.person(rr(x0+2,x1-2),G,rr(z0+1,z1-1),m<.4?4:m<.7?0:1,{len:rr(6,14),dir:[1,0]})}
     fumeRow(lx,G+6,cz)
    }
    // ── the blast furnace and its three hot-blast stoves ──
    {const fx=196,fz=-413
     cyl(fx,G,fz,7,9,14,0x3a2a24,false,7.5)                                   // hearth
     cyl(fx,G+9,fz,7.5,22,14,0x2a2a2e,false,5.2,[[4,.5,0x4a3a2a],[11,.5,0x4a3a2a],[18,.5,0x4a3a2a]])  // stack
     cyl(fx,G+31,fz,5.2,4,12,0x3a3a40,false,3)                                // throat
     cyl(fx,G+35,fz,1.4,6,8,IRON,true,1.2)                                     // the bell hopper
     cyl(fx,G+12,fz,8.6,1.2,16,0x4a3a2a,false,8.6)                            // bustle pipe
     solid(fx,G+18,fz,14,36,14)
     // tuyeres glowing round the hearth, the tap hole and its runner across to the yard
     for(let k=0;k<10;k++){const a=k/10*6.283;glow(fx+Math.cos(a)*7.6,G+8,fz+Math.sin(a)*7.6,1.2,0xffa040,.8)}
     box(fx-7.5,G+1.4,fz,1.6,2.2,2.2,0xff8a30);L.flame(fx-8,G+1.6,fz,1.6,0xffa040,1.6,0,[R(),0,0,0])
     for(let x=fx-9;x>172;x-=2){box(x,G+.18,fz+((x-fx)*.05),2.1,.12,.9,0xff7a28);if(x%4<2)L.flame(x,G+.5,fz+((x-fx)*.05),1.2,0xff6a20,.6,0,[R(),0,0,0])}
     for(let k=0;k<30;k++)L.flame(fx-8.5,G+1.5,fz,.07,0xffc070,2.2,1,[R(),3.5,4,0])
     glow(fx-8,G+2,fz,9,0xff6a20,.55);L.lamp(fx-9,G+2,fz,22,0xff7a30,1.7);pool(fx-10,fz,9,0xd86a28)
     // downcomer and the skip incline
     box(fx+3.5,G+30,fz-6.5,1.6,1.6,1.6,IRON);box(fx+3.5,G+20,fz-9,1.6,20,1.6,IRON)
     for(let k=0;k<8;k++)box(fx+10-k*1.2,G+4+k*3.6,fz+4,.4,.4,1.6,IRON)
     quad([fx+14,G,fz+4],[fx+14,G,fz+5.4],[fx+4,G+32,fz+5.4],[fx+4,G+32,fz+4],IRON)
     L.fume(fx,G+41,fz,2.2,2,.7);L.fume(fx+1,G+41.5,fz-1,1.8,2,.5);glow(fx,G+41,fz,4,0xff7a30,.35)
     for(const [sx,sz] of[[180,-440],[193,-441],[206,-440]]){
       cyl(sx,G,sz,4.2,26,12,0x2e2c30,false,4.2,[[6,.4,0x4a3a2a],[14,.4,0x4a3a2a],[22,.4,0x4a3a2a]]);dome(sx,G+26,sz,4.2,3,12,0x3a3a40)
       solid(sx,G+14.5,sz,8.4,29,8.4);box(sx,G+18,(sz+fz)/2+3,1.2,1.2,Math.abs(sz-fz)-8,IRON)}
     for(let k=0;k<6;k++)L.person(rr(178,186),G,rr(-418,-405),k<3?4:0,{yaw:-1.57})
    }
    // ── chimneys ──
    for(const [x,z,h] of[[128,-362,52],[175,-452.5,44]]){
      cyl(x,G,z,2.8,h,10,i=>pick(BRICK),false,1.9,[[h-4,.6,SOOT],[h*.5,.4,0x5a3a2a]])
      solid(x,G+h/2,z,5,h,5);L.fume(x,G+h+.5,z,2,0,.9);L.fume(x,G+h+.5,z,1.6,0,.7);glow(x,G+h,z,2.4,0xff6a30,.3)}
    // ── slag: a glowing heap, the slag car, the narrow-gauge line out to it ──
    {const sx=180,sz=-372
     for(let k=0;k<7;k++){const r=9-k*1.2;cyl(sx,G+k*1.1,sz,r,1.2,12,0x241c1a,false,r-1.2)}
     for(let k=0;k<14;k++){const a=R()*6.283,r=rr(2,8);box(sx+Math.cos(a)*r,G+(9-r)*.85+.2,sz+Math.sin(a)*r,rr(.8,2.4),.1,rr(.3,.8),pick([0xff6a20,0xc04a18,0xff8a30]))}
     L.flame(sx,G+5,sz,9,0xff4a10,.45,0,[R(),0,0,0]);glow(sx,G+6,sz,10,0xff5a20,.35);L.fume(sx+2,G+8,sz,1.6,1,.6)
     for(let x=120;x<170;x+=2)box(x,G+.08,-386,2,.08,1.6,0x3a302a);for(const s of[-.5,.5])box(145,G+.15,-386+s,50,.08,.1,0x5a5048)
     for(let k=0;k<3;k++){const wx=150+k*4.5;box(wx,G+1.1,-386,3.6,1.6,1.8,0x2a2a2e);box(wx,G+.4,-386,3,.6,1.4,DARK)}
     L.mbox(167,G+1.6,-386,2.4,2,2,0x3a3430,[4,60,.1,0],[-40,0,0,0])}
    // gas lamps and the works' people walking the street at the gate
    for(const [x,z] of[[64,-440],[64,-420],[64,-400],[64,-380],[64,-362],[108,-366],[108,-447],[214,-392]])gasLamp(x,z,4.8)
    for(let k=0;k<12;k++){const m=R();L.person(rr(60,74),G,rr(-440,-360),m<.6?1:m<.75?6:5,{len:rr(10,40),dir:[0,1],yaw:0})}
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // THE RETORT — refinery columns and flare stacks south of tower E (x 218..300, z -466..-396).
  {
    flat(216,-467,300,-395,G+.03,0x1c1a19)
    const cols=[[236,-455,3.4,46],[248,-452,2.6,38],[260,-458,3.8,54],[276,-450,2.4,34],[288,-460,3,42]]
    for(const [x,z,r,h] of cols){
      cyl(x,G,z,r,h,12,0x3a3c40,false,r,[[h*.25,.35,0x5a5048],[h*.5,.35,0x5a5048],[h*.75,.35,0x5a5048]]);dome(x,G+h,z,r,r*.6,12,0x46484c)
      solid(x,G+h/2,z,r*2,h,r*2)
      for(let y=G+8;y<G+h;y+=9){cyl(x,y,z,r+1.1,.18,12,0x2a2622,true,r+1.1)
        for(let k=0;k<12;k+=3){const a=k/12*6.283;box(x+Math.cos(a)*(r+1),y+.5,z+Math.sin(a)*(r+1),.06,1,.06,IRON)}
        if(chance(.5))glow(x+r+1,y+1.5,z,1.3,0xfff0c0,.5)}
      box(x+r+.3,G+h/2,z,.5,h,.08,IRON);L.flame(x,G+h+r*.6+.6,z,.35,0xff3020,.9,5)}
    // flare stacks: tall thin stacks with a burning tongue at the top
    for(const [x,z,h] of[[296,-410,64],[226,-404,50]]){
      lattice(x,z,2.4,2.4,G,G+h,IRON,6,.25);cyl(x,G,z,.6,h+3,8,0x3a3a40,true,.5)
      L.flame(x,G+h+5,z,3.2,0xff8a30,1.5,3,[R(),0,0,0]);L.flame(x,G+h+3.5,z,6,0xff6a20,.6,0,[R(),0,0,0]);L.flame(x,G+h+6.5,z,1.6,0xffd080,1.3,3,[R(),0,0,0])
      glow(x,G+h+4,z,14,0xff6a20,.4);L.fume(x,G+h+7,z,2.4,2,.5);for(let k=0;k<10;k++)L.flame(x,G+h+5,z,.1,0xffb060,1.5,6,[R(),6,0,0])
      solid(x,G+h/2,z,2.8,h,2.8)}
    // storage tanks and the pipe racks that tie it to the foundry
    for(const [x,z,r] of[[240,-420,7],[262,-418,6],[283,-428,6.5]]){cyl(x,G,z,r,9,16,0x3a3634,false,r,[[3,.3,0x5a4a3a],[6,.3,0x5a4a3a]]);dome(x,G+9,z,r,1.5,16,0x46423e);solid(x,G+4.5,z,r*2,9,r*2)}
    for(const y of[G+5,G+6.2])for(const z of[-436,-437.2])box(252,y,z,64,.5,.5,0x3a3632)
    for(let x=222;x<284;x+=7)box(x,G+3,-436.6,.3,6,2,IRON)
    for(const y of[G+7,G+8.2])box(170,y,-454,90,.45,.45,0x3a3632)
    for(let x=128;x<214;x+=8)box(x,G+3.8,-454,.3,7.6,.3,IRON)
    for(const [x,z] of[[230,-398],[270,-398],[300,-440]])gasLamp(x,z,5)
    for(let k=0;k<6;k++)L.person(rr(225,295),G,rr(-445,-400),pick([0,1,1,4]),{len:rr(8,20),dir:[1,0]})
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // BACK LANE — the street behind the north tower row (z -552..-526): terraces and washing.
  {
    for(const [x0,x1] of[[-205,-135],[-125,-45],[-30,85],[125,165],[178,215]]){
      const F=frame(0,-546,0,1);row(F,-x1,-x0,7,{shacks:.45,shops:.2})   // u runs along -x
    }
    quad([-210,G+.04,-546],[220,G+.04,-546],[220,G+.04,-528],[-210,G+.04,-528],COBBLE)
    for(let x=-200;x<212;x+=rr(18,26))gasLamp(x,chance(.5)?-544:-530)
    for(let x=-198;x<210;x+=rr(5,10))if(chance(.5))washLine([x,G+rr(6.5,7.5),-546.4],[x+rr(-2,2),G+rr(9,12),-527],.5)
    for(let k=0;k<18;k++){const m=R();L.person(rr(-200,210),G,rr(-543,-531),m<.55?1:m<.65?6:m<.8?5:0,{len:rr(10,30),dir:[1,0],yaw:1.57})}
    for(const x of[-160,-85,40,150])brazier(x,-536,G,3)
    for(const x of[-190,-60,100,200])cart(x,-532,1)
    // the backs of towers B..E: sheds stacked up their north faces
    climb(frame(-117,-516.2,0,-1),-28,28,5);climb(frame(-8,-515.2,0,-1),-36,36,6);climb(frame(123,-522.2,0,-1),-40,40,5)
  }
  // fumes rising over the pour
  function fumeRow(x,y,z){for(let k=0;k<3;k++)L.fume(x+rr(-3,3),y+rr(0,2),z+rr(-3,3),1.6,2,.8)}
  // a cylinder in the motion mesh (the ladle)
  function cylM(x,y,z,r,h,n,col,A,B){for(let k=0;k<n;k++){const a=k/n*6.283,b=(k+1)/n*6.283
    L.mquad([x+Math.cos(a)*r*.8,y,z+Math.sin(a)*r*.8],[x+Math.cos(b)*r*.8,y,z+Math.sin(b)*r*.8],[x+Math.cos(b)*r,y+h,z+Math.sin(b)*r],[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r],dim(col,.8+.2*Math.cos(a)),A,B)}}
}
