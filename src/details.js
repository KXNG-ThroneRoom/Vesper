import {surface,finish} from './surface.js'
import {GILT} from './gold.js' // the one city gold
// r4-facades (2026-12-16): the city's micro-detail. Every building gets an identity from its
// plot, and the walls nobody dressed get an elevation, a few props and a voice of their own.
//
// How it finds its surfaces: after the district is assembled (and after collision is gathered,
// so nothing here can ever block a route or a course), it reads every box batch in the scene the
// way src/collision.js does. Upright blocks inside the flight bounds offer their four walls. A
// wall is surveyed on a 3 m x 4 m grid: a sample counts only where the wall is the outermost
// surface (no larger solid over it), open air lies in front of it, and no other module already
// dressed it (no window quad or ornament box within a metre and a half). Everything below is laid
// only on surveyed, free cells, so it attaches to real stone and never floats or doubles up.
//
// Identity: neighbours on one block (a 120 m cell) share a family: architect, window rhythm and
// trim metal. Each building then differs in one or two traits from its own plot: its signature
// (lit stair, painted sign, fire escape, bracket lamps, clock, pipes) and the props on its roof
// (water tank, aerial, pigeon loft, finials). Class is vertical, as the city is: below the market
// the walls are tenements, dense and warm; above the cloud line windows are tall, few and pale.
//
// Output is one assemble() group: boxes, painted quads and halos, so it costs at most three draw
// calls, shares the city material (and with it the shared bus and fog) and adds no new shader.
import * as T from 'three'
import {randomSequence} from './batch.js'
import {district,circuit} from './district.js'
import {WICK} from './spine.js'
import {loadGLB} from './assets.js' // Lane 1: hero statuary
import {heroParts,heroSwapped} from './glider.js'

// Where the glider can actually see a wall from close enough to read it.
const AREA={x0:-470,x1:470,y0:-322,y1:420,z0:-780,z1:80}
// Landmarks keep their own drawing: no tenement windows or water tanks on the Lyric, hotel or Belfry.
const LANDMARKS=[[district.lyric,45],[district.hotel,55],[district.belfry,40],[district.club,30],[[WICK.x,0,WICK.z],30]]
const landmark=(x,z)=>LANDMARKS.some(([p,r])=>Math.hypot(x-p[0],z-p[2])<r)
const hash=(a,b,c=0)=>{const s=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return s-Math.floor(s)}

// Tag known bronze and iron at source. The other alloys retain their painted treatment.
// gold, bronze, copper gone verdigris, nickel, blackened iron
// gold (2026-12-21): the first is the one city gold now (src/gold.js), lit by angle, not a painted value.
export const METALS=[GILT,surface(0x4d2f1b,finish.bronze),0x2b5547,0x474c56,surface(0x18181d,finish.iron)]
const IRON=surface(0x0b0b10,finish.iron),GLASS=0x0b0e18,SASH=0x07080e
// Lamp colours by class: tenement ember, office cream, champagne.
const WARM={poor:[0xe08a40,0xc77e4a,0xf5ae65,0xbb6e45,0xd96a3a],mid:[0xffc875,0xf5ae65,0xffda90,0xe8b070],rich:[0xffe2b4,0xffeac8,0xfff0d8,0xe9d2a6]}

// Invented names only; no real brands.
const SIGNS=['HALDANE TONIC','MERRIWEATHER ICE & COAL','AUBERON PIANOS','STEAM LAUNDRY','KESTREL HATS',
 'TALLIS & DAUGHTERS','NIGHTJAR COFFEE','ALBACORE BATHS','PELLAM TYPEWRITERS','SEVERIN DRY GOODS',
 'MARROW & FINCH','HOTEL ESPERANCE','LOWRY CARTAGE','ODILE CORSETS','QUILLON CIGARS','BRASK ROPE WORKS',
 'VANTAGE RADIO','THE GILDED OWL','OBERLIN MILLS','COLM & SONS']
const BLADES=['HOTEL','DANCING','BAR','ROOMS','RADIO','CAFE','JAZZ','BATHS']

// A 5x7 deco face for painted and lit lettering: one string per row, '#' is ink.
const FONT={
 A:['.###.','#...#','#...#','#####','#...#','#...#','#...#'],B:['####.','#...#','#...#','####.','#...#','#...#','####.'],
 C:['.####','#....','#....','#....','#....','#....','.####'],D:['####.','#...#','#...#','#...#','#...#','#...#','####.'],
 E:['#####','#....','#....','####.','#....','#....','#####'],F:['#####','#....','#....','####.','#....','#....','#....'],
 G:['.####','#....','#....','#.###','#...#','#...#','.###.'],H:['#...#','#...#','#...#','#####','#...#','#...#','#...#'],
 I:['.###.','..#..','..#..','..#..','..#..','..#..','.###.'],J:['..###','...#.','...#.','...#.','...#.','#..#.','.##..'],
 K:['#...#','#..#.','#.#..','##...','#.#..','#..#.','#...#'],L:['#....','#....','#....','#....','#....','#....','#####'],
 M:['#...#','##.##','#.#.#','#.#.#','#...#','#...#','#...#'],N:['#...#','##..#','#.#.#','#..##','#...#','#...#','#...#'],
 O:['.###.','#...#','#...#','#...#','#...#','#...#','.###.'],P:['####.','#...#','#...#','####.','#....','#....','#....'],
 Q:['.###.','#...#','#...#','#...#','#.#.#','#..#.','.##.#'],R:['####.','#...#','#...#','####.','#.#..','#..#.','#...#'],
 S:['.####','#....','#....','.###.','....#','....#','####.'],T:['#####','..#..','..#..','..#..','..#..','..#..','..#..'],
 U:['#...#','#...#','#...#','#...#','#...#','#...#','.###.'],V:['#...#','#...#','#...#','#...#','#...#','.#.#.','..#..'],
 W:['#...#','#...#','#...#','#.#.#','#.#.#','##.##','#...#'],X:['#...#','#...#','.#.#.','..#..','.#.#.','#...#','#...#'],
 Y:['#...#','#...#','.#.#.','..#..','..#..','..#..','..#..'],Z:['#####','....#','...#.','..#..','.#...','#....','#####'],
 '&':['.##..','#..#.','.##..','.#...','#.#.#','#..#.','.##.#'],'.':['.....','.....','.....','.....','.....','.##..','.##..'],
 '0':['.###.','#..##','#.#.#','#.#.#','##..#','#...#','.###.'],'1':['..#..','.##..','..#..','..#..','..#..','..#..','.###.'],
 '2':['.###.','#...#','....#','...#.','..#..','.#...','#####'],'3':['####.','....#','....#','.###.','....#','....#','####.'],
 '4':['...#.','..##.','.#.#.','#..#.','#####','...#.','...#.'],'5':['#####','#....','####.','....#','....#','#...#','.###.'],
 '6':['.###.','#....','#....','####.','#...#','#...#','.###.'],'7':['#####','....#','...#.','..#..','.#...','.#...','.#...'],
 '8':['.###.','#...#','#...#','.###.','#...#','#...#','.###.'],'9':['.###.','#...#','#...#','.####','....#','....#','.###.']
}
const textWidth=s=>s.length*6-1

// ── Survey ──────────────────────────────────────────────────────────────────────────────────────
// Bounding-volume tree over boxes, as in collision.js: query(x,y,z) visits boxes whose bounds hold the point.
function boxTree(B,count){
 const bounds=new Float32Array(count*6)
 for(let i=0;i<count;i++){
  const b=i*16
  for(let k=0;k<3;k++){
   const r=Math.abs(B[b+3+k])*B[b+12]+Math.abs(B[b+6+k])*B[b+13]+Math.abs(B[b+9+k])*B[b+14]
   bounds[i*6+k]=B[b+k]-r;bounds[i*6+k+3]=B[b+k]+r
  }
 }
 const order=new Uint32Array(count),list=[]
 for(let i=0;i<count;i++)order[i]=i
 function grow(lo,hi){
  const at=list.length,lim=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
  for(let i=lo;i<hi;i++)for(let k=0,b=order[i]*6;k<3;k++){lim[k]=Math.min(lim[k],bounds[b+k]);lim[k+3]=Math.max(lim[k+3],bounds[b+k+3])}
  list.push(...lim,lo,hi)
  if(hi-lo<=6)return
  let axis=0
  for(let k=1;k<3;k++)if(lim[k+3]-lim[k]>lim[axis+3]-lim[axis])axis=k
  const centre=lim[axis]+lim[axis+3]
  let mid=lo
  for(let i=lo;i<hi;i++){const id=order[i];if(bounds[id*6+axis]+bounds[id*6+axis+3]<centre){order[i]=order[mid];order[mid++]=id}}
  if(mid===lo||mid===hi)mid=lo+hi>>1
  grow(lo,mid);list[at+6]=list.length;list[at+7]=0;grow(mid,hi)
 }
 if(count)grow(0,count)
 const nodes=new Float64Array(list),stack=[]
 return (x,y,z,visit)=>{
  if(count)stack.push(0)
  while(stack.length){
   const a=stack.pop()
   if(nodes[a]>x||nodes[a+3]<x||nodes[a+1]>y||nodes[a+4]<y||nodes[a+2]>z||nodes[a+5]<z)continue
   const end=nodes[a+7]
   if(end){for(let i=nodes[a+6];i<end;i++)if(visit(order[i]))return}
   else stack.push(nodes[a+6],a+8)
  }
 }
}

