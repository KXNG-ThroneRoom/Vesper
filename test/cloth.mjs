// r4-cloth (2026-12-16). Run with node test/cloth.mjs. The cloth (src/banners.js) is added after
// collision capture, so it can never block a sweep; this checks instead that no piece can even swing
// into the air the guided flight, the arrival, the World stops or the Auto fly graph use, that every
// cluster was actually built against the real city, and that the draw-call budget holds.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {banners,clothPieces} from '../src/banners.js'
import {circuit,arrival} from '../src/district.js'
import {stops} from '../src/stops.js'
import {autoGraph} from '../src/auto-fly.js'
import {windAt,windDirection} from '../src/wind.js'
import {createPilot} from '../src/pilot.js'
import {createCourse} from '../src/course.js'
import {mergePlaces} from '../src/atlas.js'

const scene=new T.Scene()
const t0=performance.now()
const {world}=architecture(scene,{})
const ms=performance.now()-t0
const st=banners.stats
console.log('cloth',JSON.stringify(st),'architecture ms',Math.round(ms))

// Budget: two draw calls (cloth + halos), well under the six allowed.
const meshes=[];scene.traverse(o=>{if(o.isMesh&&/^cloth/.test(o.name))meshes.push(o)})
assert.ok(meshes.length<=6,'cloth draw calls '+meshes.length)
assert.equal(meshes.length,st.drawCalls)
// Every cluster found its walls, roofs, lamps and lanes.
// r5-cloth: great banners on the procession towers, the hotel, the circuit, the Lyric, the Belfry and the
// rich towers; streamers on the crowns; flagstaff and gonfalon rows; festoons across the lower streets.
const need={procession:4,hotel:2,circuit:2,lyric:3,belfry:2,rich:3,high:2,streamers:16,flags:10,gonfalons:10,festoons:150,
 crescent:8,roofs:4,festival:40,span:20,washing:20,awnings:5,valances:4}
for(const [k,n] of Object.entries(need))assert.ok((st.sites[k]||0)>=n,`cluster ${k}: ${st.sites[k]||0} < ${n}`)

// How far each vertex can reach: a flag turns right round its mast (its whole distance down the
// fly); hanging cloth swings out up to ~33° (0.55 of its distance below the edge); a great banner
// (mode 5) bellies at most ~3 m off its wall and its hem slides sideways at most 4% of its length;
// every piece also rides its cord's sag. Spheres about the rest positions, a few centimetres of thickness added.
const g=meshes.find(m=>m.name==='cloth').geometry
const P=g.getAttribute('position'),A=g.getAttribute('anchor'),C=g.getAttribute('cloth'),L=g.getAttribute('line')
// spheres carry the index of the piece they belong to (clothPieces[k].from..to)
const owner=new Int32Array(A.count).fill(-1)
clothPieces.forEach((c,k)=>{for(let i=c.from;i<c.to;i++)owner[i]=k})
const spheres=[]
for(let i=0;i<A.count;i+=2){
 const m=C.getW(i),flag=m===3,s=C.getX(i),o=flag?[A.getX(i),A.getY(i),A.getZ(i)]:[P.getX(i),P.getY(i),P.getZ(i)]
 spheres.push([...o,(flag?s:m===4?.3:m===5?3.2+.04*C.getY(i):.55*s)+L.getX(i)+.3,owner[i]])
}
// gap from p to the nearest reach (only r5 pieces when asked); gap.piece names the nearest piece
function gap(p,r5=false){
 let best=Infinity,k=-1
 for(const s of spheres){if(r5&&!(clothPieces[s[4]]?.r5))continue;const d=Math.hypot(s[0]-p[0],s[1]-p[1],s[2]-p[2])-s[3];if(d<best){best=d;k=s[4]}}
 gap.piece=clothPieces[k];return best
}
const name=c=>c?c.kind+" "+c.site+" "+c.centre.join(","):"?"

