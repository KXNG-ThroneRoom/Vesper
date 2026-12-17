// Shared tools for Vesper's hero meshes (Lane 1). Everything here is deterministic: the same script
// always writes the same .glb. A model is a set of named parts; each part is a triangle soup whose
// vertices carry a COLOR_0 that is NOT a colour but data for Vesper's own shaders:
//   r  role id / 15  (which palette slot the runtime paints the triangle with), or
//      for the glider, the four aInk channels (gold, seam, tone, angle) in rgba.
// Normals come from a crease pass (smooth across gentle curves, sharp at Deco edges), then
// vertices are welded. Raw files go to /tmp/vesper-meshes, then gltfpack (Meshopt, -cc) writes
// the final assets/models/<name>.glb.
import * as T from 'three'
import {toCreasedNormals,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {writeFileSync,mkdirSync,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export const RAW='/tmp/vesper-meshes'
export const OUT=fileURLToPath(new URL('../../assets/models/',import.meta.url))
export const TAU=Math.PI*2
// A role colour: role id in r. Extra channels are free for per-model data.
export const R=(id,g=0,b=0,a=1)=>[id/15,g,b,a]

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]

export class Part{
 constructor(name,crease=38){this.name=name;this.crease=crease;this.P=[];this.C=[]}
 get tris(){return this.P.length/9}
 tri(a,b,c,ca,cb=ca,cc=ca){
  const n=cross(sub(b,a),sub(c,a));if(Math.hypot(...n)<1e-10)return
  this.P.push(...a,...b,...c);this.C.push(...ca,...cb,...cc)
 }
 quad(a,b,c,d,ca,cb=ca,cc=ca,cd=ca){this.tri(a,b,c,ca,cb,cc);this.tri(a,c,d,ca,cc,cd)}
 // Flip every triangle from tri index `from` whose winding faces the reference instead of away.
 // ref(centroid) gives a point inside the solid (an axis point); a piece is flipped as a whole.
 orient(from,ref){
  let s=0
  for(let t=from;t<this.tris;t++){
   const o=t*9,a=this.P.slice(o,o+3),b=this.P.slice(o+3,o+6),c=this.P.slice(o+6,o+9)
   const m=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3]
   s+=dot(cross(sub(b,a),sub(c,a)),sub(m,ref(m)))
  }
  if(s<0)for(let t=from;t<this.tris;t++){
   const o=t*9,co=t*12
   for(let k=0;k<3;k++){const q=this.P[o+3+k];this.P[o+3+k]=this.P[o+6+k];this.P[o+6+k]=q}
   for(let k=0;k<4;k++){const q=this.C[co+4+k];this.C[co+4+k]=this.C[co+8+k];this.C[co+8+k]=q}
  }
  return this
 }
 // A THREE geometry (e.g. a bevelled ExtrudeGeometry), placed by matrix m, in one colour.
 geo(g,col,m){
  g=g.index?g.toNonIndexed():g.clone();if(m)g.applyMatrix4(m)
  const p=g.attributes.position
  for(let i=0;i<p.count;i+=3){
   const v=k=>[p.getX(k),p.getY(k),p.getZ(k)]
   this.tri(v(i),v(i+1),v(i+2),typeof col==='function'?col(v(i)):col)
  }
  return this
 }
 // Rings of points (each ring seg+1 long, last repeating the first position) joined in order.
 // col(i,j) gives each vertex's colour. Caps fan to the ring centroid. ref: see orient().
 sweep(rings,col,{start=false,end=false,ref}={}){
  const from=this.tris,C=typeof col==='function'?col:()=>col
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<rings[i].length-1;j++)
   this.quad(rings[i][j],rings[i+1][j],rings[i+1][j+1],rings[i][j+1],C(i,j),C(i+1,j),C(i+1,j+1),C(i,j+1))
  const cap=(r,i,flip)=>{const n=r.length-1,c=[0,0,0];for(let j=0;j<n;j++)for(let k=0;k<3;k++)c[k]+=r[j][k]/n
   for(let j=0;j<n;j++)flip?this.tri(c,r[j+1],r[j],C(i,j)):this.tri(c,r[j],r[j+1],C(i,j))}
  if(ref)this.orient(from,ref)
  if(start){const f=this.tris;cap(rings[0],0,false);this.orient(f,m=>sub(m,axisDir(rings,0)))}
  if(end){const f=this.tris;cap(rings[rings.length-1],rings.length-1,false);this.orient(f,m=>sub(m,axisDir(rings,rings.length-1)))}
  return this
 }
 transform(m){
  const v=new T.Vector3()
  for(let i=0;i<this.P.length;i+=3){v.fromArray(this.P,i).applyMatrix4(m);v.toArray(this.P,i)}
  if(m.determinant()<0)this.orient(0,()=>[0,0,0]) // never used on open shells; kept for safety
  return this
 }
 append(o){this.P.push(...o.P);this.C.push(...o.C);return this}
 geometry(){
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.P,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.C,4))
  g=toCreasedNormals(g,this.crease*Math.PI/180)
  return mergeVertices(g,1e-5)
 }
}
// Outward direction at a cap: from the neighbouring ring's centroid toward this one.
function axisDir(rings,i){
 const cen=r=>{const n=r.length-1,c=[0,0,0];for(let j=0;j<n;j++)for(let k=0;k<3;k++)c[k]+=r[j][k]/n;return c}
 const a=cen(rings[i]),b=cen(rings[i===0?1:i-1]),d=sub(a,b),l=Math.hypot(...d)||1
 return d.map(x=>x/l)
}