function survey(scene){
 scene.updateMatrixWorld(true)
 const raw=[],colour=[],kinds=[]
 const m=new T.Matrix4(),col=new T.Color()
 scene.traverseVisible(o=>{
  if(!(o.isInstancedMesh&&o.geometry.type==='BoxGeometry'))return
  const d=o.material?.defines||{}
  // Skyline towers paint their own returns; rails, terrace and hotel are never dressed here.
  const avenue=!!(d.AVENUE||d.RAIL||d.TERRACE||d.HOTEL||d.ENGINE)
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld)
   const e=m.elements,s=[0,4,8].map(k=>Math.hypot(e[k],e[k+1],e[k+2]))
   if(!(s[0]>1e-4&&s[1]>1e-4&&s[2]>1e-4))continue
   raw.push(e[12],e[13],e[14],e[0]/s[0],e[1]/s[0],e[2]/s[0],e[4]/s[1],e[5]/s[1],e[6]/s[1],e[8]/s[2],e[9]/s[2],e[10]/s[2],s[0]/2,s[1]/2,s[2]/2,0)
   // raw values, as batch.js stored them (getHex would convert them to sRGB and brighten them)
   if(o.instanceColor){o.getColorAt(i,col);colour.push(Math.round(col.r*255)<<16|Math.round(col.g*255)<<8|Math.round(col.b*255))}else colour.push(0x12121c)
   kinds.push(avenue)
  }
 })
 const B=new Float64Array(raw),count=colour.length
 const vol=i=>B[i*16+12]*B[i*16+13]*B[i*16+14]
 // Two trees: every box (for dressing) and the masses only (for cover and open air).
 const bigIds=[];for(let i=0;i<count;i++)if(vol(i)>40)bigIds.push(i)
 const BB=new Float64Array(bigIds.length*16);bigIds.forEach((id,k)=>BB.set(B.subarray(id*16,id*16+16),k*16))
 const all=boxTree(B,count),big=boxTree(BB,bigIds.length)
 // Is the point inside any box other than `self`? masses=true asks only about boxes over 40 m3.
 function inside(x,y,z,self=-1,masses=false){
  const D=masses?BB:B,q=masses?big:all
  let found=false
  q(x,y,z,k=>{
   const i=masses?bigIds[k]:k
   if(i===self)return false
   const b=k*16,dx=x-D[b],dy=y-D[b+1],dz=z-D[b+2]
   for(let a=0;a<3;a++)if(Math.abs(dx*D[b+3+a*3]+dy*D[b+4+a*3]+dz*D[b+5+a*3])>D[b+12+a])return false
   return found=true
  })
  return found
 }
 // Painted quads already on a wall. Small ones (windows, sills, lettering) are hashed by centre in
 // 4 m cells. Large ones are walls themselves when dark (a bare panel is still bare), but count as
 // dressing over their whole extent when they are lit, gilt or a floodlit wash.
 const cells=new Map(),key=(i,j,k)=>((i+600)*1024+(j+300))*1024+k+600
 const pos=new T.Vector3(),e1=new T.Vector3(),e2=new T.Vector3(),glowRaw=[]
 scene.traverseVisible(o=>{
  if(!(o.isMesh&&!o.isInstancedMesh&&o.geometry.getAttribute('tint')))return
  const o3=o,at=o.geometry.getAttribute('position').array,tint=o.geometry.getAttribute('tint').array
  const pane=o.geometry.getAttribute('paneId')?.array,e=o.matrixWorld.elements
  const moved=e[0]!==1||e[5]!==1||e[10]!==1||e[12]||e[13]||e[14]
  for(let i=0;i+8<at.length;i+=9){
   pos.set((at[i]+at[i+3]+at[i+6])/3,(at[i+1]+at[i+4]+at[i+7])/3,(at[i+2]+at[i+5]+at[i+8])/3)
   if(moved)pos.applyMatrix4(o.matrixWorld)
   const {x,y,z}=pos
   if(x<AREA.x0-20||x>AREA.x1+20||z<AREA.z0-20||z>AREA.z1+20||y<AREA.y0-10||y>AREA.y1+30)continue
   e1.set(at[i+3]-at[i],at[i+4]-at[i+1],at[i+5]-at[i+2]);e2.set(at[i+6]-at[i],at[i+7]-at[i+1],at[i+8]-at[i+2])
   const area=e1.cross(e2).length()/2
   if(area>16){
    const lum=Math.max(tint[i],tint[i+1],tint[i+2]),wash=pane&&pane[i/3*3+2]<-.5
    if(!(wash||lum>.42||tint[i]-tint[i+2]>.12))continue
    // corners in world space (a moved group's lit panels count too)
    const vs=[0,3,6].map(o=>{const v=new T.Vector3(at[i+o],at[i+o+1],at[i+o+2]);return moved?v.applyMatrix4(o3.matrixWorld):v})
    const lo=[0,1,2].map(k=>Math.min(...vs.map(v=>v.getComponent(k)))),hi=[0,1,2].map(k=>Math.max(...vs.map(v=>v.getComponent(k))))
    glowRaw.push((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2,1,0,0,0,1,0,0,0,1,(hi[0]-lo[0])/2+.35,(hi[1]-lo[1])/2+.2,(hi[2]-lo[2])/2+.35,0)
    continue
   }
   const k=key(Math.floor(x/4),Math.floor(y/4),Math.floor(z/4));let l=cells.get(k);if(!l)cells.set(k,l=[]);l.push(x,y,z)
  }
 })
 const GB=new Float64Array(glowRaw),glowTree=boxTree(GB,glowRaw.length/16)
 // How many small painted pieces lie within ru along the wall, rv up and down, and 1.6 m in front?
 // A point under a lit or washed panel counts as dressed outright.
 function painted(x,y,z,nx,nz,ru,rv=ru){
  let lit=false
  glowTree(x+nx*.15,y,z+nz*.15,k=>{
   const b=k*16
   if(Math.abs(x+nx*.15-GB[b])<=GB[b+12]&&Math.abs(y-GB[b+1])<=GB[b+13]&&Math.abs(z+nz*.15-GB[b+2])<=GB[b+14])return lit=true
   return false
  })
  if(lit)return 99
  const r=ru+1.6
  let count=0
  for(let i=Math.floor((x-r)/4);i<=Math.floor((x+r)/4);i++)for(let j=Math.floor((y-rv)/4);j<=Math.floor((y+rv)/4);j++)for(let k=Math.floor((z-r)/4);k<=Math.floor((z+r)/4);k++){
   const l=cells.get(key(i,j,k));if(!l)continue
   for(let q=0;q<l.length;q+=3){
    const dx=l[q]-x,dy=l[q+1]-y,dz=l[q+2]-z,out=dx*nx+dz*nz
    if(out<-.2||out>1.6)continue
    if(Math.abs(dy)<rv&&Math.abs(dx*nz-dz*nx)<ru)count++
   }
  }
  return count
 }
 return {B,count,colour,kinds,inside,painted,vol}
}

// ── Faces ───────────────────────────────────────────────────────────────────────────────────────
// A wall of an upright box: outward normal n, tangent t (the viewer's right), half width, height span.
function wallsOf(S){
 const {B,count,kinds}=S,walls=[]
 for(let i=0;i<count;i++){
  if(kinds[i])continue
  const b=i*16
  if(Math.abs(B[b+7])<.985)continue
  const cx=B[b],cy=B[b+1],cz=B[b+2],hy=B[b+13]
  const y0=Math.max(cy-hy,AREA.y0),y1=Math.min(cy+hy,AREA.y1)
  if(y1-y0<14)continue
  if(cx<AREA.x0||cx>AREA.x1||cz<AREA.z0||cz>AREA.z1||landmark(cx,cz))continue
  for(const [ax,hn,ht] of [[3,12,14],[9,14,12]])for(const s of [-1,1]){
   const half=B[b+ht],depth=B[b+hn]
   if(half<5||depth<2.5)continue
   const nx=s*B[b+ax],nz=s*B[b+ax+2]
   walls.push({box:i,n:[nx,nz],t:[nz,-nx],half,y0,y1,top:cy+hy,f:[cx+nx*depth,cz+nz*depth],c:[cx,cz]})
  }
 }
 return walls
}

