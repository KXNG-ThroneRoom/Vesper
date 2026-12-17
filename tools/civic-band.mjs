// r6-civic: plan map of one height band [lo,hi]. A cell is grey if any solid occupies part of the band,
// otherwise shaded by the roof below (brighter = closer under lo). Overlays: circuit (red, within 40 m
// of the band), auto nodes (green), auto legs crossing the band (dark green), places (blue), gondola
// ropes (cyan), blimp path (magenta), and optional extra boxes from EXTRA=<module.js> (orange).
//   BOX=x0,x1,z0,z1 S=2 node tools/civic-band.mjs <out-prefix> lo,hi [lo,hi ...]
import {writeFileSync} from 'node:fs'
import {execSync} from 'node:child_process'
import {record} from './civic-survey.mjs'
import {nightFlight} from '../src/night-flight.js'
import {autoGraph} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
import {LINES} from '../src/gondolas.js'
import {PATH} from '../src/blimp.js'
const {B,Q}=record()
const [X0,X1,Z0,Z1]=(process.env.BOX||'-300,460,-640,60').split(',').map(Number),S=+(process.env.S||2)
const W=Math.round((X1-X0)/S),H=Math.round((Z1-Z0)/S)
const out=process.argv[2]
const extra=[]
if(process.env.EXTRA){const m=await import(process.env.EXTRA);(m.default||m[process.env.EXTRA_FN||'civic'])({box(x,y,z,w,h,d){extra.push({lo:[x-w/2,y-h/2,z-d/2],hi:[x+w/2,y+h/2,z+d/2]})},quad(...v){const p=v.slice(0,4);extra.push({lo:[0,1,2].map(k=>Math.min(...p.map(q=>q[k]))),hi:[0,1,2].map(k=>Math.max(...p.map(q=>q[k])))})},glow(){}})}
const guide=nightFlight(),circ=[];for(let i=0;i<1100;i++)circ.push(guide(.1).point.clone())
const nodes=autoGraph.nodes.map(n=>n.p)
const legs=[];autoGraph.nodes.forEach(n=>n.links.forEach(j=>{const o=autoGraph.nodes[j%1000];if(o&&o.i>n.i)legs.push([n.p,o.p])}))
const places=mergePlaces(stops)
function bmp(px,file){const row=(W*3+3)&~3,buf=Buffer.alloc(54+row*H);buf.write('BM');buf.writeUInt32LE(buf.length,2);buf.writeUInt32LE(54,10);buf.writeUInt32LE(40,14);buf.writeInt32LE(W,18);buf.writeInt32LE(-H,22);buf.writeUInt16LE(1,26);buf.writeUInt16LE(24,28)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*3,o=54+y*row+x*3;buf[o]=px[i+2];buf[o+1]=px[i+1];buf[o+2]=px[i]}
 writeFileSync(file+'.bmp',buf);execSync(`sips -s format png ${file}.bmp --out ${file}.png >/dev/null 2>&1 && rm ${file}.bmp`)}
for(const band of process.argv.slice(3)){
 const [lo,hi]=band.split(',').map(Number)
 const occ=new Uint8Array(W*H),roof=new Float32Array(W*H).fill(-1e9)
 const fill=(b,fn)=>{const i0=Math.max(0,Math.floor((b.lo[0]-X0)/S)),i1=Math.min(W-1,Math.floor((b.hi[0]-X0)/S)),j0=Math.max(0,Math.floor((b.lo[2]-Z0)/S)),j1=Math.min(H-1,Math.floor((b.hi[2]-Z0)/S))
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)fn(j*W+i)}
 for(const b of [...B,...Q]){
  if(b.hi[1]<lo-60||b.lo[1]>hi)continue
  const thin=Math.min(b.hi[0]-b.lo[0],b.hi[2]-b.lo[2])<.3&&Math.max(b.hi[0]-b.lo[0],b.hi[2]-b.lo[2])<.3
  if(thin)continue
  if(b.hi[1]>=lo&&b.lo[1]<=hi)fill(b,k=>occ[k]=1)
  else if(b.hi[1]<lo)fill(b,k=>{if(b.hi[1]>roof[k])roof[k]=b.hi[1]})
 }
 const px=new Uint8Array(W*H*3)
 for(let k=0;k<W*H;k++){
  const i=k%W,j=k/W|0,x=X0+(i+.5)*S,z=Z0+(j+.5)*S
  let c=[18,18,24]
  if(roof[k]>-1e8){const t=Math.max(0,1-(lo-roof[k])/60);c=[30+90*t,24+60*t,20+30*t]}
  if(Math.abs(((x%50)+50)%50)<S*.55||Math.abs(((z%50)+50)%50)<S*.55)c=c.map(v=>v+14)
  if(Math.abs(((x%100)+100)%100)<S*.55||Math.abs(((z%100)+100)%100)<S*.55)c=[70,70,130]
  if(occ[k])c=[170,170,180]
  px.set(c,k*3)}
 const put=(x,z,c,r=0)=>{const i0=((x-X0)/S)|0,j0=((z-Z0)/S)|0;for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){const i=i0+di,j=j0+dj;if(i>=0&&j>=0&&i<W&&j<H)px.set(c,(j*W+i)*3)}}
 for(const e of extra)if(e.hi[1]>=lo&&e.lo[1]<=hi)for(let x=e.lo[0];x<=e.hi[0];x+=S*.7)for(let z=e.lo[2];z<=e.hi[2];z+=S*.7)put(x,z,[230,130,40])
 for(const [p,q] of legs){const n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/S)+1;for(let k=0;k<=n;k++){const t=k/n,yy=p[1]+(q[1]-p[1])*t;if(yy>lo-20&&yy<hi+20)put(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t,[30,120,60])}}
 for(const p of circ)if(p.y>lo-40&&p.y<hi+40)put(p.x,p.z,[255,50,50],1)
 for(const p of nodes)if(p[1]>lo-25&&p[1]<hi+25)put(p[0],p[2],[60,255,120],1)
 for(const L of LINES){const P=[L.a.M,...L.via,L.b.M];for(let s=0;s+1<P.length;s++){const a=P[s],b=P[s+1];for(let k=0;k<=200;k++)put(a[0]+(b[0]-a[0])*k/200,a[2]+(b[2]-a[2])*k/200,[60,220,230])}}
 for(let k=0;k<PATH.length;k++){const p=PATH[k],q=PATH[(k+1)%PATH.length];for(let t=0;t<=1;t+=.02)put(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t,[220,60,220])}
 for(const p of places)if(p.point[1]>lo-40&&p.point[1]<hi+40)put(p.point[0],p.point[2],[80,170,255],2)
 bmp(px,`${out}_${lo}_${hi}`)
 console.log('band',lo,hi,`${out}_${lo}_${hi}.png`,W+'x'+H)
}
