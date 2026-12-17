// r6-under: plan survey of the city floor for the Undercity.
//   node tools/under-survey.mjs <out-prefix> [x0,x1,z0,z1] [metres per pixel] [y0,y1]
// Rasterises every box and painted triangle of the built city (south skyline excluded) that
// reaches into the height band y0..y1 (default -324..-296, the street storey). Grey = something
// stands there. Overlays: auto-fly nodes and legs below -140 (green), atlas places below -140
// (blue), walk footprints (yellow), circuit under -140 (red), 10 m ticks and 50 m lines.
// Also writes <out>.json: {X0,Z0,S,W,H,occ:[0/1 per cell]} for placement checks.
import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {execSync} from 'node:child_process'
import {architecture} from '../src/architecture.js'
import {autoGraph} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
import {AREAS} from '../src/walk.js'
import {nightFlight} from '../src/night-flight.js'
const [out='/tmp/under',box='-260,260,-625,-315',sArg='1',band='-324,-296']=process.argv.slice(2)
const [X0,X1,Z0,Z1]=box.split(',').map(Number),S=+sArg,[Y0,Y1]=band.split(',').map(Number)
const scene=new T.Scene(),{south}=architecture(scene,{clock:{value:0}})
const W=Math.round((X1-X0)/S),H=Math.round((Z1-Z0)/S),occ=new Uint8Array(W*H),px=new Uint8Array(W*H*3)
scene.updateMatrixWorld(true)
const m=new T.Matrix4(),inv=new T.Matrix4(),q=new T.Vector3(),v=new T.Vector3()
const mark=(x,z)=>{const i=Math.floor((x-X0)/S),j=Math.floor((z-Z0)/S);if(i>=0&&j>=0&&i<W&&j<H)occ[j*W+i]=1}
scene.traverse(o=>{
 let p=o;while(p){if(p===south)return;p=p.parent}
 if(o.isInstancedMesh&&o.geometry.type==='BoxGeometry'){
  for(let k=0;k<o.count;k++){o.getMatrixAt(k,m);m.premultiply(o.matrixWorld);const e=m.elements
   const hy=(Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9]))*.5,cy=e[13]
   if(cy+hy<Y0||cy-hy>Y1)continue
   inv.copy(m).invert()
   const rx=(Math.abs(e[0])+Math.abs(e[4])+Math.abs(e[8]))*.5+S,rz=(Math.abs(e[2])+Math.abs(e[6])+Math.abs(e[10]))*.5+S
   const yy=Math.max(Y0,Math.min(Y1,cy))
   for(let x=e[12]-rx;x<=e[12]+rx;x+=S*.5)for(let z=e[14]-rz;z<=e[14]+rz;z+=S*.5){
    q.set(x,yy,z).applyMatrix4(inv);if(Math.abs(q.x)<=.5&&Math.abs(q.z)<=.5&&Math.abs(q.y)<=.5+1e-3)mark(x,z)}}
 }else if(o.isMesh&&!o.isInstancedMesh&&o.geometry.getAttribute('tint')){
  const at=o.geometry.getAttribute('position'),t=[new T.Vector3(),new T.Vector3(),new T.Vector3()]
  for(let k=0;k<at.count;k+=3){for(let c=0;c<3;c++)t[c].fromBufferAttribute(at,k+c).applyMatrix4(o.matrixWorld)
   const lo=Math.min(t[0].y,t[1].y,t[2].y),hi=Math.max(t[0].y,t[1].y,t[2].y)
   if(hi<Y0||lo>Y1)continue
   const n=Math.ceil(Math.max(t[0].distanceTo(t[1]),t[1].distanceTo(t[2]),t[0].distanceTo(t[2]))/(S*.5))+1
   for(let a=0;a<=n;a++)for(let b=0;b<=n-a;b++){v.copy(t[0]).multiplyScalar(1-(a+b)/n).addScaledVector(t[1],a/n).addScaledVector(t[2],b/n)
    if(v.y>=Y0&&v.y<=Y1)mark(v.x,v.z)}}
 }
})
for(let k=0;k<W*H;k++){const i=k%W,j=(k/W)|0,x=X0+(i+.5)*S,z=Z0+(j+.5)*S
 let c=occ[k]?[170,170,182]:[30,30,38]
 if(!occ[k]&&(Math.abs(((x%10)+10)%10)<S*.5||Math.abs(((z%10)+10)%10)<S*.5))c=[42,42,54]
 if(Math.abs(((x%50)+50)%50)<S*.6||Math.abs(((z%50)+50)%50)<S*.6)c=occ[k]?[120,120,160]:[70,70,120]
 px.set(c,k*3)}
const put=(x,z,c,r=0)=>{const i=Math.floor((x-X0)/S),j=Math.floor((z-Z0)/S)
 for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){const I=i+di,J=j+dj;if(I>=0&&J>=0&&I<W&&J<H)px.set(c,(J*W+I)*3)}}
const line=(p,q,c)=>{const n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/(S*.5))+1
 for(let k=0;k<=n;k++){const f=k/n,y=p[1]+(q[1]-p[1])*f;if(y<-140)put(p[0]+(q[0]-p[0])*f,p[2]+(q[2]-p[2])*f,c)}}
const N=autoGraph.nodes
for(const n of N)for(const j of n.links){const o=N[j];if(o.i>n.i)line(n.p,o.p,[60,220,90])}
for(const n of N)if(n.p[1]<-140)put(n.p[0],n.p[2],[120,255,140],1)
const guide=nightFlight();for(let i=0;i<1400;i++){const p=guide(.1).point;if(p.y<-140)put(p.x,p.z,[255,40,40])}
for(const p of mergePlaces(stops))if(p.point[1]<-140)put(p.point[0],p.point[2],[80,140,255],2)
for(const A of AREAS){if(A.start[1]>-140)continue;const [x0,x1,z0,z1]=A.box
 for(let x=x0;x<=x1;x+=S){put(x,z0,[240,220,60]);put(x,z1,[240,220,60])}
 for(let z=z0;z<=z1;z+=S){put(x0,z,[240,220,60]);put(x1,z,[240,220,60])}}
const row=(W*3+3)&~3,buf=Buffer.alloc(54+row*H)
buf.write('BM');buf.writeUInt32LE(buf.length,2);buf.writeUInt32LE(54,10);buf.writeUInt32LE(40,14);buf.writeInt32LE(W,18);buf.writeInt32LE(-H,22);buf.writeUInt16LE(1,26);buf.writeUInt16LE(24,28)
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*3,o=54+y*row+x*3;buf[o]=px[i+2];buf[o+1]=px[i+1];buf[o+2]=px[i]}
writeFileSync(out+'.bmp',buf);execSync(`sips -s format png ${out}.bmp --out ${out}.png >/dev/null 2>&1`)
writeFileSync(out+'.json',JSON.stringify({X0,Z0,S,W,H,Y0,Y1,occ:Array.from(occ)}))
console.log('wrote',out+'.png',W+'x'+H)
