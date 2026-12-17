// r7-labour: where is everything on the lane loops at a given clock? (to aim renders and checks)
//   node tools/labour-where.mjs <clock> [route]
import * as T from 'three'
const [clock=300,only]=process.argv.slice(2)
const {architecture}=await import('../src/architecture.js')
const {LABOUR}=await import('../src/labour.js')
architecture(new T.Scene(),{clock:{value:0}})
export function at(r,ph,t){const {tr}=r,s=((tr.sAt((ph+t/tr.T)*tr.T)%tr.L)+tr.L)%tr.L
  let acc=0;for(let i=0;i<tr.pts.length;i++){const a=tr.pts[i],b=tr.pts[(i+1)%tr.pts.length],l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    if(acc+l>=s){const f=(s-acc)/(l||1);return a.map((v,k)=>+(v+(b[k]-v)*f).toFixed(1))}acc+=l}return tr.pts[0]}
for(const r of LABOUR.routes){if(only&&r.name!==only)continue
  console.log(r.name,r.phases.map((p,i)=>r.types[i]+'@'+JSON.stringify(at(r,p,+clock))).join('  '))}
