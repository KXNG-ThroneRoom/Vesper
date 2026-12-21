// Vesper — r7-labour: how the floor works. Labour transit and goods movement in the Undercity.
//   Paternosters   three chains of open cars that never stop, up tower faces from the floor to
//                  the mid levels: the Cut (tower X1's north face, by Heap Wharf), the Yard (tower
//                  B's west face), the Halt (tower C's south face, beside the Shift Halt).
//   Inclines       the Heap funicular (a counterbalanced pair on a trestle over the shacks, winding
//                  house on top) and the Back Lane ascensor up to tower C's back.
//   Cranes         a steam slewing crane at Heap Wharf, an overhead travelling crane in the Yard,
//                  a wall jib on tower B's ledge, a derrick at the Halt goods patch, a tall jib at
//                  the works stockyard. Loads lag the slew and sway.
//   Conveyors      the works stockyard: ore belt to the blast furnace skip, coal belt to a bucket
//                  elevator, and a high gallery belt from its head to the furnace throat.
//   Floor traffic  horse drays, handcarts, rickshaws and motorcycles with sidecars on lane loops
//                  (Long Street, the Yard, Back Lane; the Cut Lane by the canal; porters' beats in
//                  the Courts and round Rag Fair). GPU time tables, right-hand traffic.
// The canal (src/canal.js) is built in the same pass. Draw calls: 2 (static batch: quads + halos)
// + 1 movers + 1 lights/smoke + 1 water = 5. Collision: proxy boxes joined to world.cast after the
// Undercity's, so the facade, smoke and cloth surveys never see any of this.
import * as T from 'three'
import {assemble} from './batch.js'
import {createWorld} from './collision.js'
import {ink} from './life.js'
import {collector,kit,path,track,spread,trackTexture,objTexture,moversMesh,lightsMesh,figure,horse,K,LIMB,rng,dim} from './labour-kit.js'
import {canal,waterMesh,CANAL} from './canal.js'

const G=-325
export const LABOUR={stats:null,routes:[],foot:[],solids:[],sound:[]}

export function labour(scene,u,world){
  const t0=(globalThis.performance??Date).now()
  const M=collector();M.object([K.STATIC,0,0,0])            // object 0: things that never move
  const tracks=[],solids=[],plan={routes:[],foot:[],water:null,sound:[]}
  const reg=tr=>{tr.row=tracks.length*2;tracks.push(tr);return tr}
  const R=rng(70713)
  // the ground under a point: the first solid below (the Heap's steps, a roof), else the floor
  const a=new T.Vector3(),b=new T.Vector3()
  const ground=(x,z,top)=>{if(!world)return G;a.set(x,top,z);b.set(x,G-.5,z);const h=world.cast(a,b,.05);return h?Math.max(G,top+(G-.5-top)*h.t):G}
  const now=()=>(globalThis.performance??Date).now(),ph={}
  const g=assemble(draw=>{const D=kit(draw);let t=now();build(D,M,reg,solids,R,plan,ground);ph.build=now()-t;t=now();canal(D,M,reg,solids,R,plan);ph.canal=now()-t},u,'BUILDING')
  ph.static=now()-t0-ph.build-ph.canal
  g.name='labour';scene.add(g)
  const data=M.take()
  // uniforms inherit from u (not a copy): the light grids are added to u after this runs
  const uni=Object.assign(Object.create(u),{labTrack:{value:trackTexture(tracks)},labObj:{value:objTexture(data.objs)},
    canalLock:{value:new T.Vector4(CANAL.lockPeriod,CANAL.lockPhase,CANAL.lockDwell,0)},
    canalLevels:{value:new T.Vector2(CANAL.WL1,CANAL.WL2)},canalLockX:{value:new T.Vector2(...CANAL.lock)}})
  const moving=new T.Group();moving.name='labour-life'
  moving.add(moversMesh(data,uni))
  if(data.lights.length)moving.add(lightsMesh(data,uni))
  ink(moving)
  if(plan.water)moving.add(waterMesh(plan.water,uni))
  scene.add(moving)
  if(world)solidify(world,solids)
  LABOUR.routes=plan.routes;LABOUR.foot=plan.foot;LABOUR.solids=solids;LABOUR.sound=plan.sound
  const ms=(globalThis.performance??Date).now()-t0
  LABOUR.stats={ms,phases:ph,verts:data.P.length/3,objects:data.objs.length/3,lights:data.lights.length,tracks:tracks.length,solids:solids.length}
  return {group:g,life:moving,solids,stats:LABOUR.stats}
}

// The labour solids join collision as a second proxy world behind a bounds test (as undercity.js).
function solidify(world,solids){
  if(!solids.length)return
  // r8: boxes flagged as hulls (7th value) count at any size; the rest pass the city's size rules.
  const plain=solids.filter(s=>!s[6]),hulls=solids.filter(s=>s[6])
  const sc=new T.Scene(),m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),plain.length)
  const mat=new T.Matrix4(),lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
  plain.forEach(([x,y,z,w,h,d],i)=>{mat.makeScale(w,h,d).setPosition(x,y,z);m.setMatrixAt(i,mat)})
  solids.forEach(([x,y,z,w,h,d])=>{
    lo[0]=Math.min(lo[0],x-w/2);lo[1]=Math.min(lo[1],y-h/2);lo[2]=Math.min(lo[2],z-d/2)
    hi[0]=Math.max(hi[0],x+w/2);hi[1]=Math.max(hi[1],y+h/2);hi[2]=Math.max(hi[2],z+d/2)})
  sc.add(m)
  const mine=createWorld(sc,{extra:hulls}).cast,prev=world.cast,still=world.still
  const near=(a,b,r)=>!(Math.max(a.x,b.x)+r<lo[0]||Math.min(a.x,b.x)-r>hi[0]||Math.max(a.y,b.y)+r<lo[1]||
    Math.min(a.y,b.y)-r>hi[1]||Math.max(a.z,b.z)+r<lo[2]||Math.min(a.z,b.z)-r>hi[2])
  const join=base=>(a,b,r)=>{const h=base(a,b,r);if(!near(a,b,r))return h
    const k=mine(a,b,r);return k&&(!h||k.t<h.t)?k:h}
  world.cast=join(prev)
  if(still)world.still=join(still)
  world.labour=mine
}

// ── palette ──────────────────────────────────────────────────────────────────────────────────────
const IRON=0x23252c,DARK=0x0f1014,WOOD=0x3a2a1e,PLANK=0x4a3524,OAK=0x5a4028,BRICK=0x46291f
const SOOT=0x15121a,LAMP=0xffd785,COAL=0x141416,ORE=0x5a2e20
const PAINT=[0x2a3a2c,0x3a2420,0x22303a,0x4a3a22,0x2e2a30,0x5a2a22]

