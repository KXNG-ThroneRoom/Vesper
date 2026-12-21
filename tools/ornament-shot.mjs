// Tower ornament stills and frame times (feat/ornament). One headless Chrome on the real GPU.
//
//   node tools/ornament-shot.mjs <out-dir> <views.json> [--time] [--size=2350x1360]
//
// views.json: [{name, eye:[x,y,z], at:[x,y,z], fov?}]  Posed like tools/shot.mjs. With --time each
// view is also drawn 40 more times, each finished with a 1-pixel readback, and the mean and median
// frame times are printed. `{"list":true}` as a view prints the details towers (globalThis.vesperTowers).
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'

const args=process.argv.slice(2),flags=args.filter(a=>a.startsWith('--')),[out='after/ornament',viewsFile]=args.filter(a=>!a.startsWith('--'))
const timeIt=flags.includes('--time'),size=(flags.find(f=>f.startsWith('--size='))?.slice(7)||'1280x720').split('x').map(Number)
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})
const hooks=`
let __frozen=false
window.pose=(v)=>{
 if(!__frozen){__frozen=true;tick=()=>{}}
 flying=false;walking=false;bird.root.visible=false;south.visible=true
 updateWind(u,u.clock.value)
 camera.position.fromArray(v.eye);camera.zoom=1;camera.fov=v.fov??59
 camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
 heavens.position.copy(camera.position)
 film.render(scene,camera)
 return camera.position.toArray()
}
window.timeView=(n)=>{
 const gl=renderer.getContext(),px=new Uint8Array(4),t=[]
 for(let i=0;i<n;i++){const a=performance.now();film.render(scene,camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a)}
 t.sort((a,b)=>a-b);return {mean:+(t.reduce((s,x)=>s+x,0)/n).toFixed(2),median:+t[n>>1].toFixed(2),p10:+t[Math.floor(n*.1)].toFixed(2)}
}
// A/B in one page, interleaved so drift and other load hit every variant alike: the ornament group
// hidden, shown whole, and each part alone (coarse tiles, fine tiles, statuary). Medians of medians.
window.timeAB=(rounds,n)=>{
 const g=scene.getObjectByName('ornament'),med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
 const part=o=>o.name==='ornament-tile'?'coarse':o.name==='ornament-fine'?'fine':'statues'
 const V={off:null,on:'all',coarse:'coarse',fine:'fine',statues:'statues'},R={}
 for(let r=0;r<rounds;r++)for(const [k,v] of Object.entries(V)){
  if(g){g.visible=!!v;for(const o of g.children)o.visible=v==='all'||part(o)===v}
  film.render(scene,camera);(R[k]??=[]).push(window.timeView(n).median)}
 if(g){g.visible=true;for(const o of g.children)o.visible=true}
 const out={};for(const k in R)out[k]=+med(R[k]).toFixed(2)
 for(const k of ['on','coarse','fine','statues'])out['d_'+k]=+(out[k]-out.off).toFixed(2)
 return out
}
window.drawInfo=()=>({calls:renderer.info.render.calls,tris:renderer.info.render.triangles})`
const code=readFileSync('src/main.js','utf8')+hooks
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
// The page is served over HTTP from the repo root, so assets/models/*.glb load (hero statuary).
const page='_ornament_shot.html'
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const {startServer}=await import(pathToFileURL(resolve('serve.mjs')).href)
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:size[0],height:size[1]},deviceScaleFactor:1})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200));else if(/ornament|details/.test(m.text()))console.log('page:',m.text().slice(0,300))})
 // ORN_MODE=none|boxes|statues: draw only part of the ornament (src/ornament.js), for costing
 if(process.env.ORN_MODE)await p.addInitScript(m=>{globalThis.VESPER_ORNAMENT_MODE=m},process.env.ORN_MODE)
 await p.goto(srv.url+'/'+page)
 await p.waitForSelector('canvas[data-ready]',{timeout:120000}).catch(e=>{console.error('not ready; page errors:',errors.slice(0,6));throw e})
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift,#jobcard,#eyehunt{display:none!important}'})
 await p.waitForTimeout(2500) // hero meshes (statuary) load over HTTP
 // timings: let the progressive light bake (a worker, src/light-bake.js) finish first, or it shares the GPU
 if(timeIt)await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:240000}).catch(()=>console.log('light bake not done'))
 for(const v of views){
  if(v.list){console.log(JSON.stringify(await p.evaluate(()=>({towers:globalThis.vesperTowers,ornament:globalThis.vesperOrnament}))));continue}
  await p.evaluate(v=>window.pose(v),v)
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const info=await p.evaluate(v=>window.pose(v),v)
  await p.screenshot({path:join(out,v.name+'.jpg'),quality:90})
  let t=''
  if(timeIt){await p.evaluate(()=>window.timeView(40));const r=await p.evaluate(()=>window.timeAB(6,17));t=' ms '+JSON.stringify(r)}
  console.log(v.name,JSON.stringify(info.map(Math.round))+t)
 }
}finally{await browser.close();srv.close?.()}
if(errors.length){console.error('page errors:',errors.slice(0,8));process.exit(1)}
process.exit(0)
