// Clusters the ghost survey (tools/audit/ghosts.mjs) and names the collision solid behind every ghost.
//   node tools/audit/ghost-report.mjs [dir=after/audit/ghosts]
// Ghost area is estimated as distinct 2 m surface cells hit by ghost rays (x 4 m2), so a wall seen by many
// probes is not counted twice. Each ghost point is matched to the collision primitive it lies on
// (city boxes by source mesh, painted faces, Undercity and labour proxies, the rail clearance envelope).
import * as T from 'three'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {circuit} from '../../src/district.js'
import {autoGraph} from '../../src/auto-fly.js'
const DIR=process.argv[2]||'after/audit/ghosts',C=8
let probes,entries
if(existsSync(`${DIR}/raw.ndjson`)&&existsSync(`${DIR}/entries.json`)){probes=readFileSync(`${DIR}/raw.ndjson`,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));entries=JSON.parse(readFileSync(`${DIR}/entries.json`,'utf8')).entries}
else{const r=JSON.parse(readFileSync(`${DIR}/raw.json`,'utf8'));probes=r.probes;entries=r.entries}
console.log('probes',probes.length)
// ---- collision primitives with sources (node build of the same city) ----
const {architecture}=await import('../../src/architecture.js')
const {LABOUR}=await import('../../src/labour.js')
const scene=new T.Scene(),r=architecture(scene,{clock:{value:0}});scene.updateMatrixWorld(true)
const si=scene.children.indexOf(r.south)
const known={0:'skyline',1:'levels',2:'strata',3:'gallery',4:'hotel (landmark)',5:'viaduct',6:'railway loop',7:'terrace',8:'heights',9:'causeways',10:'crescent',11:'hollow',12:'lyric',13:'belfry',14:'crown',15:'arcade',16:'spine',17:'life',18:'sky',19:'gondola stations',20:'depths',21:'links',22:'roads-deck',23:'civic',24:'sky-rail',26:'south skyline'}
const srcOf=o=>{let p=o;while(p.parent&&p.parent!==scene)p=p.parent;const i=scene.children.indexOf(p);return `#${i} ${p.name||known[i]||'?'}`}
const key=c=>c.map(v=>Math.round(v*20)).join(',')
const boxSrc=new Map(),M=new T.Matrix4()
scene.traverse(o=>{if(!o.isInstancedMesh||o.geometry.type!=='BoxGeometry'||scene.children.indexOf((()=>{let p=o;while(p.parent&&p.parent!==scene)p=p.parent;return p})())>si)return
 const s=srcOf(o);for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);M.premultiply(o.matrixWorld);boxSrc.set(key([M.elements[12],M.elements[13],M.elements[14]]),s)}})
const faceSrc=new Map(),a=new T.Vector3()
scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.geometry.attributes.tint)return;const pos=o.geometry.attributes.position,s=srcOf(o)
 for(let i=0;i<pos.count;i+=3){a.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);faceSrc.set(key(a.toArray()),s)}})
const prims=[] // {kind:'box'|'tri', data, src}
{const B=r.light.occluders().boxes,nOwn=r.world.occluders.boxes.length/15
 for(let i=0;i<B.length;i+=15){const c=[B[i],B[i+1],B[i+2]],k=i/15
  prims.push({kind:'box',b:Array.from(B.slice(i,i+15)),src:k>=nOwn?'Undercity proxy box':boxSrc.get(key(c))||(Math.abs(B[i+13]-6.5)<.01&&Math.abs(B[i+14]-3.6)<.01?'rail clearance envelope (collision.js TRACK)':'box (unmatched source)')})}
 for(const [x,y,z,w,h,d] of LABOUR.solids)prims.push({kind:'box',b:[x,y,z,1,0,0,0,1,0,0,0,1,w/2,h/2,d/2],src:'labour proxy box'})
 const F=r.world.occluders.faces
 for(let i=0;i<F.length;i+=9)prims.push({kind:'tri',f:Array.from(F.slice(i,i+9)),src:(faceSrc.get(key([F[i],F[i+1],F[i+2]]))||'?')+' (painted face)'})}
