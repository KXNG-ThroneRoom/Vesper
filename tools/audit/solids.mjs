// Buried content, hidden boxes and z-fighting (r8 audit, items 2 and 3). Node only, no browser.
//   node tools/audit/solids.mjs [out=after/audit/solids]
// 1. Builds the city with architecture(), then lists
//    C: every collision box (world.occluders + Undercity proxies + labour proxies), with its source mesh;
//    V: every drawn box instance >= 1.5 m on its two shorter sides (drawn volumes, solid or not).
// 2. Detail points: instance centres of every instanced mesh, triangle centroids of every painted mesh,
//    lamp halo centres, Undercity figure roots. A point is BURIED when it lies at least MARGIN inside a
//    box of C or V that is not its own instance.
// 3. Z-fighting: painted triangles lying on a box face (same plane within 2 mm, same facing), and
//    axis-aligned box faces coplanar with another box's face over > 0.25 m2 with different colours.
// 4. Hidden boxes: drawn boxes wholly inside another drawn box (wasted, and invisible).
// Writes report.json and summary.txt, clusters on a 20 m grid with distance to the guided circuit.
import * as T from 'three'
import {writeFileSync,mkdirSync} from 'node:fs'
import {circuit} from '../../src/district.js'
const OUT=process.argv[2]||'after/audit/solids',MARGIN=.6,CELL=20
mkdirSync(OUT,{recursive:true})
const {architecture}=await import('../../src/architecture.js')
const {LABOUR}=await import('../../src/labour.js')
const scene=new T.Scene(),r=architecture(scene,{clock:{value:0}})
scene.updateMatrixWorld(true)
const si=scene.children.indexOf(r.south)
const top=o=>{let p=o;while(p.parent&&p.parent!==scene)p=p.parent;return p}
const label=o=>{const t=top(o),i=scene.children.indexOf(t);const m=[].concat(o.material)[0];const d=Object.keys(m?.defines||{}).filter(k=>!/^(BUS_PAINT|PANES|BOXES|BUILDING)$/.test(k)).join(',')
 return `#${i} ${t.name||'(unnamed)'}${o!==t?'/'+(o.name||o.geometry?.type||o.type):''}${d?' ['+d+']':''}`}
