// r8: world.cast in pieces against the whole ray: same contacts (count and largest gap) and the time
// per cast at 20, 100 and 300 m.   node tools/audit/cast-pieces.mjs [rays=100000]
import * as T from 'three'
const {architecture}=await import('../../src/architecture.js')
const scene=new T.Scene(),{world}=architecture(scene,{clock:{value:0}})
let seed=12345;const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const N=+(process.argv[2]||100000),rays=[]
for(let i=0;i<N;i++){const a=new T.Vector3(-450+900*R(),-321+700*R(),-850+920*R()),d=new T.Vector3(R()-.5,(R()-.5)*.6,R()-.5).normalize()
 const L=[5,15,25,40,80,150,300,450][i%8]*(0.6+0.8*R()),b=a.clone().addScaledVector(d,L);rays.push([a,b,[.05,.8,2.4][i%3]])}
let diff=0,hits=0,worst=0;const bad=[]
for(const [a,b,r] of rays){const h1=world.castWhole(a,b,r),h2=world.castBase(a,b,r)
 if(!!h1!==!!h2){diff++;if(bad.length<5)bad.push([a.toArray(),b.toArray(),r,h1?.t,h2?.t]);continue}
 if(h1){hits++;const L=a.distanceTo(b),e=Math.abs(h1.t-h2.t)*L;worst=Math.max(worst,e);if(e>1e-4||h1.normal.distanceTo(h2.normal)>1e-4){diff++;if(bad.length<5)bad.push([a.toArray().map(v=>+v.toFixed(2)),b.toArray().map(v=>+v.toFixed(2)),r,h1.t*L,h2.t*L,h1.normal.toArray(),h2.normal.toArray()])}}}
console.log('rays',N,'hits',hits,'different',diff,'worst distance gap m',worst.toExponential(2));bad.forEach(x=>console.log(JSON.stringify(x)))
// speed by length band
for(const L of[20,100,300]){const set=[];for(let i=0;i<4000;i++){const a=new T.Vector3(-450+900*R(),-321+700*R(),-850+920*R()),d=new T.Vector3(R()-.5,(R()-.5)*.6,R()-.5).normalize();set.push([a,a.clone().addScaledVector(d,L)])}
 for(const [name,f] of[['whole',world.castWhole],['pieces',world.castBase]]){f(set[0][0],set[0][1],.8);const t=performance.now();for(const [a,b] of set)f(a,b,.8);console.log(L+' m',name,((performance.now()-t)/set.length*1000).toFixed(1)+' us')}}
