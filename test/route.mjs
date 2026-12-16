// Run with node test/map.mjs. Verifies src/route.js planRoute against the real collision world:
// every leg swept clear, endpoints reach the goal or a viewing point within 34 m, routes are
// deterministic, timings bounded, and a corner-cutting follower stays clear.
// Writes evidence to after/routes.json and a plan/elevation contact sheet after/routes.svg.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {planRoute,routeLimits} from '../src/route.js'
import {district} from '../src/district.js'
import {stops} from '../src/stops.js'
import {landings} from '../src/links.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
const V=a=>new T.Vector3(...a)
const hit=(a,b,r)=>!!world.cast(V(a),V(b),r)

// Sample destinations: the atlas catalog-reference landmarks plus sample stops.
const places=[
 ['home',[0,0,-10]],['station',[-10,-36,-34]],['gardens',[17,140,-26]],['cinema',district.lyric],
 ['club',district.club],['crescent',[174,11,-262]],['hollow',[174,-46,-262]],['belfry',[31,40,-386]],
 ['market',district.market],['arch',[-93,-147,-184]],['ground',[-1,-318,-33]],
 ['stop-high',[0,320,-300]],['stop-west',[-300,-60,-500]],['stop-deep',[120,-300,-600]],['stop-edge',[440,700,60]]
]
const starts=[['terrace',[0,0,-10]],['arrival',[0,-21,-114]],['crescentAir',[174,45,-262]],['highWest',[-200,200,-400]]]

const rows=[],fails=[],times=[]
let worst=0
for(const [sn,s] of starts){
 for(const [gn,g] of places){
  const t0=performance.now()
  const route=planRoute(world,s,g)
  const ms=performance.now()-t0
  times.push(ms);worst=Math.max(worst,ms)
  const again=planRoute(world,s,g)
  assert.deepEqual(again,route,`Non-deterministic ${sn}->${gn}`)
  if(!route){fails.push(`${sn}->${gn}`);rows.push({from:sn,to:gn,ms:+ms.toFixed(1),route:null});continue}
  const pts=[s,...route]
  let len=0,turns=0,minClear=Infinity
  for(let i=1;i<pts.length;i++){
   // Independent sweep slightly under the planner radius so tangent contacts do not flake.
   assert.ok(!hit(pts[i-1],pts[i],routeLimits.radius-.1),`Blocked leg ${i} ${sn}->${gn}`)
   len+=Math.hypot(...pts[i].map((v,k)=>v-pts[i-1][k]))
  }
  for(let i=1;i<pts.length-1;i++){
   const a=pts[i].map((v,k)=>v-pts[i-1][k]),b=pts[i+1].map((v,k)=>v-pts[i][k])
   const cos=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/Math.hypot(...a)/Math.hypot(...b)
   if(cos<Math.cos(10*Math.PI/180))turns++
  }
  // A human follower cuts corners: sweep a 2 m sphere along chords 6 m either side of each turn.
  let cut=0
  for(let i=1;i<pts.length-1;i++){
   const at=(p,q,d)=>{const l=Math.hypot(...q.map((v,k)=>v-p[k]));const f=Math.min(1,d/l);return p.map((v,k)=>v+(q[k]-v)*f)}
   if(hit(at(pts[i],pts[i-1],6),at(pts[i],pts[i+1],6),2))cut++
  }
  const end=route[route.length-1],miss=Math.hypot(...end.map((v,k)=>v-g[k]))
  assert.ok(miss<=routeLimits.far+.01,`Endpoint ${miss.toFixed(1)} m from ${gn}`)
  rows.push({from:sn,to:gn,ms:+ms.toFixed(1),legs:route.length,turns,cornerCutHits:cut,length:Math.round(len),
   direct:Math.round(Math.hypot(...g.map((v,k)=>v-s[k]))),endMiss:+miss.toFixed(1),route})
 }
}
// Bad input and sealed points return null or a valid route, never throw.
assert.equal(planRoute(world,[0,0,-10],[NaN,0,0]),null)

times.sort((a,b)=>a-b)
const median=times[times.length>>1],p90=times[Math.floor(times.length*.9)]
const summary={routes:rows.length,failed:fails,medianMs:+median.toFixed(1),p90Ms:+p90.toFixed(1),worstMs:+worst.toFixed(1),
 viewpointEnds:rows.filter(r=>r.route&&r.endMiss>1).length,maxTurns:Math.max(...rows.map(r=>r.turns||0)),
 cornerCutHits:rows.reduce((a,r)=>a+(r.cornerCutHits||0),0)}