const CELL=16,grid=new Map()
for(const [n,p] of prims.entries()){let lo,hi
 if(p.kind==='box'){const b=p.b,e=[0,1,2].map(k=>Math.abs(b[3+k])*b[12]+Math.abs(b[6+k])*b[13]+Math.abs(b[9+k])*b[14]);lo=[0,1,2].map(k=>b[k]-e[k]);hi=[0,1,2].map(k=>b[k]+e[k])}
 else{const f=p.f;lo=[0,1,2].map(k=>f[k]+Math.min(0,f[3+k],f[6+k]));hi=[0,1,2].map(k=>f[k]+Math.max(0,f[3+k],f[6+k]))}
 for(let x=Math.floor(lo[0]/CELL);x<=Math.floor(hi[0]/CELL);x++)for(let y=Math.floor(lo[1]/CELL);y<=Math.floor(hi[1]/CELL);y++)for(let z=Math.floor(lo[2]/CELL);z<=Math.floor(hi[2]/CELL);z++){const k=x+','+y+','+z;(grid.get(k)||grid.set(k,[]).get(k)).push(n)}}
function boxDist(b,p){let s=0;const d=[p[0]-b[0],p[1]-b[1],p[2]-b[2]];for(let k=0;k<3;k++){const l=Math.abs(d[0]*b[3+k*3]+d[1]*b[4+k*3]+d[2]*b[5+k*3])-b[12+k];if(l>0)s+=l*l}return Math.sqrt(s)}
const tri=new T.Triangle(),q=new T.Vector3(),pv=new T.Vector3()
function triDist(f,p){tri.a.set(f[0],f[1],f[2]);tri.b.set(f[0]+f[3],f[1]+f[4],f[2]+f[5]);tri.c.set(f[0]+f[6],f[1]+f[7],f[2]+f[8]);tri.closestPointToPoint(pv.fromArray(p),q);return q.distanceTo(pv)}
function which(p){let best=null,bd=.6
 for(const n of grid.get(p.map(v=>Math.floor(v/CELL)).join(','))||[]){const P=prims[n],d=P.kind==='box'?boxDist(P.b,p):triDist(P.f,p);if(d<bd){bd=d;best=P.src}}
 return best||(p[1]<-324?'ground plane (collision.js GROUND)':'moving/analytic solid (blimp, express cars) or unmatched')}
