// Auto fly survey (auto, 2026-12-15): bakes the flaneur's viewpoint graph into src/auto-fly.js.
// Run from this folder after district geometry changes: node auto-survey.mjs  (about a minute).
// 1. lamps and lit windows; 2. open-air candidates scored by warm light in clear sight, facades
// near and roofs overhead; 3. place viewpoints, stops, the circuit, warm nodes and a sky layer,
// linked by swept-clear legs, pruned of dead ends and pockets, with blank-wall gazes marked.
import * as T from 'three'
import {readFileSync,writeFileSync} from 'node:fs'
import {architecture} from './src/architecture.js'
import {mergePlaces} from './src/atlas.js'
import {stops} from './src/stops.js'
import {circuit} from './src/district.js'
const scene=new T.Scene()
const {world}=architecture(scene,{})
scene.updateMatrixWorld(true)
const A={x:0,y:0,z:0},B={x:0,y:0,z:0}
let nc=0
const hit=(p,q,r)=>{nc++;A.x=p[0];A.y=p[1];A.z=p[2];B.x=q[0];B.y=q[1];B.z=q[2];return world.cast(A,B,r)}
const AX=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const open=(p,r)=>AX.every(d=>!hit(p,[p[0]+d[0],p[1]+d[1],p[2]+d[2]],r))
let CANDS,GRAPH
// --- 1. lights
let LIGHTS
{
const lights=[],wins=[]
const v=new T.Vector3()
scene.traverse(o=>{
 if(!o.isMesh)return
 const g=o.geometry
 const cr=g.getAttribute('centerRadius'),rad=g.getAttribute('radiance')
 if(cr){for(let i=0;i<cr.count;i++){v.set(cr.getX(i),cr.getY(i),cr.getZ(i)).applyMatrix4(o.matrixWorld);
   const r=rad.getX(i),gg=rad.getY(i),b=rad.getZ(i),w=rad.getW(i);lights.push([v.x,v.y,v.z,cr.getW(i),(r-b)*w])}}
 const pane=g.getAttribute('paneId')
 if(pane){const p=g.getAttribute('position');for(let i=0;i<p.count;i+=6){const id=pane.getZ(i);if(id>=1){v.set((p.getX(i)+p.getX(i+2))/2,(p.getY(i)+p.getY(i+2))/2,(p.getZ(i)+p.getZ(i+2))/2).applyMatrix4(o.matrixWorld);wins.push([v.x,v.y,v.z])}}}
})
console.log('lights',lights.length,'wins',wins.length)
const inB=p=>Math.abs(p[0]-15)<260&&p[2]>-560&&p[2]<40
console.log('in district',lights.filter(inB).length,wins.filter(inB).length)
// y histogram
const hist={};for(const p of [...lights,...wins].filter(inB)){const k=Math.floor(p[1]/50)*50;hist[k]=(hist[k]||0)+1}
console.log(hist)
LIGHTS=({lights:lights.filter(inB).map(a=>a.map(x=>+x.toFixed(1))),wins:wins.filter(inB).map(a=>a.map(x=>+x.toFixed(1)))})

}
const {lights,wins}=LIGHTS
// --- 2. candidates
{
// light grid for quick lookup
const G=20,grid=new Map()
const key=(x,y,z)=>Math.floor(x/G)+','+Math.floor(y/G)+','+Math.floor(z/G)
for(const l of lights){const k=key(l[0],l[1],l[2]);(grid.get(k)||grid.set(k,[]).get(k)).push([l[0],l[1],l[2],3])}
for(const w of wins){const k=key(w[0],w[1],w[2]);(grid.get(k)||grid.set(k,[]).get(k)).push([w[0],w[1],w[2],1])}
function warmth(p,R=80,los=false){
 let s=0
 const gx=Math.floor(p[0]/G),gy=Math.floor(p[1]/G),gz=Math.floor(p[2]/G),n=Math.ceil(R/G)
 for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(let k=-n;k<=n;k++){
  const c=grid.get((gx+i)+','+(gy+j)+','+(gz+k));if(!c)continue
  for(const l of c){const d=Math.hypot(l[0]-p[0],l[1]-p[1],l[2]-p[2]);if(d>R||d<6)continue
   let w=l[3]/(1+(d/30)**2)
   if(los){const h=hit(p,l,.3);if(h&&h.t*d<d-3)continue}
   s+=w}
 }
 return s
}
const cand=[]
const S=12
for(let y=-296;y<=420;y+=S)for(let x=-200;x<=230;x+=S)for(let z=-520;z<=0;z+=S){
 const p=[x,y,z]
 if(!open(p,6))continue
 cand.push({p,w:warmth(p,70)})
}
console.log('open cands',cand.length,'casts',nc)
cand.sort((a,b)=>b.w-a.w)
// refine top with LOS and facade/roof
const top=cand.slice(0,12000)
for(const c of top){
 c.v=warmth(c.p,70,true)
 c.near=!open(c.p,15)        // a facade within ~15 m
 const up=hit(c.p,[c.p[0],c.p[1]+45,c.p[2]],3);c.roof=!!up
}
top.sort((a,b)=>b.v*(b.near?1.25:1)*(b.roof?1.3:1)-a.v*(a.near?1.25:1)*(a.roof?1.3:1))
const pick=[]
for(const c of top){if(pick.length>=70)break;if(pick.some(q=>Math.hypot(q.p[0]-c.p[0],(q.p[1]-c.p[1])*1.5,q.p[2]-c.p[2])<36))continue;pick.push(c)}
const bands={};for(const c of pick){const b=Math.floor(c.p[1]/100)*100;bands[b]=(bands[b]||0)+1}
console.log(bands)
CANDS=({top:top.map(c=>({p:c.p,v:+c.v.toFixed(1),near:c.near,roof:c.roof})),pick:pick.map(c=>({p:c.p,v:+c.v.toFixed(1),near:c.near,roof:c.roof})),all:cand.map(c=>[...c.p,+c.w.toFixed(1)])})
console.log(pick.slice(0,20).map(c=>JSON.stringify(c.p)+' '+c.v.toFixed(0)+(c.near?' N':'')+(c.roof?' R':'')).join('\n'))

}
const {top,all}=CANDS
// --- 3. graph
{
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const inHome=p=>p[0]>-185&&p[0]<215&&p[2]>-500&&p[2]<-8
const nodes=[]
const far=(p,s)=>nodes.every(n=>Math.hypot(n.p[0]-p[0],(n.p[1]-p[1])*1.3,n.p[2]-p[2])>=s)
// 1. places: best warm open viewpoint 16-60 m from each place with a clear view of it
const places=mergePlaces(stops)
const warmAt=new Map(top.map(c=>[c.p.join(),c]))
for(const [pi,pl] of places.entries()){
 const g=pl.point
 let best=null,bs=-1e9
 for(const c of all){
  const p=[c[0],c[1],c[2]],d=dist(p,g)
  if(d<14||d>60)continue
  if(!open(p,10))continue
  const q=hit(p,g,1.5);if(q&&q.t*d<d-6)continue
  // Prefer roomy air (a turning glider needs ~15 m each side) over the very warmest pocket.
  const s=c[3]-Math.abs(d-30)*1.5+(p[1]>=g[1]-5?10:0)+(open(p,16)?120:0)
  if(s>bs){bs=s;best=p}
 }
 const OVR={ground:[16,-284,-52]};if(OVR[pl.id])best=OVR[pl.id]
 if(best){nodes.push({p:best,warm:0,place:pi,id:pl.id});console.log('place',pl.id,best,bs.toFixed(0))}
 else console.log('NO viewpoint',pl.id)
}
// 1b. stops themselves (collision-clear by contract) and the validated circuit
for(const [pi,pl] of places.entries())if(pl.kind==='stop'&&open(pl.point,10)&&far(pl.point,12))nodes.push({p:pl.point,warm:0,place:pi,id:pl.id+'*'})
for(const c of circuit)if(far(c,22)&&open(c,5)){let pi=-1;places.forEach((pl,i)=>{if(dist(pl.point,c)<62&&!nodes.some(n=>n.place===i))pi=i});nodes.push({p:c,warm:0,place:pi>=0?pi:undefined,circ:true})}
// 2. warm nodes
const score=c=>c.v*(c.near?1.25:1)*(c.roof?1.3:1)
const sorted=top.filter(c=>inHome(c.p)).sort((a,b)=>score(b)-score(a))
const maxS=score(sorted[0])
for(const c of sorted){if(nodes.length>=95)break;if(!far(c.p,38))continue;if(!open(c.p,10))continue;nodes.push({p:c.p,warm:score(c)/maxS,near:c.near,roof:c.roof})}
// 2b. fill sparse places: any open cand far (>70) from all nodes with modest warmth
const filler=all.filter(c=>inHome(c)&&c[3]>40).sort((a,b)=>b[3]-a[3])
for(const c of filler){if(nodes.length>=140)break;const p=[c[0],c[1],c[2]];if(!far(p,62))continue;if(!open(p,10))continue;nodes.push({p,warm:Math.min(.5,c[3]/150),fill:true})}
// 2c. coverage fill (round 3): every quarter of the district in every band below the sky gets
// viewpoints, so the wanderer is able to spend time west and in the depths, not only where it is
// warmest. The dark quarters are full of blind pockets, so a fill node must already have two
// swept-clear legs to the graph; passes repeat so chains can grow in from the connected edge.
// Off by default (FILL_OPEN=16 turns it on): in trials the fill viewpoints sat in tight dark
// streets and cost more facade skims than the coverage was worth; columns do that job instead.
const FILL_OPEN=+(process.env.FILL_OPEN||0)
{const band=y=>y<-200?0:y<-50?1:y<150?2:3,quad=p=>(p[0]<15?0:1)+(p[2]<-255?0:2),WANT=FILL_OPEN?[7,7,7,6]:[0,0,0,0]
 const count=()=>{const t={};for(const n of nodes){if(n.sky)continue;const k=band(n.p[1])+':'+quad(n.p);t[k]=(t[k]||0)+1}return t}
 const linkable=(a,b)=>{const h=Math.hypot(a[0]-b[0],a[2]-b[2]),dy=Math.abs(a[1]-b[1]),d=Math.hypot(h,dy)
  if(d<20||d>180)return false
  const steep=dy/Math.max(h,1);if(steep>.42&&(dy<60||!(h<0.6*dy+60)||h<.31*dy))return false
  const r=steep>.42?8:6;return !hit(a,b,r)&&!hit(b,a,r)}
 const pool=all.filter(c=>inHome(c)&&c[1]<400).sort((a,b)=>b[3]-a[3]);let added=0
 for(let pass=0;pass<4;pass++){
  const t=count();let grew=0
  for(const c of pool){const p=[c[0],c[1],c[2]],k=band(p[1])+':'+quad(p)
   if((t[k]||0)>=WANT[band(p[1])]||!far(p,44)||!open(p,FILL_OPEN))continue
   let links=0;for(const n of nodes){if(n.sky&&n.p[1]>340)continue;if(linkable(p,n.p)&&++links>=2)break}
   if(links<2)continue
   nodes.push({p,warm:Math.min(.5,c[3]/150),fill:true});t[k]=(t[k]||0)+1;added++;grew++}
  if(!grew)break
 }
 console.log('coverage fill added',added,JSON.stringify(count()))}
// 3. sky nodes
for(const y of [330,460,600,700])for(let x=-140;x<=190;x+=75)for(let z=-470;z<=-40;z+=75){
 const p=[x+(y%150?20:0),y,z];if(open(p,25))nodes.push({p,warm:0,sky:true})}
// warmth for place/sky nodes from nearby lights already in cands
for(const n of nodes)if((n.place!=null||n.circ)&&!n.warm){let w=0;for(const c of top)if(dist(c.p,n.p)<14)w=Math.max(w,score(c)/maxS);n.warm=Math.max(n.place!=null?.35:.1,w)}
console.log('nodes',nodes.length,'sky',nodes.filter(n=>n.sky).length)
// edges
const E=nodes.map(()=>[])
let ne=0
for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
 const a=nodes[i].p,b=nodes[j].p,h=Math.hypot(a[0]-b[0],a[2]-b[2]),dy=Math.abs(a[1]-b[1]),d=Math.hypot(h,dy)
 if(d<20)continue
 const sky=nodes[i].sky||nodes[j].sky
 if(d>(sky?260:180))continue
 const steep=dy/Math.max(h,1)
 // gentle legs fly on pitch; steep ones (lift legs) only with real clearance
 if(steep>.42&&(dy<60||!(h<0.6*dy+60)||h<.31*dy))continue
 const r=steep>.42?(sky?12:8):6
 if(hit(a,b,r)||hit(b,a,r))continue
 E[i].push(j);E[j].push(i);ne++
}
console.log('edges',ne)
// components
const comp=new Array(nodes.length).fill(-1);let nc=0
for(let i=0;i<nodes.length;i++){if(comp[i]>=0)continue;const st=[i];comp[i]=nc;while(st.length){const k=st.pop();for(const j of E[k])if(comp[j]<0){comp[j]=nc;st.push(j)}}nc++}
const size={};comp.forEach(c=>size[c]=(size[c]||0)+1);console.log('components',size)
const main=+Object.entries(size).sort((a,b)=>b[1]-a[1])[0][0]
const dropped=nodes.filter((n,i)=>comp[i]!==main);console.log('dropped',dropped.map(n=>(n.id||'')+JSON.stringify(n.p)).join(' '))
// Dead ends (one link) force a U-turn in a canyon: prune them unless they are a place.
// Pockets narrower than 12 m each side trap a gliding turn: drop them outright.
const AX4b=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]
const roomy=p=>AX4b.every(d=>!hit(p,[p[0]+d[0],p[1]+d[1],p[2]+d[2]],12))
const alive=nodes.map((n,i)=>comp[i]===main)
for(let changed=true;changed;){changed=false;nodes.forEach((n,i)=>{if(!alive[i]||n.place!=null)return;if(E[i].filter(j=>alive[j]).length<2){alive[i]=false;changed=true}})}
console.log('pruned dead ends',nodes.filter((n,i)=>comp[i]===main&&!alive[i]).length)
const keep=nodes.map((n,i)=>alive[i]?i:-1).filter(i=>i>=0),remap=new Map(keep.map((k,i)=>[k,i]))
const AX4=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]
const clr=p=>{let r=4;while(r<40&&AX4.every(d=>!hit(p,[p[0]+d[0],p[1]+d[1],p[2]+d[2]],r+2)))r+=2;return r}
const out=keep.map(k=>{const n=nodes[k];return [...n.p.map(v=>Math.round(v)),Math.round(n.warm*9),(n.sky?1:0)|(n.near?2:0)|(n.roof?4:0)|(n.place!=null?8:0),n.place??-1,clr(n.p)]})
// prune: each node keeps its 10 nearest links (union, so links stay symmetric)
const near=keep.map(k=>E[k].filter(j=>remap.has(j)).sort((a,b)=>dist(nodes[k].p,nodes[a].p)-dist(nodes[k].p,nodes[b].p)).slice(0,10))
const sets=keep.map(()=>new Set())
keep.forEach((k,i)=>near[i].forEach(j=>{sets[i].add(remap.get(j));sets[remap.get(j)].add(i)}))
const edges0=sets.map(s=>[...s].sort((a,b)=>a-b))
// Blank-wall gaze: arriving along i->j, what fills the view ahead of j? Mark the link when the
// sightline ends on an unlit face within 45 m (no lamp or lit window within 14 m of the hit).
const L=LIGHTS;const LG=new Map(),K=(x,y,z)=>Math.floor(x/14)+','+Math.floor(y/14)+','+Math.floor(z/14)
for(const l of [...L.lights,...L.wins]){const k=K(l[0],l[1],l[2]);LG.set(k,(LG.get(k)||0)+(l.length>3?3:1))}
const lit=p=>{let s=0;const gx=Math.floor(p[0]/14),gy=Math.floor(p[1]/14),gz=Math.floor(p[2]/14);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)s+=LG.get((gx+a)+','+(gy+b)+','+(gz+c))||0;return s}
let blank=0
const edges=edges0.map((e,i)=>e.map(j=>{const a=out[i],b=out[j],dx=b[0]-a[0],dz=b[2]-a[2],h=Math.hypot(dx,dz)||1
 const q=[b[0]+dx/h*70,b[1],b[2]+dz/h*70],t=hit(b,q,1)
 if(t&&t.t*70<45){const hp=[b[0]+dx/h*70*t.t,b[1],b[2]+dz/h*70*t.t];if(lit(hp)<4){blank++;return j+1000}}
 return j}))