// Survey one wall: a grid of cells, each free (bare, outermost, facing open air) or not.
// lazy=true answers cells on demand and remembers them; otherwise every cell is counted now.
function cellOf(S,w,u,y,ru,rv,coarse){
 const x=w.f[0]+w.t[0]*u,z=w.f[1]+w.t[1]*u,ox=x+w.n[0]*.4,oz=z+w.n[1]*.4
 if(S.inside(ox,y,oz,w.box,true))return 0                     // covered by a neighbouring mass
 if(S.inside(x+w.n[0]*7,y,z+w.n[1]*7,-1,true))return 0        // no air to see it from
 if(S.inside(ox,y,oz,w.box))return 1                          // an ornament or pier stands here
 // Dressed by its module: any piece in a fine cell; in a coarse cell, more than one per 20 m2.
 const k=S.painted(x,y,z,w.n[0],w.n[1],ru,rv)
 return k>(coarse?ru*rv*4/20:0)?1:2
}
function surveyWall(S,w,du=3,dv=4,lazy=false){
 const nu=Math.max(1,Math.floor(2*w.half/du)),nv=Math.max(1,Math.floor((w.y1-w.y0)/dv))
 const cu=2*w.half/nu,cv=(w.y1-w.y0)/nv,memo=new Int8Array(nu*nv).fill(-1),coarse=!lazy
 const ru=coarse?cu/2:1.4,rv=coarse?cv/2:1.6
 const at=(i,j)=>{const k=j*nu+i;if(memo[k]<0)memo[k]=cellOf(S,w,-w.half+(i+.5)*cu,w.y0+(j+.5)*cv,ru,rv,coarse);return memo[k]}
 let seen=0,bare=0
 const rows=new Uint16Array(nv)
 if(!lazy)for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const v=at(i,j);if(v)seen++;if(v===2){bare++;rows[j]++}}
 return {nu,nv,cu,cv,seen,bare,rows,free:(i,j)=>at(i,j)===2}
}

// ── Identity ────────────────────────────────────────────────────────────────────────────────────
// family: neighbours on a block; own: this building's plot. Class: altitude.
function identity(w){
 const [cx,cz]=w.c,mid=(w.y0+w.y1)/2
 const fam=hash(Math.floor(cx/120),Math.floor(cz/120),3),own=hash(Math.round(cx/3),Math.round(cz/3),7)
 const cls=mid<-110?'poor':mid>150?'rich':'mid'
 // rhythm families: 0 tenement grid, 1 ribbon, 2 paired bays, 3 tall slots, 4 blind warehouse
 const byClass={poor:[0,0,4,1,0],mid:[1,2,0,4,2],rich:[3,2,3,1,2]}[cls]
 let rhythm=byClass[Math.floor(fam*5)]
 if(own<.18)rhythm=byClass[(Math.floor(fam*5)+1+Math.floor(own*20))%5]   // the odd one out on the block
 const mi=Math.floor(hash(fam,4)*5)
 // The signature, as the skin shader reads it from own: 0 stair (painted), 1 sign, 2 escape, 3 lamps, 4 pipes, 5 clock, 6 fins.
 const sig=['stair','sign','escape','lamps','pipes','clock','fins'][Math.floor(own*7)]
 return {fam,own,cls,rhythm,mi,metal:METALS[mi],sig,rand:randomSequence(Math.floor(own*1e6)+17)}
}
// The skin shader's rhythm table (paint.js skinWall): floor height and bay pitch.
const RHYTHM=[{fl:3.9,bay:3.2},{fl:4.4,bay:6.4},{fl:4.65,bay:7.2},{fl:5.2,bay:4.6},{fl:4.4,bay:9}]

// ── Drawing ─────────────────────────────────────────────────────────────────────────────────────
export const debug={marks:[]}
const mark=(sig,p,n)=>debug.list&&debug.marks.push({sig,p:p.map(Math.round),n})
export function details(scene){
 const t0=performance.now()
 const S=survey(scene)
 const t1=performance.now()
 const walls=wallsOf(S)
 const plan=[]
 for(const w of walls){
  // A coarse look first: most walls are already dressed by their own module.
  const q=surveyWall(S,w,Math.max(3,w.half/2.5),Math.max(4,(w.y1-w.y0)/6))
  if(debug.near&&Math.hypot(w.f[0]-debug.near[0],w.f[1]-debug.near[1])<debug.near[2])console.log('wall',w.f.map(Math.round),w.n,Math.round(w.y0),Math.round(w.y1),'coarse',q.nu,q.nv,'seen',q.seen,'bare',q.bare)
  if(q.bare<5||q.bare<.6*q.seen)continue
  // The skin spans the rows the coarse look found bare.
  let j0=0,j1=q.nv-1
  while(j0<j1&&!q.rows[j0])j0++
  while(j1>j0&&!q.rows[j1])j1--
  const sw={...w,y0:w.y0+j0*q.cv,y1:w.y0+(j1+1)*q.cv}
  if(sw.y1-sw.y0<12)continue
  plan.push([sw,surveyWall(S,sw,3.6,4.4,true)])
 }
 const t2=performance.now()
 const roofs=roofsOf(S)
 const towers=towersOf(S),tids=towers.map(towerIdentity),rose=pickRose(towers,S)
 // Neighbours never share a signature: the second of a pair within 170 m takes the next one.
 const SIGS=['blade','eagles','band','lamps','clock','torch']
 towers.forEach((tw,k)=>{
  for(let tries=0;tries<SIGS.length;tries++){
   if(!towers.some((o,j)=>j<k&&tids[j].sig===tids[k].sig&&Math.hypot(o.x-tw.x,o.z-tw.z)<(tids[k].sig==='clock'?480:170)))break
   tids[k].sig=SIGS[(SIGS.indexOf(tids[k].sig)+1)%SIGS.length]
  }
 })
 if(rose)rose.metal=METALS[tids[towers.indexOf(rose.tw)].mi]
 // Inspection tools (tools/ornament-shot.mjs) read where each tower stands and what it wears.
 globalThis.vesperTowers=towers.map((tw,k)=>({x:Math.round(tw.x),z:Math.round(tw.z),top:Math.round(tw.top),sig:tids[k].sig,crown:tids[k].crown,ledges:tw.tiers.map(t=>Math.round(t.top))}))
 if(debug.list){if(rose)console.log('rose',rose.F.P(0,rose.yc,0).map(Math.round),'r',rose.r)}
 if(globalThis.R4PROF)console.log('survey',Math.round(t1-t0),'walls',Math.round(t2-t1),'roofs',Math.round(performance.now()-t2),walls.length)
 const stats={walls:plan.length,roofs:roofs.length,towers:towers.length,ms:0,quads:0,boxes:0,glows:0}
 const draw=api0=>{
  const api={box:(...a)=>{stats.boxes++;api0.box(...a)},quad:(...a)=>{stats.quads++;api0.quad(...a)},glow:(...a)=>{stats.glows++;api0.glow(...a)}}
  // Lane 1: statues record where they stand and which boxes/quads drew them (see heroStatues)
  const statues=[];api.statue=(kind,m,metal,b0,q0)=>statues.push({kind,m,metal,b0,b1:stats.boxes,q0,q1:stats.quads})
  api.count=()=>[stats.boxes,stats.quads]
  const signs={n:0,blade:0}
  // One sign and one clock to a building, fire escapes on two of its walls at most.
  const used=new Map()
  for(const [w,g] of plan){
   if(!used.has(w.box))used.set(w.box,{sign:0,clock:0,escape:0})
   elevation(api,w,g,identity(w),S,signs,used.get(w.box))
  }
  for(const r of roofs)roofProps(api,r,S)
  towers.forEach((tw,k)=>{const b=stats.boxes+stats.quads;towerDress(api,tw,S,tids[k],rose);if(debug.list)console.log('tower',[tw.x,tw.top,tw.z].map(Math.round),tids[k].sig,tids[k].crown,'pieces',stats.boxes+stats.quads-b)})
  stats.ms=Math.round(performance.now()-t0)
  if(statues.length)heroStatues(scene,statues,stats)
  if(globalThis.R4PROF)console.log('details',stats)
 }
 draw.stats=stats
 // feat/ornament: the survey and the towers with their identities, for src/ornament.js
 draw.survey={S,towers,tids,rose}
 return draw
}

