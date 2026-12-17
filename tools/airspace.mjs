// Airspace survey: how comfortable the city's air is to fly through.
//   node tools/airspace.mjs [out-dir=after/airspace] [cell=4]
// 1. Occupancy: every cell whose centre lies within half a cell of a solid (the same world.cast the
//    pilot uses, so tunnels, voids and proxy worlds count exactly as they fly).
// 2. Exact 3D Euclidean distance transform: d = metres from each free cell to the nearest solid.
// 3. Bands: choke (gap < CHOKE m, glider cannot pass comfortably), tight (gap < TIGHT m),
//    comfortable, dead air (d >= DEAD m and enclosed by city on most sides).
//    "Gap" is 2*d measured on ridge cells (the middle of a passage).
// 4. Writes report.json (ranked narrow passages and dead-air pockets with coordinates),
//    summary.txt, and PNG heat slices every SLICE m of height with the guided circuit overlaid.
import * as T from 'three'
import {writeFileSync,mkdirSync} from 'node:fs'
import {deflateSync} from 'node:zlib'
import {architecture} from '../src/architecture.js'
import {BOUNDS} from '../src/pilot.js'
import {circuit} from '../src/district.js'

const OUT=process.argv[2]||'after/airspace',C=+(process.argv[3]||4)
const CHOKE=10,TIGHT=20,DEAD=60,REACH=220,SLICE=40,YTOP=430,BODY=2.5,TILE=40
mkdirSync(OUT,{recursive:true})

const t0=performance.now()
const scene=new T.Scene(),{world}=architecture(scene,{})
const [X0,X1]=BOUNDS[0],[Y0]=BOUNDS[1],Y1=YTOP,[Z0,Z1]=BOUNDS[2]
const nx=Math.ceil((X1-X0)/C),ny=Math.ceil((Y1-Y0)/C),nz=Math.ceil((Z1-Z0)/C),N=nx*ny*nz
const id=(i,j,k)=>(k*ny+j)*nx+i, cx=i=>X0+(i+.5)*C, cy=j=>Y0+(j+.5)*C, cz=k=>Z0+(k+.5)*C
console.log(`grid ${nx}x${ny}x${nz} = ${(N/1e6).toFixed(1)}M cells of ${C} m`)

// 1. occupancy
const solid=new Uint8Array(N),a=new T.Vector3(),b=new T.Vector3()
for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  a.set(cx(i),cy(j),cz(k));b.set(a.x,a.y+.01,a.z)
  if(world.cast(a,b,C*.5))solid[id(i,j,k)]=1
}
const t1=performance.now();console.log(`occupancy ${((t1-t0)/1000).toFixed(1)} s`)

// 2. squared EDT (Felzenszwalb–Huttenlocher), in cells, separable over x, y, z
const INF=1e20,D=new Float32Array(N)
for(let n=0;n<N;n++)D[n]=solid[n]?0:INF
const M=Math.max(nx,ny,nz),f=new Float64Array(M),dd=new Float64Array(M),v=new Int32Array(M),zz=new Float64Array(M+1)
function edt1(n){
  let q=0,kk=0;v[0]=0;zz[0]=-INF;zz[1]=INF
  for(q=1;q<n;q++){
    let s=((f[q]+q*q)-(f[v[kk]]+v[kk]*v[kk]))/(2*q-2*v[kk])
    while(s<=zz[kk]){kk--;s=((f[q]+q*q)-(f[v[kk]]+v[kk]*v[kk]))/(2*q-2*v[kk])}
    kk++;v[kk]=q;zz[kk]=s;zz[kk+1]=INF
  }
  kk=0
  for(q=0;q<n;q++){while(zz[kk+1]<q)kk++;dd[q]=(q-v[kk])**2+f[v[kk]]}
}
for(let k=0;k<nz;k++)for(let j=0;j<ny;j++){for(let i=0;i<nx;i++)f[i]=D[id(i,j,k)];edt1(nx);for(let i=0;i<nx;i++)D[id(i,j,k)]=dd[i]}
for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){for(let j=0;j<ny;j++)f[j]=D[id(i,j,k)];edt1(ny);for(let j=0;j<ny;j++)D[id(i,j,k)]=dd[j]}
for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){for(let k=0;k<nz;k++)f[k]=D[id(i,j,k)];edt1(nz);for(let k=0;k<nz;k++)D[id(i,j,k)]=dd[k]}
// metres to the nearest solid surface (cell centres are within C/2 of it when marked)
for(let n=0;n<N;n++)D[n]=D[n]>=INF/2?1e4:Math.max(0,Math.sqrt(D[n])*C-C*.5)
const t2=performance.now();console.log(`distance field ${((t2-t1)/1000).toFixed(1)} s`)

