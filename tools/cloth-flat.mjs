// r5-cloth probe: depth of a face over a W x L banner whose top centre is (x,y,z), outward normal
// (nx,0,nz). Prints the cast distance from 4 m out (4.00 = flush). node tools/cloth-flat.mjs x y z nx nz W L
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const [x,y,z,nx,nz,W,L]=process.argv.slice(2).map(Number)
const {world}=architecture(new T.Scene(),{})
const A=new T.Vector3(),B=new T.Vector3(),E=[-nz,0,nx]
for(const f of [0,.15,.3,.45,.6,.75,.9]){
 let row=''
 for(const k of [-.5,-.25,0,.25,.5]){
  const q=[x+E[0]*k*W,y-f*L,z+E[2]*k*W]
  A.set(q[0]+nx*4,q[1],q[2]+nz*4);B.set(q[0]-nx*3,q[1],q[2]-nz*3)
  const h=world.cast(A,B,.04)
  row+=(h?(h.t*7).toFixed(2):'  -  ')+' '
 }
 console.log((y-f*L).toFixed(0).padStart(5),row)
}
