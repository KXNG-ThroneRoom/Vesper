// r7-roads: frame-time and boot A/B for the roads (copy of tools/rain-bench.mjs). Renders posed views N times with a 1-pixel
// read-back after each frame (so the GPU work is inside the timing) and prints the median ms.
//   node tools/rain-bench.mjs [old-weather.js | dir]   (a file replaces src/weather.js; a directory replaces
//   every src/<name>.js it holds, for an A side spanning several modules)
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
mkdirSync('after/_probe',{recursive:true})
const alt=process.argv[2]
import {statSync,existsSync} from 'node:fs'
const swap={name:'swap',setup(b){if(!alt)return
 const dir=statSync(alt).isDirectory()
 b.onLoad({filter:/src[\\/][\w-]+\.js$/},a=>{const name=a.path.split(/[\\/]/).pop(),f=dir?join(alt,name):(name==='weather.js'?alt:null)
  return f&&existsSync(f)?{contents:readFileSync(f,'utf8'),resolveDir:resolve('src'),loader:'js'}:undefined})}}
const views=[
 {name:'opening',eye:[0,2,-2],at:[0,0,-40],clock:30},
 {name:'chase',eye:[60,40,-120],at:[0,20,-260],clock:30},
 {name:'aerial',eye:[0,260,60],at:[0,0,-300],clock:30},
 {name:'canyon',eye:[140,-110,-190],at:[40,-160,-300],clock:40},
 {name:'meridian',eye:[-195,-142,-304],at:[-151,-146,-302],clock:40},
 {name:'spiral',eye:[200,-170,-420],at:[249,-195,-378],clock:40},
 {name:'tunnel',eye:[-40,-145,-301],at:[-120,-147,-302],clock:40},
]
const code=readFileSync('src/main.js','utf8')+`
window.__bench=(views,n)=>{
 tick=()=>{};flying=false;walking=false;bird.root.visible=false;south.visible=true
 const gl=renderer.getContext(),px=new Uint8Array(4),out={}
 for(const v of views){
  u.clock.value=v.clock;updateWind(u,u.clock.value)
  camera.position.fromArray(v.eye);camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
  heavens.position.copy(camera.position)
  const ts=[]
  for(let i=0;i<n+5;i++){
   u.clock.value+=1/60
   const t0=performance.now();film.render(scene,camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
   if(i>=5)ts.push(performance.now()-t0)
  }
  ts.sort((a,b)=>a-b);out[v.name]=+ts[ts.length>>1].toFixed(2)
 }
 out.calls=renderer.info.render.calls
 return out
}
`
const js=(await build({stdin:{contents:code,resolveDir:resolve('src'),sourcefile:'main.js'},bundle:true,write:false,minify:false,target:'es2020',logLevel:'error',plugins:[swap]})).outputFiles[0].text
const page=join('after/_probe',alt?'_bench-a.html':'_bench-b.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.error('pageerror',e.message))
 const t0=Date.now()
 await p.goto(pathToFileURL(resolve(page)).href,{timeout:180000})
 await p.waitForSelector('canvas[data-ready]',{timeout:180000})
 const boot=Date.now()-t0
 await p.waitForTimeout(1500)
 const r=[]
 for(let k=0;k<3;k++)r.push(await p.evaluate(([v,n])=>window.__bench(v,n),[views,40]))
 const med={};for(const key of Object.keys(r[0]))med[key]=r.map(x=>x[key]).sort((a,b)=>a-b)[1]
 console.log(alt?'A (base)':'B (this tree)',JSON.stringify(med),'| boot ms',boot)
}finally{await browser.close()}