// group names that are easier to read than indices (architecture.js call order)
const known={0:'skyline',1:'levels',2:'strata',3:'gallery',4:'hotel (landmark)',5:'viaduct',6:'railway',7:'terrace',8:'heights',9:'causeways',10:'crescent',11:'hollow',12:'lyric',13:'belfry',14:'crown',15:'arcade',16:'spine',17:'life',18:'sky',19:'gondola stations',20:'depths',21:'links',22:'roads-deck',23:'civic',24:'sky-rail',26:'south skyline',27:'details (facades)'}
const nice=s=>s.replace(/^#(\d+) \(unnamed\)/,(m,i)=>known[i]?`#${i} ${known[i]}`:m)
const circ=circuit.map(p=>new T.Vector3(...p))
const toCircuit=p=>Math.round(Math.min(...circ.map(c=>c.distanceTo(new T.Vector3(...p)))))

// ---- boxes ---------------------------------------------------------------------------------------
// OBB record: centre(3), axes(9), half(3), source, solid
const M=new T.Matrix4()
function obb(m){const e=m.elements,s=[0,4,8].map(k=>Math.hypot(e[k],e[k+1],e[k+2]))
 if(s.some(v=>v<1e-6))return null
 return {c:[e[12],e[13],e[14]],ax:[0,1,2].map(k=>[e[k*4]/s[k],e[k*4+1]/s[k],e[k*4+2]/s[k]]),h:s.map(v=>v/2)}}
const drawn=[],byKey=new Map()
const key=c=>c.map(v=>Math.round(v*20)).join(',')
scene.traverse(o=>{
 if(!o.isInstancedMesh||o.geometry.type!=='BoxGeometry')return
 const src=nice(label(o)),pre=scene.children.indexOf(top(o))<=si
 const col=new T.Color()
 for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);M.premultiply(o.matrixWorld);const b=obb(M);if(!b)continue
  b.src=src;b.mesh=o;b.i=i;b.pre=pre;if(o.instanceColor){o.getColorAt(i,col);b.col=col.getHex()}
  drawn.push(b);if(pre)byKey.set(key(b.c),b)}
})
const coll=[]
{const B=r.light.occluders().boxes,nOwn=r.world.occluders.boxes.length/15
 for(let i=0;i<B.length;i+=15){const c=[B[i],B[i+1],B[i+2]],b={c,ax:[[B[i+3],B[i+4],B[i+5]],[B[i+6],B[i+7],B[i+8]],[B[i+9],B[i+10],B[i+11]]],h:[B[i+12],B[i+13],B[i+14]]}
  const k=i/15
  if(k>=nOwn)b.src='#79 undercity (collision proxy)'
  else{const d=byKey.get(key(c));b.src=d?d.src:(Math.abs(c[1]-(-38.5))<.1?'rail clearance envelope (collision.js TRACK)':'collision box (no drawn source)')}
  b.solid=true;coll.push(b)}
 for(const [x,y,z,w,h,d] of LABOUR.solids)coll.push({c:[x,y,z],ax:[[1,0,0],[0,1,0],[0,0,1]],h:[w/2,h/2,d/2],src:'#82 labour (collision proxy)',solid:true})
}
console.log('drawn boxes',drawn.length,'collision boxes',coll.length)
// spatial hash of AABBs
function hash(list){const g=new Map()
 list.forEach((b,idx)=>{const e=[0,1,2].map(k=>Math.abs(b.ax[0][k])*b.h[0]+Math.abs(b.ax[1][k])*b.h[1]+Math.abs(b.ax[2][k])*b.h[2]);b.lo=b.c.map((v,k)=>v-e[k]);b.hi=b.c.map((v,k)=>v+e[k])
  for(let x=Math.floor(b.lo[0]/CELL);x<=Math.floor(b.hi[0]/CELL);x++)for(let y=Math.floor(b.lo[1]/CELL);y<=Math.floor(b.hi[1]/CELL);y++)for(let z=Math.floor(b.lo[2]/CELL);z<=Math.floor(b.hi[2]/CELL);z++){const k=x+','+y+','+z;let a=g.get(k);if(!a)g.set(k,a=[]);a.push(idx)}})
 return p=>g.get(Math.floor(p[0]/CELL)+','+Math.floor(p[1]/CELL)+','+Math.floor(p[2]/CELL))||[]}
const qC=hash(coll),qV=hash(drawn)
// depth of p inside b (min over axes of half - |local|), negative when outside
function depth(b,p){let m=Infinity;const dx=p[0]-b.c[0],dy=p[1]-b.c[1],dz=p[2]-b.c[2]
 for(let k=0;k<3;k++){const a=b.ax[k],l=Math.abs(dx*a[0]+dy*a[1]+dz*a[2]);m=Math.min(m,b.h[k]-l)}return m}
function burier(p,self){
 let best=null
 for(const i of qC(p)){const b=coll[i];if(self&&b.c[0]===self.c[0]&&b.c[1]===self.c[1]&&b.c[2]===self.c[2])continue;const d=depth(b,p);if(d>=MARGIN&&(!best||d>best.d))best={d,b,kind:'collision'}}
 if(best)return best
 for(const i of qV(p)){const b=drawn[i];if(b===self||Math.min(...b.h)*2<1.5)continue;const d=depth(b,p);if(d>=MARGIN&&(!best||d>best.d))best={d,b,kind:'drawn'}}
 return best
}