function elevation({box,quad,glow},w,g,id,S,signs,used){
 const {n:[nx,nz],t:[tx,tz],f:[fx,fz]}=w,R=id.rand
 // Everything stands a little proud of the box face, clear of any dark panel a module hung there.
 const P=(u,y,o=0)=>[fx+tx*u+nx*(o+.2),y,fz+tz*u+nz*(o+.2)]
 const rect=(u0,u1,y0,y1,o,c,lit=false)=>quad(P(u0,y0,o),P(u1,y0,o),P(u1,y1,o),P(u0,y1,o),c,lit)
 const flat=(u0,u1,y,o0,o1,c)=>quad(P(u0,y,o1),P(u1,y,o1),P(u1,y,o0),P(u0,y,o0),c)
 const side=(u,y0,y1,o0,o1,c)=>quad(P(u,y0,o0),P(u,y0,o1),P(u,y1,o1),P(u,y1,o0),c)
 // A block standing proud of the wall: front, both returns and its top.
 const slab=(u0,u1,y0,y1,o,c,cap=c)=>{rect(u0,u1,y0,y1,o,c);side(u0,y0,y1,0,o,c);side(u1,y0,y1,0,o,c);flat(u0,u1,y1,0,o,cap)}
 const freeAt=(u,y)=>{
  const i=Math.floor((u+w.half)/g.cu),j=Math.floor((y-w.y0)/g.cv)
  return i>=0&&j>=0&&i<g.nu&&j<g.nv&&g.free(i,j)
 }
 // Corners and centre: the survey cells are about one bay by one floor, so five looks cover a window.
 const freeRect=(u0,u1,y0,y1)=>freeAt(u0,y0)&&freeAt(u1,y1)&&freeAt(u0,y1)&&freeAt(u1,y0)&&freeAt((u0+u1)/2,(y0+y1)/2)
 const wall=S.colour[w.box]
 const cls=id.cls
 // ── the skin: one thin box the shader paints with this building's elevation ──
 // Its thickness carries the identity: rhythm, metal and plot hash, (rhythm*5+metal+own)/25.
 if(Math.abs(nx)>.999||Math.abs(nz)>.999){
  const code=(id.rhythm*5+id.mi+Math.min(id.own,.999))/25,T2=.012+.02*code,o=.2+T2/2
  const cx=fx+nx*o,cz=fz+nz*o,cy=(w.y0+w.y1)/2,H=w.y1-w.y0
  Math.abs(nx)>.999?box(cx,cy,cz,T2,H,2*w.half,wall):box(cx,cy,cz,2*w.half,H,T2,wall)
 }
 // The same plan the shader draws, so props land on bays and floors.
 const L=RHYTHM[id.rhythm],S2=w.half,m=Math.min(2.4,S2*.16),F=S2-m
 const nb=Math.max(1,Math.floor(2*F/L.bay)),bay=2*F/nb,bayU=k=>-F+(k+.5)*bay
 const base=w.y0+2,floors=Math.floor((w.y1-w.y0-4.5)/L.fl)
 if(floors<2)return
 // ── a painted or lit sign high on a blind stretch ──
 let signRect=null
 if((id.sig==='sign'||id.rhythm===4)&&!used.sign&&signs.n<SIGNS.length&&2*S2>=16){
  const name=SIGNS[(Math.floor(id.own*7)+signs.n*7)%SIGNS.length]
  const cap=Math.min(5,Math.max(2.4,(2*S2-6)/textWidth(name)*7*.9))
  const px=cap/7,wdt=textWidth(name)*px,hgt=cap
  if(wdt<2*S2-4){
   for(let tries=0;tries<4&&!signRect;tries++){
    const yc=w.y1-hgt/2-3-tries*hgt*2.2
    const r={u0:-wdt/2-1.2,u1:wdt/2+1.2,y0:yc-hgt/2-1.2,y1:yc+hgt/2+1.2}
    if(r.y0>base+L.fl&&freeRect(r.u0,r.u1,r.y0,r.y1)&&freeRect(r.u0/2,r.u1/2,r.y0,r.y1)){signRect=r;signs.n++;used.sign=1;if(debug.list)console.log('sign',name,P(0,yc,0).map(Math.round),w.n);paintSign({quad,glow,rect,P},name,px,yc,id,wall)}
   }
  }
 }
 const inSign=(u,y)=>signRect&&u>signRect.u0-.5&&u<signRect.u1+.5&&y>signRect.y0-.5&&y<signRect.y1+.5
 // ── fire escape: landings, zigzag flights and a hanging ladder, iron against the lit rooms ──
 if((id.sig==='escape'||cls==='poor'&&id.own>.6)&&used.escape<2&&w.y0<80&&nb>=3){
  used.escape++
  const uc=bayU(Math.floor(nb*(.15+.7*hash(id.own,9)))),hw=Math.min(2.2,bay*.45)
  if(debug.list)console.log('escape',P(uc,base,0).map(Math.round),w.n)
  let flip=1,prev=null,count=0
  for(let f=1;f<floors&&count<14;f++){
   const y=base+f*L.fl
   if(y>80||inSign(uc,y)||!freeRect(uc-hw,uc+hw,y-1,y+1)){prev=null;continue}
   count++
   flat(uc-hw,uc+hw,y,.1,1.3,IRON)
   rect(uc-hw,uc+hw,y+.9,y+1,1.3,IRON)
   rect(uc-hw,uc+hw,y-.12,y,1.3,IRON)
   for(let b=-hw;b<=hw+.01;b+=hw/3)rect(uc+b-.03,uc+b+.03,y,y+.9,1.3,IRON)
   side(uc-hw,y,y+.9,.1,1.3,IRON);side(uc+hw,y,y+.9,.1,1.3,IRON)
   if(prev!==null){
    const ua=uc-flip*hw*.8,ub=uc+flip*hw*.55
    quad(P(ua,prev,.35),P(ua,prev,1.15),P(ub,y,1.15),P(ub,y,.35),IRON)
    quad(P(ua,prev+.9,1.2),P(ub,y+.9,1.2),P(ub,y+.95,1.2),P(ua,prev+.95,1.2),IRON)
    flip=-flip
   }else{
    for(const s of [-.35,.35])rect(uc+s-.03,uc+s+.03,y-3.2,y,1.2,IRON)
    for(let r=y-3;r<y;r+=.45)rect(uc-.35,uc+.35,r,r+.05,1.2,IRON)
   }
   prev=y
  }
 }
 // ── drainpipes: copper gone green, iron, or the family metal, with hopper heads and brackets ──
 if(id.sig==='pipes'||cls==='poor'&&id.own>.3){
  const pipeC=id.sig==='pipes'?id.metal:IRON
  for(const u of [-S2+m*.5,S2-m*.5].filter((_,i)=>i===0||id.own>.5)){
   let y=w.y0+.5
   while(y<w.y1-1){
    let y1=y
    while(y1<w.y1-1&&freeAt(u,y1+1)&&!inSign(u,y1+1))y1+=2
    if(y1-y>8){
     slab(u-.14,u+.14,y,y1,.32,pipeC)
     slab(u-.32,u+.32,y1-.9,y1,.46,pipeC)
     for(let b=y+2;b<y1-1;b+=3.2)rect(u-.24,u+.24,b,b+.08,.36,IRON)
    }
    y=y1+2
   }
  }
 }
 // ── fins: the family metal run up the piers, the building's own crown line ──
 if(id.sig==='fins'&&cls!=='poor'){
  for(let k=0;k<=nb;k+=2){
   const u=-F+k*bay
   const y0=Math.max(base,w.y1-30-id.own*40)
   if(!freeRect(u-.3,u+.3,y0,w.y1-1))continue
   slab(u-.18,u+.18,y0,w.y1+(k%4?1.5:4),.9,id.metal,id.metal)
  }
 }
 // ── bracket lamps along the cornice: a run of warm points that reads at speed ──
 if(id.sig==='lamps'||cls==='rich'&&id.own>.5){
  const yl=w.y1-2.2
  for(let k=0;k<=nb;k+=id.rhythm===0?2:1){
   const u=-F+k*bay
   if(!freeRect(u-.4,u+.4,yl-1,yl+.6)||w.y1>=AREA.y1-1)continue
   slab(u-.06,u+.06,yl-.06,yl+.06,1.1,IRON)
   slab(u-.22,u+.22,yl-.9,yl-.1,1.25,0xffd9a0,IRON)
   glow(...P(u,yl-.5,1.6),3.4,0xffb460,.34)
  }
 }
 // ── a clock: lit cream dial, iron hands set to a time of its own ──
 if(id.sig==='clock'&&cls!=='poor'&&!used.clock){
  const r=Math.min(3.4,S2*.28),yc=w.y1-r-3
  if(yc>base+r&&freeRect(-r-.6,r+.6,yc-r-.6,yc+r+.6)){
   used.clock=1
   if(debug.list)console.log('clock',P(0,yc,0).map(Math.round),w.n)
   const N=24
   for(let i=0;i<N;i++){
    const a0=i/N*Math.PI*2,a1=(i+1)/N*Math.PI*2,C=Math.cos,Sn=Math.sin
    quad(P(0,yc,.12),P(C(a0)*r,yc+Sn(a0)*r,.12),P(C(a1)*r,yc+Sn(a1)*r,.12),P(0,yc,.12),0xf2dfb0,true)
    quad(P(C(a0)*r,yc+Sn(a0)*r,.14),P(C(a0)*(r+.5),yc+Sn(a0)*(r+.5),.14),P(C(a1)*(r+.5),yc+Sn(a1)*(r+.5),.14),P(C(a1)*r,yc+Sn(a1)*r,.14),id.metal)
    if(i%2===0)quad(P(C(a0)*r*.82,yc+Sn(a0)*r*.82,.17),P(C(a0)*r*.96,yc+Sn(a0)*r*.96,.17),P(C(a0)*r*.96+.1,yc+Sn(a0)*r*.96,.17),P(C(a0)*r*.82+.1,yc+Sn(a0)*r*.82,.17),IRON)
   }
   const hand=(a,l,wd)=>{const c=Math.cos(a),sn=Math.sin(a),px=-sn*wd,py=c*wd
    quad(P(px,yc+py,.2),P(-px,yc-py,.2),P(c*l-px,yc+sn*l-py,.2),P(c*l+px,yc+sn*l+py,.2),IRON)}
   const hr=id.own*12,mn=hash(id.own,2)*60
   hand(Math.PI/2-hr/12*Math.PI*2,r*.55,.16);hand(Math.PI/2-mn/60*Math.PI*2,r*.85,.1)
   glow(...P(0,yc,1.2),r*2.2,0xffd9a0,.2)
  }
 }
 // A door, its lamp and an enamel number plaque at the foot of a wall on the floor or the market streets.
 if(w.y0<-300||w.y0>-135&&w.y0<-95){
  const u=bayU(Math.floor(nb/2)),y=w.y0
  if(freeRect(u-1.6,u+1.6,y+.4,y+3.6)){
   rect(u-1.1,u+1.1,y,y+3.1,.05,0x241a14)
   rect(u-1.3,u+1.3,y+3.1,y+3.3,.25,id.metal)
   rect(u+1.4,u+1.9,y+2.4,y+2.85,.07,0x1d3a72)
   slab(u-1.6,u-1.3,y+3.4,y+3.9,.3,0xffcf8a,IRON)
   glow(...P(u-1.45,y+3.6,.7),3,0xffb060,.4)
  }
 }
}

