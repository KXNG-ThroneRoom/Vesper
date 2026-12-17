// r6-under: ray probes against the solid city. node tools/under-probe.mjs '[[[x,y,z],[x,y,z],"label"],...]'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const scene=new T.Scene(),{world}=architecture(scene,{clock:{value:0}})
const a=new T.Vector3(),b=new T.Vector3()
const ray=(p,q)=>{a.set(...p);b.set(...q);const h=world.cast(a,b,.2);return h?+(h.t*a.distanceTo(b)).toFixed(1):null}
const args=JSON.parse(process.argv[2])
for(const [p,q,label] of args)console.log(label||'',JSON.stringify(p),'->',JSON.stringify(q),'hit at',ray(p,q))
