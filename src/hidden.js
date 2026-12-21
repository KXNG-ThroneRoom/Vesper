// r8: boxes nobody can see. A drawn box lying wholly inside another opaque box of the same
// neighbourhood is never visible, yet it costs triangles every frame. dropHidden() removes those
// instances after the city is built (collision, the light bake and every survey have already read
// the full set, so nothing else changes).
// Kept on purpose: anything that moves (a mesh with onBeforeRender), anything not plain opaque paint,
// meshes with per-instance attributes of their own, bright boxes (lamp bodies), and every box that
// meets a place where the paint is cut away (road bores, the avenue vault), since the outer box may
// be open there. A group that is sometimes hidden (`hides`: the south skyline on the terrace) only
// hides its own boxes, so it never leaves a hole in another group.
import * as T from 'three'
import {voids} from './collision.js'

const EPS=1e-3,CELL=24
export const plain=o=>o.isInstancedMesh&&o.geometry.type==='BoxGeometry'&&o.material?.isShaderMaterial&&o.material.defines?.BOXES&&
 !o.material.transparent&&o.material.depthWrite!==false&&o.onBeforeRender===T.Object3D.prototype.onBeforeRender&&
 !Object.values(o.geometry.attributes).some(a=>a.isInstancedBufferAttribute)

export function plainBoxes(scene){const l=[];scene.traverse(o=>{if(plain(o))l.push(o)});return l}

// Axis-aligned bounds of every place the paint is cut (any box meeting one is kept).
function cuts(){
 const out=voids.map(v=>{const ex=Math.abs(v.dir[0])*v.hl+Math.abs(v.dir[1])*v.hw+4,ez=Math.abs(v.dir[1])*v.hl+Math.abs(v.dir[0])*v.hw+4
  return [v.c[0]-ex,v.c[1]+v.lo-Math.abs(v.slope)*v.hl-1,v.c[2]-ez,v.c[0]+ex,v.c[1]+v.hi+Math.abs(v.slope)*v.hl+1,v.c[2]+ez]})
 return out
}

export function dropHidden(scene,{hides=[]}={}){
 scene.updateMatrixWorld(true)
 const open=cuts(),m=new T.Matrix4(),col=new T.Color()
 const stats={boxes:0,dropped:0,triangles:0}
 {
  const meshes=[]
  const groupOf=new Map()
  for(const group of scene.children)group.traverse(o=>{if(plain(o)){groupOf.set(o,group);meshes.push(o)}})
  // every box: centre, axes, half sizes, world bounds, its top-level group
  const B=[]
  for(const o of meshes)for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld)
   const e=m.elements,s=[0,4,8].map(k=>Math.hypot(e[k],e[k+1],e[k+2]))
   if(s.some(v=>v<1e-6))continue
   const ax=[0,1,2].map(k=>[e[k*4]/s[k],e[k*4+1]/s[k],e[k*4+2]/s[k]]),h=s.map(v=>v/2),c=[e[12],e[13],e[14]]
   const r=[0,1,2].map(k=>Math.abs(ax[0][k])*h[0]+Math.abs(ax[1][k])*h[1]+Math.abs(ax[2][k])*h[2])
   B.push({o,i,g:groupOf.get(o),c,ax,h,lo:c.map((v,k)=>v-r[k]),hi:c.map((v,k)=>v+r[k]),vol:h[0]*h[1]*h[2],n:B.length})
  }
  stats.boxes+=B.length
  const grid=new Map(),cell=v=>Math.floor(v/CELL)
  for(const b of B)for(let x=cell(b.lo[0]);x<=cell(b.hi[0]);x++)for(let y=cell(b.lo[1]);y<=cell(b.hi[1]);y++)for(let z=cell(b.lo[2]);z<=cell(b.hi[2]);z++){
   const k=x+','+y+','+z;let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(b)}
  const corners=b=>{const p=[];for(let s=0;s<8;s++)p.push([0,1,2].map(k=>b.c[k]+(s&1?1:-1)*b.h[0]*b.ax[0][k]+(s&2?1:-1)*b.h[1]*b.ax[1][k]+(s&4?1:-1)*b.h[2]*b.ax[2][k]));return p}
  const holds=(q,p)=>{for(let k=0;k<3;k++){const d=(p[0]-q.c[0])*q.ax[k][0]+(p[1]-q.c[1])*q.ax[k][1]+(p[2]-q.c[2])*q.ax[k][2];if(Math.abs(d)>q.h[k]+EPS)return false}return true}
  const drop=new Map()
  for(const b of B){
   if(open.some(a=>b.hi[0]>a[0]&&b.lo[0]<a[3]&&b.hi[1]>a[1]&&b.lo[1]<a[4]&&b.hi[2]>a[2]&&b.lo[2]<a[5]))continue
   if(b.o.instanceColor){b.o.getColorAt(b.i,col);if(.2126*col.r+.7152*col.g+.0722*col.b>.6)continue}
   const P=corners(b)
   const list=grid.get(cell(b.c[0])+','+cell(b.c[1])+','+cell(b.c[2]))
   const inside=list.some(q=>q!==b&&(q.g===b.g||!hides.includes(q.g))&&(q.vol>b.vol||(q.vol===b.vol&&q.n<b.n))&&!drop.get(q.o)?.has(q.i)&&P.every(p=>holds(q,p)))
   if(inside){let s=drop.get(b.o);if(!s)drop.set(b.o,s=new Set());s.add(b.i)}
  }
  // compact each mesh's instances
  for(const [o,s] of drop){
   const n=o.count-s.size,mat=new Float32Array(n*16),cols=o.instanceColor?new Float32Array(n*3):null
   let j=0
   for(let i=0;i<o.count;i++){if(s.has(i))continue
    mat.set(o.instanceMatrix.array.subarray(i*16,i*16+16),j*16)
    if(cols)cols.set(o.instanceColor.array.subarray(i*3,i*3+3),j*3)
    j++}
   o.instanceMatrix=new T.InstancedBufferAttribute(mat,16)
   if(cols)o.instanceColor=new T.InstancedBufferAttribute(cols,3)
   o.count=n;o.computeBoundingBox?.();o.computeBoundingSphere()
   stats.dropped+=s.size;stats.triangles+=s.size*(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3
  }
 }
 return stats
}
