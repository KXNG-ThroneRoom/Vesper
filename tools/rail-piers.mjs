// r7-train: pier feet for the District Loop. For each pier site (railway.js PIER_SITES), the first
// solid under the deck: a downward cast of a 4.6 m column from 12 m under the rail to the floor,
// through the whole city (the loop itself left out). Prints them; --write bakes src/railway-piers.js.
//   node tools/rail-piers.mjs [--write]
import * as T from 'three'
import {writeFileSync} from 'node:fs'
globalThis.__railBake=true
const {architecture}=await import('../src/architecture.js')
const {PIER_SITES}=await import('../src/railway.js')
const {LOOP}=await import('../src/railway-path.js')
const scene=new T.Scene(),{world}=architecture(scene,{clock:{value:0}})
const a=new T.Vector3(),b=new T.Vector3(),feet={}
for(const s of PIER_SITES){
 const q=LOOP.at(s);a.set(q[0],q[1]-12,q[2]);b.set(q[0],-325,q[2])
 const h=world.cast(a,b,4.6),y=h?a.y+(b.y-a.y)*h.t-4.6:-325
 feet[Math.round(s)]=+Math.max(-325,y).toFixed(1)
 console.log(Math.round(s),q[0].toFixed(0),q[2].toFixed(0),'rail',q[1].toFixed(1),'foot',feet[Math.round(s)])
}
if(process.argv.includes('--write')){
 writeFileSync(new URL('../src/railway-piers.js',import.meta.url),`// r7-train: pier feet for the District Loop, baked by tools/rail-piers.mjs --write.
// PIER_FOOT[round(s)] = the height of the first solid under the pier site at s (a roof, a street,
// the floor). Re-run the tool after changing the alignment or anything that stands under the loop.
export const PIER_FOOT=${JSON.stringify(feet)}
`);console.log('wrote src/railway-piers.js')}
