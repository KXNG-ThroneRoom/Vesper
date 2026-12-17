// Emit posed views along the guided circuit: eye a little behind/above the route, looking ahead.
// node tools/cloth-route-views.mjs N [prefix] > views.json
import * as T from 'three'
import {circuit} from '../src/district.js'
const N=+process.argv[2]||12,pre=process.argv[3]||'r'
const loop=new T.CatmullRomCurve3(circuit.map(p=>new T.Vector3(...p)),true)
const out=[]
for(let i=0;i<N;i++){
 const t=i/N,p=loop.getPointAt(t),d=loop.getTangentAt(t)
 const eye=p.clone().addScaledVector(d,-6).add(new T.Vector3(0,2,0)),at=p.clone().addScaledVector(d,80)
 out.push({name:pre+String(i).padStart(2,'0'),eye:eye.toArray().map(v=>+v.toFixed(1)),at:at.toArray().map(v=>+v.toFixed(1)),clock:40})
}
console.log(JSON.stringify(out))
