// r7-sky: plan map of height bands, cast against the real collision world (civic and undercity included).
// A cell is grey if a solid occupies part of the band, else shaded by the roof below (brighter = closer).
// Overlays: circuit (red), auto nodes (green) and legs (dark green), auto columns (yellow rings), places
// (blue), gondola ropes (cyan), blimp path (magenta), roads (orange), monorail (white), limo lanes (pink).
//   BOX=x0,x1,z0,z1 S=2 node tools/sky-band.mjs <out-prefix> lo,hi [lo,hi ...]
// SKY=0 builds the world without this round's monorail (to check what it would hit).
import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {execSync} from 'node:child_process'
import {architecture} from '../src/architecture.js'
import {nightFlight} from '../src/night-flight.js'
import {autoGraph} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
import {LINES} from '../src/gondolas.js'
import {PATH} from '../src/blimp.js'
import {ROADS_PLAN} from '../src/roads.js'
import {RAIL_PLAN} from '../src/monorail.js'
import {LANE_PLAN} from '../src/skycar.js'
import {record} from './civic-survey.mjs'
import {civic} from '../src/civic.js'
const {world}=architecture(new T.Scene(),{})
// A swept sphere that starts inside a tower never hits it, so the drawn boxes (record(), plus the civic
// quarter) give the interiors and the cast gives everything else (undercity, civic quads, my own parts).
const {B:RB,Q:RQ}=record(),SOL=[...RB,...RQ]
civic({box(x,y,z,w,h,d){SOL.push({lo:[x-w/2,y-h/2,z-d/2],hi:[x+w/2,y+h/2,z+d/2]})},quad(...v){const p=v.slice(0,4);SOL.push({lo:[0,1,2].map(k=>Math.min(...p.map(q=>q[k]))),hi:[0,1,2].map(k=>Math.max(...p.map(q=>q[k])))})},glow(){}})
const [X0,X1,Z0,Z1]=(process.env.BOX||'-300,460,-640,60').split(',').map(Number),S=+(process.env.S||2)
const W=Math.round((X1-X0)/S),H=Math.round((Z1-Z0)/S)
const out=process.argv[2]
const guide=nightFlight(),circ=[];for(let i=0;i<1100;i++)circ.push(guide(.1).point.clone())
const nodes=autoGraph.nodes.map(n=>n.p)
const legs=[];autoGraph.nodes.forEach(n=>n.links.forEach(j=>{const o=autoGraph.nodes[j%1000];if(o&&o.i>n.i)legs.push([n.p,o.p])}))
const places=mergePlaces(stops)
// Auto-fly's helix columns [x,z,r,y0,y1], copied from src/auto-fly.js (not exported there).
const COLUMNS=[[18,-396,72,116,404,1],[-78,-116,72,176,404,1],[114,-132,72,200,404,1],[-54,-396,30,-232,404,0],[-126,-396,60,8,404,0],[-138,-468,36,-16,404,0],[18,-312,36,8,404,0],[126,-456,36,8,404,0],[-150,-36,30,-292,404,0],[6,-180,60,8,404,0],[54,-240,36,32,404,0],[126,-252,36,104,404,0],[-90,-276,72,80,404,0],[186,-396,36,44,404,0],[-126,-204,48,92,404,0],[198,-312,36,104,404,0],[114,-348,72,164,404,0],[6,-96,36,128,404,0],[186,-192,48,188,404,0],[174,-48,36,188,404,0],[78,-60,36,236,404,0]]
function bmp(px,file){const row=(W*3+3)&~3,buf=Buffer.alloc(54+row*H);buf.write('BM');buf.writeUInt32LE(buf.length,2);buf.writeUInt32LE(54,10);buf.writeUInt32LE(40,14);buf.writeInt32LE(W,18);buf.writeInt32LE(-H,22);buf.writeUInt16LE(1,26);buf.writeUInt16LE(24,28)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*3,o=54+y*row+x*3;buf[o]=px[i+2];buf[o+1]=px[i+1];buf[o+2]=px[i]}
 writeFileSync(file+'.bmp',buf);execSync(`sips -s format png ${file}.bmp --out ${file}.png >/dev/null 2>&1 && rm ${file}.bmp`)}
