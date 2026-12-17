// Plan slices of the solid city at chosen heights (boxes filled, triangles cut as lines),
// with the protected flight paths overlaid. Grey: solid at the slice +-3 m; dark ochre: roof/solid
// within 12 m below; blue-grey: solid within 12 m above (overhead). Red: circuit; green: auto nodes; blue: places.
import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {execSync} from 'node:child_process'
import {architecture} from '../src/architecture.js'
import {nightFlight} from '../src/night-flight.js'
import {autoGraph} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
const scene=new T.Scene(),{world,south}=architecture(scene,{clock:{value:0}})
const OUT=process.argv[2]||'/private/tmp/claude-501/s/067377150348/scratchpad/roads/map'
const [X0,X1,Z0,Z1]=(process.env.BOX||'-260,300,-560,20').split(',').map(Number),S=+(process.env.S||2)
const W=(X1-X0)/S|0,H=(Z1-Z0)/S|0
const levels=(process.argv[3]||'-80,-110,-140,-170,-200,-230,-260').split(',').map(Number)
scene.updateMatrixWorld(true)
const boxes=[],tris=[],m=new T.Matrix4(),v=new T.Vector3()
scene.traverse(o=>{if(!o.visible&&o!==scene)return
 let p=o;while(p){if(p===south)return;p=p.parent}
 if(o.isInstancedMesh&&o.geometry.type==='BoxGeometry'){for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);boxes.push(m.clone())}}
 else if(o.isMesh&&o.geometry.getAttribute('tint')&&!o.isInstancedMesh){const at=o.geometry.getAttribute('position');for(let i=0;i<at.count;i+=3){const t=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(at,i+k).applyMatrix4(o.matrixWorld));tris.push(t)}}})
const guide=nightFlight(),circ=[];for(let i=0;i<110*10;i++)circ.push(guide(.1).point.clone())
const nodes=autoGraph.nodes.map(n=>n.p)
const legs=[];autoGraph.nodes.forEach(n=>n.links.forEach(j=>{const o=autoGraph.nodes[j%1000];if(o&&o.i>n.i)legs.push([n.p,o.p])}))
let roads=[];try{roads=(await import("../src/roads.js")).ROADS_PLAN??[]}catch(e){}
const places=mergePlaces(stops).map(p=>p.point)
function bmp(px,file){const row=(W*3+3)&~3,buf=Buffer.alloc(54+row*H);buf.write('BM');buf.writeUInt32LE(buf.length,2);buf.writeUInt32LE(54,10);buf.writeUInt32LE(40,14);buf.writeInt32LE(W,18);buf.writeInt32LE(-H,22);buf.writeUInt16LE(1,26);buf.writeUInt16LE(24,28)
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*3,o=54+y*row+x*3;buf[o]=px[i+2];buf[o+1]=px[i+1];buf[o+2]=px[i]}
 writeFileSync(file+'.bmp',buf);execSync(`sips -s format png ${file}.bmp --out ${file}.png >/dev/null 2>&1`)}
const inv=new T.Matrix4(),q=new T.Vector3()
for(const y of levels){
 const px=new Uint8Array(W*H*3),rank=new Uint8Array(W*H)
 const put=(i,j,c,r)=>{if(i<0||j<0||i>=W||j>=H)return;const k=j*W+i;if(r<rank[k])return;rank[k]=r;px.set(c,k*3)}
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const x=X0+(i+.5)*S,z=Z0+(j+.5)*S;let c=[22,22,28]
  if(Math.abs(((x%20)+20)%20)<S*.6||Math.abs(((z%20)+20)%20)<S*.6)c=[40,40,50]
  if(Math.abs(((x%100)+100)%100)<S*.6||Math.abs(((z%100)+100)%100)<S*.6)c=[70,70,120]
  px.set(c,(j*W+i)*3)}
 const bands=[[y-3,y+3,[175,175,185],5],[y-15,y-3,[110,80,50],3],[y+3,y+15,[60,70,110],2]]
 for(const bx of boxes){const e=bx.elements,hy=Math.abs(e[5])*.5+Math.abs(e[1])*.5+Math.abs(e[9])*.5
  const cy=e[13];
  for(const [lo,hi,col,r] of bands){if(cy+hy<lo||cy-hy>hi)continue
   // rasterize footprint: test pixel centres in bbox via inverse matrix
   inv.copy(bx).invert()
   const rx=(Math.abs(e[0])+Math.abs(e[8]))*.5+1,rz=(Math.abs(e[2])+Math.abs(e[10]))*.5+1
   for(let x=e[12]-rx;x<=e[12]+rx;x+=S*.7)for(let z=e[14]-rz;z<=e[14]+rz;z+=S*.7){
    const yy=Math.max(lo,Math.min(hi,cy));q.set(x,yy,z).applyMatrix4(inv)
    if(Math.abs(q.x)<=.5&&Math.abs(q.z)<=.5&&Math.abs(q.y)<=.5+1e-3)put(((x-X0)/S)|0,((z-Z0)/S)|0,col,r)}}}
 for(const t of tris){const ys=t.map(p=>p.y),lo=Math.min(...ys),hi=Math.max(...ys)
  for(const [bl,bh,col,r] of bands){if(hi<bl||lo>bh)continue
   // sample the triangle sparsely
   const n=Math.ceil(Math.max(t[0].distanceTo(t[1]),t[1].distanceTo(t[2]),t[0].distanceTo(t[2]))/S)+1
   for(let a=0;a<=n;a++)for(let b=0;b<=n-a;b++){const ka=a/n,kb=b/n;v.copy(t[0]).multiplyScalar(1-ka-kb).addScaledVector(t[1],ka).addScaledVector(t[2],kb)
    if(v.y>=bl&&v.y<=bh)put(((v.x-X0)/S)|0,((v.z-Z0)/S)|0,col,r)}}}
 const dot=(x,z,c,r=1)=>{const i0=((x-X0)/S)|0,j0=((z-Z0)/S)|0;for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++)put(i0+di,j0+dj,c,9)}
 for(const [p,q] of legs){const n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/S);for(let k=0;k<=n;k++){const t=k/n,yy=p[1]+(q[1]-p[1])*t;if(Math.abs(yy-y)<15)dot(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t,[30,140,70],0)}}
 for(const r of roads)for(let k=1;k<r.length;k++){const p=r[k-1],q=r[k],n=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/S);for(let i=0;i<=n;i++){const t=i/n,yy=p[1]+(q[1]-p[1])*t;dot(p[0]+(q[0]-p[0])*t,p[2]+(q[2]-p[2])*t,Math.abs(yy-y)<15?[255,220,0]:[120,100,0],1)}}
 for(const p of circ)if(Math.abs(p.y-y)<30)dot(p.x,p.z,[255,50,50],0)
 for(const p of nodes)if(Math.abs(p[1]-y)<25)dot(p[0],p[2],[60,255,120],1)
 for(const p of places)if(Math.abs(p[1]-y)<30)dot(p[0],p[2],[80,180,255],2)
 bmp(px,OUT+'_'+(-y))
 console.log('level',y,boxes.length,tris.length)
}