// An elliptical ring about the Y axis: centre (ox,y,oz), radii rx (x) and rz (z), seg+1 points.
export function ringY(y,rx,rz,seg,ox=0,oz=0,shape=a=>1){
 return Array.from({length:seg+1},(_,j)=>{const a=j/seg*TAU,s=shape(a);return[ox+rx*s*Math.cos(a),y,oz+rz*s*Math.sin(a)]})
}
// An elliptical ring in the plane normal to X (blimp, car lamps): centre (x,cy,cz).
export function ringX(x,ry,rz,seg,cy=0,cz=0,phase=0){
 return Array.from({length:seg+1},(_,j)=>{const a=phase+j/seg*TAU;return[x,cy+ry*Math.sin(a),cz+rz*Math.cos(a)]})
}
// An elliptical ring in the plane normal to Z (glider limbs): j=0 at +x, j=seg/4 at +y.
export function ringZ(z,rx,ry,seg,cy=0,cx=0){
 return Array.from({length:seg+1},(_,j)=>{const a=j/seg*TAU;return[cx+rx*Math.cos(a),cy+ry*Math.sin(a),z]})
}
// A Y-axis lathe from [y,rx,rz,ox?,oz?] rows; open unless caps asked for.
export function lathe(part,rows,seg,col,caps={}){
 const rings=rows.map(r=>ringY(r[0],r[1],r[2],seg,r[3]||0,r[4]||0,r[5]))
 return part.sweep(rings,col,{...caps,ref:m=>{
  // nearest axis point: interpolate the row centres at this height
  let i=0;while(i<rows.length-2&&rows[i+1][0]<m[1])i++
  const a=rows[i],b=rows[i+1],t=b[0]===a[0]?0:Math.min(1,Math.max(0,(m[1]-a[0])/(b[0]-a[0])))
  return[(a[3]||0)+((b[3]||0)-(a[3]||0))*t,m[1],(a[4]||0)+((b[4]||0)-(a[4]||0))*t]}})
}
// A bevelled extrusion of a 2D outline (in the XY plane), thickness along Z, centred on z=0.
export function slabGeo(pts,depth,bevel=.02,curve=6){
 const s=new T.Shape(pts.map(([x,y])=>new T.Vector2(x,y)))
 const g=new T.ExtrudeGeometry(s,{depth:Math.max(1e-3,depth-2*bevel),bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:curve})
 g.translate(0,0,-(depth-2*bevel)/2)
 return g
}
// A rounded box (bevelled), centred.
export function boxGeo(w,h,d,bevel=.02){
 return slabGeo([[-w/2+bevel,-h/2+bevel],[w/2-bevel,-h/2+bevel],[w/2-bevel,h/2-bevel],[-w/2+bevel,h/2-bevel]],d,bevel)
}
export const M=()=>new T.Matrix4()
export const at=(x,y,z,ry=0,rx=0,rz=0,s=1)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(s,s,s))

