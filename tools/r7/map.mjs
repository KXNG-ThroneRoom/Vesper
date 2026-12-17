// r7-roads: labelled plan slices of the solid city (boxes filled, triangles sampled) with the
// circuit (red), auto nodes (green) and legs (dark green), places (blue) and the road plan (yellow,
// bright within 15 m of the slice) overlaid. Grid every 10 m, labels every 50 m.
//   BOX=x0,x1,z0,z1 S=metres/px node tools/r7/map.mjs <out-prefix> <y,y,...>
import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {execSync} from 'node:child_process'
import {architecture} from '../../src/architecture.js'
import {nightFlight} from '../../src/night-flight.js'
import {autoGraph} from '../../src/auto-fly.js'
import {mergePlaces} from '../../src/atlas.js'
import {stops} from '../../src/stops.js'
const scene=new T.Scene(),{south}=architecture(scene,{clock:{value:0}})
const OUT=process.argv[2]
const [X0,X1,Z0,Z1]=(process.env.BOX||'-260,400,-600,40').split(',').map(Number),S=+(process.env.S||1)
const W=Math.round((X1-X0)/S),H=Math.round((Z1-Z0)/S)
const levels=(process.argv[3]||'-150').split(',').map(Number)
scene.updateMatrixWorld(true)
const boxes=[],tris=[],m=new T.Matrix4(),v=new T.Vector3()
scene.traverse(o=>{if(!o.visible&&o!==scene)return
 let p=o;while(p){if(p===south)return;p=p.parent}
 if(o.isInstancedMesh&&o.geometry.type==='BoxGeometry'){for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);boxes.push(m.clone())}}
 else if(o.isMesh&&o.geometry.getAttribute('tint')&&!o.isInstancedMesh){const at=o.geometry.getAttribute('position');for(let i=0;i<at.count;i+=3){const t=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(at,i+k).applyMatrix4(o.matrixWorld));tris.push(t)}}})
const guide=nightFlight(),circ=[];for(let i=0;i<110*20;i++)circ.push(guide(.05).point.clone())
const nodes=autoGraph.nodes.map(n=>n.p)
const legs=[];autoGraph.nodes.forEach(n=>n.links.forEach(j=>{const o=autoGraph.nodes[j%1000];if(o&&o.i>n.i)legs.push([n.p,o.p])}))
let roads=[];try{roads=(await import('../../src/roads.js')).ROADS_PLAN??[]}catch(e){console.error(e.message)}
const places=mergePlaces(stops).map(p=>p.point)
const FONT={'0':'111101101101111','1':'010110010010111','2':'111001111100111','3':'111001111001111','4':'101101111001001','5':'111100111001111','6':'111100111101111','7':'111001010010010','8':'111101111101111','9':'111101111001111','-':'000000111000000'}
function bmp(px,file){const row=(W*3+3)&~3,buf=Buffer.alloc(54+row*H);buf.write('BM');buf.writeUInt32LE(buf.length,2);buf.writeUInt32LE(54,10);buf.writeUInt32LE(40,14);buf.writeInt32LE(W,18);buf.writeInt32LE(-H,22);buf.writeUInt16LE(1,26);buf.writeUInt16LE(24,28)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*3,o=54+y*row+x*3;buf[o]=px[i+2];buf[o+1]=px[i+1];buf[o+2]=px[i]}
 writeFileSync(file+'.bmp',buf);execSync(`sips -s format png ${file}.bmp --out ${file}.png >/dev/null 2>&1 && rm ${file}.bmp`)}
