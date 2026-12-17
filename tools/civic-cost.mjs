// r6-civic: boot cost and size of the civic quarter in node. Builds the city twice in one process
// is not possible (the civic recorder is cached), so this times the civic build alone, then the
// whole architecture(), and reports draw calls and triangles of the three civic groups.
//   node tools/civic-cost.mjs
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import * as civ from '../src/civic.js'
import {assemble} from '../src/batch.js'
const u={clock:{value:0}}
let t=performance.now()
const g=assemble(civ.civic,u);civ.civicRig(g,u)
const tBuild=performance.now()-t
const s2=new T.Scene();t=performance.now();civ.civicLife(s2,u);const tLife=performance.now()-t
const scene=new T.Scene();t=performance.now();architecture(scene,u);const tArch=performance.now()-t
console.log(`civic build+assemble ${tBuild.toFixed(0)} ms, civicLife ${tLife.toFixed(0)} ms, whole architecture ${tArch.toFixed(0)} ms`)
let draws=0,tris=0
for(const n of ['civic','civic-anim','civic-folk']){const o=scene.getObjectByName(n);let d=0,tr=0
 o.traverse(m=>{if(!m.isMesh)return;d++;const geo=m.geometry
  tr+=m.isInstancedMesh?m.count*12:geo.isInstancedBufferGeometry?geo.instanceCount*2:(geo.index?geo.index.count:geo.attributes.position.count)/3})
 console.log(n.padEnd(11),'draws',d,'triangles',Math.round(tr));draws+=d;tris+=tr}
console.log('civic total: draws',draws,'triangles',Math.round(tris))
