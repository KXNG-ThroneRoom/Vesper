// r5-gondola probe: is the air along each planned cable clear, and what lies under it?
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const {world}=architecture(new T.Scene(),{})
const V=a=>new T.Vector3(...a)
const segs=JSON.parse(process.argv[2]||'[]')
for(const [a,b,r=3] of segs){
  const h=world.cast(V(a),V(b),r)
  const L=V(a).distanceTo(V(b))
  console.log(JSON.stringify(a),'->',JSON.stringify(b),'L',L.toFixed(0),h?`HIT at ${(h.t*L).toFixed(1)}m n=${h.normal.toArray().map(v=>v.toFixed(2))} p=${V(a).lerp(V(b),h.t).toArray().map(Math.round)}`:'clear')
  // ground under 5 samples
  const under=[]
  for(const f of[.2,.4,.5,.6,.8]){const p=V(a).lerp(V(b),f);const g=world.cast(p,p.clone().setY(-330),.5);under.push(g?Math.round(p.y-(p.y+330)*g.t):'-')}
  console.log('   roofs under',under.join(' '))
}
