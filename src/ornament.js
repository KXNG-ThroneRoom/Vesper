// feat/ornament (2026-12-21): cast statuary and carved ornament on the towers.
// Added after collision is gathered (like src/details.js), so none of it can block a route; the
// few pieces big enough to land on bring their own proxy boxes, joined to world.cast the way the
// Undercity's are (a second collision world consulted after a bounds test).
import * as T from 'three'
import {civicEagle,watchOwl,grotesque,votary,finial,lantern,crest,statueMesh,ALLOY} from './statuary.js'
import {assemble} from './batch.js'
import {ledgeCorners,faceOf,openAt} from './details.js'
import {createWorld} from './collision.js'
import {district} from './district.js'
import {SENTINELS} from './sentinels.js'

// The hotel's two forward sentinels (the Jazz Cathedral, seen from the Terrace and the Loggia of
// Hours): gilt civic eagles facing the Terrace, turned a little outward, heads in profile away
// from the tower. 1.9 m to the unit: 22 m from plinth foot to wing tip.
const HOTEL_EAGLE={scale:1.9,splay:.36}
function hotelEagles(u,solids){
 const geo=civicEagle({look:1,detail:1}).geometry(),[hx,hy,hz]=district.hotel,{scale,splay}=HOTEL_EAGLE
 const items=SENTINELS.map(({side,x,y,z})=>{
  // local +X (the chest) to the Terrace (+z), splayed outward; local +Z mirrored so the head
  // turns away from the tower on both sides
  const yaw=-Math.PI/2+side*splay
  const m=new T.Matrix4().makeRotationY(yaw).multiply(new T.Matrix4().makeScale(scale,scale,side>0?-scale:scale)).setPosition(hx+x,hy+y,hz+z)
  // proxies: the die and body, and each raised wing as a slab along its arm
  const R=new T.Matrix4().makeRotationY(yaw)
  const put=(lx,ly,lz,w,h,d)=>{const p=new T.Vector3(lx,ly,lz).multiplyScalar(scale).applyMatrix4(R)
   solids.push(new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(w*scale,h*scale,d*scale)).setPosition(hx+x+p.x,hy+y+p.y,hz+z+p.z))}
  put(0,2.3,0,3.6,1.4,3.4);put(.2,4.9,0,2.2,5.2,2.2);put(.5,8,0,1.2,1.3,1)
  for(const s of [-1,1])put(-.4,8.2,s*2.6,.9,5.5,3.2)
  return {m,tint:ALLOY.gold,size:1}
 })
 const mesh=statueMesh(geo,u,items);mesh.name='hotel-eagles'
 return mesh
}

// Proxy boxes (world matrices of unit boxes) join collision without touching the city's survey.
function solidify(world,solids){
 if(!world||!solids.length)return
 const sc=new T.Scene(),m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),solids.length)
 const lo=new T.Vector3(1e9,1e9,1e9),hi=new T.Vector3(-1e9,-1e9,-1e9),c=new T.Vector3()
 solids.forEach((s,i)=>{m.setMatrixAt(i,s);for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){c.set(x,y,z).applyMatrix4(s);lo.min(c);hi.max(c)}})
 sc.add(m)
 const mine=createWorld(sc).cast,prev=world.cast,still=world.still
 const near=(a,b,r)=>!(Math.max(a.x,b.x)+r<lo.x||Math.min(a.x,b.x)-r>hi.x||Math.max(a.y,b.y)+r<lo.y||
  Math.min(a.y,b.y)-r>hi.y||Math.max(a.z,b.z)+r<lo.z||Math.min(a.z,b.z)-r>hi.z)
 const join=base=>(a,b,r)=>{const h=base(a,b,r);if(!near(a,b,r))return h
  const k=mine(a,b,r);return k&&(!h||k.t<h.t)?k:h}
 world.cast=join(prev)
 if(still)world.still=join(still)
 world.ornament=mine
}