// Lettering: a painted ghost-sign fading on the brick, or now and then a lit one on a dark board.
function paintSign({quad,glow,rect,P},name,px,yc,id,wall){
 const litSign=id.own>.72||id.cls==='poor'&&id.own>.5
 const R=randomSequence(Math.floor(id.own*7919)+3)
 const wdt=textWidth(name)*px,h=7*px,u0=-wdt/2,yb=yc-h/2
 const ink=litSign?[0xffb35a,0xff5a3c,0xa8dcff,0xffd98a][Math.floor(id.own*40)%4]:[0x4a4744,0x463c33,0x3c4242,0x4a3a36][Math.floor(id.own*40)%4]
 const board=litSign?0x0d0b0f:scale(wall,1.6,.012)
 rect(u0-1,u0+wdt+1,yb-1,yb+h+1,.04,board)
 if(!litSign){rect(u0-.8,u0+wdt+.8,yb-.75,yb-.6,.06,ink);rect(u0-.8,u0+wdt+.8,yb+h+.6,yb+h+.75,.06,ink)}
 let x=u0
 for(const ch of name){
  const g=FONT[ch]
  if(g)for(let r=0;r<7;r++){
   const row=g[r],y1=yb+h-r*px,y0=y1-px
   let s=-1
   for(let k=0;k<=5;k++){
    const on=k<5&&row[k]==='#'
    if(on&&s<0)s=k
    if(!on&&s>=0){
     // A painted sign is dry and broken where the weather has had it.
     if(litSign||R()>.14)rect(x+s*px,x+k*px,y0,y1,.08,ink,litSign)
     s=-1
    }
   }
  }
  x+=6*px
 }
 if(litSign)for(let k=0;k<=3;k++)glow(...P(u0+wdt*k/3,yc,2),Math.max(4,h*1.3),ink,.22)
}

// ── Roofs ───────────────────────────────────────────────────────────────────────────────────────
function roofsOf(S){
 const {B,count,kinds}=S,roofs=[]
 for(let i=0;i<count;i++){
  if(kinds[i])continue
  const b=i*16
  if(Math.abs(B[b+7])<.985)continue
  const hx=B[b+12],hz=B[b+14],top=B[b+1]+B[b+13]
  if(hx<4||hz<4||B[b+13]<6||top<-300||top>330)continue
  const x=B[b],z=B[b+2]
  if(x<AREA.x0||x>AREA.x1||z<AREA.z0||z>AREA.z1||landmark(x,z))continue
  // Open sky above the middle of the roof, and nothing standing on it already.
  if(S.inside(x,top+12,z,-1,true))continue
  roofs.push({i,x,z,top,hx,hz,ax:[B[b+3],B[b+5]],bz:[B[b+9],B[b+11]]})
 }
 return roofs
}
function roofProps({box,quad,glow},r,S){
 const own=hash(Math.round(r.x/3),Math.round(r.z/3),11),fam=hash(Math.floor(r.x/120),Math.floor(r.z/120),3)
 const at=(u,v)=>[r.x+r.ax[0]*u+r.bz[0]*v,r.z+r.ax[1]*u+r.bz[1]*v]
 const clear=(u,v,rad,h)=>{
  const [x,z]=at(u,v)
  for(const [a,b] of [[0,0],[rad,0],[-rad,0],[0,rad],[0,-rad]]){
   const [px,pz]=at(u+a,v+b)
   if(S.inside(px,r.top+.6,pz,r.i)||S.inside(px,r.top+h,pz))return false
  }
  return true
 }
 const metal=METALS[Math.floor(hash(fam,4)*5)]
 const low=r.top<120
 const kind=low?['tank','tank','loft','aerial','tank','none'][Math.floor(own*6)]:['aerial','finials','aerial','none','finials'][Math.floor(own*5)]
 const u=(hash(own,5)-.5)*r.hx*.8,v=(hash(own,6)-.5)*r.hz*.8
 if(debug.list)console.log('roof',kind,[r.x,r.top,r.z].map(Math.round))
 if(kind==='tank'){
  // A timber water tank on an iron stand, conical lid, hoops: the skyline of the working city.
  const rad=Math.min(2.4,Math.min(r.hx,r.hz)*.3),h=rad*1.7,leg=rad*1.1
  if(!clear(u,v,rad+.4,leg+h+2))return
  const [x,z]=at(u,v),y=r.top
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])box(x+a*rad*.6,y+leg/2,z+b*rad*.6,.22,leg,.22,IRON)
  box(x,y+leg,z,rad*1.7,.2,rad*1.7,IRON)
  const N=10,wood=low?0x2a1d17:0x1c1a20
  for(let k=0;k<N;k++){
   const a0=k/N*Math.PI*2,a1=(k+1)/N*Math.PI*2
   const p=(a,yy,rr=rad)=>[x+Math.cos(a)*rr,yy,z+Math.sin(a)*rr]
   quad(p(a0,y+leg),p(a1,y+leg),p(a1,y+leg+h),p(a0,y+leg+h),k%2?wood:scale(wood,1.15,0))
   for(const hy of [.25,.6,.9])quad(p(a0,y+leg+h*hy,rad+.04),p(a1,y+leg+h*hy,rad+.04),p(a1,y+leg+h*hy+.1,rad+.04),p(a0,y+leg+h*hy+.1,rad+.04),IRON)
   quad(p(a0,y+leg+h,rad+.15),p(a1,y+leg+h,rad+.15),[x,y+leg+h+rad*.55,z],[x,y+leg+h+rad*.55,z],0x15131a)
  }
  box(x,y+leg+h+rad*.55+.3,z,.18,.7,.18,IRON)
 }else if(kind==='aerial'){
  // A radio mast with crossbars and a slow red warning lamp.
  const h=low?9+own*8:14+own*14
  if(!clear(u,v,1,h))return
  const [x,z]=at(u,v),y=r.top
  box(x,y+h/2,z,.16,h,.16,IRON)
  for(let k=1;k<=3;k++){const yy=y+h*(.45+k*.15),l=2.6-k*.5;box(x,yy,z,l,.08,.08,IRON);box(x,yy,z,.08,.08,l*.6,IRON)}
  for(const s of [-1,1])quad([x,y+h*.9,z],[x+s*h*.32,y,z+.01],[x+s*h*.32,y,z+.06],[x,y+h*.9,z+.05],IRON)
  box(x,y+h+.15,z,.32,.32,.32,0xff3a1c)
  glow(x,y+h+.15,z,3.2,0xff2c08,.7)
 }else if(kind==='loft'){
  // A pigeon loft: slatted shed with a landing board, the warmest thing on the roof.
  if(!clear(u,v,2.2,3))return
  const [x,z]=at(u,v),y=r.top
  box(x,y+1.1,z,3.4,2.2,2.2,0x231a15)
  box(x,y+2.35,z,3.8,.3,2.6,0x120f12)
  for(let k=-1.4;k<=1.4;k+=.35)box(x+k,y+1.3,z+1.13,.08,1.4,.06,0x3a2a1e)
  box(x,y+.95,z+1.35,3.2,.06,.5,0x3a2a1e)
  box(x+1,y+1.2,z-1.12,.6,.8,.04,0xe8a050)
  glow(x+1,y+1.2,z-1.5,2.2,0xffa040,.3)
 }else if(kind==='finials'){
  // A parapet crested with the block's metal: a row of stepped finials along the two long edges.
  const [x,z]=at(0,0),y=r.top
  if(S.inside(x,y+3,z))return
  const along=r.hx>=r.hz,L=(along?r.hx:r.hz)-1.5,cnt=Math.max(2,Math.floor(L/3.5))
  for(let k=0;k<=cnt;k++)for(const s of [-1,1]){
   const a=-L+2*L*k/cnt,b=s*((along?r.hz:r.hx)-.6)
   const [px,pz]=along?at(a,b):at(b,a)
   if(S.inside(px,y+.5,pz,r.i))continue
   box(px,y+.9,pz,.5,1.8,.5,0x1a1820)
   box(px,y+2.1,pz,.3,.6,.3,metal)
   box(px,y+2.6,pz,.12,.6,.12,metal)
  }
 }
}


