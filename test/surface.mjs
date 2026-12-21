// node test/surface.mjs
import assert from 'node:assert/strict'
import {assemble} from '../src/batch.js'
import {finish,surface} from '../src/surface.js'
import {levels} from '../src/levels.js'
import {undercity} from '../src/undercity.js'

// Deliberately use the same paint for every finish. A box has one ID for
// all six faces. A quad repeats that ID on every vertex of both triangles.
const ids=[0,...Object.values(finish)],rgb=0x46291f
const group=assemble(({box,quad})=>{
 for(const id of ids){
  const c=id?surface(rgb,id):rgb
  box(id,0,0,1,2,3,c)
  quad([id,0,0],[id+1,0,0],[id+1,1,0],[id,1,0],c)
 }
 quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],rgb,true)
 quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],rgb,-1.5)
},{})
assert.equal(group.children.length,2)
const [boxes,quads]=group.children
const faces=quads.geometry.attributes
assert.ok(boxes.geometry.attributes.finishId.isInstancedBufferAttribute)
assert.deepEqual([...boxes.geometry.attributes.finishId.array],ids)
assert.deepEqual([...faces.finishId.array],[...ids,0,0].flatMap(id=>Array(6).fill(id)))
for(const attr of [boxes.instanceColor,faces.tint]){
 for(let i=0;i<attr.count;i++)
  assert.deepEqual([attr.getX(i),attr.getY(i),attr.getZ(i)].map(x=>Math.round(x*255)),[70,41,31])
}
assert.equal(faces.paneId.getZ(ids.length*6),1)
assert.equal(faces.paneId.getZ(ids.length*6+6),-1.5)
for(const kind of ['BUILDING','IVORY']){
 const bare=assemble(({box})=>box(0,0,0,1,1,1,kind==='IVORY'?surface(rgb,finish.iron):rgb),{},kind).children[0]
 assert.equal(bare.material.defines.FINISH,undefined)
 assert.equal(bare.geometry.attributes.finishId,undefined)
}
const tags=g=>new Set(g.children.flatMap(o=>Array.from(o.geometry.attributes.finishId?.array??[])))
const row=tags(assemble(levels,{}))
assert.ok(row.has(finish.iron)&&row.has(finish.bronze)&&row.has(finish.masonry))
const low=tags(undercity({add(){}},{}).group)
assert.ok(low.has(finish.iron)&&low.has(finish.timber)&&low.has(finish.brick))
console.log('Building finishes, unmarked paint and pane codes passed')