function build(D,M,reg,solids,R,plan,ground){
  const rr=(a,b)=>a+(b-a)*R(),pick=a=>a[Math.floor(R()*a.length)],chance=p=>R()<p
  const solid=(x,y,z,w,h,d,hull=0)=>solids.push(hull?[x,y,z,w,h,d,1]:[x,y,z,w,h,d])
  const foot=(label,x,y,z,w,h,d)=>plan.foot.push([label,x,y,z,w,h,d])
  const sound=(kind,x,y,z,k=1)=>plan.sound.push([kind,x,y,z,k])
  // a lit lantern box: four lit faces and a lid
  function lantern(x,y,z,s=.36,col=LAMP){
    const h=s*.7
    for(const [n,p,q] of[[[0,0,1],[-1,1],[1,1]],[[0,0,-1],[-1,-1],[1,-1]],[[1,0,0],[1,-1],[1,1]],[[-1,0,0],[-1,-1],[-1,1]]])
      D.oq([x+p[0]*s/2,y,z+p[1]*s/2],[x+q[0]*s/2,y,z+q[1]*s/2],[x+q[0]*s/2,y+h,z+q[1]*s/2],[x+p[0]*s/2,y+h,z+p[1]*s/2],n,col,true)
    D.box(x,y+h+.05,z,s*1.3,.1,s*1.3,SOOT)}
  const pool=(x,z,y,r=3.2)=>D.oq([x-r,y+.07,z],[x,y+.07,z-r],[x+r,y+.07,z],[x,y+.07,z+r],[0,1,0],0x5c3a1d,-1.2)
  function lamp(x,z,h=4.4,y=G,glowR=5){
    D.box(x,y+.2,z,.4,.4,.4,SOOT);D.box(x,y+h/2,z,.12,h,.12,0x15121a);D.box(x,y+h-.6,z,.45,.07,.07,0x15121a)
    lantern(x,y+h-.1,z,.4);D.glow(x,y+h+.1,z,glowR,0xff9a48,.55);pool(x,z,y)}
  const lit=(a,b,c,d,n,col=0xf0c27a)=>D.oq(a,b,c,d,n,col,true)

  // ══════════════════════════════════════════════════════════════════════════════════════════════
  // PATERNOSTERS. A chain of open cars on the face of a tower: up on one side, over the top
  // sheave, down the other, round the pit. Cars never stop; you step on as one comes level.
  // (x, z) a point on the wall, (nx, nz) its outward normal; y1 the top landing; stops between.
  function paternoster(name,x,z,nx,nz,y1,stops,lobby=6.6){
    const tx=nz,tz=-nx                    // along the wall; the chain's outward axis is (nx, nz)
    const y0=G+1.4,H=y1-y0,r=1.25,out=1.05,P=2*H+2*Math.PI*r
    const bx=x+nx*out,bz=z+nz*out
    const W=(u,y,t)=>[x+tx*u+nx*t,y,z+tz*u+nz*t]    // u along the wall, t out from it
    const wb=(u,y,t,du,h,dt,col)=>{const p=W(u,y,t);D.box(p[0],p[1]+h/2,p[2],Math.abs(tx)*du+Math.abs(nx)*dt,h,Math.abs(tz)*du+Math.abs(nz)*dt,col)}
    // the shaft: four corner stanchions, girts at the back, diagonal bracing on the sides, a
    // sheet back plate on the wall, the chains
    for(const u of[-2.6,2.6])for(const t of[.15,2.25])wb(u,y0-1.6,t,.22,H+5.2,.22,IRON)
    for(let y=y0+3;y<y1+3;y+=3){wb(0,y,.15,5.4,.12,.12,IRON);for(const u of[-2.6,2.6])wb(u,y,1.2,.12,.12,2.2,IRON)}
    for(const u of[-2.6,2.6])for(let y=y0-1;y<y1;y+=6){D.beam(W(u,y,.2),W(u,y+6,2.2),.08,IRON);D.beam(W(u,y+6,.2),W(u,y,2.2),.08,IRON)}
    wb(0,y0-1.6,.06,5.3,H+5.2,.1,0x2a2622)
    for(const u of[-r,r])wb(u,y0-1.2,.35,.1,H+2.6,.1,0x1a1a1e)
    // head house: a lit lantern room over the top sheave, a red lamp on its roof
    wb(0,y1+1.6,1.2,6,3.4,2.8,0x2a2622);wb(0,y1+5,1.2,6.4,.3,3.2,SOOT)
    lit(W(-1.8,y1+2.2,2.62),W(1.8,y1+2.2,2.62),W(1.8,y1+4,2.62),W(-1.8,y1+4,2.62),[nx,0,nz],0xe8b46a)
    D.glow(...W(0,y1+5.6,1.2),2.4,0xff4030,.6);D.glow(...W(0,y1+3.2,2.65),5,0xffb060,.4)
    // the pit and head sheaves turn with the chain
    const rate=.3/1.2
    for(const yy of[y1,y0]){const c=W(0,yy,.4)
      M.object([K.SPIN,rate*(yy===y1?1:-1),Math.abs(tx)>.5?1:0,0],[c[0],c[1],c[2],0])
      const p=(rad,ang)=>W(Math.cos(ang)*rad,yy+Math.sin(ang)*rad,.4)
      for(let k=0;k<12;k++){const a=k/12*6.2832,b=(k+1)/12*6.2832
        M.quad(p(1.1,a),p(1.4,a),p(1.4,b),p(1.1,b),0x4a3a2c)
        if(k%3===0)M.beam(p(.1,a),p(1.1,a),.1,0x3a2e24)}
      M.use(0)}
    // landings: a plank stage with a rail, lit doors into the tower, a lamp
    for(const ys of[y0,...stops,y1]){
      const ground0=ys===y0
      if(ground0){// a stepped lobby on the floor; a queue along the wall
        wb(0,G,2.3+(lobby-2.3)/2,9,1.4,lobby-2.3,0x3a3530)
        for(let k=0;k<4;k++)wb(5.5+k*.35,G,2.3+(lobby-2.3)/2,.35,1.4-k*.35,lobby-2.3,0x4a4540)
        for(let i=0;i<5;i++){const p=W(rr(-3.5,3.5),G+1.4,rr(2.9,lobby-.5));figure(M,p[0],p[1],p[2],Math.atan2(-nz,-nx)+rr(-.5,.5),'stand',R)}
        for(let i=0;i<5;i++){const p=W(7.4+i*.7,G,rr(1.2,2.4));figure(M,p[0],p[1],p[2],Math.atan2(-tz,-tx)+rr(-.4,.4),'stand',R)}
        const q=W(0,0,lobby);pool(q[0],q[2],G,3.6)
        solid(...W(0,G+.7,2.3+(lobby-2.3)/2),Math.abs(tx)*9+Math.abs(nx)*(lobby-2.3),1.4,Math.abs(tz)*9+Math.abs(nz)*(lobby-2.3))
      }else{
        wb(0,ys-.25,3.2,6.6,.25,2,PLANK)
        for(const u of[-3.2,3.2])wb(u,ys,4.1,.08,1.05,.08,IRON)
        wb(0,ys+1,4.15,6.5,.06,.06,IRON)
        const p=W(rr(-2.5,-1.8),ys,3.5);figure(M,p[0],p[1],p[2],Math.atan2(nz,nx),'stand',R)}
      lit(W(-3.6,ys,.2),W(-2.9,ys,.2),W(-2.9,ys+2.2,.2),W(-3.6,ys+2.2,.2),[nx,0,nz],0xd8a86a)
      lit(W(2.9,ys,.2),W(3.6,ys,.2),W(3.6,ys+2.2,.2),W(2.9,ys+2.2,.2),[nx,0,nz],0xd8a86a)
      const lp=W(0,ys+2.6,ground0?lobby-.6:3.9);lantern(lp[0],lp[1],lp[2],.34);D.glow(lp[0],lp[1]+.2,lp[2],ys===y1?6:4.5,0xffa858,.5)
    }
    const env=W(0,(y0+y1)/2+1,1.35);solid(env[0],env[1],env[2],Math.abs(tx)*6+Math.abs(nx)*2.6,H+6,Math.abs(tz)*6+Math.abs(nz)*2.6)
    for(const ys of stops){const s=W(0,ys-.15,3.2);solid(s[0],s[1],s[2],Math.abs(tx)*6.6+Math.abs(nx)*2,.5,Math.abs(tz)*6.6+Math.abs(nz)*2)}
    foot('paternoster-'+name,env[0],env[1],env[2],Math.abs(tx)*6.6+Math.abs(nx)*(lobby+.4),H+7,Math.abs(tz)*6.6+Math.abs(nz)*(lobby+.4))
    // the cars: open-fronted oak boxes, a lamp in each roof; riders step in at the landings
    const n=Math.round(P/2.6),landD=[0,...stops.map(s=>s-y0),H]
    for(let i=0;i<n;i++){
      const ph=i/n
      M.object([K.CHAIN,ph,P/.3,-1],[bx,y0,bz,H],[tx,tz,r,0])
      const col=i%7===3?0x4a2e20:OAK
      M.box(-1,1,0,.08,-.75,.75,dim(col,.8))
      M.box(-1,1,2.2,2.3,-.75,.75,dim(col,.7))
      M.box(-1,1,0,2.3,-.75,-.68,col)
      M.box(-1,-.93,0,2.3,-.75,.75,dim(col,.9));M.box(.93,1,0,2.3,-.75,.75,dim(col,.9))
      M.box(-1,1,-.12,.08,.62,.75,dim(col,.75))
      M.pane([0,0,1.4]);M.box(-.5,.5,1.45,1.95,-.67,-.65,0xd8a86a);M.pane(null)
      M.light([0,2.05,0,.55],0xffc070,.9)
      if(chance(.45)){
        const up=chance(.6),a=Math.floor(R()*(landD.length-1)),b=a+1+Math.floor(R()*(landD.length-1-a))
        const d0=up?landD[a]:H+Math.PI*r+(H-landD[b]),d1=up?landD[b]:H+Math.PI*r+(H-landD[a])
        const k=1+(chance(.35)?1:0)
        for(let j=0;j<k;j++){M.object([K.CHAIN,ph,P/.3,d0],[bx,y0,bz,H],[tx,tz,r,d1])
          figure(M,k>1?(j?.42:-.42):rr(-.3,.3),.08,rr(-.25,.05),Math.PI/2+rr(-.3,.3),'stand',R)}
      }
    }
    M.use(0)
    sound('chain',x+nx*1.2,G+3,z+nz*1.2)
  }
  paternoster('cut',-70,-600.1,0,-1,-215,[-296,-269,-242],5.4)
  paternoster('yard',-148.8,-495,-1,0,-205,[-293,-262,-233])
  paternoster('halt',12,-444.2,0,1,-235,[-300,-272])

  // ══════════════════════════════════════════════════════════════════════════════════════════════
  // INCLINES. Two cars on parallel rails, tied by one cable over the winding sheave: as one
  // climbs the other comes down. The car bodies are stepped so their floors stay level.
  // (x0,y0,z0) the foot of the centre line at rail level; heading (hx,hz); run horizontal metres;
  // slope dy/dx; lat half the spacing of the two tracks.
  function incline(name,x0,y0,z0,hx,hz,run,slope,o){
    const {lat=1.3,len=5,wid=2.1,period=96,dwell=.12,bents=4,house=true,topLen=5.5,botLen=5.5}=o
    const rx=-hz,rz=hx
    const at=(s,l,dy=0)=>[x0+hx*s+rx*l,y0+s*slope+dy,z0+hz*s+rz*l]
    const gy=p=>ground(p[0],p[2],p[1]-.5)
    // trestle bents down to whatever lies below, stringers, sleepers, rails, cable rollers
    for(let s=0;s<=run+.01;s+=bents){const y=y0+s*slope-.3
      for(const l of[-lat-1.25,lat+1.25]){const p=at(s,l,-.3),g0=gy(p)
        if(y-g0>.3){D.box(p[0],(y+g0)/2,p[2],.24,y-g0,.24,WOOD)
          if(y-g0>4&&l>0)for(let yy=g0+2.5;yy<y-1.5;yy+=3.2)D.beam(at(s,-lat-1.25,yy-y),at(s,lat+1.25,yy-y+1.6),.1,WOOD)}}
      D.beam(at(s,-lat-1.35,-.35),at(s,lat+1.35,-.35),.22,WOOD)}
    for(const l of[-lat-1.25,-lat+.9,lat-.9,lat+1.25])D.beam(at(-.6,l,-.15),at(run+.6,l,-.15),.24,0x2e241c)
    for(let s=0;s<run;s+=.7)for(const l of[-lat,lat])D.beam(at(s,l-.9,-.02),at(s,l+.9,-.02),.12,0x2a221a)
    for(const l of[-lat-.72,-lat+.72,lat-.72,lat+.72])D.beam(at(-.6,l,.08),at(run+.6,l,.08),.07,0x55504a)
    for(let s=1;s<run;s+=3)for(const l of[-lat,lat])D.box(...at(s,l,.12),.3,.12,.18,0x3a3a40)
    for(const l of[-lat,lat])D.beam(at(-1,l,.22),at(run+1,l,.22),.04,0x0e0e10)
    for(let s=3;s<run-2;s+=9){const p=at(s,lat+1.6,1.6);D.box(p[0],p[1]-.8,p[2],.1,1.9,.1,SOOT);lantern(p[0],p[1]+.1,p[2],.3);D.glow(p[0],p[1]+.3,p[2],3.6,0xffa050,.5)}
    // the stations: a roofed stage at each end, a lit booth, a lamp
    for(const top of[false,true]){
      const s=top?run:0,L=top?topLen:botLen,c=top?run+L/2-1.2:-L/2+1.2
      const base=at(c,0),y=y0+s*slope-.4,W2=2*lat+4
      const sx=Math.abs(hx)*L+Math.abs(rx)*W2,sz=Math.abs(hz)*L+Math.abs(rz)*W2
      D.box(base[0],y-.15,base[2],sx,.3,sz,PLANK)
      const g0=gy([base[0],y,base[2]])
      for(const i of[-1,1])for(const j of[-1,1]){const p=[base[0]+hx*i*(L/2-.3)+rx*j*(W2/2-.3),0,base[2]+hz*i*(L/2-.3)+rz*j*(W2/2-.3)]
        const gg=gy([p[0],y,p[2]]);if(y-gg>.4)D.box(p[0],(y+gg)/2-.15,p[2],.3,y-gg-.3,.3,WOOD)
        D.box(p[0],y+1.6,p[2],.16,3.2,.16,IRON)}
      D.box(base[0],y+3.3,base[2],sx+.6,.16,sz+.6,pick([0x4a3a30,0x3c4044,0x5a4030]))
      const bp=[base[0]+rx*(W2/2-.9),y,base[2]+rz*(W2/2-.9)]
      D.box(bp[0],y+1.1,bp[2],1.4,2.2,1.4,0x3a2a1e)
      lit([bp[0]-rx*.72-hx*.5,y+1,bp[2]-rz*.72-hz*.5],[bp[0]-rx*.72+hx*.5,y+1,bp[2]-rz*.72+hz*.5],[bp[0]-rx*.72+hx*.5,y+1.7,bp[2]-rz*.72+hz*.5],[bp[0]-rx*.72-hx*.5,y+1.7,bp[2]-rz*.72-hz*.5],[-rx,0,-rz])
      lantern(base[0],y+2.8,base[2],.4);D.glow(base[0],y+3,base[2],6,0xffa858,.55)
      if(y-g0<1.5)pool(base[0],base[2],y,3)
      for(let i=0;i<(top?3:5);i++){const f=rr(-.35,.35)*L,q=at(c+f,rr(-lat,lat))
        figure(M,q[0],y+.05,q[2],Math.atan2(hz,hx)+(top?Math.PI:0)+rr(-.6,.6),'stand',R)}
      solid(base[0],y,base[2],sx,.6,sz)
      if(y-g0>.4)solid(base[0],(y+g0)/2,base[2],sx*.9,y-g0,sz*.9)
    }
    // the winding house behind the top station: brick, a stack, the sheave turning in its face
    if(house){const c=run+topLen-1.2+3,h=[x0+hx*c,y0+run*slope-.4,z0+hz*c],w=Math.abs(hx)*6+Math.abs(rx)*(2*lat+5),d=Math.abs(hz)*6+Math.abs(rz)*(2*lat+5)
      const g0=gy([h[0],h[1],h[2]])
      if(h[1]-g0>.3)D.box(h[0],(h[1]+g0)/2,h[2],w*.9,h[1]-g0,d*.9,0x2e2622)
      D.box(h[0],h[1]+2.4,h[2],w,4.8,d,BRICK);D.box(h[0],h[1]+5,h[2],w+.6,.4,d+.6,SOOT)
      D.box(h[0]+rx*2,h[1]+8,h[2]+rz*2,.9,6,.9,dim(BRICK,.8))
      const wf=(l,y)=>[h[0]-hx*3.02+rx*l,h[1]+y,h[2]-hz*3.02+rz*l]
      for(const l of[-1.4,1.4])lit(wf(l-.6,.8),wf(l+.6,.8),wf(l+.6,2.6),wf(l-.6,2.6),[-hx,0,-hz],0xe8a85a)
      solid(h[0],(h[1]+5.2+g0)/2,h[2],w,h[1]+5.2-g0,d)
      const sc=[h[0]-hx*3.1,h[1]+3.7,h[2]-hz*3.1];M.object([K.SPIN,.9,Math.abs(hx)>.5?1:0,0],[sc[0],sc[1],sc[2],0])
      const P=(rad,an)=>[sc[0]+rx*Math.cos(an)*rad,sc[1]+Math.sin(an)*rad,sc[2]+rz*Math.cos(an)*rad]
      for(let k=0;k<12;k++){const a=k/12*6.2832,b=(k+1)/12*6.2832
        M.quad(P(1.1,a),P(1.4,a),P(1.4,b),P(1.1,b),0x5a4a3a);if(k%3===0)M.beam(P(.1,a),P(1.1,a),.1,0x4a3a2c)}
      M.use(0);D.glow(h[0],h[1]+5.6,h[2],2.4,0xff4030,.5)
      sound('winch',h[0],h[1]+2,h[2])}
    foot('incline-'+name,x0+hx*run/2,y0+run*slope/2,z0+hz*run/2,Math.abs(hx)*(run+10)+Math.abs(rx)*(2*lat+3),run*slope+8,Math.abs(hz)*(run+10)+Math.abs(rz)*(2*lat+3))
    for(let s=0;s<run;s+=4){const p=at(s+2,0,-.4);solid(p[0],p[1],p[2],Math.abs(hx)*4+Math.abs(rx)*(2*lat+2.6),.7,Math.abs(hz)*4+Math.abs(rz)*(2*lat+2.6))}
    // the cars: each on its own rails; the floors step with the slope
    for(const car of[0,1]){
      M.object([K.INCLINE,car,period,dwell],[x0,y0,z0,run],[hx,hz,slope,car?lat:-lat])
      const steps=3,sl=len/steps,col=car?0x5a2a22:0x2a3a2c
      for(let k=0;k<steps;k++){const a=-len/2+k*sl,b=a+sl,fy=(a+sl/2)*slope+.35
        M.box(a,b,fy,fy+.12,-wid/2,wid/2,0x3a2e24)
        M.box(a,b,fy+2.3,fy+2.42,-wid/2-.08,wid/2+.08,dim(col,.7))
        for(const s of[-1,1]){M.box(a,b,fy+.12,fy+1.05,s*wid/2-.06,s*wid/2+.06,col)
          M.pane([0,0,1.3]);M.box(a+.15,b-.15,fy+1.1,fy+1.9,s*wid/2-.07,s*wid/2+.07,0xe0b070);M.pane(null)
          M.box(a,b,fy+1.95,fy+2.3,s*wid/2-.06,s*wid/2+.06,col)}
        if(k<steps-1)M.box(b-.06,b+.06,fy+.12,fy+sl*slope+2.42,-wid/2,wid/2,dim(col,.85))
        if(chance(.7))figure(M,a+sl/2+rr(-.3,.3),fy+.12,rr(-.5,.5),(car?Math.PI:0)+rr(-.4,.4),chance(.5)?'sit':'stand',R)}
      for(const e of[-1,1]){const fy=e*(len/2-sl/2)*slope+.35;M.box(e*len/2-.06,e*len/2+.06,fy,fy+2.42,-wid/2,wid/2,dim(col,.8))}
      M.box(-len/2,len/2,-len/2*slope*.5-.1,-len/2*slope*.5+.3,-wid/2+.15,wid/2-.15,DARK)
      for(const s of[-len/2+.6,len/2-.6])for(const l of[-.72,.72])M.box(s-.25,s+.25,s*slope-.1,s*slope+.35,l-.08,l+.08,0x1a1a1e)
      M.light([len/2+.1,len/2*slope+1.7,0,.5],0xffd090,1.1,[1,0,0,0]);M.light([-len/2-.1,-len/2*slope+1.7,0,.45],0xffb060,.9,[1,0,0,0])
    }
    M.use(0)
  }
  // The Heap: from the foot street up the south face, over the shacks, to a station on the top.
  incline('heap',44,G+6.2,-559,0,-1,36,3.3/6.4,{lat:1.35,len:5,period:104,dwell:.13})
  // Back Lane: the ascensor up tower C's back to its high gallery.
  incline('backlane',31,G+.4,-531.2,0,1,12.8,1.42,{lat:1.15,len:2.6,wid:1.8,period:58,dwell:.2,bents:2,house:false,topLen:2.6,botLen:4.5})

  // ══════════════════════════════════════════════════════════════════════════════════════════════
  // CRANES. A slewing crane: pivot, jib radius, tip height, its two headings, the hoist drop.
  function slewCrane(name,px,py,pz,o){
    const {R:rad,tip,a0,a1,drop,period=64,phase=R(),load='crate',base=true,kind='steam',post=0}=o
    if(base){D.cyl(px,py,pz,1.6,1.1,10,0x3a3530,true);D.cyl(px,py+1.1,pz,1.3,.5,10,IRON,true)
      solid(px,py+(1.6+post)/2,pz,3.2,1.6+post,3.2)}
    if(post)D.lattice(px,pz,1.8,1.8,py+1.6,py+1.6+post,IRON,3,.22)
    const sy=py+1.6+post,ty=tip-sy
    // the slewing superstructure (local: +x along the jib)
    M.object([K.SLEW,period,phase,a0],[px,sy,pz,a1])
    if(kind==='steam'){
      M.box(-2.6,1.2,0,2.6,-1.3,1.3,0x2e2a26);M.box(-2.8,1.4,2.6,2.8,-1.45,1.45,SOOT)
      M.box(-1.9,-1.4,2.8,4.6,-.25,.25,0x1a1a1e)
      M.pane([0,0,1.6]);M.box(1.18,1.22,.9,1.9,-.6,.6,0xe8a85a);M.pane(null)
      M.box(-3.6,-2.6,0,2,-1.1,1.1,0x3a3a40)
      figure(M,.5,0,.7,0,'stand',R)
      M.light([-1.65,4.8,0,.4],0x000000,.7,[3,8,.9,0]);M.light([-1.65,4.8,0,.4],0x000000,.7,[3,8,.9,.5])
    }else{
      M.box(-1.2,1,0,1.6,-.9,.9,0x3a2a1e);M.box(-2.2,-1.2,0,1.4,-.8,.8,0x3a3a40)
      M.pane([0,0,1.4]);M.box(.98,1.02,.6,1.3,-.4,.4,0xe0a860);M.pane(null)}
    // jib: two lattice chords from the house to the tip, a tie back to an A-frame
    const ch=(f,s)=>[.6+(rad-.6)*f,.7+(ty-.7)*f,s*(.5-.35*f)]
    const n=Math.max(3,Math.round(rad/1.8))
    for(const s of[-1,1]){M.beam(ch(0,s),ch(1,s),.16,IRON)
      const top=f=>{const p=ch(f,s);return[p[0],p[1]+.9*(1-f)+.12,p[2]]}
      M.beam(top(0),top(1),.1,IRON)
      for(let k=0;k<n;k++)M.beam(ch(k/n,s),top((k+1)/n),.06,IRON)}
    for(const s of[-1,1])M.beam([-.2,.8,s*.6],[0,4.4,0],.14,dim(IRON,.9))
    M.beam([0,4.4,0],[rad,ty+.15,0],.05,0x1a1a1e);M.beam([0,4.4,0],[-3.1,2,0],.05,0x1a1a1e)
    M.box(rad-.3,rad+.3,ty-.3,ty+.25,-.3,.3,IRON)
    M.light([rad-.2,ty+.4,0,.5],0xffc070,.7)
    // hook block, then the load, then the rope from tip to hook
    M.object([K.HOOK,period,phase,a0],[px,sy,pz,a1],[rad,tip,drop,0]);M.box(-.25,.25,-.6,0,-.18,.18,0x3a3a40);M.box(-.05,.05,-.85,-.6,-.05,.05,0x55504a)
    M.object([K.HOOK,period,phase,a0],[px,sy,pz,a1],[rad,tip,drop,1])
    for(const s of[-1,1])M.beam([s*.6,-.95,0],[0,-.1,0],.03,0x2a2622)
    if(load==='coal'){M.box(-.8,.8,-2.1,-.95,-.65,.65,0x3a2e26);M.box(-.7,.7,-.95,-.75,-.55,.55,COAL)}
    else if(load==='steel'){for(let k=0;k<4;k++)M.box(-2.6,2.6,-1.3+k*.1,-1.2+k*.1,-.5+k*.22,-.32+k*.22,0x3a3c42)}
    else{M.box(-.7,.7,-2.2,-.95,-.6,.6,pick([0x4a3524,0x5a4028,0x3d4a44]));M.box(-.72,.72,-1.7,-1.6,-.62,.62,0x2a221a)}
    M.object([K.ROPE,period,phase,a0],[px,sy,pz,a1],[rad,tip,drop,0])
    for(const s of[-.12,.12]){M.quad([s-.025,0,0],[s+.025,0,0],[s+.025,1,0],[s-.025,1,0],0x0c0c0e);M.quad([s,0,-.025],[s,0,.025],[s,1,.025],[s,1,-.025],0x0c0c0e)}
    M.use(0)
    foot('crane-'+name,px,(py+tip)/2,pz,rad*2+2,tip-py+3,rad*2+2)
    sound('winch',px,sy+2,pz)
  }
  // Heap Wharf: coal from the moored barge on the east quay to the staithe heap on the south quay
  slewCrane('wharf',-40,G+1.3,-610.8,{R:11.8,tip:G+15,a0:Math.atan2(-11.8,-1),a1:-Math.PI,drop:11.6,period:70,load:'coal'})
  // the Halt goods patch: a timber derrick between the crate stack and the dray bay
  slewCrane('halt',22,G,-428,{R:7.5,tip:G+11,a0:3.06,a1:.9,drop:7.6,period:52,load:'crate',kind:'derrick'})
  // the works stockyard: a tall jib on a lattice tower over the ore heap and the wagon road
  slewCrane('works',244,G,-385,{R:13,tip:G+30,a0:1.3,a1:3.05,drop:25.6,period:80,load:'steel',post:16})
  // a jib on tower B's ledge above the Yard: crates come up forty metres on one rope
  {const wx=-148.8,wy=G+44,wz=-470
   D.box(wx-1.7,wy-.3,wz,3.4,.6,6,0x2a2622);D.box(wx-3.35,wy+.55,wz,.1,1.1,6,IRON)
   for(const s of[-2.6,2.6])D.beam([wx-.1,wy-4,wz+s],[wx-3,wy-.5,wz+s],.18,IRON)
   lit([wx-.06,wy,wz-1],[wx-.06,wy,wz+1],[wx-.06,wy+2.4,wz+1],[wx-.06,wy+2.4,wz-1],[-1,0,0],0xd8a86a)
   lantern(wx-2.8,wy+1.3,wz+2.4,.34);D.glow(wx-2.8,wy+1.5,wz+2.4,4,0xffa050,.5)
   figure(M,wx-1.2,wy,wz-1.8,Math.PI,'stand',R);figure(M,wx-2.2,wy,wz+1.2,Math.PI+.4,'stand',R)
   solid(wx-1.7,wy+.3,wz,3.4,1.8,6)
   slewCrane('ledge',wx-.9,wy-1.6,wz-2,{R:5.5,tip:wy+5.5,a0:Math.PI-.75,a1:Math.PI+.55,drop:46,period:96,load:'crate',base:false,kind:'derrick'})}

  // The Yard: an overhead travelling crane over the timber and crate stacks (travels along z).
  {const x0=-218,x1=-192,z0=-520,z1=-462,yr=G+12,travel=34,span=x1-x0,period=88
   for(const x of[x0,x1]){D.box(x,G+.15,(z0+z1)/2,.6,.3,z1-z0+4,0x3a3530);D.box(x,yr-.3,(z0+z1)/2,.5,.5,z1-z0+4,IRON)
     for(let z=z0-2;z<=z1+2;z+=7.5){D.box(x,(G+yr)/2,z,.45,yr-G,.45,IRON);D.beam([x,G+.3,z],[x,yr-1,z+3.7],.14,IRON)
       // r8: collision is the trestle as drawn (post and brace), not a wall: the bays stay open
       solid(x,(G+yr)/2,z,.6,yr-G,.6,1)
       for(let k=0;k<6;k++){const ya=G+.3+(yr-1.3-G)*k/6,yb=G+.3+(yr-1.3-G)*(k+1)/6,za=z+3.7*k/6,zb=z+3.7*(k+1)/6
         solid(x,(ya+yb)/2,(za+zb)/2,.4,yb-ya+.2,zb-za+.2,1)}}
     solid(x,yr-.3,(z0+z1)/2,.7,.7,z1-z0+4,1)}
   const bz=z0+2,xm=(x0+x1)/2,ph=R(),Cc=[span*.55,9.6,1,0]
   M.object([K.GANTRY,period,ph,0],[xm,yr+.9,bz,travel],Cc)
   for(const dz of[-.8,.8])M.box(x0-.6,x1+.6,yr,yr+1.1,bz+dz-.25,bz+dz+.25,0x3a3428)
   for(const x of[x0,x1])M.box(x-.7,x+.7,yr-.2,yr+1.3,bz-1.6,bz+1.6,0x2e2a24)
   M.box(x1-3,x1-.8,yr-2.6,yr,bz+.9,bz+2.4,0x2e2a26);M.pane([0,0,1.5]);M.box(x1-2.8,x1-1,yr-1.9,yr-.9,bz+2.38,bz+2.42,0xe8b46a);M.pane(null)
   M.light([x1-1.9,yr-.4,bz+2.5,.6],0xffc070,.8);M.light([x0+1,yr+1.5,bz,.45],0xff5040,.9)
   M.object([K.GANTRY,period,ph,1],[xm,yr+.9,bz,travel],Cc)
   M.box(xm-1.3,xm+1.3,yr+1.1,yr+2.2,bz-1.1,bz+1.1,0x4a3a24);M.box(xm-.5,xm+.5,yr+1.1,yr+1.6,bz-1.2,bz+1.2,0x2a2a2e)
   M.object([K.GANTRY,period,ph,2],[xm,yr+.9,bz,travel],Cc);M.box(-.3,.3,-.6,0,-.2,.2,0x3a3a40)
   M.object([K.GANTRY,period,ph,2],[xm,yr+.9,bz,travel],[...Cc.slice(0,3),1])
   for(let k=0;k<6;k++)M.box(-1.6,1.6,-1.7+k*.13,-1.58+k*.13,-.5+(k%2)*.2,.3+(k%2)*.2,pick([0x6a5a40,0x5a4a34,0x7a6a4a]))
   for(const s of[-1,1])M.beam([s*1.4,-1.1,0],[0,-.1,0],.03,0x1a1a1a)
   M.object([K.GANTRY,period,ph,3],[xm,yr+.9,bz,travel],Cc)
   for(const s of[-.15,.15]){M.quad([s-.025,0,0],[s+.025,0,0],[s+.025,1,0],[s-.025,1,0],0x0c0c0e);M.quad([s,0,-.025],[s,0,.025],[s,1,.025],[s,1,-.025],0x0c0c0e)}
   M.use(0)
   // the stacks under it: timber, crates, steel; men
   for(let z=z0+4;z<z1-3;z+=rr(6,9)){const x=rr(x0+4,x1-4),kind=R()
     if(kind<.4){const n=2+Math.floor(R()*4);for(let k=0;k<n;k++)D.box(x,G+.25+k*.42,z,rr(4,6),.38,1.3,pick([0x6a5a40,0x5a4a34,0x7a6a4a]));solid(x,G+n*.21+.05,z,5,n*.42+.1,1.4)}
     else if(kind<.75){for(let k=0;k<5;k++)D.box(x+rr(-1.2,1.2),G+.45+(k>2?.9:0),z+rr(-.8,.8),.9,.9,.9,pick([0x4a3524,0x5a4028,0x3a2c22,0x3d4a44]));solid(x,G+.9,z,3.4,1.8,2.6)}
     else{for(let k=0;k<4;k++)D.box(x,G+.12+k*.2,z,7,.18,.5+k*.1,0x3a3c42);solid(x,G+.4,z,7,.8,.9)}}
   for(let i=0;i<8;i++)figure(M,rr(x0+2,x1-2),G,rr(z0+2,z1-2),R()*6.28,'stand',R)
   for(const [x,z] of[[x0+1.5,z0+1],[x1-1.5,z1-1],[x0+1.5,z1-1]])lamp(x,z,5.5)
   foot('yard-gantry',xm,G+8,(z0+z1)/2,span+3,16,z1-z0+6)
   sound('winch',xm,G+10,(z0+z1)/2)}

  // ══════════════════════════════════════════════════════════════════════════════════════════════
  // THE STOCKYARD (works): ore and coal heaps, belts, a bucket elevator, a gallery to the furnace.
  function belt(a,b,o={}){
    const {w=.9,items='coal',speed=.9,hood=false,legs=true}=o
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],L=Math.hypot(...d),u=d.map(v=>v/L)
    const hl=Math.hypot(u[0],u[2]),sx=-u[2]/hl,sz=u[0]/hl
    const P=(f,s,dy=0)=>[a[0]+d[0]*f+sx*s,a[1]+d[1]*f+dy,a[2]+d[2]*f+sz*s]
    D.oq(P(0,-w/2,-.02),P(1,-w/2,-.02),P(1,w/2,-.02),P(0,w/2,-.02),[0,1,0],0x16161a)
    for(const s of[-w/2-.15,w/2+.15]){D.beam(P(0,s,-.1),P(1,s,-.1),.22,0x2e2a26);D.beam(P(0,s,.55),P(1,s,.55),.06,IRON)}
    for(let f=0;f<=1;f+=1.2/L)D.beam(P(f,-w/2,-.14),P(f,w/2,-.14),.09,0x3a3a40)
    if(legs)for(let f=0;f<=1.001;f+=4/L){const p=P(f,0,-.2);if(p[1]-G>.6){for(const s of[-w/2-.15,w/2+.15]){const q=P(f,s,-.2);D.box(q[0],(q[1]+G)/2,q[2],.2,q[1]-G,.2,IRON)}}}
    if(hood)for(let f=0;f<1;f+=2/L){const f2=Math.min(1,f+2/L),col=pick([0x4a3a30,0x3c4044,0x55453a])
      D.oq(P(f,-w/2-.4,1.7),P(f2,-w/2-.4,1.7),P(f2,0,2.2),P(f,0,2.2),[0,1,0],col)
      D.oq(P(f,w/2+.4,1.7),P(f2,w/2+.4,1.7),P(f2,0,2.2),P(f,0,2.2),[0,1,0],col)
      for(const s of[-w/2-.4,w/2+.4])D.beam(P(f,s,0),P(f,s,1.7),.08,IRON)}
    const n=Math.round(L/.55)
    for(let i=0;i<n;i++){M.object([K.BELT,speed,(i+R()*.3)/n,L],[a[0],a[1]+.05,a[2],0],[u[0],u[1],u[2],0])
      const s=rr(.18,.34),col=items==='ore'?pick([ORE,0x6a3a28,0x4a2a1e]):pick([COAL,0x1c1c20,0x101012])
      M.box(-s,s,0,s*rr(.6,1),-s*.9,s*.9,col)}
    M.use(0)
    sound('belt',(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,.6)
  }
  function heap(x,z,r,h,col){for(let k=0;k<6;k++){const rk=r*(1-k/6),hk=h/6;D.cyl(x+rr(-.3,.3),G+k*hk,z+rr(-.3,.3),rk,hk,12,dim(col,.85+.05*k),k===5,rk*.8)}
    for(let k=0;k<14;k++){const a=R()*6.28,d=rr(.5,r);D.box(x+Math.cos(a)*d,G+(1-d/r)*h+.1,z+Math.sin(a)*d,rr(.3,.8),.2,rr(.3,.8),dim(col,rr(.8,1.2)))}
    solid(x,G+h/2,z,r*1.3,h,r*1.3)}
  {
    heap(240,-356,7.5,6,0x4a2a1e)
    heap(252,-375,6,5,0x1a1a1e)
    D.box(233,G+.6,-364,2.6,1.2,2.6,0x2e2a26);belt([233,G+1.25,-364],[214.5,G+4.6,-403],{items:'ore',speed:.8})
    D.box(214,G+2.3,-404.5,2.8,4.6,2.8,0x2e2a26);D.box(214,G+4.9,-404.5,3.2,.4,3.2,SOOT);solid(214,G+2.5,-404.5,2.8,5,2.8)
    D.box(246,G+.5,-376,2.2,1,2.2,0x2e2a26);belt([246,G+1.1,-376],[230.4,G+1.6,-382],{items:'coal',speed:.8})
    {const ex=229,ez=-382,eh=23
     D.lattice(ex,ez,2.6,2.6,G,G+eh,IRON,3,.22);D.box(ex,G+eh/2,ez-1.25,2.5,eh,.1,0x3a3530);D.box(ex-1.25,G+eh/2,ez,.1,eh,2.5,0x3a3530)
     D.box(ex,G+eh+1.4,ez,3.6,2.8,3.6,0x2e2a26);D.box(ex,G+eh+2.95,ez,4,.3,4,SOOT);solid(ex,G+(eh+3)/2,ez,3.6,eh+3,3.6)
     D.glow(ex,G+eh+3.5,ez,2.4,0xff4030,.5);lantern(ex-1.9,G+eh+.6,ez+1.9,.3);D.glow(ex-1.9,G+eh+.8,ez+1.9,4,0xffa050,.5)
     const H=eh-1,r=.55,P=2*H+2*Math.PI*r,n=Math.round(P/.9)
     for(let i=0;i<n;i++){M.object([K.CHAIN,i/n,P/.7,-1],[ex,G+.6,ez+.4,H],[1,0,r,0])
       M.box(-.4,.4,0,.35,-.3,.3,0x3a3a40);if(i%2===0)M.box(-.32,.32,.3,.42,-.25,.25,COAL)}
     M.use(0);sound('chain',ex,G+3,ez)
     belt([ex-.6,G+eh+1,ez-.8],[203.5,G+35.6,-409],{items:'coal',speed:.9,hood:true,legs:false})
     for(const f of[.35,.7]){const x=ex-.6+(203.5-ex+.6)*f,y=G+eh+1+(35.6-eh-1)*f,z=ez-.8+(-409-ez+.8)*f
       for(const s of[-1,1])D.box(x+s*.8,(y+G)/2,z-s*.6,.3,y-G,.3,IRON)
       for(let yy=G+4;yy<y-2;yy+=5)D.beam([x-.8,yy,z+.6],[x+.8,yy+4,z-.6],.12,IRON)
       solid(x,(y+G)/2,z,2,y-G,2)}}
    for(let i=0;i<7;i++)figure(M,rr(232,250),G,rr(-368,-350)+(i%2?-24:0),R()*6.28,'stand',R)
    for(const [x,z] of[[226,-366],[257,-362],[236,-392]])lamp(x,z,5.2)
    foot('stockyard',236,G+18,-380,56,40,62)
  }

  // ══════════════════════════════════════════════════════════════════════════════════════════════
  // FLOOR TRAFFIC. Each lane loop is one closed path (right-hand traffic, no crossings); every
  // vehicle on it shares one time table. Turnarounds are bulbs round an island.
  const fleets=[]
  // Long Street, the Yard and Back Lane: one loop.
  {const p=path(-164,G,-427.5,0)
   p.to(-52.5,-427.5).uturn(5,4.5)
   p.to(-158,-432.5).turn(3,-Math.PI/2).to(-161,-452)
   p.turn(10,1.318).turn(10,-1.318).to(-176,-535.4).turn(3,-Math.PI/2)
   p.to(200,-538.4).uturn(3.2,4.5)
   p.to(-179,-541.6).turn(3,Math.PI/2).to(-182,-474)
   p.turn(10,1.318).turn(10,-1.318).to(-167,-430.5).turn(3,Math.PI/2)
   const tr=reg(track(p.pts,{v:2.1,aLat:.5,dwell:[[-120,-538.4,5],[60,-541.6,6]]}))
   fleets.push([tr,'long',['dray','cart','rickshaw','moto','dray','cart','rickshaw','cart','moto','dray','rickshaw','cart','dray','moto','cart','rickshaw','dray','cart','rickshaw','moto','cart','dray','rickshaw','cart']])
   D.box(-48,G+.35,-430,3.2,.7,1.2,0x3a3530);D.oq([-49.5,G+.71,-430.5],[-46.5,G+.71,-430.5],[-46.5,G+.71,-429.5],[-49.5,G+.71,-429.5],[0,1,0],0x1a2026)
   solid(-48,G+.35,-430,3.2,.7,1.2);lamp(-48,-431.2,4.6)}
  // the Cut Lane, along the canal from the gap west of the lock to the Cut paternoster
  {const p=path(-298,G,-604.6,0)
   p.to(-88,-604.6).uturn(2.6,2.6)
   p.to(-298,-607.2).uturn(2.6,2.6)
   const tr=reg(track(p.pts,{v:1.9,aLat:.5,dwell:[[-120,-604.6,9]]}))
   fleets.push([tr,'cut',['coal','cart','coal','cart','rickshaw','coal','cart','moto']])}
  // porters' handcarts: short out-and-back beats in the Courts, along Rag Fair
  for(const [x0,x1,z,n] of[[-322,-252,-421,2],[-240,-176,-421,2],[-322,-252,-404.5,2],[-240,-176,-404.5,1],[-97,-22,-411.8,3]]){
    const p=path(x0,G,z+.7,0);p.to(x1,z+.7).uturn(1.4,.7);p.to(x0,z-.7).uturn(1.4,.7)
    fleets.push([reg(track(p.pts,{v:1.3,aLat:.35,vMin:.2})),'beat',Array(n).fill('cart')])}
  {const p=path(-6.3,G,-412,Math.PI/2);p.to(-6.3,-343).uturn(1.4,.7);p.to(-7.7,-412).uturn(1.4,.7)
   fleets.push([reg(track(p.pts,{v:1.3,aLat:.35,vMin:.2})),'beat',['cart','cart']])}

  for(const [tr,name,types] of fleets){
    const items=types.map(t=>({type:t,len:LEN[t]}))
    const placed=spread(tr,items,R,{gap:name==='beat'?[3,6]:[2.4,4],slack:name==='beat'?[3,6]:[1,1.8]})
    for(const v of placed)vehicle(M,tr,v,R)
    plan.routes.push({name,tr,pts:tr.pts,L:tr.L,T:tr.T,count:placed.length,types:placed.map(v=>v.type),phases:placed.map(v=>v.phase),lens:placed.map(v=>v.len)})
  }
  M.use(0)
}
// overall lengths (centred on each vehicle's reference point), for spacing on the loops
const LEN={dray:8.4,coal:7.8,cart:3.7,rickshaw:4.6,moto:2.4}

