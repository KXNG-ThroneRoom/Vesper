// Debug view of the audit ID pass: renders posed views as false-colour object IDs and depth, and lists
// the meshes covering the most pixels. Sanity check for tools/audit/inpage.js.
//   node tools/audit/idview.mjs <out-dir> <views.json>
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {open} from './page.mjs'
import {writePNG} from './png.mjs'
const [out='after/audit/idview',viewsFile]=process.argv.slice(2)
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})
const A=await open({out})
try{
 await A.page.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 for(const v of views){
  const r=await A.page.evaluate(v=>{
   const {T}=window.__A,cam=new T.PerspectiveCamera(v.fov??70,1,.24,4600)
   cam.position.fromArray(v.eye);cam.lookAt(...v.at);cam.updateMatrixWorld()
   const t0=performance.now(),{ids,viewZ}=window.__audit.idPass(cam,v.S??384),ms=performance.now()-t0
   const cover={};for(const i of ids)cover[i]=(cover[i]||0)+1
   const top=Object.entries(cover).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([i,n])=>[+i,n,window.__audit.entries[i]?.path||'?'])
   return {ids:[...ids],viewZ:[...viewZ],top,ms,n:window.__audit.entries.length}
  },v)
  const S=v.S??384,rgb=Buffer.alloc(S*S*3),dep=Buffer.alloc(S*S*3)
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const k=(S-1-y)*S+x,o=(y*S+x)*3,id=r.ids[k]
   const h=Math.imul(id,2654435761)>>>0;rgb[o]=id?h&255:0;rgb[o+1]=id?(h>>8)&255:0;rgb[o+2]=id?(h>>16)&255:0
   const z=r.viewZ[k],g=z<0?0:Math.max(0,255-Math.log2(1+z)*28);dep[o]=dep[o+1]=dep[o+2]=g}
  writePNG(`${out}/${v.name}-id.png`,S,S,rgb);writePNG(`${out}/${v.name}-depth.png`,S,S,dep)
  console.log(v.name,r.ms.toFixed(0)+' ms',r.n+' entries');for(const t of r.top)console.log('  ',t.join('  '))
 }
 console.log('broken materials',await A.page.evaluate(()=>[...window.__audit.broken]))
 console.log('log',A.log.slice(0,20))
}finally{await A.close()}