const loop=new T.CatmullRomCurve3(circuit.map(p=>new T.Vector3(...p)),true)
let worstRoute=Infinity
for(const p of [...loop.getSpacedPoints(900).map(v=>v.toArray()),...arrival])worstRoute=Math.min(worstRoute,gap(p))
let worstStop=Infinity,stopName=''
for(const s of stops){const d=gap(s.point);if(d<worstStop){worstStop=d;stopName=s.id}}
let worstNode=Infinity,nodeAt=null
for(const n of autoGraph.nodes){const d=gap(n.p)-Math.min(10,(n.clr||10)*.5);if(d<worstNode){worstNode=d;nodeAt=n.p}}
if(worstNode<0){gap(nodeAt);console.log('node culprit',name(gap.piece))}
console.log('clearance: guided route',worstRoute.toFixed(1),'m; stops',worstStop.toFixed(1),'m ('+stopName+'); auto-fly nodes beyond half their clearance',worstNode.toFixed(1),'m',JSON.stringify(nodeAt))
assert.ok(worstRoute>=8,'cloth within 8 m of the guided route')
assert.ok(worstStop>=6,'cloth within 6 m of a stop')
assert.ok(worstNode>=0,'cloth inside an auto-fly node clearance')
assert.ok(clothPieces.length>=120,"pieces "+clothPieces.length)

// r5-cloth: the atlas courses (as test/courses.mjs flies them, from the terrace and from each place)
// keep clear of the reach of every piece this round added (r4 laundry and bunting sit by places on
// purpose: the Washing Lane course sinks under its washing).
{
 let worstCourse=Infinity,where=null;const hits=new Set()
 const places=mergePlaces(stops)
 for(const mode of ['terrace','local']){
  const bird=new T.Group(),camera=new T.PerspectiveCamera(60,1.6,.24,4600),pilot=createPilot(camera,bird,world)
  for(const p of places){
   if(mode==='terrace')pilot.launch()
   const path=createCourse(world)
   path.set(p,bird.position.toArray())
   if(!path.start(bird.position,pilot))continue
   let count=0
   while(path.active&&count++<4500){
    if(!pilot.follow(1/30,path.advance(1/30)))break
    if(count%6===0){const q=bird.position.toArray(),d=gap(q,true);if(d<3)hits.add(name(gap.piece)+" <- "+p.name+" "+q.map(Math.round).join(","));if(d<worstCourse){worstCourse=d;where=[p.name,...q.map(Math.round)]}}
   }
  }
 }
 console.log('clearance: atlas courses',worstCourse.toFixed(1),'m',JSON.stringify(where),[...hits].join('; '))
 assert.ok(worstCourse>=3,'cloth within 3 m of an atlas course')
}

// One wind everywhere: a CPU mirror of the drape's steady part (no flutter). At several clocks,
// every hanging hem must swing downwind (or not at all) and every flag fly downwind.
{
 const N=g.getAttribute('normal'),H=g.getAttribute('hang')
 let hems=0,against=0,flags=0,worstFlag=0
 for(const t of [20,70,130,190]){
  const [dx,dz]=windDirection(t)
  for(let i=0;i<A.count;i++){
   const mode=C.getW(i),s=C.getX(i),Lc=C.getY(i)
   if(s<Lc-1e-4||mode<.5)continue
   const W=windAt(A.getX(i),A.getY(i),A.getZ(i),t)
   if(mode>2.5&&mode<3.5){const m=Math.hypot(W[0],W[2]);worstFlag=Math.max(worstFlag,Math.acos(Math.min(1,(W[0]*dx+W[2]*dz)/m)));flags++;continue}
   if(mode>3.5)continue
   const n=[N.getX(i),N.getY(i),N.getZ(i)],sig=W[0]*n[0]+W[2]*n[2],heavy=Math.min(1,Math.max(0,(Lc-1.2)/9.8)),w0=.3+.7*heavy
   const th=1.45*sig*Math.abs(sig)/(sig*sig+w0*w0)
   const swing=th*(n[0]*dx+n[2]*dz)   // sign of the hem's horizontal move along the wind
   hems++;if(swing<-1e-6)against++
  }
 }
 console.log('one wind: hems',hems,'swinging upwind',against,'; flags',flags,'worst flag bearing off the wind',(worstFlag*180/Math.PI).toFixed(1)+'°')
 assert.equal(against,0,'a hem swings upwind')
 assert.ok(worstFlag<.01,'a flag flies off the wind')
}
console.log('test/cloth.mjs passed:',clothPieces.length,'pieces')
