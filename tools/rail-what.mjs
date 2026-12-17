// r7-train: what solid stuff is inside a world box?  node tools/rail-what.mjs x0,x1,y0,y1,z0,z1
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const [x0,x1,y0,y1,z0,z1]=process.argv[2].split(',').map(Number)
const scene=new T.Scene();architecture(scene,{clock:{value:0}});scene.updateMatrixWorld(true)
const m=new T.Matrix4(),v=new T.Vector3()
scene.children.forEach((g,gi)=>{let n=0,lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 g.traverse(o=>{
  if(o.isInstancedMesh&&o.geometry.type==='BoxGeometry')for(let k=0;k<o.count;k++){o.getMatrixAt(k,m);m.premultiply(o.matrixWorld);const e=m.elements
   const r=[0,1,2].map(a=>(Math.abs(e[a])+Math.abs(e[4+a])+Math.abs(e[8+a]))/2),c=[e[12],e[13],e[14]]
   if(c[0]+r[0]<x0||c[0]-r[0]>x1||c[1]+r[1]<y0||c[1]-r[1]>y1||c[2]+r[2]<z0||c[2]-r[2]>z1)continue
   n++;for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],c[a]-r[a]);hi[a]=Math.max(hi[a],c[a]+r[a])}}
  else if(o.isMesh&&o.geometry.getAttribute('tint')){const p=o.geometry.getAttribute('position')
   for(let k=0;k<p.count;k++){v.fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld);if(v.x<x0||v.x>x1||v.y<y0||v.y>y1||v.z<z0||v.z>z1)continue
    n++;const c=v.toArray();for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],c[a]);hi[a]=Math.max(hi[a],c[a])}}}})
 if(n)console.log('child',gi,g.name||g.type,'items',n,'lo',lo.map(Math.round),'hi',hi.map(Math.round))})
