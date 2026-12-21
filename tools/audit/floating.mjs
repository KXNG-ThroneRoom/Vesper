// Floating content (r8 audit, item 3). Node only.
//   node tools/audit/floating.mjs [out=after/audit/floating.json]
// 1. Undercity figures (undercity-life iRoot, the foot point): distance straight down to the first drawn
//    surface (any painted triangle or drawn box) or collision. Floating if more than GAP above it.
// 2. Drawn Undercity and labour boxes: the bottom face's centre and four inset corners; unsupported when
//    none of the five has a drawn surface or collision within GAP below (and it is not on the floor).
import * as T from 'three'
import {writeFileSync} from 'node:fs'
const GAP=.5
const {architecture}=await import('../../src/architecture.js')
const scene=new T.Scene(),r=architecture(scene,{clock:{value:0}});scene.updateMatrixWorld(true)
const topOf=o=>{let p=o;while(p.parent&&p.parent!==scene)p=p.parent;return p}
// every drawn surface below y -200 as triangles (boxes expanded), in a 4 m column grid
const tris=[],M=new T.Matrix4(),box=new T.BoxGeometry().toNonIndexed(),bp=box.attributes.position,v=new T.Vector3()
scene.traverse(o=>{
 if(!o.isMesh||o.geometry.isInstancedBufferGeometry)return
 const pos=o.geometry.index?o.geometry.toNonIndexed().attributes.position:o.geometry.attributes.position
 const add=m=>{for(let i=0;i<pos.count;i+=3){const t=[0,1,2].map(k=>v.fromBufferAttribute(pos,i+k).applyMatrix4(m).toArray());if(Math.min(t[0][1],t[1][1],t[2][1])<-150)tris.push(t)}}
 if(o.isInstancedMesh){if(o.geometry.type!=='BoxGeometry')return;for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);M.premultiply(o.matrixWorld);if(M.elements[13]>-120)continue
   for(let j=0;j<bp.count;j+=3){const t=[0,1,2].map(k=>v.fromBufferAttribute(bp,j+k).applyMatrix4(M).toArray());tris.push(t)}}}
 else if(o.geometry.attributes.tint)add(o.matrixWorld)
})
const G=4,grid=new Map()
tris.forEach((t,n)=>{const x0=Math.min(t[0][0],t[1][0],t[2][0]),x1=Math.max(t[0][0],t[1][0],t[2][0]),z0=Math.min(t[0][2],t[1][2],t[2][2]),z1=Math.max(t[0][2],t[1][2],t[2][2])
 if((x1-x0)*(z1-z0)>40000)return
 for(let x=Math.floor(x0/G);x<=Math.floor(x1/G);x++)for(let z=Math.floor(z0/G);z<=Math.floor(z1/G);z++){const k=x+','+z;(grid.get(k)||grid.set(k,[]).get(k)).push(n)}})
const ray=new T.Ray(),A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3(),hit=new T.Vector3(),down=new T.Vector3(0,-1,0)
function below(p,reach=6){ // distance from p down to the first drawn surface or collision, Infinity if none within reach
 let best=Infinity;ray.set(new T.Vector3(p[0],p[1]+.05,p[2]),down)
 for(const n of grid.get(Math.floor(p[0]/G)+','+Math.floor(p[2]/G))||[]){const t=tris[n];A.fromArray(t[0]);B.fromArray(t[1]);C.fromArray(t[2])
  if(ray.intersectTriangle(A,B,C,false,hit)){const d=p[1]+.05-hit.y;if(d<best)best=d}}
 const a=new T.Vector3(p[0],p[1]+.05,p[2]),b=new T.Vector3(p[0],p[1]-reach,p[2]),h=r.world.cast(a,b,.02)
 if(h)best=Math.min(best,h.t*(reach+.05))
 if(p[1]-reach<=-325)best=Math.min(best,p[1]+325)
 return best-.05
}
const out={figures:{n:0,floating:[]},boxes:{n:0,unsupported:[]}}
scene.traverse(o=>{const at=o.geometry?.attributes?.iRoot;if(!at)return
 for(let i=0;i<at.count;i++){const p=[at.getX(i),at.getY(i),at.getZ(i)];out.figures.n++;const d=below(p);if(d>GAP)out.figures.floating.push({at:p.map(x=>+x.toFixed(1)),gap:d===Infinity?'>6':+d.toFixed(2)})}})
const s=new T.Vector3(),q=new T.Quaternion(),c=new T.Vector3()
for(const g of scene.children){if(!/^(undercity|labour)$/.test(g.name))continue
 g.traverse(o=>{if(!o.isInstancedMesh||o.geometry.type!=='BoxGeometry')return
  for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);M.premultiply(o.matrixWorld);M.decompose(c,q,s);out.boxes.n++
   const bottom=c.y-s.y/2;if(bottom<-324.5||Math.min(s.x,s.z)<.3)continue
   const ax=new T.Vector3(1,0,0).applyQuaternion(q),az=new T.Vector3(0,0,1).applyQuaternion(q)
   let ok=false
   for(const [u,w] of [[0,0],[.4,.4],[-.4,.4],[.4,-.4],[-.4,-.4]]){const p=c.clone().addScaledVector(ax,u*s.x).addScaledVector(az,w*s.z);p.y=bottom-.02;if(below(p.toArray(),3)<=GAP){ok=true;break}}
   if(!ok)out.boxes.unsupported.push({group:g.name,at:c.toArray().map(x=>+x.toFixed(1)),size:s.toArray().map(x=>+x.toFixed(2))})}})}
// cluster unsupported boxes on a 10 m grid
const cl={};for(const b of out.boxes.unsupported){const k=b.at.map(x=>Math.floor(x/10)*10).join(',');(cl[k]||(cl[k]=[])).push(b)}
out.boxes.cells=Object.entries(cl).map(([k,l])=>({cell:k,n:l.length,biggest:l.sort((a,b)=>b.size[0]*b.size[1]*b.size[2]-a.size[0]*a.size[1]*a.size[2])[0]})).sort((a,b)=>b.n-a.n).slice(0,30)
const fc={};for(const f of out.figures.floating){const k=f.at.map(x=>Math.floor(x/10)*10).join(',');fc[k]=(fc[k]||0)+1}
out.figures.cells=Object.entries(fc).sort((a,b)=>b[1]-a[1]).slice(0,20)
writeFileSync(process.argv[2]||'after/audit/floating.json',JSON.stringify(out,null,1))
console.log('figures',out.figures.n,'floating >',GAP,'m:',out.figures.floating.length,JSON.stringify(out.figures.cells.slice(0,10)))
console.log('undercity/labour boxes',out.boxes.n,'unsupported:',out.boxes.unsupported.length);for(const c of out.boxes.cells.slice(0,15))console.log('  ',c.cell,c.n,JSON.stringify(c.biggest))