// ---- clusters ----
const route=circuit.map(p=>new T.Vector3(...p)),nodes=autoGraph.nodes.map(n=>new T.Vector3(...n.p))
const near=(c,list)=>Math.round(Math.min(...list.map(p=>p.distanceTo(new T.Vector3(...c)))))
function cluster(kind,pick){
 const cells=new Map()
 probes.forEach((pr,pi)=>{for(const g of pr[kind]){const p=g.slice(0,3),k=p.map(v=>Math.floor(v/C)).join(',')
  let c=cells.get(k);if(!c)cells.set(k,c={rays:0,surf:new Set(),probes:new Set(),src:{},drawn:{},y:[]})
  c.rays++;c.surf.add(p.map(v=>Math.floor(v/2)).join(','));c.probes.add(pi)
  const s=pick(g,p);c.src[s]=(c.src[s]||0)+1
  const d=entries[g[5]]?.path||'nothing';c.drawn[d]=(c.drawn[d]||0)+1;if(c.y.length<50)c.y.push(p[1])}})
 const seen=new Set(),out=[]
 for(const k of cells.keys()){if(seen.has(k))continue;seen.add(k);const st=[k],cl={rays:0,area_m2:0,probes:new Set(),src:{},drawn:{},lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9]}
  while(st.length){const kk=st.pop(),c=cells.get(kk),xyz=kk.split(',').map(Number);cl.rays+=c.rays;cl.area_m2+=c.surf.size*4;c.probes.forEach(x=>cl.probes.add(x))
   for(const [s,v] of Object.entries(c.src))cl.src[s]=(cl.src[s]||0)+v;for(const [s,v] of Object.entries(c.drawn))cl.drawn[s]=(cl.drawn[s]||0)+v
   for(let i=0;i<3;i++){cl.lo[i]=Math.min(cl.lo[i],xyz[i]*C);cl.hi[i]=Math.max(cl.hi[i],(xyz[i]+1)*C)}
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){const nk=(xyz[0]+dx)+','+(xyz[1]+dy)+','+(xyz[2]+dz);if(cells.has(nk)&&!seen.has(nk)){seen.add(nk);st.push(nk)}}}
  const centre=cl.lo.map((v,i)=>(v+cl.hi[i])/2),top=o=>Object.fromEntries(Object.entries(o).sort((x,y)=>y[1]-x[1]).slice(0,5))
  out.push({area_m2:cl.area_m2,rays:cl.rays,probes:cl.probes.size,lo:cl.lo,hi:cl.hi,centre,to_circuit_m:near(centre,route),to_auto_node_m:near(centre,nodes),solid:top(cl.src),drawn_behind:top(cl.drawn)})}
 return out.sort((x,y)=>y.area_m2-x.area_m2)
}
// per collision source: 40 m tiles (area from distinct 2 m surface cells), to see where each kind sits
const tiles={}
const ghosts=cluster('ghosts',(g,p)=>{const s=which(p),k=p.map(v=>Math.floor(v/40)*40).join(',');const t=(tiles[s]||(tiles[s]={}));const c=t[k]||(t[k]={surf:new Set(),rays:0,ylo:1e9,yhi:-1e9,drawn:{}});c.surf.add(p.map(v=>Math.floor(v/2)).join(','));c.rays++;c.ylo=Math.min(c.ylo,p[1]);c.yhi=Math.max(c.yhi,p[1]);const d=entries[g[5]]?.path||'nothing';c.drawn[d]=(c.drawn[d]||0)+1;return s})
const tileRows=Object.fromEntries(Object.entries(tiles).map(([s,t])=>[s,Object.entries(t).map(([k,c])=>({tile:k,area_m2:c.surf.size*4,y:[Math.round(c.ylo),Math.round(c.yhi)],to_circuit_m:near(k.split(',').map(v=>+v+20),route),drawn_behind:Object.entries(c.drawn).sort((a,b)=>b[1]-a[1]).slice(0,2)})).sort((a,b)=>b.area_m2-a.area_m2).slice(0,12)]))
const NONSOLID=/^(cloth|swing|greenery|smoke|blimp|eye|eye-light|sky-transit|sky-lamps|roads-traffic|life-traffic|undercity-life|labour-life|civic-anim|civic-folk|gondola)|^Group#(28|57|58|59|63|66|67)\b/
const phantomsAll=cluster('phantoms',g=>{const e=entries[g[5]];return e?(e.path.split('/')[0]+' '+(e.defs||'')).trim():'?'})
// totals
const tot={probes:probes.length,rays:0,agree:0,ghost:0,phantom:0,bothFar:0};for(const p of probes)for(const k of ['rays','agree','ghost','phantom','bothFar'])tot[k]+=p[k]
const byTag={};for(const p of probes){const t=byTag[p.tag]||(byTag[p.tag]={probes:0,rays:0,ghost:0,phantom:0});t.probes++;t.rays+=p.rays;t.ghost+=p.ghost;t.phantom+=p.phantom}
// ghost area by source
const ghostBySrc={};for(const g of ghosts)for(const [s,v] of Object.entries(g.solid)){ghostBySrc[s]=(ghostBySrc[s]||0)+g.area_m2*v/g.rays}
// phantom by drawn mesh, split by designed-non-solid
const phBySrc={};for(const p of probes)for(const g of p.phantoms){const e=entries[g[5]];const s=e?e.path.split('/')[0]+(e.defs?' ['+e.defs+']':''):'?';phBySrc[s]=(phBySrc[s]||0)+1}
// fog-faint drawn solids by height band
const bands={};for(const p of probes)for(const [b,v] of Object.entries(p.bands||{})){const o=bands[b]||(bands[b]={n:0,faint:0,w:[]});o.n+=v.n;o.faint+=v.faint;o.w.push(...v.w)}
const bandRows=Object.entries(bands).map(([b,o])=>{o.w.sort((x,y)=>x-y);return {y:+b,rays:o.n,faintPct:+(100*o.faint/o.n).toFixed(1),medianWeber:o.w.length?o.w[o.w.length>>1]:null,p10Weber:o.w.length?o.w[Math.floor(o.w.length*.1)]:null}}).sort((x,y)=>x.y-y.y)
const faint=cluster('faint',()=>'drawn solid indistinguishable from the bare sky/fog (Weber < 0.1)')
const rep={totals:tot,byTag,ghostTilesBySource:tileRows,ghostAreaBySource:Object.fromEntries(Object.entries(ghostBySrc).sort((x,y)=>y[1]-x[1]).map(([s,v])=>[s,Math.round(v)])),ghosts:ghosts.slice(0,80),
 phantomRaysByDrawnMesh:Object.fromEntries(Object.entries(phBySrc).sort((x,y)=>y[1]-x[1]).slice(0,40)),
 phantomsSolidLooking:phantomsAll.filter(c=>Object.keys(c.solid).some(s=>!NONSOLID.test(s))).slice(0,60),
 faintBands:bandRows,faintClusters:faint.slice(0,30)}