// ── The towers ─────────────────────────────────────────────────────────────────────────────────
// Class is altitude, as everywhere in the city. Above the market (tier tops over 150 m) the
// towers belong to the rich: cast creatures on their setback corners, finials on bare crowns, a
// sunburst crest under the crown, robed votaries in pedimented niches with keystones, cornices on
// stepped brackets, carved string courses, brass lanterns. The middle storeys get carved stone
// grotesques, plainer cornices and nickel lanterns. Below -110 m only iron lanterns, sparsely.
// Everything keys off details.js's survey (the same towers, identities and free ledges), so it
// never doubles a signature: ledges a signature dressed are skipped, crowns that carry pinnacles
// or urns keep them, clock, band and rose towers keep their crown faces clear.
const ALLOYS=[ALLOY.gold,ALLOY.bronze,ALLOY.verdigris,ALLOY.nickel,ALLOY.iron] // details.js METALS order
const hash=(a,b,c=0)=>{const s=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return s-Math.floor(s)}
const scaleHex=(hex,k)=>{const f=v=>Math.min(255,Math.round(v*k));return f(hex>>16&255)<<16|f(hex>>8&255)<<8|f(hex&255)}
const lin=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255]
// Distance bands, in metres per unit of an instance's size: full sculpt near, the light one out to
// the far band, nothing beyond (a 4 m figure at 700 m is a few pixels).
const NEAR=95,FAR=900

