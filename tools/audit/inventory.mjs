import * as T from 'three'
const {architecture}=await import("../../src/architecture.js")
const scene=new T.Scene()
const t0=performance.now()
const r=architecture(scene,{clock:{value:0}})
console.log('architecture ms',(performance.now()-t0).toFixed(0))
const si=scene.children.indexOf(r.south)
console.log('children',scene.children.length,'south idx',si)
scene.children.forEach((c,i)=>{
  let meshes=0,inst=0,tris=0,attrs=new Set(),defs=new Set()
  c.traverse(o=>{if(!o.geometry)return;meshes++;const g=o.geometry;const n=o.isInstancedMesh?o.count:(g.instanceCount??1)
    const tc=(g.index?g.index.count:g.attributes.position?.count||0)/3;tris+=tc*(Number.isFinite(n)?n:1)
    if(o.isInstancedMesh)inst+=o.count
    for(const [k,a] of Object.entries(g.attributes))if(a.isInstancedBufferAttribute)attrs.add(k+':'+a.itemSize+'x'+a.count)
    for(const k of Object.keys(o.material?.defines||{}))defs.add(k)})
  console.log(i,i<=si?'W':' ',c.type,c.name||'',c.visible?'':'HIDDEN','meshes',meshes,'inst',inst,'tris',Math.round(tris),[...defs].join(','),[...attrs].slice(0,8).join(' '))
})