// 3. bands
// ridge: a free cell at least as far from solids as both neighbours along x or along z (mid-passage)
const band=new Uint8Array(N) // 0 solid, 1 choke, 2 tight, 3 comfortable, 4 dead, 5 open sky
const enclosed=(x,y,z)=>{let c=0;for(const [dx,dy,dz] of[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0]]){
  a.set(x,y,z);b.set(x+dx*REACH,y+dy*REACH,z+dz*REACH);if(world.cast(a,b,.5))c++}return c}
const encCache=new Map()
for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const n=id(i,j,k);if(solid[n])continue
  const d=D[n]
  if(d>=DEAD){
    const key=`${i>>2},${j>>2},${k>>2}` // enclosure sampled on a 4x coarser lattice
    let e=encCache.get(key);if(e===undefined){e=enclosed(cx(i),cy(j),cz(k));encCache.set(key,e)}
    band[n]=e>=4?4:5;continue
  }
  const rx=i>0&&i<nx-1&&d>=D[n-1]&&d>=D[n+1]
  const rz=k>0&&k<nz-1&&d>=D[n-nx*ny]&&d>=D[n+nx*ny]
  const ridge=rx||rz
  band[n]=!ridge||d<BODY?3:2*d<CHOKE?1:2*d<TIGHT?2:3 // cracks the glider cannot enter are not passages
}
const t3=performance.now();console.log(`bands ${((t3-t2)/1000).toFixed(1)} s`)

// distance from each cluster to the guided circuit (how much it matters to the player)
const route=circuit.map(p=>new T.Vector3(...p))
const nearRoute=c=>Math.round(Math.min(...route.map(p=>p.distanceTo(new T.Vector3(...c.centre)))))
function tiles(want,minCells){
  const T={}
  for(let n=0;n<N;n++){if(solid[n]||band[n]!==want)continue
    const i=n%nx,j=((n/nx)|0)%ny,k=(n/(nx*ny))|0,x=cx(i),y=cy(j),z=cz(k)
    const key=[Math.floor(x/TILE),Math.floor(y/TILE),Math.floor(z/TILE)].join(',')
    const t=T[key]||(T[key]={cells:0,sx:0,sy:0,sz:0,mind:1e9});t.cells++;t.sx+=x;t.sy+=y;t.sz+=z;t.mind=Math.min(t.mind,D[n])}
  return Object.values(T).filter(t=>t.cells>=minCells).map(t=>{const c={cells:t.cells,volume_m3:Math.round(t.cells*C**3),
    centre:[t.sx/t.cells,t.sy/t.cells,t.sz/t.cells].map(Math.round),narrowest_gap_m:+(2*t.mind).toFixed(1)};c.to_circuit_m=nearRoute(c);return c})
}
const near=c=>1+Math.max(0,1-c.to_circuit_m/250) // passages near the guided circuit matter more
const chokes=tiles(1,3).sort((p,q)=>q.cells*near(q)-p.cells*near(p))
const tights=tiles(2,6).sort((p,q)=>q.cells*near(q)-p.cells*near(p))
// dead air that matters: within CORE m of the guided circuit, grouped into vertical columns of tiles
const CORE=300
const dead=(()=>{const cols={};for(const t of tiles(4,60)){if(t.to_circuit_m>CORE)continue
  const key=Math.floor(t.centre[0]/TILE)+','+Math.floor(t.centre[2]/TILE)
  const c=cols[key]||(cols[key]={volume_m3:0,ylo:1e9,yhi:-1e9,x:t.centre[0],z:t.centre[2],to_circuit_m:1e9})
  c.volume_m3+=t.volume_m3;c.ylo=Math.min(c.ylo,t.centre[1]-TILE/2);c.yhi=Math.max(c.yhi,t.centre[1]+TILE/2);c.to_circuit_m=Math.min(c.to_circuit_m,t.to_circuit_m)}
  return Object.values(cols).map(c=>({...c,centre:[c.x,Math.round((c.ylo+c.yhi)/2),c.z]})).sort((p,q)=>q.volume_m3-p.volume_m3)})()