function towerPass(survey,put,place,solids){
 const {S,towers,tids,rose}=survey,n={creatures:0,niches:0,crests:0,finials:0,lanterns:0,brackets:0,courses:0}
 const fb=(F,u,y,o,w,h,d,c,lift,fine)=>{const p=F.P(u,y,o);F.nx?put(p[0],y,p[2],d,h,w,c,lift,fine):put(p[0],y,p[2],w,h,d,c,lift,fine)}
 const yawOut=(nx,nz)=>Math.atan2(-nz,nx)
 const M=(x,y,z,yaw,s,mirror=false)=>new T.Matrix4().makeRotationY(yaw).multiply(new T.Matrix4().makeScale(s,s,mirror?-s:s)).setPosition(x,y,z)
 const solid=(x,y,z,yaw,w,h,d)=>solids.push(new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(w,h,d)).setPosition(x,y,z))
 // The largest of the given scales at which a creature's extremities (wing tips, head, tail)
 // all stand in open air: a setback can be shallow, and a wing must not pass into the tier above.
 const REACH={eagle:[[-.9,11.2,5.8],[-.9,11.2,-5.8],[0,9,4],[0,9,-4],[.8,9.6,0],[-1.8,6,3.5],[-1.8,6,-3.5]],
  owl:[[0,5.6,0],[0,3,1.1],[0,3,-1.1],[1.1,4.2,0]],grotesque:[[4.8,2.5,0],[-1.6,1.3,0],[2,3.6,1.2],[2,3.6,-1.2],[-.4,3.4,0]]}
 const fit=(kind,x,y,z,yaw,scales)=>{
  const c=Math.cos(yaw),sn=Math.sin(yaw)
  for(const s of scales)if(REACH[kind].every(([a,b,d])=>!S.inside(x+(a*c+d*sn)*s,y+b*s,z+(-a*sn+d*c)*s)))return s
  return 0
 }
 towers.forEach((tw,k)=>{
  const id=tids[k],own=id.own,alloy=ALLOYS[id.mi],tiers=tw.tiers,top=tiers[tiers.length-1]
  const stone=S.colour[top.i]&0xffffff,carve=lin(scaleHex(stone,1.9)),trim=scaleHex(stone,1.25)
  const isRose=rose&&rose.tw===tw
  // ── the signature eagles details.js left for us: civic eagles in the tower's own metal
  ;(tw.eagles||[]).forEach(([x,y,z,sx,sz],i)=>{
   const yaw=Math.atan2(-sz,sx),s=fit('eagle',x,y,z,yaw,[.8,.65,.5]);if(!s)return
   place('eagle',{m:M(x,y,z,yaw,s,i%2===1),tint:alloy,size:s})
   solid(x,y+5.5*s,z,yaw,2.4*s,11*s,2.4*s);n.creatures++
  })
  // ── corner creatures on free ledges
  // (never the crown: it carries pinnacles, urns, or the finials below)
  const rich=tiers.filter(t=>t.top>150&&t.top<660&&!tw.used?.has(t)&&t!==top).sort((a,b)=>b.top-a.top).slice(0,2)
  const mid=tiers.filter(t=>t.top>-110&&t.top<=150&&!tw.used?.has(t)&&t!==top).sort((a,b)=>b.top-a.top).slice(0,own>.4?1:0)
  const richKind=['owl','grotesque','eagle','owl','grotesque'][Math.floor(hash(own,5)*5)]
  for(const t of [...rich,...mid]){
   const cs=ledgeCorners(S,t);if(cs.length<2)continue
   const isRich=t.top>150,kind=isRich?richKind:'grotesque'
   // above the cloud deck the crowns are gilt; below it the tower's own metal, or carved stone
   const tint=isRich?(t.top>290?(own>.5?ALLOY.gold:ALLOY.brass):alloy):carve
   cs.forEach(([x,z,sx,sz],i)=>{
    const yaw=Math.atan2(-sz,sx)
    const s=fit(kind,x,t.top,z,yaw,kind==='eagle'?[.8,.65,.5]:kind==='owl'?[1.3,1.05,.8]:[1.15,.95,.75]);if(!s)return
    if(kind==='eagle'){place('eagle',{m:M(x,t.top,z,yaw,s,i%2===1),tint,size:s});solid(x,t.top+5.5*s,z,yaw,2.4*s,11*s,2.4*s)}
    else if(kind==='owl'){place('owl',{m:M(x,t.top,z,yaw,s),tint,size:s});solid(x,t.top+2.8*s,z,yaw,2*s,5.6*s,2*s)}
    else{const stoneK=!isRich;place(stoneK?'grotesque-stone':'grotesque',{m:M(x,t.top,z,yaw,s),tint,size:s})
     const c=new T.Vector3(1.3*s,0,0).applyAxisAngle(new T.Vector3(0,1,0),yaw);solid(x+c.x,t.top+1.4*s,z+c.z,yaw,4.6*s,2.8*s,1.6*s)}
    n.creatures++
   })
  }
  // ── finials on a bare crown (details puts pinnacles or urns on the others)
  if(id.crown==='none'&&top.top>40&&top.top<660&&!tw.used?.has(top)){
   for(const [x,z] of ledgeCorners(S,top)){const s=top.top>150?1.05:.8
    place('finial',{m:M(x,top.top,z,0,s),tint:top.top>290?ALLOY.gold:top.top>150?ALLOY.brass:ALLOY.bronze,size:s})
    solid(x,top.top+3.3*s,z,0,1.3*s,6.6*s,1.3*s);n.finials++}
  }
  // ── per tier: cornice and brackets, string courses, niches, crests, lanterns
  tiers.forEach((t,ti)=>{
   const H=t.top-t.bot,cls=t.top>150?'rich':t.top>-110?'mid':'poor'
   if(t.top>660||t.top<-300||H<12)return
   const fs=[0,1,2,3].map(f=>faceOf(t,f))
   const open=(F,u,y,o=10)=>openAt(S,F,u,y,o)&&!S.inside(...F.P(u,y,.3).map((v,i)=>i===1?y:v),-1,true)
   if(cls!=='poor'){
    // a deeper cornice course under the tier's cap, carried on stepped brackets
    const yc=t.top-2.1,rich=cls==='rich'
    if(fs.some(F=>open(F,0,yc))){
     put(t.x,yc,t.z,2*t.X+(rich?1.7:1.2),.5,2*t.Z+(rich?1.7:1.2),trim)
     put(t.x,yc+.33,t.z,2*t.X+(rich?1.3:.9),.16,2*t.Z+(rich?1.3:.9),rich?id.metal:trim)
     for(const F of fs){
      const step=rich?3.2:5.2
      for(let u=-F.W+1.6;u<=F.W-1.6;u+=step){
       if(!open(F,u,yc-1))continue
       // a stepped bracket: two blocks (a third, the gilt pin, on the rich); fine detail, near tiles only
       fb(F,u,yc-.5,.42,.5,.5,.84,trim,false,true);fb(F,u,yc-1.05,.22,.4,.6,.44,trim,false,true)
       if(rich)fb(F,u,yc-.25,.88,.54,.08,.12,id.metal,true,true)   // a few cm proud: lifted (batch.js)
       n.brackets++
      }
     }
    }
    // carved string courses down a tall tier
    const every=rich?24:38
    for(let y=t.top-every;y>t.bot+10;y-=every){
     if(!fs.some(F=>open(F,0,y)))continue
     put(t.x,y,t.z,2*t.X+(rich?.8:.6),rich?.5:.36,2*t.Z+(rich?.8:.6),trim)
     if(rich)put(t.x,y-.34,t.z,2*t.X+.5,.18,2*t.Z+.5,scaleHex(stone,.7))
     n.courses++
    }
   }
   if(cls==='rich'&&!isRose){
    // crown crest: on the top tier's open faces, unless a band or a clock already crowns it
    if(t===top&&id.sig!=='band'&&id.sig!=='clock'&&H>14){
     for(const F of fs){const y=t.top-11,cs=F.W>14?2:1.5;if(F.W<6||!open(F,0,y)||!open(F,0,y+6)||!open(F,-4*cs,y+2,4)||!open(F,4*cs,y+2,4))continue
      const p=F.P(0,y,.06);place('crest',{m:M(p[0],y,p[2],yawOut(F.nx,F.nz),cs),tint:t.top>290?ALLOY.gold:alloy,size:cs});n.crests++}
    }
    // niches: a pedimented aedicule with a keystone, a robed votary on its sill, lanterns flanking.
    // k sizes the whole niche to its face: 1.5 on a broad crown, 1.2 on a narrow one.
    if(H>40&&(t===top||ti===tiers.length-2)){
     const y0=t.top-30
     const cand=fs.filter(F=>F.W>9&&open(F,0,y0+6)&&open(F,0,y0+13)&&open(F,-5,y0+7,6)&&open(F,5,y0+7,6))
     cand.sort((a,b)=>hash(a.nx+own,a.nz)-hash(b.nx+own,b.nz))
     for(const F of cand.slice(0,own>.55?2:1)){
      const k=F.W>16?1.5:1.2,f=(u,y,o,w,h,d,c,l)=>fb(F,u*k,y0+y*k,o*k,w*k,h*k,d*k,c,l)
      f(0,4.8,.12,4.4,9,.24,0x0b0a0f,true)                                 // the dark of the niche
      for(const s of [-1,1]){f(s*2.55,4.9,.36,.72,9.6,.72,trim);f(s*2.55,9.8,.42,.95,.32,.86,id.metal)}
      f(0,0,.62,5.8,.5,1.24,trim);f(0,-.6,.36,3.2,.7,.72,trim)                 // sill and its console
      f(0,10.2,.5,6.4,.5,1.0,trim);f(0,10.68,.42,5.2,.46,.84,trim)              // stepped head
      f(0,10.05,.68,1.05,1.5,1.36,scaleHex(stone,2.2));f(0,10.1,1.4,.62,.9,.1,id.metal,true) // keystone, its gilt face lifted
      const p=F.P(0,y0+.25*k,.82*k),sv=1.05*k
      place('votary',{m:M(p[0],y0+.25*k,p[2],yawOut(F.nx,F.nz),sv),tint:t.top>290?ALLOY.gold:alloy,size:sv})
      for(const s2 of [-1,1]){const q=F.P(s2*3.6*k,y0+6*k,.06);place('lantern',{m:M(q[0],y0+6*k,q[2],yawOut(F.nx,F.nz),.9*k),tint:ALLOY.brass,size:.9*k});n.lanterns++}
      solid(p[0],y0+3.4*k,p[2],yawOut(F.nx,F.nz),1.8*k,6.4*k,1.8*k)
      n.niches++
     }
    }
   }
   // lanterns: nickel pairs near the corners of some middle tiers; plain iron, one face, lower down
   if(cls==='mid'&&hash(own,ti,3)<.45||cls==='poor'&&hash(own,ti,4)<.3){
    const y=t.top-(cls==='mid'?5.5:4),faces=cls==='mid'?fs:fs.slice(Math.floor(hash(own,ti)*4),Math.floor(hash(own,ti)*4)+1)
    for(const F of faces)for(const s of cls==='mid'?[-1,1]:[0]){
     const u=s*(F.W-2.6);if(F.W<4||!open(F,u,y,6))continue
     const q=F.P(u,y,.06);place('lantern',{m:M(q[0],y,q[2],yawOut(F.nx,F.nz),cls==='mid'?.9:.8),tint:cls==='mid'?ALLOY.nickel:ALLOY.iron,size:.9});n.lanterns++
    }
   }
  })
 })
 return n
}

