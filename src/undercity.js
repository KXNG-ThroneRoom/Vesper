import {surface,finish} from './surface.js'
// Vesper — r6-under: the Undercity, the floor of the city (y -325 to about -150).
// Old industrial brick under the towers, and a shanty town grown over it: back-to-back terraces
// with chimney pots, makeshift sheds stacked on their roofs and up the tower bases, a rag market
// under the Undercroft road, the workers' tram halt, three cage lifts carrying the shift up to
// the rich, an ironworks with a blast furnace and a casting yard, and a refinery with flare stacks.
// Nothing here moves an existing building; it fills the open floor between them.
//
// Site plan (world metres, ground y -325; see notes/r6-under.md for the full map):
//   The Courts        x -330..-168, z -441..-385  back-to-back terrace rows, courts and shanties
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
import {floorAirUniforms,floorAirUpdate} from './floor-air.js' // floor-air: the floor's drifting air reads the shared clock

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
  // feat/bump: the small solid things on the floor the courier bumps into (src/bump.js), filled at
  // build: {k:'fire'|'cart'|'barrels'|'crates'|'tub'|'slider', x,y,z, r (circle) or hx,hz (half box),
  // h height; a slider also P, ph, dx (its kind-4 slide, src/undercity-life.js)}
  props:[],
  // feat/snap: every washing line, so the courier can break it (src/snap.js): {a, b, sag, v0, v1, cord,
  // pieces:[{v0, v1, f, top}]}; v are vertex ranges in the undercity-motion mesh (cord: [v0, cord)).
  lines:[],
}

export function undercity(scene,u,world){
  if(u?.clock)Object.defineProperty(floorAirUniforms.busClock,'value',{get:()=>u.clock.value,set(){},configurable:true})
  {const before=scene.onBeforeRender;scene.onBeforeRender=function(r,s,cam,...a){if(cam?.position)floorAirUpdate(cam.position.x,cam.position.y,cam.position.z);before?.call(this,r,s,cam,...a)}} // floor-air: the glows and shafts this eye sees
  const t0=(globalThis.performance??Date).now()
  const L=lifeCollector(),solids=[]
  UNDERCITY.lifts.length=0                   // rebuilt with each city (tests build several)
  UNDERCITY.props.length=0;UNDERCITY.lines.length=0
  const floors=[]
  const g=assemble(d=>build(standOn(d,floors),L,solids),u,'BUILDING')
  g.name='undercity';scene.add(g)
  grounded(L,floors)
  const moving=new T.Group();moving.name='undercity-life'
  if(L.people.length)moving.add(peopleMesh(L,u))
  if(L.motion.P.length)moving.add(motionMesh(L,u))
  if(L.fire.length)moving.add(fireMesh(L,u))
  if(L.fumes.length)moving.add(fumesMesh(L,u))
  scene.add(moving)
  if(world)solidify(world,solids)
  const ms=(globalThis.performance??Date).now()-t0
  g.userData.stats={ms,people:L.people.length,fire:L.fire.length,fumes:L.fumes.length,motionVerts:L.motion.P.length/3,solids:solids.length}
  return {group:g,life:moving,solids,lamps:L.lamps} // r6-light: lamps = the warm-light descriptors, for the light bake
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
  const mine=createWorld(sc,{all:true}).cast,prev=world.cast,still=world.still // proxies: keep every box, however small
  const near=(a,b,r)=>!(Math.max(a.x,b.x)+r<lo[0]||Math.min(a.x,b.x)-r>hi[0]||Math.max(a.y,b.y)+r<lo[1]||
    Math.min(a.y,b.y)-r>hi[1]||Math.max(a.z,b.z)+r<lo[2]||Math.min(a.z,b.z)-r>hi[2])
  const join=base=>(a,b,r)=>{const h=base(a,b,r);if(!near(a,b,r))return h
    const k=mine(a,b,r);return k&&(!h||k.t<h.t)?k:h}
  world.cast=join(prev)
  if(still)world.still=join(still)
  world.undercity=mine
}

// ── palette ────────────────────────────────────────────────────────────────────────────────────
const BRICK=[0x3e2820,0x46291f,0x37241e,0x4c2e22,0x3f2b25,0x42261c,0x332220,0x4a3226].map(c=>surface(c,finish.brick))
const SLATE=[0x1d1f26,0x23252c,0x2a2a31,0x1b1c22,0x26282b]
const SOOT=0x141418,IRON=surface(0x23252c,finish.iron),DARK=0x0c0d11,WOOD=surface(0x35281d,finish.timber),PLANK=surface(0x4a3524,finish.timber),STONE=surface(0x4a4540,finish.masonry),CLAY=0x7a4a32
const TIN=[0x4a3a30,0x5a4030,0x3c4044,0x6a3a22,0x464a48,0x55453a,0x3a3430,0x2e3536]
const TARP=[0x2c4c52,0x5a2a2a,0x4a4a3a,0x3a2f45,0x6b5a3a,0x2a3a2c,0x552f22]
const AWN=[0x7a2e24,0x8a6a32,0x2c4c52,0x5a3a2a,0x8c7a5a,0x6b2a2e,0x3e4a2a]
const LINEN=[0x8a8478,0x6f6a64,0x9a8c76,0x5a5e66,0x7a5a50,0x8c8070,0x4e4a52,0x9a9286,0x6a3a34]
// washing: greyed whites, faded blues and reds, work browns, black (r6-under pass 2)
const CLOTH=[0x9a958a,0x8a857a,0xa8a294,0x4a5868,0x3c4a5a,0x5a6878,0x7a4a40,0x6a3a34,0x5a4636,0x6e5a44,0x56604a,0x44483c,0x2a2a2e,0x7a6e5e,0x8c6a5a,0x4e4a52]
// market fabric: patched, sun-faded, mixed
const FAB=[0x5a4a3c,0x4e4a40,0x6a5a46,0x4a3a34,0x3e4440,0x5c4438,0x6e6250,0x4a4238,0x58503e,0x3a3a3e,0x6a4a3a,0x44503f,0x3e4a50,0x7a6a52,0x5e3c32,0x50483a]
const SCRAP=[0x3a3430,0x4a3c30,0x2e3234,0x553a2a,0x3e3a36,0x5a4a3a]
const LIT=[0xd8a86a,0xe8b46a,0xd09a5a,0xf0c27a,0xe2b070,0xe0a060]
const AMBER=0xffd492,EMBER=0xff7a30,MOLTEN=0xffa040,COBBLE=0x1f1d1d,WET=0x2a2c34

