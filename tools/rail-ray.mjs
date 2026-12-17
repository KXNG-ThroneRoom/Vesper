// r7-train: casts through the solid city. node tools/rail-ray.mjs '[[[x,y,z],[x,y,z],radius?],...]'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const scene=new T.Scene(),{world}=architecture(scene,{clock:{value:0}})
for(const [p,q,r] of JSON.parse(process.argv[2])){const a=new T.Vector3(...p),b=new T.Vector3(...q);const h=world.cast(a,b,r??.5)
 console.log(JSON.stringify(p),JSON.stringify(q),h?('hit at '+(h.t*a.distanceTo(b)).toFixed(1)+' n '+h.normal.toArray().map(v=>v.toFixed(2))):'clear')}
