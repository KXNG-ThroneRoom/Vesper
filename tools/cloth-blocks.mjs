// List tower masses (world.blocks) near a point: node tools/cloth-blocks.mjs x z r
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const [x,z,r]=process.argv.slice(2).map(Number)
const {world}=architecture(new T.Scene(),{})
for(const b of world.blocks){
 const hx=b[12]*Math.abs(b[3])+b[14]*Math.abs(b[9]),hz=b[12]*Math.abs(b[5])+b[14]*Math.abs(b[11])
 if(Math.hypot(b[0]-x,b[2]-z)>r)continue
 console.log(`x ${(b[0]-hx).toFixed(1)}..${(b[0]+hx).toFixed(1)}  z ${(b[2]-hz).toFixed(1)}..${(b[2]+hz).toFixed(1)}  y ${(b[1]-b[13]).toFixed(1)}..${(b[1]+b[13]).toFixed(1)}`)
}