// r8: every level top drawn (box tops, flat quads) as [x0,x1,z0,z1,y], so figures can be checked
// for something to stand on once the district is built.
function standOn(d,floors){
  return {...d,
    box(x,y,z,w,h,dd,c){if(w>.25&&dd>.25)floors.push([x-w/2,x+w/2,z-dd/2,z+dd/2,y+h/2]);d.box(x,y,z,w,h,dd,c)},
    quad(a,b,c,e,...r){if(a[1]===b[1]&&a[1]===c[1]&&a[1]===e[1]){const xs=[a[0],b[0],c[0],e[0]],zs=[a[2],b[2],c[2],e[2]]
      floors.push([Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs),a[1]])}
     d.quad(a,b,c,e,...r)}}
}
// A standing figure above the street (on a ledge, a walk, a platform) with nothing drawn under its
// feet within half a metre is dropped: a ring round a fire on a heap ledge can step off the edge.
// Walkers and lift riders keep their paths. The street itself (G) is always underfoot.
function grounded(L,floors){
  const CELL=8,grid=new Map(),at=(x,z)=>Math.floor(x/CELL)*4096+Math.floor(z/CELL)
  for(const f of floors)for(let x=Math.floor(f[0]/CELL);x<=Math.floor(f[1]/CELL);x++)for(let z=Math.floor(f[2]/CELL);z<=Math.floor(f[3]/CELL);z++){
    const k=x*4096+z;let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(f)}
  const keep=p=>p.len||p.lift||p.y<G+.3||(grid.get(at(p.x,p.z))||[]).some(f=>p.x>f[0]&&p.x<f[1]&&p.z>f[2]&&p.z<f[3]&&f[4]<=p.y+.3&&f[4]>=p.y-.6)
  const n=L.people.length;L.people.splice(0,n,...L.people.filter(keep))
  return n-L.people.length
}
function build({box,quad,glow},L,solids){
  let seed=60613
  const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const rr=(a,b)=>a+(b-a)*R(),pick=a=>a[Math.floor(R()*a.length)],chance=p=>R()<p
  const dim=(c,k)=>{const f=s=>Math.min(255,(c>>s&255)*k)|0;return surface(f(16)<<16|f(8)<<8|f(0),c>>>24)}
  const solid=(x,y,z,w,h,d)=>solids.push([x,y,z,w,h,d])
  // A quad facing n (front side matters only for its normal; batch quads are double sided).
  function oq(a,b,c,d,n,col,lit=false){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2]
    const m=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]
    if(m[0]*n[0]+m[1]*n[1]+m[2]*n[2]>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)
  }
  const flat=(x0,z0,x1,z1,y,c,lit=false)=>oq([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],[0,1,0],c,lit)
  // An oriented box from quads (top and four sides): base centre (x,y,z), turned by yaw, leaning
  // by `lean` metres per metre of height along its width. For the crooked things a grid can't hold.
  function obox(x,y,z,w,h,d,yaw,col,lean=0,top=true){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const P=(u,v,t)=>[x+c*(u+lean*v)-s*t,y+v,z+s*(u+lean*v)+c*t]
    const X=[-w/2,w/2],Z=[-d/2,d/2]
    if(top)oq(P(X[0],h,Z[0]),P(X[1],h,Z[0]),P(X[1],h,Z[1]),P(X[0],h,Z[1]),[0,1,0],col)
    oq(P(X[0],0,Z[1]),P(X[1],0,Z[1]),P(X[1],h,Z[1]),P(X[0],h,Z[1]),[-s,0,c],dim(col,.92))
    oq(P(X[0],0,Z[0]),P(X[1],0,Z[0]),P(X[1],h,Z[0]),P(X[0],h,Z[0]),[s,0,-c],dim(col,.8))
    oq(P(X[1],0,Z[0]),P(X[1],0,Z[1]),P(X[1],h,Z[1]),P(X[1],h,Z[0]),[c,0,s],dim(col,.86))
    oq(P(X[0],0,Z[0]),P(X[0],0,Z[1]),P(X[0],h,Z[1]),P(X[0],h,Z[0]),[-c,0,-s],dim(col,.74))
  }
  // a rotated local frame on the floor: u along yaw, t across (toward +t is "front")
  const rot=(x,z,yaw)=>{const c=Math.cos(yaw),s=Math.sin(yaw);return(u,y,t)=>[x+c*u-s*t,y,z+s*u+c*t]}
  // firelight held in the haze over a hot place: only seen from afar (src/undercity-life.js kind 7)
  const smog=(x,y,z,r,col,k)=>L.flame(x,y,z,r,col,k,7,[R(),0,0,0])
  // someone asleep on the cobbles: a blanket or a sack under them, sometimes a bottle
  function sleeper(x,z,yaw,y=G){
    obox(x,y,z,1.9,.05,.9,yaw,pick([0x3a3028,0x2e2a26,0x44382c,0x30302e,0x4a3a30]))
    L.person(x,y+.05,z,6,{yaw:yaw+(chance(.5)?0:3.14)})
    if(chance(.35)){const q=rot(x,z,yaw)(rr(-.9,.9),y,rr(.5,.8));box(q[0],y+.12,q[2],.08,.24,.08,0x2a3a2a)}
  }
  // a plank bridge with rope rails, sagging between two points (stack to stack, roof to roof)
  function bridge(a,b,sag=.35){
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),nx=-dz/l*.45,nz=dx/l*.45,N=Math.max(2,Math.round(l/1.4))
    const P=(f,o=0,up=0)=>[a[0]+dx*f+nx*o,a[1]+(b[1]-a[1])*f-sag*Math.sin(Math.PI*f)+up,a[2]+dz*f+nz*o]
    for(let i=0;i<N;i++){const f0=i/N,f1=(i+1)/N-.015,col=surface(pick([PLANK,WOOD,0x3e2e20,0x4e3a28]),finish.timber)
      oq(P(f0,-1),P(f1,-1),P(f1,1),P(f0,1),[0,1,0],col)
      for(const o of[-1,1])quad(P(f0,o,1),P(f1,o,1),P(f1,o,1.04),P(f0,o,1.04),0x1a1612)}
  }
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
  const prop=o=>UNDERCITY.props.push(o)
  function brazier(x,z,y=G,people=3){
    prop({k:'fire',x,y,z,r:.5,h:1.4})
    box(x,y+.45,z,.75,.9,.75,0x2a1c16);box(x,y+.92,z,.85,.06,.85,0x6a3a22)
    for(const [a,b] of[[-.3,-.3],[.3,-.3],[-.3,.3],[.3,.3]])box(x+a,y+.1,z+b,.08,.2,.08,IRON)
    box(x,y+.98,z,.6,.08,.6,0xffa040)
    L.flame(x,y+1.25,z,.55,0xff8a30,1.1,3,[R(),0,0,0]);L.flame(x,y+1.1,z,2.6,0xff6a20,.7,0,[R(),0,0,0])
    for(let k=0;k<3;k++)L.flame(x,y+1.2,z,.06,0xffb060,1.6,6,[R(),4+R()*2,0,0])
    glow(x,y+1.2,z,5,0xff7a30,.5);L.flame(x,y+1.5,z,6.5,0xff6a28,.3,0,[R(),0,0,0]);L.lamp(x,y+1.2,z,9,0xff8a40,1.3);pool(x,z,4,0xc86a2a)
    for(let i=0;i<people;i++){const a=i/people*6.283+R(),r=rr(1.1,1.5)
      L.person(x+Math.cos(a)*r,y,z+Math.sin(a)*r,chance(.2)?8:0,{yaw:Math.atan2(-Math.cos(a),-Math.sin(a))})}
  }
  function crates(x,z,n=3,y=G){prop({k:'crates',x,y,z,r:1,h:n>3?1.6:.9});for(let i=0;i<n;i++){const s=rr(.45,.85);box(x+rr(-.7,.7),y+s/2+(i>2?.75:0),z+rr(-.6,.6),s,s,s,pick([0x4a3524,0x5a4028,0x3a2c22,0x3d4a44,0x47331f]))}}
  function barrels(x,z,n=3,y=G){prop({k:'barrels',x,y,z,r:1.1,h:.9});for(let i=0;i<n;i++){const bx=x+rr(-.8,.8),bz=z+rr(-.8,.8);cyl(bx,y,bz,.33,.9,6,pick([0x3a2a1e,0x2a2c30,0x4a2a1a]),true)}}
  // a handcart, left where it stopped
  function cart(x,z,along=1,y=G){
    const ax=along>0;prop({k:'cart',x:x+(ax?.4:0),y,z:z+(ax?0:.4),hx:ax?1.6:.62,hz:ax?.62:1.6,h:1.4});box(x,y+.75,z,ax?2:1.2,.12,ax?1.2:2,PLANK);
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
        const su=uc+rr(-.6,.6),st=-D*rr(.2,.75),sh=rr(2,2.6);shack(F,su,e+rise*.55,st,sw,sh,sd,{stilts:rise*.6})
        // and on that, another: two and three storeys of sheet and plank above the slates
        if(chance(.45)){const s2=rr(1.9,2.4);shack(F,su+rr(-.5,.5),e+rise*.55+sh+.1,st+rr(-.3,.6),sw*rr(.7,1),s2,sd*rr(.7,1),{})
          if(chance(.35))shack(F,su+rr(-.4,.4),e+rise*.55+sh+s2+.2,st+rr(-.2,.4),sw*rr(.55,.8),rr(1.8,2.2),sd*rr(.6,.9),{})}}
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
    const mat=R(),tc=t-d/2
    // walls: corrugated sheet, planks, tarp over a frame, or a scrap patchwork
    const base=mat<.38?pick(TIN):mat<.66?surface(pick([PLANK,WOOD,0x3e2e20,0x4e3a28,0x5a4434]),finish.timber):mat<.82?pick(TARP):pick(SCRAP)
    F.b(u,y+h/2,tc,w,h,d,base)
    F.s(u,y+h/2,tc,w,h,d) // every shed is solid, small ones too (the courier walked into them)
    if(mat<.38){for(let k=-w/2+.25;k<w/2;k+=rr(.35,.6))F.r(u+k,y+.05,.06,h-.1,dim(base,.7),false,t+.02)}            // ribs of the sheet
    else if(mat<.66){for(let yy=y+.35;yy<y+h;yy+=rr(.28,.4))F.r(u,yy,w-.05,.04,dim(base,.65),false,t+.02)}         // plank seams
    // patches: tarp, a door from somewhere else, a sheet of another metal
    for(let k=0;k<1+Math.floor(R()*3);k++)if(chance(.65))F.r(u+rr(-w/3,w/3),y+rr(.1,h*.5),w*rr(.2,.5),h*rr(.25,.55),pick([...TARP,...TIN,...SCRAP]),false,t+.025+k*.004)
    // lean-to roof, overhanging and tipped, sometimes a second sheet laid crooked on top
    const tip=rr(.3,.7),rc=pick([...TIN,...TARP,...SCRAP])
    F.q([u-w/2-.25,y+h+tip,t+.45],[u+w/2+.25,y+h+tip,t+.45],[u+w/2+.25,y+h-.1,t-d-.2],[u-w/2-.25,y+h-.1,t-d-.2],rc,[F.nx,2,F.nz])
    if(chance(.4)){const a=rr(-w/2,0),b=a+rr(.8,1.6);F.q([u+a,y+h+tip+.05,t+.3],[u+b,y+h+tip+.08,t+.3],[u+b+.2,y+h+.1,t-d*.6],[u+a+.1,y+h+.05,t-d*.6],pick([...TIN,...TARP]),[F.nx,2,F.nz])}
    // windows: small, many, mostly lit (a candle, a stove); a curtained door
    const nw=w>3?2+Math.floor(R()*2):1+Math.floor(R()*2)
    for(let k=0;k<nw;k++){const ww=rr(.3,.6),wu=u+(k+.5)/nw*w-w/2+rr(-.15,.15),lit=chance(.7)
      F.r(wu,y+rr(.9,1.4),ww,rr(.3,.5),lit?pick(LIT):0x14151a,lit,t+.035)}
    if(chance(.5))F.r(u+rr(-w/3,w/3),y+.05,.75,1.7,pick(TARP),false,t+.04)
    // a stovepipe, sometimes smoking
    if(chance(.45)){const pu=u+rr(-w/3,w/3),pt=tc+rr(-d/4,d/4);F.b(pu,y+h+.8,pt,.16,1.8,.16,0x1a1a1e)
      if(chance(.35))L.fume(...F.p(pu,y+h+1.8,pt),.6,0,rr(.7,1.1))}
    if(o.stilts){for(const s of[-1,1])F.b(u+s*(w/2-.2),y-o.stilts/2,tc,.14,o.stilts,.14,WOOD)}
    // jutting out over the drop on raking struts back to the wall below
    if(o.strut){for(const s of[-1,1]){const su=u+s*(w/2-.25),a=F.p(su,y-.05,t-.1),b=F.p(su,y-o.strut,t-d+.2)
      oq(a,[a[0]+(F.nx?0:.08),a[1],a[2]+(F.nx?.08:0)],[b[0]+(F.nx?0:.08),b[1],b[2]+(F.nx?.08:0)],b,[-F.nz||0,0,F.nx||0],WOOD)}}
  }
  // Tiers of sheds clinging to a wall (frame F, face at t=0), with plank walks and ladders. Upper
  // tiers jut further out on struts; walks bridge the gaps; washing hangs off every rail.
  function climb(F,u0,u1,tiers,y=G,o={}){
    const {depth=[2.4,3.4],stepY=2.9,thin=.14}=o
    for(let k=0;k<tiers;k++){
      const sy=stepY+rr(-.25,.3),yy=y+k*stepY,narrow=k*(u1-u0)*thin/2
      let u=u0+narrow*rr(.2,.8)+rr(0,1.2),end=u1-narrow*rr(.2,.8)
      const D=rr(...depth)+(k>1?rr(0,1.2):0)
      if(k>0)F.b((u+end)/2,yy-.08,D+.55,end-u,.12,1.1,PLANK)                // the walk in front of the tier
      if(k>0)for(let pu=u+.5;pu<end;pu+=rr(2.5,4))F.b(pu,yy-sy/2,D+1,.12,sy,.12,WOOD)
      if(k>0)F.b((u+end)/2,yy+.9,D+1.05,end-u,.06,.06,WOOD)
      let made=0
      while(u<end-1.6){
        const w=rr(1.8,4);if(u+w>end)break
        if(chance(.93)){const out=k>0&&chance(.35)?rr(.4,1.3):0
          shack(F,u+w/2,yy+rr(-.1,.15),D+out,w,rr(2,sy-.1),D+out-rr(0,.5),{strut:out?rr(1.2,2.2):0});made++
          if(chance(.16))L.person(...F.p(u+w/2,yy,D+.6),chance(.5)?5:chance(.5)?8:0,{yaw:Math.atan2(F.nx,F.nz)})
          // now and then a box room built on the roof of the shed below the next tier
          if(k===tiers-1&&chance(.5))shack(F,u+w/2+rr(-.3,.3),yy+sy,D*rr(.5,.9),w*rr(.6,.9),rr(1.8,2.3),D*rr(.4,.7),{})}
        u+=w+rr(.02,.4)
      }
      if(k>0&&made){for(let n=0;n<1+(end-u0>30?1:0);n++){const lu=rr(u0+narrow,end-1);ladder(F,lu,yy-sy,yy,D+1.4)}}
      if(made)F.s((u0+u1)/2,yy+1.3,D/2,(u1-u0)-narrow*2,2.6,D)
      // washing from the walk rail out to the next post, and across the front
      if(k>0&&chance(.85)){const a=rr(u0+narrow,end-5),b=a+rr(3,6);washLine(F.p(a,yy+2.1,D+1.05),F.p(b,yy+2.2,D+1.05),.3)}
      if(k>1&&chance(.4)){const a=rr(u0+narrow,end-4),b=a+rr(2,4);washLine(F.p(a,yy+2.3,D+.2),F.p(b,yy+2.1,D+1.4),.25)}
    }
  }
  function ladder(F,u,y0,y1,t){
    F.b(u-.22,(y0+y1)/2,t,.06,y1-y0,.06,WOOD);F.b(u+.22,(y0+y1)/2,t,.06,y1-y0,.06,WOOD)
    for(let y=y0+.3;y<y1;y+=.35)F.b(u,y,t,.44,.04,.05,WOOD)
  }
  // ── washing (moves in the wind; src/undercity-life.js) ────────────────────────────────────────
  // Clothes pegged along a sagging line: shirts with sleeves, trousers by the waist, sheets,
  // vests and rags. Each piece hangs from the line and swings in the wind from its free edge.
  function washLine(a,b,sag=.4,cols=CLOTH){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],Ln=Math.hypot(dx,dz),ux=dx/Ln,uz=dz/Ln
    const P=f=>[a[0]+dx*f,a[1]+dy*f-sag*Math.sin(Math.PI*f),a[2]+dz*f]
    const N=Math.max(3,Math.round(Ln/2))
    // the cord rides in the motion mesh (kind 0, still) so a broken line can take it down with it
    const V=()=>L.motion.P.length/3,rec={a,b,sag,v0:V(),cord:0,v1:0,pieces:[]}
    for(let i=0;i<N;i++){const p=P(i/N),q=P((i+1)/N);L.mquad(p,q,[q[0],q[1]+.03,q[2]],[p[0],p[1]+.03,p[2]],0x0c0d12,[0,0,0,0],[0,0,0,0])}
    rec.cord=V();UNDERCITY.lines.push(rec)
    // a cloth panel: top-left p, top-right q (on the line), drop to hl/hr, inset of the bottom edge
    const along=(v,k)=>[v[0]+ux*k,v[1],v[2]+uz*k]
    const piece=(p,q,hl,hr,col,B,inL=0,inR=0,wt=1,top=0)=>{
      const pl=along([p[0],p[1]-hl,p[2]],inL),ql=along([q[0],q[1]-hr,q[2]],-inR)
      const A=[1,wt,R(),0],A0=[1,top,R(),0]
      L.mquad(p,q,ql,pl,col,A,B,[A0,A0,A,A0,A,A])
    }
    for(let f=rr(.03,.1);f<.95;){
      const kind=R(),c=pick(cols),s0=V()
      let w
      if(kind<.34){                                    // shirt, pegged by the tail; sleeves hang beside it
        w=rr(.5,.62);const fw=w/Ln;if(f+fw>.97)break
        const p=P(f),q=P(f+fw),B=[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,0],h=rr(.62,.78)
        piece(p,q,h,h*rr(.94,1),c,B)
        const s1=along([p[0],p[1]-h*.62,p[2]],0),s2=along([q[0],q[1]-h*.62,q[2]],0)
        // sleeves from the shoulders (at the bottom, hung upside down) dropping and splaying
        L.mquad([s1[0],s1[1]+.18,s1[2]],[s1[0],s1[1]-.02,s1[2]],along([s1[0],s1[1]-.42,s1[2]],-.16),along([s1[0],s1[1]-.36,s1[2]],-.3),dim(c,.9),[1,1,R(),0],B)
        L.mquad([s2[0],s2[1]+.18,s2[2]],[s2[0],s2[1]-.02,s2[2]],along([s2[0],s2[1]-.42,s2[2]],.16),along([s2[0],s2[1]-.36,s2[2]],.3),dim(c,.9),[1,1,R(),0],B)
      }else if(kind<.56){                              // trousers by the waistband, two legs
        w=rr(.38,.46);const fw=w/Ln;if(f+fw>.97)break
        const p=P(f),q=P(f+fw),m=P(f+fw/2),B=[m[0],m[1],m[2],0],h=rr(.85,1.05),tc=pick([0x2a2826,0x3a3430,0x44403a,0x2e3440,0x4a3e30,c])
        piece(p,q,.18,.18,tc,B,0,0,.2)
        const p2=[p[0],p[1]-.17,p[2]],m2=[m[0],m[1]-.17,m[2]],q2=[q[0],q[1]-.17,q[2]]
        piece(p2,along(m2,-.02),h,h,dim(tc,.92),B,-.03,.02,1,.2);piece(along(m2,.02),q2,h*rr(.95,1),h,dim(tc,.86),B,.02,-.03,1,.2)
      }else if(kind<.72){                              // a sheet or blanket, long and heavy
        w=rr(1.1,1.9);const fw=w/Ln;if(f+fw>.97){f+=.05;continue}
        const p=P(f),q=P(f+fw),B=[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,0],h=rr(1.1,1.8)
        piece(p,q,h,h*rr(.85,1.05),chance(.6)?pick([0x9a958a,0xa8a294,0x8a857a,0x7a6e5e]):c,B,0,0,.6)
      }else{                                           // vests, shifts, rags, socks: small and many
        w=rr(.22,.5);const fw=w/Ln;if(f+fw>.97)break
        const p=P(f),q=P(f+fw),B=[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,0],h=rr(.25,.7)
        piece(p,q,h,h*rr(.8,1.1),c,B,rr(0,.05),rr(0,.05))
      }
      if(V()>s0)rec.pieces.push({v0:s0,v1:V(),f:f+w/Ln/2,top:P(f+w/Ln/2)})
      f+=w/Ln+rr(.01,.06)
    }
    rec.v1=V()
  }
  // ── market ────────────────────────────────────────────────────────────────────────────────────
  // A stall knocked together from what was to hand: crooked poles, a sagging patched cover tipped
  // toward the aisle, goods heaped and hung, crates spilling out. (x,z) the front edge centre,
  // yaw: the stall faces +t of rot(x,z,yaw).
  function stall(x,z,yaw,o={}){
    const P=rot(x,z,yaw),w=o.w??rr(1.6,4.2),d=rr(1.2,2.4),h=rr(1.9,2.9),hb=h+rr(.2,.7),lean=rr(-.07,.07)
    const fx=Math.cos(yaw),fz=Math.sin(yaw),nx=-fz,nz=fx                 // u axis and the front normal
    const post=(u,t,hh)=>{const q=P(u,G,t);obox(q[0],G,q[2],.1,hh,.1,yaw+rr(-.1,.1),surface(pick([WOOD,0x2e2218,0x3e2e20]),finish.timber),lean+rr(-.04,.04))}
    post(-w/2,0,h);post(w/2,0,h);post(-w/2,-d,hb);post(w/2,-d,hb)
    // the counter: planks on trestles or a cart bed, a skirt of sacking to the ground
    {const q=P(rr(-.1,.1),G,-.35);obox(q[0],G+rr(.72,.9),q[2],w*rr(.85,1),.1,.7,yaw+rr(-.05,.05),surface(pick([PLANK,0x5a4030,0x3e3026]),finish.timber))
     obox(q[0],G,q[2],w*.9,rr(.7,.85),.55,yaw,pick(FAB),0,false)}
    // the cover: two or three patched panels, sagging in the middle, the front edge low
    const panels=1+Math.floor(R()*3),yf=G+h-rr(.1,.35),yb=G+hb,sag=rr(.08,.35)
    for(let i=0;i<panels;i++){const u0=-w/2-.2+(w+.4)*i/panels,u1=-w/2-.2+(w+.4)*(i+1)/panels,um=(u0+u1)/2,c=pick(FAB)
      oq(P(u0,yf,.5),P(um,yf-sag,.5),P(um,yb-sag*.6,-d-.15),P(u0,yb,-d-.15),[nx,2,nz],c)
      oq(P(um,yf-sag,.5),P(u1,yf,.5),P(u1,yb,-d-.15),P(um,yb-sag*.6,-d-.15),[nx,2,nz],dim(c,.92))
      // a valance hanging off the front, ragged
      oq(P(u0,yf,.52),P(u1,yf,.52),P(u1,yf-rr(.2,.45),.56),P(u0,yf-rr(.2,.45),.56),[nx,0,nz],dim(c,.8))
      // a patch sewn on
      if(chance(.5)){const pu=rr(u0,u1-.4),pt=rr(-d*.8,0),pw=rr(.3,.7),c2=pick(FAB);const yy=f=>yf+(yb-yf)*(-f/(d+.15))-sag*.5+.02
        oq(P(pu,yy(pt),pt),P(pu+pw,yy(pt),pt),P(pu+pw,yy(pt-.4),pt-.4),P(pu,yy(pt-.4),pt-.4),[nx,2,nz],c2)}}
    // a side sheet hung against the wind
    if(chance(.4)){const sgn=chance(.5)?-1:1,c=pick(FAB);oq(P(sgn*w/2,yf,0),P(sgn*w/2,yb,-d),P(sgn*w/2,G+rr(.3,1),-d),P(sgn*w/2,G+rr(.6,1.4),0),[sgn*fx,0,sgn*fz],c)}
    // goods heaped on the counter
    const goods=pick([[0x8a3a22,0x9a6a2a,0x5a6a2a,0x6a4a22],[0x6a6a70,0x4a4a52,0x8a7a5a,0x5a5a5e],[0x5a2a3a,0x2a4a5a,0x8a7a6a,0x6a5a3a],[0x3a2a1e,0x4a3a2e,0x6a5a4a,0x2e2a26],[0x7a5a2a,0x9a7a3a,0x5a3a1a]])
    for(let i=0;i<4+w*2;i++){const q=P(rr(-w/2+.2,w/2-.2),G,rr(-.6,-.1)),sz=rr(.15,.42);obox(q[0],G+.92,q[2],sz,rr(.1,.32),sz*rr(.7,1.2),yaw+rr(-.6,.6),pick(goods))}
    // things hung from the front rail: pans and lamps on strings, cloth and rugs that move
    const hangs=Math.floor(rr(1,w*1.6))
    for(let i=0;i<hangs;i++){const u=rr(-w/2+.1,w/2-.1),q=P(u,yf-.05,.45)
      if(chance(.55)){const hw=rr(.25,.6),c=pick([...CLOTH,...FAB]),a=P(u-hw/2,yf-.1,.45),b=P(u+hw/2,yf-.1,.45),hl=rr(.5,1.2)
        L.mquad(a,b,[b[0],b[1]-hl,b[2]],[a[0],a[1]-hl,a[2]],c,[1,1,R(),0],[q[0],q[1],q[2],0],[[1,0,R(),0],[1,0,R(),0],[1,1,R(),0],[1,0,R(),0],[1,1,R(),0],[1,1,R(),0]])}
      else{const l=rr(.2,.6);box(q[0],q[1]-l/2,q[2],.02,l,.02,0x1a1612);box(q[0],q[1]-l-.1,q[2],rr(.15,.3),rr(.12,.25),rr(.15,.3),pick([0x4a4a50,0x6a4a2a,0x3a3a3e,0x7a6a4a]))}}
    // crates, baskets and sacks spilling into the aisle
    const spill=Math.floor(rr(1,5))
    for(let i=0;i<spill;i++){const q=P(rr(-w/2-.4,w/2+.4),G,rr(.3,1.4)*(chance(.7)?1:-1)-(chance(.3)?d:0)),sz=rr(.4,.75)
      obox(q[0],G,q[2],sz,sz*rr(.6,1),sz*rr(.8,1.1),R()*3,pick([0x4a3524,0x5a4028,0x3a2c22,0x3d4a44,0x47331f,0x6a5a3a]))
      if(chance(.3))obox(q[0]+rr(-.1,.1),G+sz*.8,q[2]+rr(-.1,.1),sz*.8,sz*.6,sz*.8,R()*3,pick([0x4a3524,0x5a4028,0x6a5a3a]))}
    // a lantern under the cover
    const lp=P(rr(-w/4,w/4),yf-.35,-.2);box(lp[0],lp[1],lp[2],.24,.34,.24,0xffd785);glow(lp[0],lp[1],lp[2],2.6,0xffa858,.55)
    L.flame(lp[0],lp[1],lp[2],1.3,0xffb060,.55,0,[R(),0,0,0]);L.flame(lp[0],lp[1],lp[2],.18,0xffc880,.9,5);L.lamp(lp[0],lp[1],lp[2],8,0xffb070,1.2)
    pool(lp[0]+nx*.8,lp[2]+nz*.8,2.4,0xb07038)
    L.person(...P(rr(-w/4,w/4),G,-d*.55),chance(.3)?8:9,{yaw:Math.atan2(nx,nz)})
    for(let i=0;i<(o.crowd??2);i++)if(chance(.8))L.person(...P(rr(-w/2,w/2),G,rr(.9,2.2)),chance(.3)?1:0,
      {yaw:Math.atan2(-nx,-nz)+rr(-.6,.6),len:rr(4,9),dir:[fx,fz]})
  }
  // a seller on the ground: a blanket of goods, a crate seat
  function groundSeller(x,z,yaw){
    const P=rot(x,z,yaw);obox(x,G,z,rr(1.2,2),.03,rr(.9,1.3),yaw,pick(FAB))
    for(let i=0;i<5;i++){const q=P(rr(-.7,.7),G,rr(-.4,.4)),sz=rr(.1,.3);obox(q[0],G+.03,q[2],sz,sz*.6,sz,R()*3,pick([0x7a5a2a,0x6a6a70,0x5a2a3a,0x8a3a22,0x4a4a52]))}
    const q=P(0,G,-.9);L.person(q[0],G,q[2],8,{yaw})
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // THE COURTS — back-to-back terraces between tower A and tower 14 (north face z -384.2).
  // Rows E–W, 9.5 m deep, with 7 m streets; cross courts break them.
  // r8: tower A's wall is at z -441.4 (its pilasters stand out to -440.2), not -445: the back alley,
  // its lamps and people and the shanties up the tower were built 1-5 m inside it. The shanties now
  // climb from the pilaster fronts, a narrow back alley runs between them and the first row (about
  // 2.8 m wide in front of the deepest ground-floor sheds), and the rows came 5.5 m south, 1.5 m
  // shallower each so the south street keeps its width. Every random draw is the same as before.
  {
    const FACE=-440.2,ALLEY=[FACE+3.4,-434]      // pilaster fronts; the alley clear of the ground-floor sheds
    const rowsZ=[-434,-417.5,-401]                // front (north) faces; rows run 9.5 m to the south
    for(const zf of rowsZ){
      for(const [x0,x1] of[[-328,-292],[-287,-246],[-241,-205],[-200,-170]]){
        const F=frame(0,zf,0,-1)                  // front faces north (-z); u runs along +x
        row(F,x0,x1,9.5,{back:true,shacks:.55})
      }
    }
    // streets: cobbles, lamps, puddles, washing across, people. at(v) places a point v metres across
    // a 6 m street (v in -3..3); the back alley squeezes the same draws into its width.
    const mid=(ALLEY[0]+ALLEY[1])/2,squeeze=(ALLEY[1]-ALLEY[0])/2/3*.85
    const streets=[
      {zs:mid,z0:-441.3,z1:-434,at:v=>mid+v*squeeze,inner:false},
      {zs:-421,inner:true},{zs:-404.5,inner:true},
      {zs:-388.5,z0:-391.5,z1:-385.5,inner:false}]
    for(const {zs,z0=zs-3,z1=zs+3,at=v=>zs+v,inner} of streets){
      quad([-330,G+.04,z0],[-166,G+.04,z0],[-166,G+.04,z1],[-330,G+.04,z1],COBBLE)
      for(let x=-322;x<-170;x+=rr(16,24)){gasLamp(x,at(chance(.5)?2.4:-2.4))
        if(chance(.5))puddle(x+rr(3,8),at(rr(-1.5,1.5)),rr(1.2,2.4),rr(.8,1.4),R()*3)}
      if(inner)for(let x=-325;x<-172;x+=rr(2.5,5))if(chance(.85))
        washLine([x,G+rr(4.6,7.2),zs-3.4],[x+rr(-2.5,2.5),G+rr(4.6,7.2),zs+3.4],.35)
      // plank bridges from roof shed to roof shed over the street
      if(inner)for(let x=-322;x<-174;x+=rr(14,26)){const y0=G+rr(6.8,8.4);bridge([x,y0,zs-3.4],[x+rr(-2,2),y0+rr(-.6,.6),zs+3.4],.3)}
      for(let k=0;k<9;k++){const x=rr(-320,-175),m=R()
        L.person(x,G,at(rr(-2,2)),m<.45?1:m<.6?6:m<.8?0:5,{len:rr(6,18),dir:[1,0],yaw:m<.45?1.5708:R()*6.28})}
      for(let k=0;k<5;k++)sleeper(rr(-322,-174),at(chance(.5)?2.5:-2.5),chance(.5)?0:3.14)
    }
    // cross courts: braziers and handcarts where a row breaks
    for(const [x,z] of[[-289.5,-411.75],[-243.5,-428.25],[-202.5,-395.25],[-289.5,-395.25],[-243.5,-411.75]]){
      quad([x-2.5,G+.04,z-8.25],[x+2.5,G+.04,z-8.25],[x+2.5,G+.04,z+8.25],[x-2.5,G+.04,z+8.25],COBBLE)
      brazier(x,z+rr(-3,3),G,2+Math.floor(R()*3));if(chance(.6))cart(x+rr(-1,1),z+rr(4,7),-1)
      washLine([x-2.4,G+6.5,z-6],[x+2.4,G+6.8,z-4],.3);washLine([x-2.4,G+6.4,z+3],[x+2.4,G+6.6,z+5],.3)
    }
    // shanties up tower A's south face and tower 14's north face
    climb(frame(-280,FACE,0,1),-48,48,7)          // on the pilaster fronts, out +z: u runs toward -x (frame u = -nz,nx)
    climb(frame(-250,-384.8,0,-1),-30,30,6)
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // LONG STREET — between the north tower row and tower 15; a terrace each side.
  {
    const F1=frame(0,-436,0,1)                    // north row, front faces south (+z) at z -436
    row(F1,108,158,8,{shacks:.65,shops:.3}) ;row(F1,56,102,8,{shacks:.65,shops:.35})   // u runs along -x
    const F2=frame(0,-424,0,-1)                   // south row, front faces north, backs on tower 15
    row(F2,-158,-104,10,{shacks:.6,shops:.3})
    quad([-160,G+.04,-436],[-50,G+.04,-436],[-50,G+.04,-424],[-160,G+.04,-424],COBBLE)
    for(let x=-155;x<-55;x+=rr(14,20))gasLamp(x,chance(.5)?-434.6:-425.4)
    for(let x=-154;x<-58;x+=rr(2.5,5))if(chance(.8))washLine([x,G+rr(5,7.5),-436.3],[x+rr(-3,3),G+rr(5,7.5),-423.7],.4)
    for(let k=0;k<7;k++)sleeper(rr(-155,-60),chance(.5)?-434.8:-425.2,0)
    for(let x=-150;x<-60;x+=rr(16,28))bridge([x,G+rr(7,8.5),-436.3],[x+rr(-2,2),G+rr(7.5,9),-423.7],.4)
    for(let k=0;k<16;k++){const m=R();L.person(rr(-155,-60),G,rr(-433,-427),m<.5?1:m<.62?6:m<.75?5:0,{len:rr(8,26),dir:[1,0],yaw:1.5708})}
    brazier(-131,-430,G,4)
    // behind the north row: the alley against towers B and B2, solid with sheds
    climb(frame(-117,-463.8,0,1),-30,30,6,G,{depth:[2.4,3]})
    climb(frame(-66.5,-453.8,0,1),-12,12,5,G,{depth:[2.2,2.8]})
    // tower 15 north face above the south row's roofs, and its east face onto the market
    climb(frame(-132,-412,0,-1),-26,26,5,G+10.5,{depth:[2,2.6]})
    climb(frame(-103.8,-392,1,0),-18,18,6,G,{depth:[2.6,3.4]})
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // RAG FAIR — the market square under the Undercroft deck (x -104..4, z -412..-332).
  {
    flat(-100,-410,-10,-336,G+.04,0x23201d)
    // stall rows: aisles run roughly E-W, but nothing here was laid out with a line
    for(const z of[-402,-389,-376,-363,-350]){
      for(let x=-97;x<-17;){const w=rr(1.6,4.2),jz=rr(-.9,.9)
        if(chance(.88))stall(x+w/2,z-2.4+jz,Math.PI*0+rr(-.28,.28),{w,crowd:2})
        else if(chance(.6))groundSeller(x+w/2,z-2.2+jz,rr(-.4,.4))
        const w2=rr(1.6,4.2)
        if(chance(.8))stall(x+w2/2+rr(-.6,.6),z+2.4+rr(-.9,.9),Math.PI+rr(-.28,.28),{w:w2,crowd:1})
        else if(chance(.5))groundSeller(x+w2/2,z+2.2,Math.PI+rr(-.4,.4))
        x+=Math.max(w,w2)*rr(.75,1)+rr(-.2,1.1)
      }
      for(let x=-96;x<-18;x+=rr(4,8))if(chance(.75))washLine([x,G+rr(3.2,4.2),z-3.4],[x+rr(-3,3),G+rr(3.2,4.2),z+3.4],.45)
      // a few sleepers and slumped drunks at the ends of the rows
      if(chance(.7))sleeper(rr(-99,-94),z+rr(-1,1),rr(0,3.14));if(chance(.5))sleeper(rr(-16,-12),z+rr(-1,1),rr(0,3.14))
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
    climb(frame(4.2,-392,-1,0),-15,15,6,G,{depth:[2.2,3]})        // Belfry tower west face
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
    // r8: on the two platforms (x -19..-13.4 and -8.3..-4), not over the 4 m between them
    for(let k=0;k<26;k++){const m=R(),v=rr(0,9.9)
      L.person(v<5.6?-19+v:-8.3+v-5.6,G+1,rr(z0+2,z1-2),m<.55?1:m<.85?2:0,{len:rr(6,20),dir:[0,1],yaw:R()*6.28})}
    L.person(-14.5,G+1,-416,6);L.person(-19.5,G+1,-420,5,{yaw:1.57})
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // LIFTS — cage lifts carrying the shift up to the rich. [x, z, face n, top y, landing]
  function liftShaft(x,z,nx,nz,top,P,name){
    const w=3.6,d=3.6,y0=G,ax=x+nx*(d/2+.4),az=z+nz*(d/2+.4)
    lattice(ax,az,w,d,y0,top+4.75,IRON,5) // r8: up to the headframe's underside (it floated .75 m clear)
    solid(ax,(y0+top+4)/2,az,w+.4,top+4-y0,d+.4,1) // the lattice's hull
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
     for(let k=0;k<3;k++){const wx=150+k*4.5;prop({k:'tub',x:wx,y:G,z:-386,hx:1.8,hz:.9,h:1.9});box(wx,G+1.1,-386,3.6,1.6,1.8,0x2a2a2e);box(wx,G+.4,-386,3,.6,1.4,DARK)}
     L.mbox(167,G+1.6,-386,2.4,2,2,0x3a3430,[4,60,.1,0],[-40,0,0,0]);prop({k:'slider',x:167,y:G+.6,z:-386,hx:1.2,hz:1,h:2,P:60,ph:.1,dx:-40})}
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
      // Warm catwalk bounce from the yard side. Keep the outer faces and bases in shadow.
      const yardSide=x>260?-1:1
      L.lamp(x+yardSide*(r+1),G+h-7,z+2.5,16,0xff9144,.8*r)
      for(let y=G+8;y<G+h;y+=9){cyl(x,y,z,r+1.1,.18,12,0x2a2622,true,r+1.1)
        for(let k=0;k<12;k+=3){const a=k/12*6.283;box(x+Math.cos(a)*(r+1),y+.5,z+Math.sin(a)*(r+1),.06,1,.06,IRON)}
        if(chance(.5))glow(x+r+1,y+1.5,z,1.3,0xfff0c0,.5)}
      box(x+r+.3,G+h/2,z,.5,h,.08,IRON);L.flame(x,G+h+r*.6+.6,z,.35,0xff3020,.9,5)}
    // flare stacks: tall thin stacks with a burning tongue at the top
    for(const [x,z,h] of[[296,-410,64],[226,-404,50]]){
      lattice(x,z,2.4,2.4,G,G+h,IRON,6,.25);cyl(x,G,z,.6,h+3,8,0x3a3a40,true,.5)
      L.flame(x,G+h+5,z,3.2,0xff8a30,1.5,3,[R(),0,0,0]);L.flame(x,G+h+3.5,z,6,0xff6a20,.6,0,[R(),0,0,0]);L.flame(x,G+h+6.5,z,1.6,0xffd080,1.3,3,[R(),0,0,0])
      glow(x,G+h+4,z,14,0xff6a20,.4);L.fume(x,G+h+7,z,2.4,2,.5);for(let k=0;k<10;k++)L.flame(x,G+h+5,z,.1,0xffb060,1.5,6,[R(),6,0,0])
      solid(x,G+h/2,z,2.8,h,2.8,1)} // the lattice's hull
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
      const F=frame(0,-546,0,1);row(F,-x1,-x0,7,{shacks:.65,shops:.2})   // u runs along -x
    }
    quad([-210,G+.04,-546],[220,G+.04,-546],[220,G+.04,-528],[-210,G+.04,-528],COBBLE)
    for(let x=-200;x<212;x+=rr(18,26))gasLamp(x,chance(.5)?-544:-530)
    for(let x=-198;x<210;x+=rr(3,6))if(chance(.75))washLine([x,G+rr(5.5,7.5),-546.4],[x+rr(-3,3),G+rr(7,12),-527],.5)
    for(let k=0;k<8;k++)sleeper(rr(-200,210),chance(.5)?-544:-530,chance(.5)?0:3.14)
    for(let k=0;k<18;k++){const m=R();L.person(rr(-200,210),G,rr(-543,-531),m<.55?1:m<.65?6:m<.8?5:0,{len:rr(10,30),dir:[1,0],yaw:1.57})}
    for(const x of[-160,-85,40,150])brazier(x,-536,G,3)
    for(const x of[-190,-60,100,200])cart(x,-532,1)
    // the backs of towers B..E: sheds stacked up their north faces
    climb(frame(-117,-516.2,0,-1),-28,28,6);climb(frame(-8,-515.2,0,-1),-36,36,7);climb(frame(123,-522.2,0,-1),-40,40,6)
  }
  // ════════════════════════════════════════════════════════════════════════════════════════════
  // THE HEAP — a hill of shacks in the north yard between the Back Lane towers (x -38..92,
  // z -645..-556): rubble terraced into six steps, every step crusted with sheds, stairs cut
  // through, washing strung along the ledges, fires on the landings.
  {
    const X0=-32,X1=86,Z0=-638,Z1=-562,STEP=6.4,H=3.3,LV=6,xc=(X0+X1)/2,zc=(Z0+Z1)/2
    flat(X0-4,Z0-4,X1+4,Z1+4,G+.03,0x1c1a18)
    for(let k=0;k<LV;k++){
      const yy=G+k*H,i=k*STEP,j=(k+1)*STEP
      // the core under the next step: rubble and old brick, faced with a rough wall
      if(k<LV-1){const w=X1-X0-2*j,d=Z1-Z0-2*j;box(xc,yy+H/2,zc,w,H,d,pick([0x2e2622,0x332a24,0x2a2420]));solid(xc,yy+H/2,zc,w,H,d)
        for(let n=0;n<6;n++){const t=R();box(xc+rr(-w/2,w/2),yy+rr(.4,H-.4),t<.5?zc+(t<.25?-1:1)*d/2:zc+rr(-d/2,d/2),rr(.6,1.6),rr(.3,.9),rr(.6,1.6),pick(BRICK))}}
      const sides=[[xc,Z1-i,0,1,(X1-X0)/2-i],[xc,Z0+i,0,-1,(X1-X0)/2-i],[X1-i,zc,1,0,(Z1-Z0)/2-i],[X0+i,zc,-1,0,(Z1-Z0)/2-i]]
      // lamps on poles along each ledge: the heap seen from above is a scatter of warm points
      for(let n=0;n<10-k;n++){const t=R(),s2=sides[(R()*4)|0],F2=frame(s2[0],s2[1],s2[2],s2[3]),q=F2.p(rr(-s2[4]*.8,s2[4]*.8),0,.8)
        if(k>0||t<.5)gasLamp(q[0],q[2],rr(2.6,3.6),yy)}
      for(const [fx,fz,nx,nz,half] of sides){
        const F=frame(fx,fz,nx,nz),uMax=half-STEP*.85
        if(uMax<3)continue
        let u=-uMax,lastGap=-1e9
        while(u<uMax-1.6){
          const w=rr(1.8,3.8)
          if(k<LV-1&&u-lastGap>14&&chance(.22)){            // a stair cut up to the next step
            for(let n=0;n<8;n++){F.b(u+.7,yy+(n+.5)*H/8,-.3-n*STEP/8,1.4,H/8*(n+1),STEP/8,pick([STONE,0x3a3530,0x2e2a26]))
              F.s(u+.7,yy+(n+.5)*H/8,-.3-n*STEP/8,1.4,H/8*(n+1),STEP/8)} // the steps are solid: a stair the courier climbs
            lastGap=u;u+=1.8;continue}
          const d=rr(2.6,STEP-.6),h=rr(2.1,H-.05),jut=rr(-1.2,.6)
          if(chance(.94)){shack(F,u+w/2,yy,jut,w,h,d+jut,{strut:jut>.2&&k>0?H*.8:0})
            if(chance(.3))shack(F,u+w/2+rr(-.3,.3),yy+h+.05,-.6-rr(0,.6),w*rr(.6,.9),rr(1.8,2.3),d*rr(.5,.8),{})
            if(chance(.12))L.person(...F.p(u+w/2,yy,.7),pick([0,5,8,8]),{yaw:Math.atan2(nx,nz)})}
          u+=w+rr(.02,.35)
        }
        // the ledge in front: a footway of planks and beaten earth, washing, a fire now and then
        if(k>0)F.b(0,yy-.05,.55,2*uMax,.1,1.1,0x2a2420)
        for(let n=0;n<Math.max(1,uMax/7);n++){const a=rr(-uMax,uMax-5),b=a+rr(3,6);washLine(F.p(a,yy+2.5,.7),F.p(b,yy+2.6,.9),.3)}
        if(chance(.5)){const q=F.p(rr(-uMax*.7,uMax*.7),0,1.6);brazier(q[0],q[2],yy,2)}
        if(chance(.5)){const q=F.p(rr(-uMax,uMax),0,1.2);sleeper(q[0],q[2],nx?1.57:0,yy)}
        for(let n=0;n<2;n++){const a=rr(-uMax,uMax);ladder(F,a,yy-H,yy,.9)}
      }
    }
    // the summit: a lookout of scrap on poles, a lamp, a flag of sacking
    {const ty=G+LV*H-H;box(xc,ty+4,zc,.3,8,.3,WOOD);box(xc,ty+8.2,zc,2.4,.15,2.4,PLANK);gasLamp(xc+1,zc,2.5,ty+8.3)}
    // street fires at the foot, people coming and going
    for(const [x,z] of[[X0-3,Z1+1],[X1+3,Z1+1],[xc,Z1+3],[X0-2,zc]])brazier(x,z,G,3)
    for(let k=0;k<22;k++){const m=R();L.person(rr(X0,X1),G,Z1+rr(1,4),m<.55?1:m<.7?0:m<.85?6:5,{len:rr(8,30),dir:[1,0],yaw:1.57})}
    smog(xc,G+14,zc,46,0xff7a30,.32)
  }
  // ── glow in the haze: what the guided route sees of the floor from 300 m up ──
  smog(142,G+16,-404,52,0xff6a20,.55)          // the pour
  smog(188,G+14,-413,38,0xff5a18,.45)          // the furnace tap
  smog(296,G+70,-410,44,0xff7a28,.4);smog(226,G+56,-404,36,0xff7a28,.35)   // flares
  smog(-55,G+12,-374,48,0xffa050,.38)          // Rag Fair's lanterns and braziers
  smog(-250,G+10,-415,40,0xff8a40,.22);smog(-110,G+10,-430,40,0xffa050,.22)  // courts, Long Street
  smog(92,G+8,-383,22,0xff7a30,.35);smog(180,G+8,-372,26,0xff5018,.3)    // smithy, slag
  smog(-9,G+10,-429,24,0xffc070,.25)           // the halt
  smog(0,G+10,-537,60,0xff9a50,.18)            // Back Lane
  // fumes rising over the pour
  function fumeRow(x,y,z){for(let k=0;k<3;k++)L.fume(x+rr(-3,3),y+rr(0,2),z+rr(-3,3),1.6,2,.8)}
  // a cylinder in the motion mesh (the ladle)
  function cylM(x,y,z,r,h,n,col,A,B){for(let k=0;k<n;k++){const a=k/n*6.283,b=(k+1)/n*6.283
    L.mquad([x+Math.cos(a)*r*.8,y,z+Math.sin(a)*r*.8],[x+Math.cos(b)*r*.8,y,z+Math.sin(b)*r*.8],[x+Math.cos(b)*r,y+h,z+Math.sin(b)*r],[x+Math.cos(a)*r,y+h,z+Math.sin(a)*r],dim(col,.8+.2*Math.cos(a)),A,B)}}
}