// ---- detail points ---------------------------------------------------------------------------------
const perMesh=new Map(),cells=new Map(),buriedList=[]
function note(src,p,bur,what){
 let m=perMesh.get(src);if(!m)perMesh.set(src,m={points:0,buried:0,byBurier:{}});m.points++
 if(!bur)return
 m.buried++;const bs=bur.b.src+(bur.kind==='drawn'?' (drawn only)':'');m.byBurier[bs]=(m.byBurier[bs]||0)+1
 const k=[0,1,2].map(i=>Math.floor(p[i]/CELL)).join(',')
 let c=cells.get(k);if(!c)cells.set(k,c={n:0,src:{},burier:{},lo:[...p],hi:[...p]});c.n++;c.src[src]=(c.src[src]||0)+1;c.burier[bs]=(c.burier[bs]||0)+1
 for(let i=0;i<3;i++){c.lo[i]=Math.min(c.lo[i],p[i]);c.hi[i]=Math.max(c.hi[i],p[i])}
 if(buriedList.length<200000)buriedList.push([...p.map(v=>+v.toFixed(1)),what])
}
const v=new T.Vector3(),a=new T.Vector3(),b2=new T.Vector3(),c2=new T.Vector3()
let hiddenBoxes={},hiddenCount=0
// instanced box content: a drawn box wholly inside another drawn/collision box is hidden
for(const b of drawn){
 const corners=[];for(let s=0;s<8;s++){const p=[0,1,2].map(k=>b.c[k]+(s&1?1:-1)*b.h[0]*b.ax[0][k]+(s&2?1:-1)*b.h[1]*b.ax[1][k]+(s&4?1:-1)*b.h[2]*b.ax[2][k]);corners.push(p)}
 const bur=burier(b.c,b)
 note(b.src,b.c,bur,0)
 if(bur){ // wholly inside?
  const whole=corners.every(p=>depth(bur.b,p)>=-.02)
  if(whole){hiddenCount++;hiddenBoxes[b.src]=(hiddenBoxes[b.src]||0)+1}
 }
}
scene.traverse(o=>{
 if(!o.isMesh||o.isInstancedMesh&&o.geometry.type==='BoxGeometry')return
 const g=o.geometry,src=nice(label(o))
 if(o.isInstancedMesh){for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);M.premultiply(o.matrixWorld);v.setFromMatrixPosition(M);const p=v.toArray();note(src,p,burier(p),1)}return}
 const ib=g.isInstancedBufferGeometry
 if(ib){
  for(const [name,what] of [['centerRadius',2],['iRoot',3]]){const at=g.attributes[name];if(!at)continue
   for(let i=0;i<at.count;i++){v.set(at.getX(i),at.getY(i),at.getZ(i)).applyMatrix4(o.matrixWorld);const p=v.toArray();note(src+(name==='centerRadius'?' (lamp halos)':' (figures)'),p,burier(p),what)}}
  return
 }
 const pos=g.attributes.position;if(!pos||!g.attributes.tint)return
 const idx=g.index,nT=(idx?idx.count:pos.count)/3,stride=Math.max(1,Math.floor(nT/150000))
 for(let t=0;t<nT;t+=stride){const i0=idx?idx.getX(t*3):t*3,i1=idx?idx.getX(t*3+1):t*3+1,i2=idx?idx.getX(t*3+2):t*3+2
  a.fromBufferAttribute(pos,i0).applyMatrix4(o.matrixWorld);b2.fromBufferAttribute(pos,i1).applyMatrix4(o.matrixWorld);c2.fromBufferAttribute(pos,i2).applyMatrix4(o.matrixWorld)
  v.copy(a).add(b2).add(c2).divideScalar(3);const p=v.toArray();note(src+' (painted faces)',p,burier(p),4)}
})

// ---- z-fighting: painted triangles on box faces, and coplanar box faces --------------------------
const zf=new Map(),zfCells=new Map()
const n=new T.Vector3()
function zNote(src,p,area){let z=zf.get(src);if(!z)zf.set(src,z={tris:0,area:0});z.tris++;z.area+=area
 const k=[0,1,2].map(i=>Math.floor(p[i]/CELL)).join(',');const c=zfCells.get(k)||{n:0,area:0,src:{}};c.n++;c.area+=area;c.src[src]=(c.src[src]||0)+area;zfCells.set(k,c)}