// ── Towers ──────────────────────────────────────────────────────────────────────────────────────
// The skyline modules draw every tower from one recipe, so neighbours read as the same building at
// different sizes. Here each tower (a column of stacked tiers) gets its own voice, strong enough to
// read at gliding speed: one signature (a lit blade sign, setback eagles or torchbearers, a crown
// frieze of lit slots, ledge lamps, a great clock) and a crown accent its block shares (pinnacles,
// lamp urns). Neighbours on a 120 m block share the metal and the crown; their signatures differ.
// One tower near the circuit carries the city's single stained-glass rose.
const NEON=[0xff5a3c,0xffb35a,0xa8dcff,0xff7a9c,0xffd98a]
function towersOf(S){
 const {B,count,kinds}=S,cols=new Map()
 for(let i=0;i<count;i++){
  if(kinds[i])continue
  const b=i*16
  if(Math.abs(B[b+7])<.985)continue
  const xa=Math.abs(B[b+3])>.985,za=Math.abs(B[b+5])>.985
  if(!xa&&!za)continue
  const X=xa?B[b+12]:B[b+14],Z=xa?B[b+14]:B[b+12],hy=B[b+13]
  if(X<7||Z<7||hy<10)continue
  const x=B[b],z=B[b+2],top=B[b+1]+hy
  if(top<30||top>720||x<-570||x>570||z<-1000||z>60||landmark(x,z))continue
  const k=Math.round(x)+','+Math.round(z)
  if(!cols.has(k))cols.set(k,[])
  cols.get(k).push({i,x,z,X,Z,bot:B[b+1]-hy,top})
 }
 const towers=[]
 for(const tiers of cols.values()){
  tiers.sort((a,b)=>a.top-b.top)
  const last=tiers[tiers.length-1]
  if(last.top<70)continue
  towers.push({x:last.x,z:last.z,tiers,top:last.top})
 }
 return towers
}
// A face of a tier: P(u,y,o) is u along the face (viewer's right), o out from the stone.
function faceOf(t,f){
 const nx=[0,1,0,-1][f],nz=[1,0,-1,0][f],D=nx?t.X:t.Z,W=nx?t.Z:t.X,tx=nz,tz=-nx
 return {nx,nz,tx,tz,D,W,P:(u,y,o=0)=>[t.x+nx*(D+o)+tx*u,y,t.z+nz*(D+o)+tz*u]}
}
const openAt=(S,F,u,y,o=14)=>{const p=F.P(u,y,o);return !S.inside(p[0],y,p[2],-1,true)}

function towerIdentity(tw){
 const fam=hash(Math.floor(tw.x/120),Math.floor(tw.z/120),5),own=hash(Math.round(tw.x/3),Math.round(tw.z/3),13)
 let mi=Math.floor(hash(fam,4)*5)
 if(own<.2)mi=(mi+1+Math.floor(own*15))%5          // the one on the block in another metal
 const sig=['blade','eagles','band','lamps','clock','band','torch','blade','eagles','lamps'][Math.floor(own*10)]
 let crown=['pinnacles','urns','pinnacles','none','urns'][Math.floor(fam*5)]
 if(own>.82)crown=crown==='none'?'pinnacles':'none'
 return {fam,own,mi,metal:METALS[mi],sig,crown,neon:NEON[Math.floor(hash(own,3)*NEON.length)]}
}

// Ledges: a tier top with a smaller tier on it, or the roof, its corner standing in open air.
export function ledgeCorners(S,t){
 const out=[]
 for(const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
  const x=t.x+sx*(t.X-1.2),z=t.z+sz*(t.Z-1.2)
  if(S.inside(x,t.top+1.2,z)||S.inside(x,t.top+4,z,-1,true)||!S.inside(x,t.top-.4,z))continue
  if(S.inside(x+sx*8,t.top+2,z+sz*8,-1,true))continue
  out.push([x,z,sx,sz])
 }
 return out
}
export {faceOf,openAt}
function towerDress(api,tw,S,id,rose){
 const {box,quad,glow}=api,T0=tw.tiers,top=T0[T0.length-1]
 // Faces of a tier that look onto open air at height y.
 const faces=(t,y)=>[0,1,2,3].map(f=>faceOf(t,f)).filter(F=>openAt(S,F,0,y)&&openAt(S,F,-F.W*.6,y)&&openAt(S,F,F.W*.6,y))
 const corners=t=>ledgeCorners(S,t)
 tw.used=new Set() // feat/ornament: the ledges this signature dresses, left alone by src/ornament.js
 if(rose&&rose.tw===tw)stainedRose(api,rose)
 // ── signature ──
 if(id.sig==='blade'){
  // A vertical blade sign at a corner of the tier nearest the avenue lamps: stacked neon letters.
  const t=T0.reduce((a,b)=>Math.abs((b.bot+b.top)/2-40)<Math.abs((a.bot+a.top)/2-40)?b:a)
  const word=BLADES[Math.floor(hash(id.own,8)*BLADES.length)]
  const px=.42,step=7*px+.9,H=word.length*step+2.4
  const y1=Math.min(t.top-5,140),y0=y1-H
  if(y0>t.bot+4&&y0>-300){
   const F=faces(t,(y0+y1)/2)[0]
   if(F){
    const s=id.own>.5?1:-1,u=s*(F.W-2.2)
    if(openAt(S,F,u,y0,4)&&openAt(S,F,u,y1,4)){
     const c=F.P(u,(y0+y1)/2,1.9);mark('blade',c,[F.nx,F.nz])
     F.nx?box(c[0],c[1],c[2],3.4,H,.5,0x0d0b10):box(c[0],c[1],c[2],.5,H,3.4,0x0d0b10)
     for(const yb of [y0+1,y1-1])F.nx?box(...F.P(u,yb,1.9),3.6,.25,.6,id.metal):box(...F.P(u,yb,1.9),.6,.25,3.6,id.metal)
     for(const side of [-1,1]){
      const uu=u+side*.27
      // viewer's right on this side runs toward the wall (side +1) or away from it (side -1)
      const O=X=>side>0?3.05-X:.75+X
      for(let L=0;L<word.length;L++){
       const g=FONT[word[L]];if(!g)continue
       const yt=y1-1.6-L*step
       for(let r=0;r<7;r++)for(let k=0;k<5;k++){
        if(g[r][k]!=='#')continue
        const a=O(k*px),b=O((k+1)*px),yy=yt-r*px
        quad(F.P(uu,yy-px,a),F.P(uu,yy-px,b),F.P(uu,yy,b),F.P(uu,yy,a),id.neon,105.5)
       }
      }
     }
     for(let yy=y0+3;yy<y1;yy+=7)glow(...F.P(u,yy,2),7,id.neon,.3)
    }
   }
  }
 }else if(id.sig==='eagles'||id.sig==='torch'){
  // Setback statuary: eagles thrust out from the corners, or torchbearers standing on the ledge.
  let n=0
  // the two ledges nearest the height the city is flown at
  for(const t of [...T0].sort((a,b)=>Math.abs(a.top-110)-Math.abs(b.top-110))){
   if(n>=2)break
   if(t.top>660)continue
   const cs=corners(t);if(cs.length<2)continue
   n++;tw.used.add(t);mark(id.sig,[cs[0][0],t.top,cs[0][1]],[cs[0][2],cs[0][3]])
   // feat/ornament: the eagles are cast statuary now (src/ornament.js places a civic eagle at each site)
   for(const [x,z,sx,sz] of cs)id.sig==='eagles'?(tw.eagles??=[]).push([x,t.top,z,sx,sz]):torchbearer(api,x-sx*2.4,t.top,z-sz*2.4,sx,sz,id.metal)
  }
 }else if(id.sig==='band'){
  // A crown frieze: a metal band round the top tier, pierced with lit slots. Reads from across the city.
  const t=top.top-top.bot>30?top:T0[Math.max(0,T0.length-2)]
  const yb=t.top-10,h=5.6
  if(yb>-200){
   box(t.x,yb+h/2,t.z,2*t.X+3.8,h,2*t.Z+3.8,0x141218);mark('band',[t.x,yb,t.z],[0,1])
   box(t.x,yb+h+.2,t.z,2*t.X+4.2,.4,2*t.Z+4.2,id.metal)
   box(t.x,yb-.2,t.z,2*t.X+4.2,.4,2*t.Z+4.2,id.metal)
   const lampC=[0xffc878,0xfff0d8,0xff6a40][Math.floor(id.fam*3)]
   for(let f=0;f<4;f++){
    const F=faceOf(t,f)
    for(let u=-F.W+1.2;u<=F.W-1.2;u+=2.4){
     quad(F.P(u-.28,yb+.8,1.97),F.P(u+.28,yb+.8,1.97),F.P(u+.28,yb+h-.8,1.97),F.P(u-.28,yb+h-.8,1.97),lampC,105.45)
    }
    for(let u=-F.W*.66;u<=F.W*.67;u+=F.W*.66)glow(...F.P(u,yb+h/2,3),9,lampC,.22)
   }
  }
 }else if(id.sig==='lamps'){
  // Ledge lamps: a run of warm points along each setback, the tower's floors counted in light.
  for(const t of T0){
   if(t.top>660||t.top<-280)continue
   for(let f=0;f<4;f++){
    const F=faceOf(t,f)
    for(let u=-F.W+2;u<=F.W-2;u+=Math.max(6,F.W/3)){
     const p=F.P(u,t.top,-.9)
     if(S.inside(p[0],t.top+1.5,p[2])||!S.inside(p[0],t.top-.3,p[2])||!openAt(S,F,u,t.top+2,8))continue
     box(p[0],t.top+1.1,p[2],.18,2.2,.18,IRON)
     box(p[0],t.top+2.5,p[2],.55,.7,.55,0xffd9a0)
     box(p[0],t.top+2.95,p[2],.75,.18,.75,id.metal)
     glow(p[0],t.top+2.5,p[2],4.5,0xffb460,.36)
    }
   }
  }
 }else if(id.sig==='clock'){
  // A great clock on the top tier, cream dial on a black disc, its own hour.
  for(const t of [top,T0[T0.length-2]].filter(Boolean)){
   const r=Math.min(7,(t.top-t.bot)*.22,Math.min(t.X,t.Z)*.55),yc=t.top-r-5
   const F=faces(t,yc)[0]
   if(!F||r<3)continue
   dial(api,F,r,yc,id);mark('clock',F.P(0,yc,0),[F.nx,F.nz])
   break
  }
 }
 // ── crown accent, shared along the block ──
 if(id.crown!=='none'&&top.top<660){
  for(const [x,z,sx,sz] of corners(top)){
   if(id.crown==='pinnacles'){
    box(x,top.top+3,z,1.1,6,1.1,0x17151c)
    box(x,top.top+6.2,z,1.5,.4,1.5,id.metal)
    const h=7,b=.55,ap=[x,top.top+6.4+h,z],sp=scale(id.metal,.55,0)
    for(const [a,c] of [[[-b,-b],[b,-b]],[[b,-b],[b,b]],[[b,b],[-b,b]],[[-b,b],[-b,-b]]])
     quad([x+a[0],top.top+6.4,z+a[1]],[x+c[0],top.top+6.4,z+c[1]],ap,ap,sp)
   }else{
    box(x,top.top+.8,z,1.4,1.6,1.4,0x17151c)
    box(x,top.top+2.3,z,1.1,1.4,1.1,0xffd9a0)
    box(x,top.top+3.15,z,1.5,.3,1.5,id.metal)
    glow(x,top.top+2.3,z,5,0xffc070,.4)
   }
  }
 }
}