console.log('blank-gaze links',blank,'of',edges.reduce((s,e)=>s+e.length,0))
let steep=0;edges0.forEach((e,i)=>e.forEach(j=>{const a=out[i],b=out[j];if(Math.abs(a[1]-b[1])>.42*Math.hypot(a[0]-b[0],a[2]-b[2]))steep++}));console.log('steep links',steep/2)
const ys=out.map(o=>o[1]);console.log('y range',Math.min(...ys),Math.max(...ys),'abyss',ys.filter(y=>y<-220).length,'deg avg',(edges.reduce((s,e)=>s+e.length,0)/edges.length).toFixed(1))
const fmt=a=>JSON.stringify(a)
GRAPH=(`const NODES=${fmt(out)}\nconst LINKS=${fmt(edges.map(e=>e.join(' ')).join(','))}\nconst PLACE_IDS=${fmt(places.map(p=>p.id))}\n`)
{const band=y=>y<-200?0:y<-50?1:y<150?2:y<400?3:4,quad=p=>(p[0]<15?0:1)+(p[2]<-255?0:2),t=[...Array(5)].map(()=>[0,0,0,0]);for(const o of out)t[band(o[1])][quad(o)]++;console.log('final nodes',out.length,'band x quad',JSON.stringify(t))}

}
// --- 4. columns (round 3): rings of clear air the wanderer can spiral up or swoop down, found by
// casting a 12-point ring at every level. Rings that wrap a tower are preferred; "top" columns
// run out into the open sky. A level also has to look at something: where more than a sixth of
// the tangent gazes round the ring end on unlit stone within 50 m, the level is left out, so
// the wanderer does not corkscrew down a dark shaft. Format: [cx,cz,R,ylo,yhi,tower 0/1].
let COLS
{
const found=[]
const ringClear=(cx,cz,R,y)=>{for(let i=0;i<12;i++){const a=i*Math.PI/6,b=(i+1)*Math.PI/6
  if(hit([cx+R*Math.cos(a),y,cz+R*Math.sin(a)],[cx+R*Math.cos(b),y,cz+R*Math.sin(b)],11))return false}return true}
const axes=[];for(let cx=-150;cx<=200;cx+=12)for(let cz=-480;cz<=-30;cz+=12)axes.push([cx,cz])
axes.push([-78,-116])   // the Wick
const LG4=new Map(),K4=(x,y,z)=>Math.floor(x/14)+','+Math.floor(y/14)+','+Math.floor(z/14)
for(const l of LIGHTS.lights){const k=K4(l[0],l[1],l[2]);LG4.set(k,(LG4.get(k)||0)+3)}
for(const l of LIGHTS.wins){const k=K4(l[0],l[1],l[2]);LG4.set(k,(LG4.get(k)||0)+1)}
const lit4=p=>{let s=0;const gx=Math.floor(p[0]/14),gy=Math.floor(p[1]/14),gz=Math.floor(p[2]/14);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)s+=LG4.get((gx+a)+','+(gy+b)+','+(gz+c))||0;return s}
const dull=(cx,cz,R,y)=>{let n=0;for(let i=0;i<12;i++){const a=i*Math.PI/6,p=[cx+R*Math.cos(a),y,cz+R*Math.sin(a)]
  for(const d of [1,-1]){const q=[p[0]-d*Math.sin(a)*70,y,p[2]+d*Math.cos(a)*70],t=hit(p,q,1)
   if(t&&t.t*70<60&&lit4([p[0]+(q[0]-p[0])*t.t,y,p[2]+(q[2]-p[2])*t.t])<4&&++n>2)return true}}
 return false}
