// Probe-face pictures (r8 audit): for each eye, the four horizontal cube faces plus down, each as
// [finished frame | bare sky behind it | object-ID false colour | ghost/phantom overlay].
// Overlay: red = collision with nothing drawn (ghost), cyan = drawn with no collision (phantom).
//   node tools/audit/faces.mjs <out-dir> x,y,z [x,y,z ...]
import {readFileSync,mkdirSync} from 'node:fs'
import {open} from './page.mjs'
import {writePNG} from './png.mjs'
const [out='after/audit/faces',...eyes]=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const S=256,FACES=[0,3,1,2,4]
const A=await open({out})
try{
 await A.page.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 await A.page.evaluate(()=>window.__freeze())
 for(const e of eyes){
  const eye=e.split(',').map(Number)
  const W=S*4,H=S*FACES.length,rgb=Buffer.alloc(W*H*3)
  for(const [row,f] of FACES.entries()){
   const r=await A.page.evaluate(([eye,f,S])=>{
    const o=window.__audit.faceImages(eye,f,S)
    // ghost/phantom per pixel
    const {T,world}=window.__A,pc=new T.PerspectiveCamera(90,1,.24,4600),dirs=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0],[0,1,0]],d=dirs[f]
    pc.position.fromArray(eye);pc.up.set(0,1,0);if(Math.abs(d[1])>.5)pc.up.set(0,0,-1);pc.lookAt(eye[0]+d[0],eye[1]+d[1],eye[2]+d[2]);pc.updateMatrixWorld()
    const mark=new Uint8Array(S*S),A=new T.Vector3(),B=new T.Vector3(),D=new T.Vector3(),R=300
    for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){const k=j*S+i
     D.set((i+.5)/S*2-1,(j+.5)/S*2-1,-1).applyQuaternion(pc.quaternion);const len=D.length();D.divideScalar(len)
     const vz=o.viewZ[k],dv=vz<0?Infinity:vz*len;A.fromArray(eye);B.copy(D).multiplyScalar(R).add(A)
     const h=world.cast(A,B,.05),dc=h?h.t*R:Infinity
     if(dv>R&&dc>R)continue
     const tol=Math.max(1.5,.03*Math.min(dv,dc));if(Math.abs(dv-dc)<=tol)continue
     const m=dc<dv?1:2;mark[k]=mark[k+1]=mark[k+S]=mark[k+S+1]=m}
    o.mark=[...mark];return o},[eye,f,S])
   for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const k=(S-1-y)*S+x,row0=(row*S+y)*W
    const put=(col,c)=>{const o=(row0+col*S+x)*3;rgb[o]=c[0];rgb[o+1]=c[1];rgb[o+2]=c[2]}
    put(0,[r.full[k*4],r.full[k*4+1],r.full[k*4+2]]);put(1,[r.bare[k*4],r.bare[k*4+1],r.bare[k*4+2]])
    const id=r.ids[k],h=Math.imul(id,2654435761)>>>0;put(2,id?[h&255,(h>>8)&255,(h>>16)&255]:[0,0,0])
    const g=Math.min(255,r.full[k*4+1]*2);put(3,r.mark[k]===1?[255,30,30]:r.mark[k]===2?[0,220,255]:[g*.6,g*.6,g*.6])
   }
  }
  writePNG(`${out}/probe_${eye.join('_')}.png`,W,H,rgb)
  console.log('wrote',`${out}/probe_${eye.join('_')}.png`)
 }
}finally{await A.close()}