const inv=new T.Matrix4(),q=new T.Vector3()
for(const y of levels){
 const px=new Uint8Array(W*H*3),rank=new Uint8Array(W*H)
 const put=(i,j,c,r)=>{i|=0;j|=0;if(i<0||j<0||i>=W||j>=H)return;const k=j*W+i;if(r<rank[k])return;rank[k]=r;px.set(c,k*3)}
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const x=X0+(i+.5)*S,z=Z0+(j+.5)*S;let c=[20,20,26]
  const g=(a,s)=>Math.abs(((a%s)+s)%s)<S*.6
  if(g(x,10)||g(z,10))c=[32,32,42]
  if(g(x,50)||g(z,50))c=[60,60,100]
  if(g(x,100)||g(z,100))c=[90,90,150]
  px.set(c,(j*W+i)*3)}
 const bands=[[y-3,y+3,[175,175,185],5],[y-15,y-3,[120,85,50],3],[y+3,y+15,[60,75,120],2]]
 for(const bx of boxes){const e=bx.elements,hy=Math.abs(e[5])*.5+Math.abs(e[1])*.5+Math.abs(e[9])*.5,cy=e[13]
  for(const [lo,hi,col,r] of bands){if(cy+hy<lo||cy-hy>hi)continue
   inv.copy(bx).invert()
   const rx=(Math.abs(e[0])+Math.abs(e[8]))*.5+1,rz=(Math.abs(e[2])+Math.abs(e[10]))*.5+1
   if(e[12]+rx<X0||e[12]-rx>X1||e[14]+rz<Z0||e[14]-rz>Z1)continue
   for(let x=Math.max(X0,e[12]-rx);x<=Math.min(X1,e[12]+rx);x+=S*.7)for(let z=Math.max(Z0,e[14]-rz);z<=Math.min(Z1,e[14]+rz);z+=S*.7){
    const yy=Math.max(lo,Math.min(hi,cy));q.set(x,yy,z).applyMatrix4(inv)
    if(Math.abs(q.x)<=.5&&Math.abs(q.z)<=.5&&Math.abs(q.y)<=.5+1e-3)put((x-X0)/S,(z-Z0)/S,col,r)}}}
 for(const t of tris){const ys=t.map(p=>p.y),lo=Math.min(...ys),hi=Math.max(...ys)
  if(Math.max(...t.map(p=>p.x))<X0||Math.min(...t.map(p=>p.x))>X1||Math.max(...t.map(p=>p.z))<Z0||Math.min(...t.map(p=>p.z))>Z1)continue
  for(const [bl,bh,col,r] of bands){if(hi<bl||lo>bh)continue
   const n=Math.ceil(Math.max(t[0].distanceTo(t[1]),t[1].distanceTo(t[2]),t[0].distanceTo(t[2]))/S)+1
   for(let a=0;a<=n;a++)for(let b=0;b<=n-a;b++){const ka=a/n,kb=b/n;v.copy(t[0]).multiplyScalar(1-ka-kb).addScaledVector(t[1],ka).addScaledVector(t[2],kb)
    if(v.y>=bl&&v.y<=bh)put((v.x-X0)/S,(v.z-Z0)/S,col,r)}}}
 const dot=(x,z,c,r=1)=>{const i0=(x-X0)/S|0,j0=(z-Z0)/S|0;for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++)put(i0+di,j0+dj,c,9)}
 for(const [p,q] of legs){const n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/S);for(let k=0;k<=n;k++){const t=k/n,yy=p[1]+(q[1]-p[1])*t;if(Math.abs(yy-y)<15)dot(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t,[30,120,60],0)}}
 for(const r of roads)for(let k=1;k<r.length;k++){const p=r[k-1],q=r[k],n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/S);for(let i=0;i<=n;i++){const t=i/n,yy=p[1]+(q[1]-p[1])*t;dot(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t,Math.abs(yy-y)<15?[255,220,0]:[130,105,0],Math.abs(yy-y)<15?1:0)}}
 for(const p of circ)if(Math.abs(p.y-y)<30)dot(p.x,p.z,[255,50,50],0)
 for(const p of nodes)if(Math.abs(p[1]-y)<25)dot(p[0],p[2],[60,255,120],1)
 for(const p of places)if(Math.abs(p[1]-y)<30)dot(p[0],p[2],[80,180,255],2)
 // labels
 const text=(s,i0,j0)=>{let i=i0;for(const ch of s){const f=FONT[ch];if(f)for(let r=0;r<5;r++)for(let c=0;c<3;c++)if(f[r*3+c]==='1')for(let a=0;a<2;a++)for(let b=0;b<2;b++)put(i+c*2+a,j0+r*2+b,[255,255,255],10);i+=8}}
 for(let x=Math.ceil(X0/50)*50;x<=X1;x+=50){const i=(x-X0)/S;text(String(x),i+2,2);text(String(x),i+2,H-12)}
 for(let z=Math.ceil(Z0/50)*50;z<=Z1;z+=50){const j=(z-Z0)/S;text(String(z),2,j+2);text(String(z),W-40,j+2)}
 text(String(y),W/2,H/2)
 bmp(px,OUT+'_'+(-y))
 console.log('level',y)
}
