// CPU cluster assignment for the WebGL2 path: the same froxel grid and lights as the WebGPU
// prototype, assigned per light (each light visits only the froxels its sphere can touch).
// Output is what a WebGL2 shader would read: a count/offset texture and an index texture.
//   node tools/render/cpu-cluster.mjs   (needs proto/webgpu-clustered/data/lamps.bin)
import {readFileSync} from 'node:fs'
const L=new Float32Array(readFileSync(new URL('../../proto/webgpu-clustered/data/lamps.bin',import.meta.url)).buffer.slice(0))
const views=JSON.parse(readFileSync(new URL('./views-time.json',import.meta.url),'utf8'))
const NL=L.length/9,W=1920,H=1080,NEAR=.5,FAR=3000
for(const [CX,CY,CZ] of [[32,18,32],[16,9,24]]){
 const NC=CX*CY*CZ,lists=Array.from({length:NC},()=>[]),counts=new Uint16Array(NC)
 const lz=Math.log(FAR/NEAR)
 for(const v of views){
  const e=v.eye,a=v.at,f=[a[0]-e[0],a[1]-e[1],a[2]-e[2]],fl=Math.hypot(...f);f.forEach((x,i)=>f[i]=x/fl)
  const s=[-f[2],0,f[0]],sl=Math.hypot(...s);s.forEach((x,i)=>s[i]=x/sl)
  const u=[s[1]*f[2]-s[2]*f[1],s[2]*f[0]-s[0]*f[2],s[0]*f[1]-s[1]*f[0]]
  const t=1/Math.tan(59*Math.PI/360),py=t,px=t/(W/H)
  const times=[];let pairs=0
  for(let rep=0;rep<60;rep++){
   const t0=performance.now();counts.fill(0);pairs=0
   for(let i=0;i<NL;i++){
    const o=i*9,R=Math.min(40,8+3*L[o+3])
    const dx=L[o]-e[0],dy=L[o+1]-e[1],dz=L[o+2]-e[2]
    const x=dx*s[0]+dy*s[1]+dz*s[2],y=dx*u[0]+dy*u[1]+dz*u[2],z=dx*f[0]+dy*f[1]+dz*f[2] // z: depth ahead
    if(z+R<NEAR||z-R>FAR)continue
    const z0=Math.max(NEAR,z-R),z1=z+R
    const k0=Math.max(0,Math.floor(Math.log(z0/NEAR)/lz*CZ)),k1=Math.min(CZ-1,Math.floor(Math.log(z1/NEAR)/lz*CZ))
    // screen-space bounds of the sphere (conservative: nearest depth of the sphere)
    const zn=Math.max(NEAR,z-R)
    const sx0=(x-R)*px/zn,sx1=(x+R)*px/zn,sy0=(y-R)*py/zn,sy1=(y+R)*py/zn
    if(sx1<-1||sx0>1||sy1<-1||sy0>1)continue
    const i0=Math.max(0,Math.floor((sx0*.5+.5)*CX)),i1=Math.min(CX-1,Math.floor((sx1*.5+.5)*CX))
    const j0=Math.max(0,Math.floor((sy0*.5+.5)*CY)),j1=Math.min(CY-1,Math.floor((sy1*.5+.5)*CY))
    for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++)for(let ii=i0;ii<=i1;ii++){const c=ii+j*CX+k*CX*CY;if(counts[c]<128){lists[c][counts[c]++]=i;pairs++}}
   }
   times.push(performance.now()-t0)
  }
  times.sort((a,b)=>a-b)
  let ne=0,mx=0;for(const c of counts){if(c)ne++;mx=Math.max(mx,c)}
  console.log(`${CX}x${CY}x${CZ} ${v.name.padEnd(12)} median ${times[30].toFixed(3)} ms  p90 ${times[54].toFixed(3)} ms  pairs ${pairs}  non-empty ${ne}/${NC}  max ${mx}`)
 }
}