function dial(api,F,r,yc,id){
 const {box,quad,glow}=api,P=F.P,o=1.9
 const c=P(0,yc,o/2)
 F.nx?box(c[0],c[1],c[2],o,2*r+1.6,2*r+1.6,0x0f0d12):box(c[0],c[1],c[2],2*r+1.6,2*r+1.6,o,0x0f0d12)
 const N=36,C=Math.cos,Sn=Math.sin
 for(let i=0;i<N;i++){
  const a0=i/N*Math.PI*2,a1=(i+1)/N*Math.PI*2
  quad(P(0,yc,o+.05),P(C(a0)*r,yc+Sn(a0)*r,o+.05),P(C(a1)*r,yc+Sn(a1)*r,o+.05),P(0,yc,o+.05),0xf2dfb0,105.1)
  quad(P(C(a0)*r,yc+Sn(a0)*r,o+.1),P(C(a0)*(r+.7),yc+Sn(a0)*(r+.7),o+.1),P(C(a1)*(r+.7),yc+Sn(a1)*(r+.7),o+.1),P(C(a1)*r,yc+Sn(a1)*r,o+.1),id.metal)
  if(i%3===0){const a=a0,w=.14*r/3.4
   quad(P(C(a)*r*.78-Sn(a)*w,yc+Sn(a)*r*.78+C(a)*w,o+.12),P(C(a)*r*.95-Sn(a)*w,yc+Sn(a)*r*.95+C(a)*w,o+.12),P(C(a)*r*.95+Sn(a)*w,yc+Sn(a)*r*.95-C(a)*w,o+.12),P(C(a)*r*.78+Sn(a)*w,yc+Sn(a)*r*.78-C(a)*w,o+.12),IRON)}
 }
 const hand=(a,l,wd)=>{const c=Math.cos(a),sn=Math.sin(a),px=-sn*wd,py=c*wd
  quad(P(px,yc+py,o+.16),P(-px,yc-py,o+.16),P(c*l-px,yc+sn*l-py,o+.16),P(c*l+px,yc+sn*l+py,o+.16),IRON)}
 hand(Math.PI/2-id.own*12/12*Math.PI*2,r*.55,.1*r/3.4*2);hand(Math.PI/2-hash(id.own,2)*Math.PI*2,r*.85,.07*r/3.4*2)
 glow(...P(0,yc,o+1.5),r*2.4,0xffd9a0,.22)
}

// An eagle thrust out from a setback corner: plinth, hunched body, beak, and wings half spread.
function eagle({box,quad,statue,count},x,y,z,sx,sz,metal){
 // Cast in the tower's own metal, burnished: it catches the sky where the stone does not.
 const d=[sx/Math.SQRT2,sz/Math.SQRT2],q=[-d[1],d[0]],st=scale(metal,.85,.01),dk=0x16141b,K=1.45
 const [b0,q0]=count?count():[0,0]
 const at=(a,h,b=0)=>[x+d[0]*a*K+q[0]*b*K,y+h*K,z+d[1]*a*K+q[1]*b*K]
 box(x,y+.6,z,2.2,1.2,2.2,dk)
 // body: a tapered beam reaching out and up
 const sec=(a,h,r)=>[at(a,h-r,-r),at(a,h-r,r),at(a,h+r,r),at(a,h+r,-r)]
 const s0=sec(0,1.8,.8),s1=sec(2.6,2.6,.6),s2=sec(4,2.9,.32)
 for(const [A,Bq] of [[s0,s1],[s1,s2]])for(let k=0;k<4;k++)quad(A[k],A[(k+1)%4],Bq[(k+1)%4],Bq[k],st)
 quad(s2[0],s2[1],s2[2],s2[3],st)
 quad(at(4,3.2,-.18),at(4,3.2,.18),at(4.9,2.7,0),at(4.9,2.7,0),st)
 // wings: two broad sails swept back and up, feathered in three steps
 for(const s of [-1,1]){
  quad(at(.6,2.2,s*.5),at(2.8,2.6,s*.5),at(1.6,5.6,s*4.2),at(-.4,4.8,s*3.4),st)
  for(let f=0;f<3;f++)quad(at(-.4+f*.5,4.8-f*.9,s*(3.4-f*.9)),at(.1+f*.5,4.1-f*.9,s*(3.4-f*.9)),at(-1.1+f*.4,3.6-f*.9,s*(3.1-f*.9)),at(-1.1+f*.4,3.6-f*.9,s*(3.1-f*.9)),st)
 }
 // eagle.glb frame: +X out along the diagonal, +Y up, +Z across it (K is baked into the file)
 if(statue)statue('eagle',new T.Matrix4().set(d[0],0,q[0],x,0,1,0,y,d[1],0,q[1],z,0,0,0,1),metal,b0,q0)
}
// A Deco torchbearer: a tall stylised figure on a plinth, one arm raised with a lit torch.
function torchbearer({box,quad,glow,statue,count},x,y,z,sx,sz,metal){
 const st=0x18161d
 const [b0,q0]=count?count():[0,0]
 box(x,y+.7,z,2,1.4,2,st)
 box(x,y+1.6,z,1.6,.4,1.6,metal)
 box(x,y+3.6,z,.9,3.6,.7,st)       // robe
 box(x,y+6.2,z,1.1,1.8,.8,st)      // shoulders and chest
 box(x,y+7.5,z,.55,.8,.55,st)      // head
 const ax=x+sx*.55,az=z+sz*.35
 box(ax,y+7.7,az,.32,2.6,.32,st)   // raised arm
 box(ax,y+9.1,az,.5,.5,.5,metal)
 box(ax,y+9.6,az,.36,.6,.36,0xffc070)
 glow(ax,y+9.7,az,4.2,0xffa040,.5)
 // torchbearer.glb frame: +X and +Z are the world axes signed by the corner; the flame glow stays
 if(statue)statue('torchbearer',new T.Matrix4().set(sx,0,0,x,0,1,0,y,0,0,sz,z,0,0,0,1),metal,b0,q0)
}

