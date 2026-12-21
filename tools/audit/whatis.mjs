// What is here? (r8 audit helper) Lists the drawn and collision boxes containing or touching each point,
// the painted triangles within 1 m, and describes scene children by index.
//   node tools/audit/whatis.mjs x,y,z [x,y,z ...] [#index ...]
import * as T from 'three'
const {architecture}=await import('../../src/architecture.js')
const {LABOUR}=await import('../../src/labour.js')
const scene=new T.Scene(),r=architecture(scene,{clock:{value:0}});scene.updateMatrixWorld(true)
const si=scene.children.indexOf(r.south)
const topOf=o=>{let p=o;while(p.parent&&p.parent!==scene)p=p.parent;return p}
const M=new T.Matrix4(),pos=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),col=new T.Color()
for(const arg of process.argv.slice(2)){
 if(arg.startsWith('bigtri:')){const A0=+arg.slice(7);scene.traverse(o=>{if(!o.isMesh||!o.geometry.attributes.tint||o.geometry.isInstancedBufferGeometry)return;const pa=o.geometry.attributes.position,tri=new T.Triangle()
  for(let i=0;i<pa.count;i+=3){tri.a.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);tri.b.fromBufferAttribute(pa,i+1).applyMatrix4(o.matrixWorld);tri.c.fromBufferAttribute(pa,i+2).applyMatrix4(o.matrixWorld);const ar=tri.getArea();if(ar>A0)console.log(`bigtri #${scene.children.indexOf(topOf(o))} area ${ar.toFixed(0)} a ${tri.a.toArray().map(v=>+v.toFixed(2))} b ${tri.b.toArray().map(v=>+v.toFixed(2))} c ${tri.c.toArray().map(v=>+v.toFixed(2))} tint ${[0,1,2].map(k=>o.geometry.attributes.tint.array[i*3+k].toFixed(2))}`)}});continue}
 if(arg.startsWith('#')){const c=scene.children[+arg.slice(1)];const bb=new T.Box3().setFromObject(c,true)
  const meshes=[];c.traverse(o=>{if(o.geometry)meshes.push(`${o.name||o.type} ${o.geometry.type} ${o.isInstancedMesh?o.count+' inst':''} mat:${[].concat(o.material)[0]?.type} defs:${Object.keys([].concat(o.material)[0]?.defines||{}).join(',')} attrs:${Object.keys(o.geometry.attributes).join(',')}`)})
  console.log(arg,c.type,c.name,'visible',c.visible,'solid?',+arg.slice(1)<=si,'bbox',bb.min.toArray().map(Math.round),bb.max.toArray().map(Math.round));meshes.slice(0,6).forEach(m=>console.log('   ',m));continue}
 const p=arg.split(',').map(Number),P=new T.Vector3(...p)
 console.log('point',p)
 scene.traverse(o=>{
  if(o.isInstancedMesh&&o.geometry.type==='BoxGeometry'){
   const t=topOf(o),idx=scene.children.indexOf(t)
   for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);M.premultiply(o.matrixWorld);const inv=M.clone().invert(),l=P.clone().applyMatrix4(inv)
    const out=Math.max(Math.abs(l.x),Math.abs(l.y),Math.abs(l.z))-.5;M.decompose(pos,q,s)
    const d=Math.max(...[l.x,l.y,l.z].map((v,k)=>(Math.abs(v)-.5)*[s.x,s.y,s.z][k]))
    if(d<1){if(o.instanceColor)o.getColorAt(i,col)
     console.log(`  box #${idx} ${t.name} inst ${i} ${d<=0?'CONTAINS':'near'} (${d.toFixed(2)} m) centre ${pos.toArray().map(v=>+v.toFixed(2))} size ${s.toArray().map(v=>+v.toFixed(2))} colour #${col.getHexString()} ${idx<=si?'solid-source':'drawn only'}`)}}
  }else if(o.isMesh&&o.geometry.attributes.tint&&!o.geometry.isInstancedBufferGeometry){
   const pa=o.geometry.attributes.position,a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),tri=new T.Triangle(),cl=new T.Vector3();let n=0,area=0
   for(let i=0;i<pa.count;i+=3){a.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);b.fromBufferAttribute(pa,i+1).applyMatrix4(o.matrixWorld);c.fromBufferAttribute(pa,i+2).applyMatrix4(o.matrixWorld)
    tri.set(a,b,c);tri.closestPointToPoint(P,cl);if(cl.distanceTo(P)<1){n++;area+=tri.getArea();if(n<=2)console.log(`  tri #${scene.children.indexOf(topOf(o))} ${topOf(o).name} area ${tri.getArea().toFixed(1)} normal ${tri.getNormal(new T.Vector3()).toArray().map(v=>+v.toFixed(2))} a ${a.toArray().map(v=>+v.toFixed(2))} b ${b.toArray().map(v=>+v.toFixed(2))} c ${c.toArray().map(v=>+v.toFixed(2))}`)}}
   if(n>2)console.log(`  ... ${n} tris within 1 m in #${scene.children.indexOf(topOf(o))} (${area.toFixed(0)} m2)`)
  }
 })
 for(const [x,y,z,w,h,d] of LABOUR.solids)if(Math.abs(p[0]-x)<w/2+1&&Math.abs(p[1]-y)<h/2+1&&Math.abs(p[2]-z)<d/2+1)console.log('  labour proxy',[x,y,z,w,h,d])
 const U=r.light.occluders().boxes,n0=r.world.occluders.boxes.length
 for(let i=n0;i<U.length;i+=15){const dx=Math.abs(p[0]-U[i])-U[i+12],dy=Math.abs(p[1]-U[i+1])-U[i+13],dz=Math.abs(p[2]-U[i+2])-U[i+14];if(Math.max(dx,dy,dz)<1)console.log('  undercity proxy',[U[i],U[i+1],U[i+2]].map(v=>+v.toFixed(1)),'half',[U[i+12],U[i+13],U[i+14]].map(v=>+v.toFixed(1)))}
}