scene.traverse(o=>{
 if(!o.isMesh||o.isInstancedMesh||!o.geometry.attributes.tint||o.geometry.isInstancedBufferGeometry)return
 const pos=o.geometry.attributes.position,src=nice(label(o))
 for(let t=0;t<pos.count;t+=3){a.fromBufferAttribute(pos,t).applyMatrix4(o.matrixWorld);b2.fromBufferAttribute(pos,t+1).applyMatrix4(o.matrixWorld);c2.fromBufferAttribute(pos,t+2).applyMatrix4(o.matrixWorld)
  n.crossVectors(b2.clone().sub(a),c2.clone().sub(a));const area=n.length()/2;if(area<.05)continue;n.normalize()
  v.copy(a).add(b2).add(c2).divideScalar(3);const p=v.toArray()
  for(const i of qV(p)){const B=drawn[i]
   for(let k=0;k<3;k++){const ax=B.ax[k],dot=n.x*ax[0]+n.y*ax[1]+n.z*ax[2];if(Math.abs(Math.abs(dot)-1)>1e-3)continue
    const dx=p[0]-B.c[0],dy=p[1]-B.c[1],dz=p[2]-B.c[2],l=dx*ax[0]+dy*ax[1]+dz*ax[2]
    if(Math.abs(Math.abs(l)-B.h[k])>.002||Math.sign(l)!==Math.sign(dot))continue
    let inFace=true;for(let j=0;j<3;j++){if(j===k)continue;const aj=B.ax[j];if(Math.abs(dx*aj[0]+dy*aj[1]+dz*aj[2])>B.h[j]-.01)inFace=false}
    if(inFace){zNote(src+' on '+B.src,p,area);k=3}
   }
  }
 }
})
// coplanar box faces (axis-aligned boxes only), different colours, overlap > .25 m2
let boxZ=0;const boxZsrc={},boxZcells=new Map()
const aligned=drawn.filter(b=>b.ax.every((a,k)=>Math.abs(Math.abs(a[k])-1)<1e-4))
const faceMap=new Map()
for(const b of aligned)for(let k=0;k<3;k++)for(const s of[-1,1]){const pl=b.c[k]+s*b.h[k];const fk=k+':'+s+':'+Math.round(pl*500);let l=faceMap.get(fk);if(!l)faceMap.set(fk,l=[]);l.push(b)}
for(const [fk,list] of faceMap){if(list.length<2)continue;const k=+fk.split(':')[0],o1=(k+1)%3,o2=(k+2)%3
 list.sort((p,q)=>(p.c[o1]-p.h[o1])-(q.c[o1]-q.h[o1]))
 for(let i=0;i<list.length;i++){const A=list[i];for(let j=i+1;j<list.length;j++){const B=list[j];if(B.c[o1]-B.h[o1]>A.c[o1]+A.h[o1])break
  if(A.col===B.col)continue
  const w1=Math.min(A.c[o1]+A.h[o1],B.c[o1]+B.h[o1])-Math.max(A.c[o1]-A.h[o1],B.c[o1]-B.h[o1]),w2=Math.min(A.c[o2]+A.h[o2],B.c[o2]+B.h[o2])-Math.max(A.c[o2]-A.h[o2],B.c[o2]-B.h[o2])
  if(w1>0&&w2>0&&w1*w2>.25){boxZ++;const s=A.src===B.src?A.src:A.src+' / '+B.src;boxZsrc[s]=(boxZsrc[s]||0)+w1*w2
   const p=A.c.map((v,q)=>q===k?v:(Math.max(A.c[q]-A.h[q],B.c[q]-B.h[q])+Math.min(A.c[q]+A.h[q],B.c[q]+B.h[q]))/2);const ck=[0,1,2].map(q=>Math.floor(p[q]/CELL)).join(',');const c=boxZcells.get(ck)||{n:0,area:0};c.n++;c.area+=w1*w2;boxZcells.set(ck,c)}}}}

