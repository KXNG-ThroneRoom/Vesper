// Instance-buffer health (r8 audit): mirrored (negative-determinant) box instances, which FrontSide
// culling draws inside-out (invisible from outside) while collision still counts them solid;
// zero-size instances; NaN/Infinity in any instance matrix or instanced attribute.
//   node tools/audit/instances.mjs [out=after/audit/instances.json]
import * as T from 'three'
import {writeFileSync} from 'node:fs'
const {architecture}=await import('../../src/architecture.js')
const scene=new T.Scene(),r=architecture(scene,{clock:{value:0}})
scene.updateMatrixWorld(true)
const si=scene.children.indexOf(r.south)
const name=o=>{const path=[];let p=o;while(p&&p!==scene){path.unshift((p.name||p.type)+(p.parent===scene?'#'+scene.children.indexOf(p):''));p=p.parent}return path.join('/')}
const m=new T.Matrix4(),pos=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3()
const report={mirrored:[],flat:[],nan:[],summary:{}}
scene.traverse(o=>{
 const g=o.geometry;if(!g)return
 const n=name(o),solid=scene.children.indexOf(n.split('/')[0])<=si
 if(o.isInstancedMesh){
  let mir=0,flat=0,nan=0,ex=[]
  for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);const e=m.elements
   if(e.some(v=>!Number.isFinite(v))){nan++;continue}
   const det=m.determinant()
   if(det<0){mir++;if(ex.length<12){m.decompose(pos,q,s);const w=pos.clone().applyMatrix4(o.matrixWorld);ex.push({i,at:w.toArray().map(v=>+v.toFixed(1)),scale:s.toArray().map(v=>+v.toFixed(2))})}}
   else if(Math.abs(det)<1e-9)flat++}
  if(mir)report.mirrored.push({mesh:n,geom:g.type,count:o.count,mirrored:mir,side:o.material.side,examples:ex})
  if(flat)report.flat.push({mesh:n,flat})
  if(nan)report.nan.push({mesh:n,what:'instanceMatrix',bad:nan})
 }
 for(const [k,a] of Object.entries(g.attributes)){let bad=0;const arr=a.array;if(!arr)continue
  for(let i=0;i<arr.length;i++)if(!Number.isFinite(arr[i]))bad++
  if(bad)report.nan.push({mesh:n,what:k,bad,of:arr.length})}
 if(g.index){const N=g.attributes.position?.count??0;let bad=0;for(const v of g.index.array)if(v>=N)bad++;if(bad)report.nan.push({mesh:n,what:'index out of range',bad})}
})
report.summary={mirroredInstances:report.mirrored.reduce((a,b)=>a+b.mirrored,0),meshesWithNaN:report.nan.length,flat:report.flat.reduce((a,b)=>a+b.flat,0)}
writeFileSync(process.argv[2]||'after/audit/instances.json',JSON.stringify(report,null,1))
console.log(JSON.stringify(report.summary),'\n',JSON.stringify(report.mirrored.map(x=>[x.mesh,x.geom,x.mirrored,x.count,x.side,x.examples.slice(0,4)]),null,0).slice(0,3000),'\n',JSON.stringify(report.nan).slice(0,1500))