// ── vehicles ─────────────────────────────────────────────────────────────────────────────────────
// Local frame of a vehicle: +x forward, +y up, +z right. Each rigid part is its own object on the
// loop at an along-offset (the horse walks ahead of its dray).
function vehicle(M,tr,v,R){
  const rr=(a,b)=>a+(b-a)*R(),pick=a=>a[Math.floor(R()*a.length)]
  const A=(along,lat=0)=>M.object([K.TRACK,tr.row,v.phase,1/tr.T],[along,tr.L,lat,0])
  const t=v.type
  if(t==='dray'||t==='coal'){
    const coal=t==='coal',rear=-2.25,paint=pick(PAINT),bed=coal?2.6:3.4
    A(rear)
    for(const z of[-.82,.82]){M.limb([LIMB.WHEEL,-1.1,.62,.62]);M.wheel(-1.1,.62,z,.62,0x2a2018);M.limb([LIMB.WHEEL,1.05,.48,.48]);M.wheel(1.05,.48,z,.48,0x2a2018)}
    M.limb(null)
    M.box(-bed/2-.2,bed/2,.95,1.1,-.75,.75,PLANK)
    for(const z of[-.75,.75])M.box(-bed/2-.2,bed/2,1.1,1.55,z-.04,z+.04,paint)
    M.box(-bed/2-.24,-bed/2-.16,1.1,1.55,-.75,.75,paint);M.box(bed/2-.04,bed/2+.04,1.1,1.75,-.75,.75,paint)
    M.box(bed/2-.3,bed/2+.2,1.6,1.75,-.7,.7,OAK)
    if(coal){for(let k=0;k<7;k++){const x=-1.2+rr(0,2.2);M.box(x-.4,x+.4,1.1,1.1+rr(.35,.65),-.6+rr(0,.4),.2+rr(0,.4),pick([COAL,0x1c1c20,0x24221f]))}}
    else{const kind=R()
      if(kind<.35)for(let k=0;k<6;k++)M.prism([-1.3+(k%3)*.9,1.45,k<3?-.35:.35],.3,.75,'z',8,pick([0x4a3220,0x3a2818]),true)
      else if(kind<.7)for(let k=0;k<8;k++){const x=-1.5+(k%4)*.75,y=1.1+(k>3?.62:0);M.box(x,x+.68,y,y+.6,-.6,.6,pick([0x4a3524,0x5a4028,0x3a2c22,0x3d4a44]))}
      else for(let k=0;k<9;k++){const x=-1.5+(k%3)*.95,y=1.1+(k>5?.5:0),z=-.65+((k/3|0)%2)*.62;M.box(x,x+.85,y,y+.4,z,z+.6,0x7a6a4a)}
      if(R()<.5)M.quad([-1.7,1.9,-.8],[1.6,1.9,-.8],[1.6,1.5,-.8],[-1.7,1.5,-.8],0x2a3a2c)}
    for(const z of[-.42,.42])M.box(bed/2,bed/2+2.6,1.05,1.12,z-.04,z+.04,WOOD)
    figure(M,bed/2-.05,1.15,-.15,0,'sit',R)
    if(R()<.4)figure(M,bed/2-.05,1.15,.4,0,'sit',R)
    M.light([bed/2+.2,1.85,-.82,.3],0xffb060,1.1)
    M.light([-bed/2-.25,1.2,-.7,.16],0xff3020,.8)
    A(rear+bed/2+2.9)
    horse(M,0,0,0,R)
  }else if(t==='cart'){
    A(.3)
    const paint=pick([PLANK,0x3a3226,0x4a3a2a])
    for(const z of[-.6,.6]){M.limb([LIMB.WHEEL,.35,.42,.42]);M.wheel(.35,.42,z,.42,0x2a2018)}
    M.limb(null)
    M.box(-.55,1.25,.62,.72,-.52,.52,paint);for(const z of[-.52,.52])M.box(-.55,1.25,.72,.98,z-.03,z+.03,paint)
    M.box(1.2,1.26,.72,1.05,-.52,.52,paint)
    for(const z of[-.38,.38])M.box(-1.25,-.55,.82,.88,z-.03,z+.03,WOOD)
    M.box(-.45,-.4,.2,.62,-.04,.04,WOOD)
    const k=R()
    if(k<.4)for(let i=0;i<4;i++){const x=-.4+(i%2)*.7,y=.72+(i>1?.5:0);M.box(x,x+.6,y,y+.48,-.42,.42,pick([0x4a3524,0x5a4028,0x3d4a44]))}
    else if(k<.7)for(let i=0;i<4;i++)M.box(-.45+i*.4,-.1+i*.4,.72,1.05,-.42,.42,0x7a6a4a)
    else{M.box(-.4,1.1,.72,1.15,-.45,.45,pick([0x6a5a4a,0x4a5a6a,0x7a4a3a]));M.box(-.3,1,1.15,1.35,-.35,.35,pick([0x8a7a6a,0x5a4a3a]))}
    figure(M,-1.55,0,0,0,'push',R)
    if(R()<.35)M.light([1.15,1.3,.45,.18],0xffb060,.8)
  }else if(t==='rickshaw'){
    A(-.75)
    const paint=pick([0x5a2a22,0x2a3a2c,0x3a2a3a,0x22303a])
    for(const z of[-.72,.72]){M.limb([LIMB.WHEEL,-.1,.68,.68]);M.wheel(-.1,.68,z,.68,0x1c1a18)}
    M.limb(null)
    M.box(-.75,.45,.75,.85,-.6,.6,dim(paint,.8));M.box(-.75,-.6,.85,1.5,-.6,.6,paint)
    M.box(-.7,.1,.95,1.08,-.55,.55,0x3a2a22)
    for(const z of[-.6,.6])M.box(-.75,.2,.85,1.25,z-.04,z+.04,paint)
    // the hood, folded half up: an arc of panels behind and over the seat
    for(let k=0;k<4;k++){const a=Math.PI-k/4*2.2,b=Math.PI-(k+1)/4*2.2,P=(an,z)=>[-.45+Math.cos(an)*.6,1.25+Math.sin(an)*.6,z]
      M.quad(P(a,-.62),P(b,-.62),P(b,.62),P(a,.62),0x1a1a1c)}
    for(const z of[-.32,.32])M.box(.3,2.2,.82,.88,z-.03,z+.03,WOOD)
    figure(M,-.35,.85,0,0,'sit',R)
    figure(M,2.0,0,0,0,'pull',R)
    M.light([.5,1.6,-.62,.22],pick([0xff6040,0xffb060,0xffc070]),1)
  }else{
    // motorcycle with a sidecar on its right: frame, tank, two wheels; the tub on a third
    A(0)
    const paint=pick([0x1a1a1c,0x2a1e1a,0x22302a,0x3a2a22])
    for(const x of[-.72,.72]){M.limb([LIMB.WHEEL,x,.33,.33]);M.wheel(x,.33,0,.33,0x111113,false,.05)}
    M.limb([LIMB.WHEEL,-.1,.3,.3]);M.wheel(-.1,.3,1.0,.3,0x111113,false,.05);M.limb(null)
    M.box(-.6,.5,.45,.75,-.1,.1,paint);M.box(-.1,.45,.7,.92,-.13,.13,dim(paint,1.3))
    M.box(-.75,-.25,.62,.82,-.12,.12,0x2a2420);M.box(.5,.82,.55,1.05,-.06,.06,0x3a3a40)
    M.box(.72,.9,.95,1.0,-.35,.35,0x2a2a2e)
    M.box(-.6,.5,.38,.48,-.1,1.05,0x2a2a2e)
    M.box(-.75,.55,.35,.85,.72,1.3,dim(paint,1.15));M.box(.55,.8,.4,.7,.78,1.24,dim(paint,1.15))
    figure(M,-.25,.2,0,0,'ride',R)
    if(R()<.6)figure(M,-.25,0,1.0,0,'sit',R)
    M.light([.95,.92,0,.5],0xfff0c8,1.4,[1,0,0,0]);M.light([2.4,.06,0,1.3],0xffe0a8,.45,[2,0,0,0]);M.light([-.8,.75,0,.18],0xff2010,.9)
  }
  M.use(0)
}