const A=new T.Vector3(),B=new T.Vector3()
for(const band of process.argv.slice(3)){
 const [lo,hi]=band.split(',').map(Number)
 const occ=new Uint8Array(W*H)
 for(const b of SOL){if(b.hi[1]<lo||b.lo[1]>hi)continue;if(Math.max(b.hi[0]-b.lo[0],b.hi[2]-b.lo[2])<.3)continue
  const i0=Math.max(0,Math.floor((b.lo[0]-X0)/S)),i1=Math.min(W-1,Math.floor((b.hi[0]-X0)/S)),j0=Math.max(0,Math.floor((b.lo[2]-Z0)/S)),j1=Math.min(H-1,Math.floor((b.hi[2]-Z0)/S))
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)occ[j*W+i]=1}
 const px=new Uint8Array(W*H*3)
 for(let k=0;k<W*H;k++){
  const i=k%W,j=k/W|0,x=X0+(i+.5)*S,z=Z0+(j+.5)*S
  let c=[18,18,24]
  const h=world.cast(A.set(x,hi,z),B.set(x,lo,z),S*.4)
  if(h||occ[k])c=[170,170,180]
  else{const g=world.cast(A.set(x,lo,z),B.set(x,lo-60,z),S*.4);if(g){const t=1-g.t;c=[30+90*t,24+60*t,20+30*t]}}
  if(Math.abs(((x%50)+50)%50)<S*.55||Math.abs(((z%50)+50)%50)<S*.55)c=c.map(v=>v+14)
  if(Math.abs(((x%100)+100)%100)<S*.55||Math.abs(((z%100)+100)%100)<S*.55)c=[70,70,130]
  px.set(c,k*3)}
 const put=(x,z,c,r=0)=>{const i0=((x-X0)/S)|0,j0=((z-Z0)/S)|0;for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){const i=i0+di,j=j0+dj;if(i>=0&&j>=0&&i<W&&j<H)px.set(c,(j*W+i)*3)}}
 const line=(P,c,closed,ybox)=>{for(let s=0;s+1<P.length+(closed?1:0);s++){const a=P[s],b=P[(s+1)%P.length]
  const n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/S)+1;for(let k=0;k<=n;k++){const t=k/n,y=a[1]+(b[1]-a[1])*t;if(!ybox||(y>lo-ybox&&y<hi+ybox))put(a[0]+(b[0]-a[0])*t,a[2]+(b[2]-a[2])*t,c)}}}
 for(const [p,q] of legs){const n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/S)+1;for(let k=0;k<=n;k++){const t=k/n,yy=p[1]+(q[1]-p[1])*t;if(yy>lo-20&&yy<hi+20)put(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t,[30,120,60])}}
 for(const r of ROADS_PLAN)line(r,[240,140,40],false,30)
 for(const [x,z,r,y0,y1] of COLUMNS)if(y1>lo&&y0<hi)for(let a=0;a<6.3;a+=.02)put(x+r*Math.cos(a),z+r*Math.sin(a),[230,220,60])
 for(const p of circ)if(p.y>lo-40&&p.y<hi+40)put(p.x,p.z,[255,50,50],1)
 for(const p of nodes)if(p[1]>lo-25&&p[1]<hi+25)put(p[0],p[2],[60,255,120],1)
 for(const L of LINES)line([L.a.M,...L.via,L.b.M],[60,220,230])
 line(PATH,[220,60,220],true)
 for(const P of RAIL_PLAN)line(P,[255,255,255],true,40)
 for(const P of LANE_PLAN)line(P,[255,120,200],false,60)
 for(const p of places)if(p.point[1]>lo-40&&p.point[1]<hi+40)put(p.point[0],p.point[2],[80,170,255],2)
 bmp(px,`${out}_${lo}_${hi}`)
 console.log('band',lo,hi,`${out}_${lo}_${hi}.png`,W+'x'+H)
}