const count=[0,0,0,0,0,0];for(let n=0;n<N;n++)count[solid[n]?0:band[n]]++
const free=N-count[0],pct=x=>(100*x/free).toFixed(2)+'%'
const summary=[`Airspace survey, ${C} m cells, y ${Y0}..${Y1}`,
 `free air ${(free*C**3/1e6).toFixed(1)} Mm3: choke ridges ${pct(count[1])}, tight ridges ${pct(count[2])}, comfortable ${pct(count[3])}, dead air ${pct(count[4])}, open sky ${pct(count[5])}`,
 `40 m tiles with choke passages (glider fits, gap < ${CHOKE} m): ${chokes.length}; with tight passages (gap < ${TIGHT} m): ${tights.length}; dead-air columns near the circuit (>= ${DEAD} m from anything, enclosed): ${dead.length}`,
 '','worst choke hotspots (ranked by size, weighted toward the circuit):',...chokes.slice(0,15).map(c=>`  ${c.cells} cells, gap ${c.narrowest_gap_m} m at ${c.centre}, ${c.to_circuit_m} m from circuit`),
 '','worst tight hotspots:',...tights.slice(0,15).map(c=>`  ${c.cells} cells, gap ${c.narrowest_gap_m} m at ${c.centre}, ${c.to_circuit_m} m from circuit`),
 '',`largest dead-air columns within ${CORE} m of the circuit (empty space to layer):`,...dead.slice(0,15).map(c=>`  ${(c.volume_m3/1e3).toFixed(0)}k m3 at x ${c.x} z ${c.z}, y ${c.ylo}..${c.yhi}, ${c.to_circuit_m} m from circuit`)].join('\n')
writeFileSync(`${OUT}/summary.txt`,summary+'\n')
writeFileSync(`${OUT}/report.json`,JSON.stringify({cell:C,thresholds:{CHOKE,TIGHT,DEAD,REACH},counts:count,chokes,tights,dead},null,1))
console.log(summary)

// 4. PNG slices (plan view, north up = -z up), one per SLICE m
function png(w,h,rgb){
  const crc=(()=>{const t=new Int32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c}
    return buf=>{let c=-1;for(const x of buf)c=t[(c^x)&255]^(c>>>8);return (c^-1)>>>0}})()
  const chunk=(type,data)=>{const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const td=Buffer.concat([Buffer.from(type),data]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([len,td,c])}
  const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++){raw[y*(w*3+1)]=0;rgb.copy(raw,y*(w*3+1)+1,y*w*3,(y+1)*w*3)}
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}
const COL=[[18,18,22],[235,40,40],[245,150,40],[70,95,120],[150,80,200],[30,40,60]]
const S=2 // pixels per cell
for(let y=Y0+20;y<=Y1;y+=SLICE){
  const j=Math.floor((y-Y0)/C),w=nx*S,h=nz*S,rgb=Buffer.alloc(w*h*3)
  for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
    const n=id(i,j,k),c=COL[solid[n]?0:band[n]],shade=solid[n]||band[n]>3?1:.55+.45*Math.min(1,D[n]/DEAD)
    for(let py=0;py<S;py++)for(let px=0;px<S;px++){const o=(((k*S+py)*w)+i*S+px)*3;rgb[o]=c[0]*shade;rgb[o+1]=c[1]*shade;rgb[o+2]=c[2]*shade}}
  for(const p of route)if(Math.abs(p.y-y)<SLICE){const i=Math.floor((p.x-X0)/C),k=Math.floor((p.z-Z0)/C)
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=i*S+dx,Y=k*S+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const o=(Y*w+X)*3;rgb[o]=255;rgb[o+1]=230;rgb[o+2]=120}}
  writeFileSync(`${OUT}/slice_y${String(Math.round(y)).replace('-','m')}.png`,png(w,h,rgb))
}
console.log(`done in ${((performance.now()-t0)/1000).toFixed(1)} s -> ${OUT}`)
