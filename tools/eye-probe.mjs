// r6-eye probe: cast cost, eye clearance to the guided route / auto-fly graph / stops / gondolas.
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {arrival,circuit} from '../src/district.js'
import {autoGraph} from '../src/auto-fly.js'
import {stops} from '../src/stops.js'
const EYE=(process.argv[2]||'31,110,-369').split(',').map(Number)
const scene=new T.Scene()
let t0=performance.now()
const {world}=architecture(scene,{})
console.log('architecture ms',(performance.now()-t0).toFixed(0))
const E=new T.Vector3(...EYE)
// guided route spline
const curve=new T.CatmullRomCurve3(circuit.map(p=>new T.Vector3(...p)),true)
let best=1e9,bp=null
for(let i=0;i<4000;i++){const p=curve.getPointAt(i/4000);const d=p.distanceTo(E);if(d<best){best=d;bp=p}}
console.log('guided circuit min dist',best.toFixed(1),bp.toArray().map(Math.round))
// auto graph nodes and legs
let bn=1e9,bl=1e9
const seg=(a,b,p)=>{const ab=b.clone().sub(a),t=Math.max(0,Math.min(1,p.clone().sub(a).dot(ab)/ab.lengthSq()));return a.clone().addScaledVector(ab,t).distanceTo(p)}
for(const n of autoGraph.nodes){const a=new T.Vector3(...n.p);bn=Math.min(bn,a.distanceTo(E));for(const j of n.links){bl=Math.min(bl,seg(a,new T.Vector3(...autoGraph.nodes[j].p),E))}}
console.log('auto node min',bn.toFixed(1),'auto leg min',bl.toFixed(1))
for(const s of stops){const d=new T.Vector3(...s.point).distanceTo(E);if(d<80)console.log('stop',s.id,d.toFixed(1))}
// cast cost: long rays from the eye in many directions
const dirs=[];for(let i=0;i<200;i++){const yaw=(Math.random()*2-1)*1.8,pitch=-Math.random()*1.2;dirs.push(new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)))}
t0=performance.now();let hits=0
for(const d of dirs){const h=world.cast(E,E.clone().addScaledVector(d,900),.01);if(h)hits++}
console.log('cast ms each',((performance.now()-t0)/dirs.length).toFixed(3),'hits',hits)
function march(o,d,max=900,step=40){const a=o.clone(),b=new T.Vector3();for(let s=0;s<max;s+=step){a.copy(o).addScaledVector(d,s);b.copy(o).addScaledVector(d,Math.min(max,s+step));const h=world.cast(a,b,.01);if(h)return s+h.t*Math.min(step,max-s)}return max}
for(const st of[20,40,80]){t0=performance.now();let tot=0
for(const d of dirs)tot+=march(E,d,900,st)
console.log('march step',st,'ms each',((performance.now()-t0)/dirs.length).toFixed(3),'mean hit',(tot/dirs.length).toFixed(0))}
const d0=dirs[0];console.log(world.cast(E,E.clone().addScaledVector(d0,900),.01)?.t*900,march(E,d0))