// Lane 1 (2026-12-17): hero statuary. The boxes and quads above draw every statue on frame 0 and
// on file://. Over HTTP, once eagle.glb and torchbearer.glb load, the procedural pieces of each
// statue are hidden (box instances scaled to nothing, quads collapsed) and the cast figures are
// laid into one extra mesh in the same group, painted by the group's own stone material (tint and
// paneId attributes, the shared bus, fog and pigment), coloured per role from each tower's metal.
function heroStatues(scene,statues,stats){
 Promise.all([loadGLB('models/eagle.glb'),loadGLB('models/torchbearer.glb')]).then(([e,t])=>{
  const parts={eagle:heroParts(e)?.get('eagle'),torchbearer:heroParts(t)?.get('torchbearer')}
  if(!parts.eagle&&!parts.torchbearer)return
  // the details group: its box batch and quad batch have exactly this run's counts
  const group=scene.children.find(g=>g.isGroup&&g.children.some(m=>m.isInstancedMesh&&m.count===stats.boxes)&&
   g.children.some(m=>!m.isInstancedMesh&&m.geometry?.getAttribute('tint')?.count===stats.quads*6))
  if(!group)return
  const boxes=group.children.find(m=>m.isInstancedMesh),flat=group.children.find(m=>!m.isInstancedMesh&&m.geometry?.getAttribute('tint'))
  const P=[],N=[],C=[],F=[],v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3(),zero=new T.Matrix4().makeScale(0,0,0)
  const pos=flat.geometry.attributes.position
  for(const s of statues){
   const g=parts[s.kind];if(!g)continue
   for(let i=s.b0;i<s.b1;i++)boxes.setMatrixAt(i,zero)
   for(let i=s.q0*6;i<s.q1*6;i++)pos.setXYZ(i,pos.getX(s.q0*6),pos.getY(s.q0*6),pos.getZ(s.q0*6))
   const roles=s.kind==='eagle'?[scale(s.metal,.85,.01),0x16141b,scale(s.metal,1.15,.03)]:[s.metal,0x18161d,0xffc070]
   nm.getNormalMatrix(s.m)
   const gp=g.attributes.position,gn=g.attributes.normal,gc=g.attributes.color,ix=g.index
   for(let k=0;k<ix.count;k++){const i=ix.getX(k),r=roles[Math.round(gc.getX(ix.getX(k-k%3))*15)]??roles[0]
    v.fromBufferAttribute(gp,i).applyMatrix4(s.m);n.fromBufferAttribute(gn,i).applyMatrix3(nm).normalize()
    P.push(v.x,v.y,v.z);N.push(n.x,n.y,n.z);C.push((r>>16&255)/255,(r>>8&255)/255,(r&255)/255);F.push(r>>>24===finish.gold?finish.gold:0)}
  }
  boxes.instanceMatrix.needsUpdate=true;pos.needsUpdate=true
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(P,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(N,3))
  geo.setAttribute('paneId',new T.Float32BufferAttribute(new Float32Array(P.length),3))
  geo.setAttribute('tint',new T.Float32BufferAttribute(C,3))
  // The replacement shares the dressed walls' material but has its own paint.
  if(flat.material.defines.FINISH)geo.setAttribute('finishId',new T.Uint8BufferAttribute(new Uint8Array(F),1)) // gold roles stay gold
  geo.computeBoundingSphere()
  const hero=new T.Mesh(geo,flat.material);hero.name='details-statuary'
  group.add(hero);heroSwapped('statuary')
 }).catch(err=>console.warn('details: hero statuary skipped',err))
}

// The city's one stained-glass rose: twelve petals in ruby, cobalt, amber and green, lead tracery.
function stainedRose({box,quad,glow},R){
 const {F,yc,r}=R,P=F.P,o=1.6
 const C=Math.cos,Sn=Math.sin,pt=(a,rr,oo=o+.05)=>P(C(a)*rr,yc+Sn(a)*rr,oo)
 // A round stone drum stands out of the wall to carry it, with a hood moulding over.
 const rs=r+1.3,st=0x141218
 for(let i=0;i<24;i++){const a0=i/24*Math.PI*2,a1=(i+1)/24*Math.PI*2
  quad(pt(a0,0,o),pt(a0,rs,o),pt(a1,rs,o),pt(a1,0,o),st)
  quad(pt(a0,rs,0),pt(a1,rs,0),pt(a1,rs,o),pt(a0,rs,o),st)
  if(Math.sin(a0)>-.05)quad(pt(a0,rs,o+.4),pt(a1,rs,o+.4),pt(a1,rs+.5,o+.4),pt(a0,rs+.5,o+.4),R.metal)}
 const jewel=[0x9a1428,0x1c2c96,0xc07a24,0x1f6a46,0x5a1f80,0xb0401c]
 const N=48
 for(let i=0;i<N;i++){
  const a0=i/N*Math.PI*2,a1=(i+1)/N*Math.PI*2,petal=Math.floor(i/4)
  // centre boss, inner ring, petal ring, outer ring of small lights
  quad(pt(a0,0),pt(a0,r*.18),pt(a1,r*.18),pt(a1,0),0xc89040,115.1)
  quad(pt(a0,r*.2),pt(a0,r*.46),pt(a1,r*.46),pt(a1,r*.2),jewel[(i>>1)%2?1:0],115.3)
  const bulge=.62+.2*Math.sin((i%4+.5)/4*Math.PI)
  quad(pt(a0,r*.48),pt(a0,r*bulge),pt(a1,r*bulge),pt(a1,r*.48),jewel[[0,2,1,3,0,4,1,2,3,0,1,5][petal]],115.5)
  quad(pt(a0,r*.84),pt(a0,r*.98),pt(a1,r*.98),pt(a1,r*.84),jewel[i%3===0?2:1],115.7)
  // stone between the petal tips
  quad(pt(a0,r*bulge),pt(a0,r*.84),pt(a1,r*.84),pt(a1,r*bulge),0x15131a)
  if(i%4===0){const w=.09;quad(pt(a0-w/r,r*.18,o+.1),pt(a0-w/r,r,o+.1),pt(a0+w/r,r,o+.1),pt(a0+w/r,r*.18,o+.1),0x0b0a0e)}
 }
 for(const rr of [.18,.47,.84,1]){for(let i=0;i<N;i++){const a0=i/N*Math.PI*2,a1=(i+1)/N*Math.PI*2
  quad(pt(a0,r*rr-.1,o+.1),pt(a0,r*rr+.12,o+.1),pt(a1,r*rr+.12,o+.1),pt(a1,r*rr-.1,o+.1),rr===1?R.metal:0x0b0a0e)}}
 glow(...P(0,yc,o+3),r*2.6,0xd05a6a,.3)
}
// Choose the rose's tower: a face looking at the circuit from 70-240 m, the nearest one wins.
function pickRose(towers,S){
 let best=null
 for(const tw of towers){
  for(const t of tw.tiers){
   if(t.top-t.bot<26)continue
   const r=Math.min(7.5,Math.min(t.X,t.Z)*.5,(t.top-t.bot)*.22)
   if(r<5)continue
   const yc=t.top-r-6
   for(let f=0;f<4;f++){
    const F=faceOf(t,f)
    if(!openAt(S,F,0,yc,16)||!openAt(S,F,-r,yc-r,8)||!openAt(S,F,r,yc+r,8))continue
    const c=F.P(0,yc,0)
    for(const k of circuit){
     const dx=k[0]-c[0],dy=k[1]-yc,dz=k[2]-c[2],dist=Math.hypot(dx,dy,dz)
     if(dist<70||dist>240||(dx*F.nx+dz*F.nz)/dist<.75)continue
     if(!best||dist<best.dist)best={tw,F,yc,r,dist}
    }
   }
  }
 }
 return best
}

// Scale a hex colour's value, with a little lift so near-black stone still moves.
function scale(hex,k,lift){
 if(hex>>>24===finish.gold)return hex // gold is lit by angle (src/gold.js), never re-valued
 const r=Math.min(255,((hex>>16&255)/255*k+lift)*255),g=Math.min(255,((hex>>8&255)/255*k+lift)*255),b=Math.min(255,((hex&255)/255*k+lift)*255)
 return Math.round(r)<<16|Math.round(g)<<8|Math.round(b)
}