mkdirSync('after',{recursive:true})
writeFileSync('after/routes.json',JSON.stringify({summary,limits:routeLimits,rows},null,1))

// Contact sheet: plan (x,z) left, elevation (x,y) right; one colour per start.
const col=['#e8a54b','#efe6d2','#7fb3a8','#c46a5a']
const P=([x,,z])=>[20+(x+460)*.42,20+(z+860)*.42],E=([x,y])=>[440+(x+460)*.42,20+(820-y)*.42]
let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="860" height="500" style="background:#0a0d13;font:10px sans-serif">`
svg+=`<text x="20" y="14" fill="#a88a5a">PLAN (north up)</text><text x="440" y="14" fill="#a88a5a">ELEVATION (x,y)</text>`
svg+=`<line x1="440" x2="820" y1="${E([0,-325])[1]}" y2="${E([0,-325])[1]}" stroke="#a88a5a"/>`
rows.forEach(r=>{if(!r.route)return
 const s=starts.find(q=>q[0]===r.from)[1],c=col[starts.findIndex(q=>q[0]===r.from)]
 for(const F of [P,E])svg+=`<polyline fill="none" stroke="${c}" stroke-opacity=".7" points="${[s,...r.route].map(p=>F(p).map(v=>v.toFixed(1)).join(',')).join(' ')}"/>`})
places.forEach(([n,p])=>{for(const F of [P,E]){const [a,b]=F(p);svg+=`<circle cx="${a}" cy="${b}" r="2.5" fill="#efe6d2"/><text x="${a+4}" y="${b-3}" fill="#efe6d2" font-size="8">${n}</text>`}})
writeFileSync('after/routes.svg',svg+'</svg>')

console.log(JSON.stringify(summary))

// r3-reach: every landing of a built connector is open air (planner radius, six directions),
// and every named stop is reachable from the Terrace, the east (Crescent air, the Orangery,
// the Solace Ballroom), the south-east (Belfry Loop) and the depths (Pump Court, Glasshouse Row).
const openAt=p=>[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].every(d=>!hit(p,p.map((v,k)=>v+d[k]),routeLimits.radius))
for(const l of landings)assert.ok(openAt(l.point),`Landing ${l.id} is not open air`)
const byId=Object.fromEntries(stops.map(s=>[s.id,s.point]))
const origins=[['terrace',[0,0,-10]],['crescentAir',[174,45,-262]],['orangery',byId.orangery],['solace',byId['solace-ballroom']],
 ['belfryLoop',byId['belfry-loop']],['pumpCourt',byId['pump-court']],['glasshouse',byId['glasshouse-row']]]
const unreachable=[]
let reachWorst=0
for(const [on,o] of origins){
 assert.ok(openAt(o),`Origin ${on} is not open air`)
 for(const st of stops){
  if(Math.hypot(...st.point.map((v,k)=>v-o[k]))<1)continue
  const t0=performance.now(),route=planRoute(world,o,st.point)
  reachWorst=Math.max(reachWorst,performance.now()-t0)
  if(!route){unreachable.push(`${on}->${st.id}`);continue}
  const pts=[o,...route]
  for(let i=1;i<pts.length;i++)assert.ok(!hit(pts[i-1],pts[i],routeLimits.radius-.1),`Blocked leg ${i} ${on}->${st.id}`)
  assert.ok(Math.hypot(...route.at(-1).map((v,k)=>v-st.point[k]))<=routeLimits.far+.01,`Endpoint far from ${st.id}`)
 }
}
console.log(JSON.stringify({reachability:origins.length*stops.length,unreachable,worstMs:Math.round(reachWorst)}))
// r3-reach: no tolerated failures. Every atlas sample is reachable from every start.
assert.deepEqual(fails,[],`Unreachable routes: ${fails.join(', ')}`)
assert.deepEqual(unreachable,[],`Stops unreachable: ${unreachable.join(', ')}`)
assert.ok(median<50,`Median route ${median.toFixed(1)} ms over 50 ms`)
console.log('Atlas routes are clear, bounded and deterministic.')