// ── GLB writer: POSITION, NORMAL, COLOR_0 (float rgba), uint indices; one node per part ──
export function writeGLB(file,parts){
 const json={asset:{version:'2.0',generator:'Vesper scripts/meshes'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],bufferViews:[],buffers:[]}
 const chunks=[];let off=0
 const view=(arr,target)=>{
  const b=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength),pad=(4-b.length%4)%4
  json.bufferViews.push({buffer:0,byteOffset:off,byteLength:b.length,target})
  chunks.push(b,Buffer.alloc(pad));off+=b.length+pad
  return json.bufferViews.length-1
 }
 const acc=(arr,type,componentType,count,extra={})=>{json.accessors.push({bufferView:view(arr,extra.target),componentType,count,type,...extra.minmax});return json.accessors.length-1}
 const stats=[]
 for(const p of parts){
  if(!p.tris)continue
  const g=p.geometry(),pos=g.attributes.position.array,n=g.attributes.position.count
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<n;i++)for(let k=0;k<3;k++){min[k]=Math.min(min[k],pos[i*3+k]);max[k]=Math.max(max[k],pos[i*3+k])}
  const idx=n<65536?Uint16Array.from(g.index.array):Uint32Array.from(g.index.array)
  const prim={attributes:{
   POSITION:acc(new Float32Array(pos),'VEC3',5126,n,{target:34962,minmax:{min,max}}),
   NORMAL:acc(new Float32Array(g.attributes.normal.array),'VEC3',5126,n,{target:34962}),
   COLOR_0:acc(new Float32Array(g.attributes.color.array),'VEC4',5126,n,{target:34962})},
   indices:acc(idx,'SCALAR',n<65536?5123:5125,idx.length,{target:34963}),mode:4}
  json.meshes.push({name:p.name,primitives:[prim]})
  json.nodes.push({name:p.name,mesh:json.meshes.length-1})
  json.scenes[0].nodes.push(json.nodes.length-1)
  stats.push([p.name,idx.length/3])
 }
 const bin=Buffer.concat(chunks);json.buffers.push({byteLength:bin.length})
 let js=Buffer.from(JSON.stringify(json));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,0x20)])
 const head=Buffer.alloc(12);head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(12+8+js.length+8+bin.length,8)
 const ch=(len,type)=>{const b=Buffer.alloc(8);b.writeUInt32LE(len,0);b.writeUInt32LE(type,4);return b}
 writeFileSync(file,Buffer.concat([head,ch(js.length,0x4e4f534a),js,ch(bin.length,0x004e4942),bin]))
 return stats
}

// Write raw, compress with gltfpack (Meshopt, keep named nodes and our data attributes).
export function build(name,parts){
 mkdirSync(RAW,{recursive:true});mkdirSync(OUT,{recursive:true})
 const raw=`${RAW}/${name}.raw.glb`,out=`${OUT}${name}.glb`
 const stats=writeGLB(raw,parts)
 execFileSync('npx',['-y','gltfpack','-i',raw,'-o',out,'-cc','-kn','-kv'],{stdio:['ignore','ignore','inherit']})
 const tris=stats.reduce((s,[,t])=>s+t,0)
 console.log(`${name}.glb  ${(statSync(out).size/1024).toFixed(1)} KB  ${tris} tris  [${stats.map(([n,t])=>n+':'+t).join(' ')}]`)
 return {name,bytes:statSync(out).size,tris}
}
