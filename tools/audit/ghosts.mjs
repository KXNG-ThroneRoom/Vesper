// Ghost walls and fly-through geometry (r8 audit, item 1).
// From probe points in free air, six 90-degree cube faces are rendered as an object-ID + depth pass
// (every material's own vertex shader and discards; tools/audit/inpage.js), and every sampled ray's
// visible distance is compared with world.cast (the collision the pilot flies against).
//   ghost   = collision is nearer than anything drawn (an invisible wall, or a solid hidden by a discard)
//   phantom = something drawn is nearer than any collision (the glider flies through it)
//   node tools/audit/ghosts.mjs [out=after/audit/ghosts] [lattice step m=80] [S=160]
// Streams raw.ndjson (one probe per line: counts and every mismatched ray) and entries.json (id -> mesh);
// tools/audit/ghost-report.mjs clusters them.
import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from 'node:fs'
import {open} from './page.mjs'
import {circuit} from '../../src/district.js'
import {autoGraph} from '../../src/auto-fly.js'
const [out='after/audit/ghosts',stepArg='80',SArg='160']=process.argv.slice(2)
const STEP=+stepArg,S=+SArg
mkdirSync(out,{recursive:true})
// probe points: the guided circuit (and midpoints), plus a lattice over the flight box at low and mid heights
const pts=[]
for(let i=0;i<circuit.length;i++){const a=circuit[i],b=circuit[(i+1)%circuit.length];pts.push({p:a,tag:'circuit'},{p:a.map((v,k)=>(v+b[k])/2),tag:'circuit'})}
for(const n of autoGraph.nodes)if(n.p[1]<320)pts.push({p:n.p,tag:'auto'})
const YS=[-305,-280,-240,-190,-140,-90,-40,10,60,110]
for(const y of YS)for(let x=-400;x<=400;x+=STEP)for(let z=-800;z<=40;z+=STEP)pts.push({p:[x+(y%3)*7,y,z+(y%5)*5],tag:'lattice'})
const A=await open({out})
// Run in chunks to bound memory: FROM/TO index the probe-point list; FROM unset or 0 starts a fresh file.
const FROM=+process.env.FROM||0,TO=+process.env.TO||Infinity
if(!FROM)writeFileSync(`${out}/raw.ndjson`,'')
let kept=0
const t0=Date.now()
try{
 await A.page.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 // Flight state: the south skyline is shown in flight (main.js toggleFlight) and is part of collision.
 // SOUTH=0 keeps it hidden, as on the terrace and on foot. COLOUR=0 skips the fog/visibility measure.
 await A.page.evaluate(s=>{window.__freeze();window.__A.south.visible=s;window.__A.bird.root.visible=false},process.env.SOUTH!=='0')
 let n=0
 for(const [pi,q] of pts.entries()){
  if(pi<FROM||pi>=TO)continue
  const free=await A.page.evaluate(p=>window.__audit.freeAt(p,4),q.p)
  if(!free)continue
  if(n>=(+process.env.LIMIT||1e9))break
  const r=await A.page.evaluate(([p,S,colour])=>window.__audit.probe(p,{S,step:2,R:300,colour}),[q.p,S,process.env.COLOUR!=='0'])
  r.tag=q.tag;appendFileSync(`${out}/raw.ndjson`,JSON.stringify(r)+'\n');n++;kept++
  if(n%25===0)console.log(n,'probes',((Date.now()-t0)/1000).toFixed(0)+' s')
 }
 const entries=await A.page.evaluate(()=>window.__audit.entries)
 writeFileSync(`${out}/entries.json`,JSON.stringify({S,entries}))
 console.log('probes',kept,'from points',FROM,'..',Math.min(TO,pts.length),'of',pts.length,'; log',A.log.slice(0,10))
}finally{await A.close()}
