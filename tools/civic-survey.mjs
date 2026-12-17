// r6-civic survey: which module owns the solids near a point, and how much open air a box of space has.
// Records every pre-collision draw module from architecture.js with its add() transform.
//   node tools/civic-survey.mjs dump <file.json>          all boxes/quads (world AABBs, tagged by module)
//   node tools/civic-survey.mjs who x y z [r]             modules with solids within r of the point
//   node tools/civic-survey.mjs free x0 y0 z0 x1 y1 z1     solids overlapping that AABB (module, aabb)
//   node tools/civic-survey.mjs column x z y0 y1          what stands in a vertical column (sorted by y)
import {writeFileSync} from 'node:fs'
import {crescent} from '../src/east.js'
import {hollow} from '../src/hollow.js'
import {lyric} from '../src/lyric.js'
import {causeways} from '../src/ways.js'
import {belfry} from '../src/belfry.js'
import {heights} from '../src/heights.js'
import {arcade} from '../src/arcade.js'
import {crown} from '../src/crown.js'
import {station} from '../src/station.js'
import {spine} from '../src/spine.js'
import {sky} from '../src/sky.js'
import {depths} from '../src/depths.js'
import {life} from '../src/life.js'
import {levels} from '../src/levels.js'
import {strata} from '../src/strata.js'
import {skyline,gallery} from '../src/city.js'
import {landmark} from '../src/landmark.js'
import {district,rail} from '../src/district.js'
import {viaduct} from '../src/viaduct.js'
import {terrace} from '../src/terrace.js'
import {links} from '../src/links.js'
import {stations} from '../src/gondolas.js'
import {roads} from '../src/roads.js'
void station

const mods=[['skyline',skyline],['levels',levels],['strata',strata],['gallery',gallery,0,79,-26],
 ['hotel',landmark,...district.hotel],['viaduct',viaduct,...rail.origin,rail.turn],['terrace',terrace],
 ['heights',heights],['causeways',causeways],['crescent',crescent],['hollow',hollow],
 ['lyric',lyric,...district.lyric,Math.PI],['belfry',belfry,...district.belfry],['crown',crown],['arcade',arcade],
 ['spine',spine],['life',life],['sky',sky],['gondola',stations],['depths',depths],['links',links],['roads',roads]]
export function record(){
 const B=[],Q=[]
 for(const [name,draw,ox=0,oy=0,oz=0,a=0] of mods){
  const c=Math.cos(a),s=Math.sin(a)
  const W=(x,y,z)=>[ox+x*c+z*s,oy+y,oz-x*s+z*c]
  draw({box(x,y,z,w,h,d,col){
    const p=W(x,y,z),ww=Math.abs(w*c)+Math.abs(d*s),dd=Math.abs(w*s)+Math.abs(d*c)
    B.push({m:name,lo:[p[0]-ww/2,p[1]-h/2,p[2]-dd/2],hi:[p[0]+ww/2,p[1]+h/2,p[2]+dd/2],col})},
   quad(...v){const ps=v.slice(0,4).map(q=>W(...q));Q.push({m:name,lo:[0,1,2].map(k=>Math.min(...ps.map(p=>p[k]))),hi:[0,1,2].map(k=>Math.max(...ps.map(p=>p[k])))})},
   glow(){}})
 }
 return {B,Q}
}
const hit=(a,lo,hi)=>a.lo[0]<=hi[0]&&a.hi[0]>=lo[0]&&a.lo[1]<=hi[1]&&a.hi[1]>=lo[1]&&a.lo[2]<=hi[2]&&a.hi[2]>=lo[2]
const f=v=>v.map(n=>n.toFixed(1)).join(',')
if(import.meta.url===`file://${process.argv[1]}`){
 const [cmd,...a]=process.argv.slice(2),n=a.map(Number)
 const {B,Q}=record()
 if(cmd==='dump')writeFileSync(a[0],JSON.stringify({B,Q}))
 else{
  let lo,hi
  if(cmd==='who'){const r=n[3]||5;lo=[n[0]-r,n[1]-r,n[2]-r];hi=[n[0]+r,n[1]+r,n[2]+r]}
  else if(cmd==='free'){lo=n.slice(0,3);hi=n.slice(3,6)}
  else if(cmd==='column'){lo=[n[0]-.5,n[2],n[1]-.5];hi=[n[0]+.5,n[3],n[1]+.5]}
  const out=[...B.map(b=>['box',b]),...Q.map(q=>['quad',q])].filter(([,b])=>hit(b,lo,hi))
  out.sort((x,y)=>x[1].lo[1]-y[1].lo[1])
  const big=out.filter(([,b])=>(b.hi[0]-b.lo[0])*(b.hi[2]-b.lo[2])>4||cmd!=='column')
  console.log(out.length,'items');for(const [k,b] of big.slice(0,+process.env.N||60))console.log(k,b.m,'lo',f(b.lo),'hi',f(b.hi),b.col!=null?b.col.toString(16):'')
 }
}
