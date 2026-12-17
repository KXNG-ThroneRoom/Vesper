// Cast rays to find tower faces: node tools/roads-probe.mjs x,y,z dx,dy,dz [...]
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const {world}=architecture(new T.Scene(),{clock:{value:0}})
const a=process.argv.slice(2)
for(let i=0;i<a.length;i+=2){const p=new T.Vector3(...a[i].split(',').map(Number)),d=new T.Vector3(...a[i+1].split(',').map(Number)).normalize()
 const e=p.clone().addScaledVector(d,300),h=world.cast(p,e,.3)
 console.log(a[i],a[i+1],h?p.clone().addScaledVector(d,300*h.t).toArray().map(v=>+v.toFixed(1)):'none',h?h.normal.toArray().map(v=>+v.toFixed(2)):'')}