for(const R of [30,36,48,60,72])for(const [cx,cz] of axes){
 if(cx-R<-195||cx+R>245||cz-R<-515||cz+R>-2)continue
 let lo=null,solid=0,n=0
 const close=y=>{if(lo==null)return;const h=y-12-lo;if(h>=120&&(R>30||lo<=-150))found.push({cx,cz,R,lo,hi:y-12,tower:solid/n});lo=null}
 for(let y=-292;y<=404;y+=12){
  if(ringClear(cx,cz,R,y)&&!dull(cx,cz,R,y)){if(lo==null){lo=y;solid=0;n=0}n++;if(!open([cx,y,cz],R-14))solid++}
  else close(y)
 }
 close(416)
}
console.log('column spans',found.length,'casts',nc)
const quad=c=>(c.cx<15?0:1)+(c.cz<-255?0:2)
const score=c=>(c.hi-c.lo)+(c.tower>.4?160:0)+(c.hi>=400?60:0)+(c.lo<=-200?80:0)+(c.R-36)*1.5
found.sort((a,b)=>score(b)-score(a))
const pick=[]
const apart=(c,d)=>pick.every(q=>Math.hypot(q.cx-c.cx,q.cz-c.cz)>=d||q.hi<c.lo||q.lo>c.hi)
{let k=0;for(const c of found){if(k>=8)break;if(c.tower<=.4||!apart(c,100))continue;pick.push(c);k++}}
for(let q=0;q<4;q++){let k=pick.filter(c=>quad(c)===q).length;for(const c of found){if(k>=3)break;if(quad(c)!==q||!apart(c,70))continue;pick.push(c);k++}}
{let k=0;for(const c of found){if(k>=6)break;if(c.lo>-150||!apart(c,70))continue;pick.push(c);k++}}   // ways down into the depths
for(const c of found){if(pick.length>=34)break;if(apart(c,80))pick.push(c)}
COLS=pick.map(c=>[c.cx,c.cz,c.R,c.lo,c.hi,c.tower>.4?1:0])
console.log('columns',COLS.length,JSON.stringify(COLS))
GRAPH+='const COLUMNS='+JSON.stringify(COLS)+'\n'
}
const file='src/auto-fly.js',src=readFileSync(file,'utf8')
// Round 3 ships the round-2 viewpoint graph unchanged (its flight numbers are the reference) and
// bakes only the columns. REBAKE=1 also rewrites NODES and LINKS from today's district.
if(process.env.REBAKE!=='1'){const old=src.match(/const NODES=[\s\S]*?\nconst PLACE_IDS=[^\n]*\n/);if(old){GRAPH=old[0]+'const COLUMNS='+JSON.stringify(COLS)+'\n';console.log('graph kept; columns only')}}
const next=src.replace(/const NODES=[\s\S]*?\nconst PLACE_IDS=[^\n]*\n(?:const COLUMNS=[^\n]*\n)?/,()=>GRAPH)
writeFileSync(file,next)
console.log(next===src?'graph unchanged':'graph written to '+file)