writeFileSync(`${DIR}/report.json`,JSON.stringify(rep,null,1))
const L=[`probes ${tot.probes}, rays ${tot.rays}: agree ${(100*tot.agree/tot.rays).toFixed(1)}%, both far ${(100*tot.bothFar/tot.rays).toFixed(1)}%, ghost ${(100*tot.ghost/tot.rays).toFixed(2)}%, phantom ${(100*tot.phantom/tot.rays).toFixed(2)}%`,
 'by probe set: '+JSON.stringify(byTag),'','ghost (invisible) surface area by collision source, m2:',...Object.entries(rep.ghostAreaBySource).slice(0,25).map(([s,v])=>`  ${v}  ${s}`),
 '','largest ghost clusters:',...ghosts.slice(0,30).map(g=>`  ${g.area_m2} m2 (${g.rays} rays, ${g.probes} probes) x ${g.lo[0]}..${g.hi[0]} y ${g.lo[1]}..${g.hi[1]} z ${g.lo[2]}..${g.hi[2]}; circuit ${g.to_circuit_m} m, auto node ${g.to_auto_node_m} m\n     solid: ${JSON.stringify(g.solid)}\n     drawn behind: ${JSON.stringify(g.drawn_behind)}`),
 '','phantom rays by drawn mesh:',...Object.entries(rep.phantomRaysByDrawnMesh).slice(0,25).map(([s,v])=>`  ${v}  ${s}`),
 '','largest phantom clusters of solid-looking meshes (drawn, no collision):',...rep.phantomsSolidLooking.slice(0,25).map(g=>`  ${g.area_m2} m2 (${g.probes} probes) x ${g.lo[0]}..${g.hi[0]} y ${g.lo[1]}..${g.hi[1]} z ${g.lo[2]}..${g.hi[2]}; circuit ${g.to_circuit_m} m: ${JSON.stringify(g.solid)}`),
 '','drawn solids vs bare sky by height band (Weber contrast in the finished frame; faint = < 0.1 and <= 4/255):',...bandRows.map(b=>`  y ${b.y}..${b.y+20}: ${b.rays} rays, faint ${b.faintPct}%, median ${b.medianWeber}, p10 ${b.p10Weber}`),
 '','faint clusters (within 120 m of a probe):',...faint.slice(0,15).map(g=>`  ${g.area_m2} m2 x ${g.lo[0]}..${g.hi[0]} y ${g.lo[1]}..${g.hi[1]} z ${g.lo[2]}..${g.hi[2]}, circuit ${g.to_circuit_m} m; drawn: ${JSON.stringify(g.drawn_behind)}`)]
writeFileSync(`${DIR}/summary.txt`,L.join('\n')+'\n');console.log(L.join('\n'))