// ---- clusters --------------------------------------------------------------------------------------
function clusters(cellMap,weight){
 const seen=new Set(),out=[]
 for(const k of cellMap.keys()){if(seen.has(k))continue;const st=[k],cl={cells:0,n:0,lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9],src:{},burier:{}};seen.add(k)
  while(st.length){const q=st.pop(),c=cellMap.get(q),xyz=q.split(',').map(Number);cl.cells++;cl.n+=weight(c)
   for(const [s,v] of Object.entries(c.src||{}))cl.src[s]=(cl.src[s]||0)+v
   for(const [s,v] of Object.entries(c.burier||{}))cl.burier[s]=(cl.burier[s]||0)+v
   for(let i=0;i<3;i++){cl.lo[i]=Math.min(cl.lo[i],c.lo?c.lo[i]:xyz[i]*CELL);cl.hi[i]=Math.max(cl.hi[i],c.hi?c.hi[i]:(xyz[i]+1)*CELL)}
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){const nk=(xyz[0]+dx)+','+(xyz[1]+dy)+','+(xyz[2]+dz);if(cellMap.has(nk)&&!seen.has(nk)){seen.add(nk);st.push(nk)}}}
  cl.lo=cl.lo.map(Math.round);cl.hi=cl.hi.map(Math.round);cl.centre=cl.lo.map((v,i)=>Math.round((v+cl.hi[i])/2));cl.to_circuit_m=toCircuit(cl.centre)
  const topk=o=>Object.fromEntries(Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([a,b])=>[a,Math.round(b)]))
  cl.src=topk(cl.src);cl.burier=topk(cl.burier);out.push(cl)}
 return out.sort((a,b)=>b.n-a.n)
}
// buried clusters, excluding plain box-in-box (that is the hidden-box list) unless it is detail
const buriedClusters=clusters(cells,c=>c.n)
const zClusters=clusters(zfCells,c=>c.area).map(c=>({...c,area_m2:Math.round(c.n)}))
const meshTable=[...perMesh].map(([src,m])=>({src,points:m.points,buried:m.buried,pct:+(100*m.buried/m.points).toFixed(1),byBurier:Object.fromEntries(Object.entries(m.byBurier).sort((a,b)=>b[1]-a[1]).slice(0,4))})).filter(m=>m.buried).sort((a,b)=>b.buried-a.buried)
const zTable=[...zf].map(([s,z])=>({src:s,tris:z.tris,area_m2:Math.round(z.area)})).sort((a,b)=>b.area_m2-a.area_m2)
const report={margin:MARGIN,drawnBoxes:drawn.length,collisionBoxes:coll.length,hiddenBoxes:{count:hiddenCount,bySource:hiddenBoxes},meshTable,buriedClusters:buriedClusters.slice(0,60),
 zfight:{paintedOnBox:zTable.slice(0,40),coplanarBoxFaces:{pairs:boxZ,bySource:Object.fromEntries(Object.entries(boxZsrc).sort((a,b)=>b[1]-a[1]).slice(0,25).map(([a,b])=>[a,Math.round(b)]))},clusters:zClusters.slice(0,30)}}
writeFileSync(`${OUT}/report.json`,JSON.stringify(report,null,1))
writeFileSync(`${OUT}/buried-points.json`,JSON.stringify(buriedList))
const L=[]
L.push(`drawn boxes ${drawn.length}, collision boxes ${coll.length}, drawn boxes wholly hidden inside another: ${hiddenCount}`)
L.push('','buried content by source (points >= '+MARGIN+' m inside a box that is not their own):')
for(const m of meshTable.slice(0,40))L.push(`  ${m.buried}/${m.points} (${m.pct}%) ${m.src}  <- ${JSON.stringify(m.byBurier)}`)
L.push('','largest buried clusters (20 m cells, connected):')
for(const c of buriedClusters.slice(0,25))L.push(`  ${c.n} pts, ${c.cells} cells, x ${c.lo[0]}..${c.hi[0]} y ${c.lo[1]}..${c.hi[1]} z ${c.lo[2]}..${c.hi[2]}, ${c.to_circuit_m} m from circuit\n     what: ${JSON.stringify(c.src)}\n     inside: ${JSON.stringify(c.burier)}`)
L.push('','z-fighting: painted triangles lying exactly on a box face (area m2):')
for(const z of zTable.slice(0,20))L.push(`  ${z.area_m2} m2, ${z.tris} tris  ${z.src}`)
L.push('',`coplanar box faces with different colours: ${boxZ} pairs`,...Object.entries(report.zfight.coplanarBoxFaces.bySource).slice(0,15).map(([s,a])=>`  ${a} m2  ${s}`))
writeFileSync(`${OUT}/summary.txt`,L.join('\n')+'\n')
console.log(L.join('\n'))
