// node test/local-light.mjs
import assert from 'node:assert/strict'
import {lightCore} from '../src/light-bake.js'
import {lampPool,volumes} from '../src/spill.js'
import {civic} from '../src/civic.js'

// Check coverage first. Otherwise a lamp that never lights anything passes
// every shadow test. Use the actual standards from the outer ring at Accord.
const ring=[]
civic({box(){},quad(){},glow(x,y,z,r,color,power){
 if(Math.abs(Math.hypot(x-287,z+479)-32)<.1&&Math.abs(y-78.2)<.1)ring.push({r,power})
}})
assert.equal(ring.length,12)
const city=volumes.find(v=>v.key==='cityLight')
for(const {r,power} of ring)assert(lampPool(r,power,0,city.step)?.strength>0)
assert.equal(lampPool(2.5,.15,0,city.step),null)
assert.equal(lampPool(3.4,.9,1,city.step),null)

// Place the lamp at the centre of cell (7,7,7) in a single brick. Sample
// both neighbours before and after introducing a 48 cm slab on one side.
function sample(step,axis,sign,blocked){
 const vol={key:'test',origin:[0,0,0],size:[16,16,16],step}
 const centre=Array(3).fill(7.5*step)
 const {r,power}=step===city.step?ring[0]:{r:6,power:.9}
 const pos=[...centre],half=[50,50,50]
 pos[axis]+=sign*.86*step
 half[axis]=.24
 const boxes=blocked?[...pos,1,0,0,0,1,0,0,0,1,...half]:[]
 const api=lightCore(lampPool)
 api.init({vols:[vol],lamps:new Float32Array([...centre,r,1,.7,.4,power,0]),
           boxes:new Float32Array(boxes),faces:new Float32Array()})
 const brick=api.next(centre)
 assert(brick,'Lamp has no footprint')
 const {data}=api.bake(brick)
 const index=7+16*(7+16*7)
 return [-1,0,1].map(d=>data[4*(index+d*sign*16**axis)])
}
for(const step of new Set(volumes.map(v=>v.step))){
 for(const [axis,sign] of [[0,1],[1,-1],[1,1]]){
  const open=sample(step,axis,sign,false)
  assert(open.every(v=>v>0))
  assert.deepEqual(sample(step,axis,sign,true),[open[0],open[1],0],
    'Barrier failed at step '+step+' on axis '+axis+' in direction '+sign)
 }
}
console.log('Accord lamp coverage and wall, floor and deck occlusion passed')