// Boxes go to tiles of 320 m, each its own batch under a LOD that drops it beyond far metres
// from the tile's centre: the courses, cornices and niches at 1.1 km, the brackets at 520 m.
function tiled(u,boxes,far,name){
 const cells=new Map()
 for(const b of boxes){const k=Math.floor((b[0]+640)/320)+','+Math.floor((b[2]+1040)/320);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(b)}
 const out=[]
 for(const [k,list] of cells){
  const [i,j]=k.split(',').map(Number),cx=i*320-640+160,cz=j*320-1040+160
  const g=assemble(({box})=>{for(const [x,y,z,w,h,d,c,lift] of list)box(x-cx,y,z-cz,w,h,d,c,lift)},u,'BUILDING')
  const lod=new T.LOD();lod.position.set(cx,0,cz);lod.addLevel(g,0);lod.addLevel(new T.Object3D(),far)
  lod.name=name;out.push(lod)
 }
 return out
}

// Level of detail on the CPU, once per render, before the scene's matrices update: each instance
// goes to the full sculpt within NEAR*size of the camera, to the light one out to FAR*size, else
// nowhere; only those drawn are written (a few hundred matrices), so the GPU never shades a figure
// it does not show. The camera is the last one these meshes were drawn with.
function lodOnRender(group,sets){
 if(!sets.length)return
 let cam=null
 const last=new T.Vector3(1e9,0,0),p=new T.Vector3()
 for(const s of sets)for(const m of [s.hi,s.lo])m.onBeforeRender=(r,sc,c)=>{if(c.isPerspectiveCamera)cam=c}
 const write=(mesh,src,i,k,item)=>{mesh.instanceMatrix.array.set(src.instanceMatrix.array.subarray(i*16,i*16+16),k*16)
  mesh.geometry.attributes.iTint.array.set(item,k*4)}
 const base=group.updateMatrixWorld.bind(group)
 group.updateMatrixWorld=force=>{
  if(cam){
   p.copy(cam.position);if(cam.parent)cam.parent.localToWorld(p)
   if(p.distanceToSquared(last)>.25){
    last.copy(p)
    for(const s of sets){
     let h=0,l=0
     s.items.forEach((it,i)=>{const d=p.distanceTo(s.at[i]),sz=it.size??1
      const tint=s.src??=s.items.map(o=>[...o.tint,o.size??1])
      if(d<NEAR*sz)write(s.hi,s.full,i,h++,tint[i]);else if(d<FAR*sz)write(s.lo,s.full,i,l++,tint[i])})
     s.hi.count=h;s.lo.count=l
     for(const m of [s.hi,s.lo]){m.instanceMatrix.needsUpdate=true;m.geometry.attributes.iTint.needsUpdate=true}
    }
   }
  }else for(const s of sets){s.hi.count=0;s.lo.count=s.items.length}
  base(force)
 }
 // the full, uncompacted matrices to copy from
 for(const s of sets){s.full={instanceMatrix:{array:s.lo.instanceMatrix.array.slice()}}}
}

