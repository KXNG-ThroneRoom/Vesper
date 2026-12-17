// r7-labour: build the city in node and report what labour() made: cost, counts, loop spacing.
//   node tools/labour-stats.mjs
import * as T from 'three'
const {architecture}=await import('../src/architecture.js')
const {LABOUR}=await import('../src/labour.js')
const {CANAL}=await import('../src/canal.js')
const scene=new T.Scene();architecture(scene,{clock:{value:0}})
const s=LABOUR.stats
console.log('labour ms',s.ms.toFixed(0),JSON.stringify(s.phases,(k,v)=>typeof v==='number'?+v.toFixed(0):v),'verts',s.verts,'objects',s.objects,'lights',s.lights,'tracks',s.tracks,'solids',s.solids)
let draws=0,tris=0
for(const name of['labour','labour-life'])scene.getObjectByName(name).traverse(o=>{if(o.isMesh){draws++;const g=o.geometry,n=(g.index?g.index.count:g.attributes.position.count)/3;tris+=n*(o.isInstancedMesh?o.count:g.instanceCount??1)}})
console.log('draw calls',draws,'triangles',Math.round(tris))
for(const r of LABOUR.routes)console.log(r.name.padEnd(6),'L',r.L.toFixed(0),'T',r.T.toFixed(0),'n',r.count,r.types.join(','))
console.log('lock period',CANAL.lockPeriod.toFixed(1),'dwell',CANAL.lockDwell.toFixed(3),'phase',CANAL.lockPhase.toFixed(3))
