// r7-train: vertical section along a plan polyline. node tools/rail-section.mjs '[[x,z],...]' halfWidth y0 y1 step
// For every `step` metres along the line, prints occupied height ranges (solid boxes/triangles within halfWidth).
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const L=JSON.parse(process.argv[2]),hw=+(process.argv[3]??8),Y0=+(process.argv[4]??-100),Y1=+(process.argv[5]??20),step=+(process.argv[6]??4)
const scene=new T.Scene(),{world}=architecture(scene,{clock:{value:0}})
const a=new T.Vector3(),b=new T.Vector3(),D=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(v=>new T.Vector3(...v))
let s=0
for(let i=0;i<L.length-1;i++){const [x0,z0]=L[i],[x1,z1]=L[i+1],len=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/len,dz=(z1-z0)/len
 for(let d=0;d<len;d+=step,s+=step){const x=x0+dx*d,z=z0+dz*d,occ=[]
  for(let y=Y0;y<=Y1;y+=2){let hit=false
   for(let o=-hw;o<=hw&&!hit;o+=2){a.set(x-dz*o,y,z+dx*o);for(const d of D){b.copy(a).add(d);if(world.cast(a,b,.9)){hit=true;break}}}
   occ.push(hit?'#':'.')}
  console.log(String(Math.round(s)).padStart(5),String(Math.round(x)).padStart(5),String(Math.round(z)).padStart(5),occ.join(''))}}