const SCULPTS={eagle:civicEagle,owl:watchOwl,grotesque,'grotesque-stone':grotesque,votary,finial,lantern,crest}
export function ornament(scene,u,world,survey){
 const t0=performance.now(),solids=[],group=new T.Group();group.name='ornament'
 if(globalThis.VESPER_ORNAMENT_MODE==='none')return group
 group.add(hotelEagles(u,solids))
 const boxes=[],placed=new Map()
 const fine=[],put=(x,y,z,w,h,d,c,lift=false,small=false)=>(small?fine:boxes).push([x,y,z,w,h,d,c,lift])
 const place=(kind,it)=>{if(!placed.has(kind))placed.set(kind,[]);placed.get(kind).push(it)}
 const stats=survey?towerPass(survey,put,place,solids):{}
 for(const t of [...tiled(u,boxes,1100,'ornament-tile'),...tiled(u,fine,520,'ornament-fine')])group.add(t)
 const mode=globalThis.VESPER_ORNAMENT_MODE||'all' // diagnostics: 'boxes' or 'statues' draws only that half
 if(mode==='statues')group.children.filter(o=>o.isLOD).forEach(o=>o.visible=false)
 const sets=[]
 if(mode!=='boxes')for(const [kind,items] of placed){
  const stone=kind==='grotesque-stone',meshes=[1,0].map(detail=>{
   const mesh=statueMesh(SCULPTS[kind]({detail}).geometry(),u,items,0,1e5,stone);mesh.name='ornament-'+kind+(detail?'-hi':'-lo')
   mesh.frustumCulled=false;mesh.count=0;group.add(mesh);return mesh})
  sets.push({items,hi:meshes[0],lo:meshes[1],at:items.map(it=>new T.Vector3().setFromMatrixPosition(it.m))})
 }
 lodOnRender(group,sets)
 scene.add(group)
 solidify(world,solids)
 group.userData.stats={ms:Math.round(performance.now()-t0),solids:solids.length,boxes:boxes.length,fine:fine.length,...stats,
  kinds:Object.fromEntries([...placed].map(([k,v])=>[k,v.length]))}
 globalThis.vesperOrnament={stats:group.userData.stats,placed:Object.fromEntries([...placed].map(([k,v])=>[k,v.map(it=>it.m.elements.slice(12,15).map(Math.round))]))}
 return group
}
