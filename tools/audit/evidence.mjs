// Evidence renders for the audit report: posed views of the finished frame, optionally with an overlay
// of ghost (red: collision, nothing drawn) and phantom (cyan: drawn, no collision) rays.
//   node tools/audit/evidence.mjs <out-dir> <views.json>
// views.json: [{name, eye, at, fov?, clock?, overlay?:true}]
// Unlike tools/shot.mjs the page loop is frozen before the first pose, so every view applies.
import {readFileSync,mkdirSync} from 'node:fs'
import {open} from './page.mjs'
import {writePNG} from './png.mjs'
const [out='after/audit/evidence',viewsFile]=process.argv.slice(2)
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})
const A=await open({out})
try{
 const p=A.page
 await p.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 await p.evaluate(()=>window.__freeze())
 for(const v of views){
  await p.evaluate(v=>window.pose({...v,clock:v.clock??40}),v)
  await p.screenshot({path:`${out}/${v.name}.jpg`,quality:86})
  if(v.overlay){
   const W=640,H=360
   const r=await p.evaluate(([v,W,H])=>{
    const {T,film,scene}=window.__A,au=window.__audit,cam=new T.PerspectiveCamera(v.fov??59,W/H,.24,4600)
    cam.position.fromArray(v.eye);cam.lookAt(...v.at);cam.updateMatrixWorld();cam.updateProjectionMatrix()
    const {ids,viewZ}=au.idPass(cam,W,H)
    const {renderer}=window.__A,gl=renderer.getContext();renderer.setPixelRatio(1);renderer.setSize(W,H,false);film.resize(W,H,0);film.render(scene,cam)
    const px=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px)
    const ghosts=[],mark=new Uint8Array(W*H),D=new T.Vector3(),O=new T.Vector3().fromArray(v.eye),inv=cam.projectionMatrixInverse
    for(let j=0;j<H;j+=2)for(let i=0;i<W;i+=2){const k=j*W+i
     D.set((i+.5)/W*2-1,(j+.5)/H*2-1,1).applyMatrix4(inv);const fz=-D.z;D.divideScalar(fz);const len=D.length();D.divideScalar(len).applyQuaternion(cam.quaternion)
     const vz=viewZ[k],dv=vz<0?Infinity:vz*len,R=400
     const h=au.castRay(O,D,Math.min(R,dv+Math.max(1.5,.03*dv)+1)),dc=h?h.dist:Infinity
     if(dv>R&&dc>R)continue;const tol=Math.max(1.5,.03*Math.min(dv,dc));if(Math.abs(dv-dc)<=tol)continue
     const m=dc<dv?1:2;if(m===1&&((i*7+j*13)%97)===0&&ghosts.length<400)ghosts.push(D.clone().multiplyScalar(dc).add(O).toArray().map(x=>+x.toFixed(1)));mark[k]=mark[k+1]=m;if(j+1<H)mark[k+W]=mark[k+W+1]=m}
    return {px:[...px],mark:[...mark],ghosts}
   },[v,W,H])
   const rgb=Buffer.alloc(W*H*3)
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=(H-1-y)*W+x,o=(y*W+x)*3,m=r.mark[k]
    if(m===1){rgb[o]=255;rgb[o+1]=40;rgb[o+2]=40}else if(m===2){rgb[o]=0;rgb[o+1]=220;rgb[o+2]=255}
    else{rgb[o]=r.px[k*4];rgb[o+1]=r.px[k*4+1];rgb[o+2]=r.px[k*4+2]}}
   writePNG(`${out}/${v.name}-overlay.png`,W,H,rgb)
   const red=r.mark.reduce((a,m)=>a+(m===1),0),cyan=r.mark.reduce((a,m)=>a+(m===2),0)
   console.log(v.name,'ghost px',(100*red/(W*H)).toFixed(1)+'%','phantom px',(100*cyan/(W*H)).toFixed(1)+'%','sample ghost points',JSON.stringify(r.ghosts.filter((_,i)=>i%Math.ceil(r.ghosts.length/6||1)===0)))
   // restore the page size for the next posed screenshot
   await p.evaluate(()=>{const {renderer,film}=window.__A;renderer.setPixelRatio(devicePixelRatio);renderer.setSize(innerWidth,innerHeight,false);film.resize(renderer.domElement.width,renderer.domElement.height,0)})
  }
  console.log(v.name)
 }
 console.log('log',A.log.slice(0,10))
}finally{await A.close()}
