// Render lab: the game's own frame, built from src/ with optional in-memory patches (variants.mjs),
// posed at fixed views, measured (GPU ms per pass, luminance census by surface family) and shot.
//
//   node tools/render/lab.mjs <out-dir> <views.json> [options]
//     --variants hdr,lit,tonemap   patches to apply (always plus 'lab')
//     --effects bloom,gtao,...     lab post passes to run after the game's frame (lab-effects.js)
//     --size 1920x1080             viewport (CSS px, device scale 1)
//     --rain on|off|snow           weather (default off, as the game ships)
//     --time N                     GPU timing over N frames per view
//     --wall N                     wall-clock ms per frame over N back-to-back frames (GPU-synced by a read-back)
//     --fxwall a,b                 isolated ms of each lab effect (frame drawn once, effect repeated)
//     --dump dir                   write lamps.bin and boxes.bin (Float32) for proto/webgpu-clustered
//     --census                     luminance census per surface family
//     --no-shots                   skip the JPEGs
//     --tag name                   suffix for the JSON and image names
//     --exposure X                 globalThis.labExposure for the tonemap variant
//     --light                      wait for the progressive occluded light bake first
// Writes <out>/<view>[-tag].jpg and <out>/lab[-tag].json. One browser, closed in finally.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {resolve,join,basename,dirname} from 'node:path'
import {VARIANTS} from './variants.mjs'

const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../..')
const argv=process.argv.slice(2),[out,viewsFile]=argv
const opt=(k,d)=>{const i=argv.indexOf('--'+k);return i<0?d:argv[i+1]?.startsWith('--')||argv[i+1]===undefined?true:argv[i+1]}
if(!viewsFile){console.error('usage: node tools/render/lab.mjs <out-dir> <views.json> [--variants a,b] [--effects x] [--time N] [--census]');process.exit(2)}
const variants=['lab',...String(opt('variants','')).split(',').filter(Boolean)]
const effects=String(opt('effects','')).split(',').filter(Boolean)
const [W,H]=String(opt('size','1920x1080')).split('x').map(Number)
const tag=opt('tag','')?'-'+opt('tag'):''
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})

const edits={}
for(const v of variants){
 if(!VARIANTS[v])throw new Error('unknown variant '+v)
 for(const [file,find,rep] of VARIANTS[v])(edits[file]??=[]).push([find,rep,v])
}
const patcher={name:'lab-patch',setup(b){
 b.onLoad({filter:/[\\/]src[\\/][^\\/]+\.js$/},a=>{
  let s=readFileSync(a.path,'utf8')
  for(const [find,rep,v] of edits[basename(a.path)]??[]){
   const n=s.split(find).length-1
   if(n!==1)throw new Error(`variant ${v}: ${basename(a.path)} has ${n} matches for ${JSON.stringify(find.slice(0,70))}`)
   s=s.replace(find,()=>rep)
  }
  return {contents:s,loader:'js'}
 })
}}
let mainSrc=readFileSync(join(root,'src/main.js'),'utf8')
for(const [find,rep,v] of edits['main.js']??[]){const n=mainSrc.split(find).length-1;if(n!==1)throw new Error(`variant ${v}: main.js has ${n} matches`);mainSrc=mainSrc.replace(find,()=>rep)}
const code=mainSrc+'\n'+readFileSync(join(here,'lab-hooks.js'),'utf8')
const js=(await build({stdin:{contents:code,resolveDir:join(root,'src'),sourcefile:'main.js'},bundle:true,write:false,minify:true,target:'es2020',plugins:[patcher]})).outputFiles[0].text
const page=join(out,'_lab.html')
writeFileSync(page,readFileSync(join(root,'src/page.html'),'utf8').replace('/*house*/',()=>readFileSync(join(root,'src/house.css'),'utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
const errors=[],report={variants,effects,size:[W,H],rain:opt('rain','off'),views:{}}
try{
 const p=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
 await p.addInitScript(([rain,exp,rep,extra])=>{try{localStorage.setItem('vesper.rain',rain==='off'?'off':rain==='snow'?'snow':'on')}catch{};if(exp)globalThis.labExposure=+exp;if(extra)globalThis.labExtra=extra;if(rep)globalThis.labRepeat=+rep},[report.rain,opt('exposure',null),opt('repeat',null),opt('extra',null)?JSON.parse(readFileSync(opt('extra'),'utf8')):null])
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift,#problem{display:none!important}'})
 if(opt('light',false)){
  await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:180000})
 }else await p.waitForTimeout(1500)
 await p.evaluate(e=>window.lab.enable(e),effects)
 if(opt('dump',false)){const d=await p.evaluate(()=>window.lab.dump());mkdirSync(opt('dump'),{recursive:true});for(const [k,v] of Object.entries(d))writeFileSync(join(opt('dump'),k+'.bin'),Buffer.from(v,'base64'));console.log('dumped',Object.keys(d))}
 for(const v of views){
  // the first pose after boot can still meet a queued frame of the page's own loop: pose twice
  await p.evaluate(v=>window.lab.pose(v),v)
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  await p.evaluate(v=>window.lab.pose(v),v)
  const r={}
  if(opt('time',false)){r.time=await p.evaluate(n=>window.lab.time(n),+opt('time'));await p.evaluate(v=>window.lab.pose(v),v)}
  if(opt('wall',false)){const n=+opt('wall');r.wall={full:await p.evaluate(n=>window.lab.wall(n,'full'),n),scene:await p.evaluate(n=>window.lab.wall(n,'scene'),n)};await p.evaluate(v=>window.lab.pose(v),v)}
  if(opt('fxwall',false)){r.fx={};for(const e of String(opt('fxwall')).split(','))r.fx[e]=await p.evaluate(e=>window.lab.fxWall(e,30),e);await p.evaluate(v=>window.lab.pose(v),v)}
  if(opt('raindiff',false)){r.rain=await p.evaluate(()=>window.lab.rainDiff());console.log(v.name,'rain',JSON.stringify(r.rain))}
  if(opt('probe',false)){r.probe=await p.evaluate(e=>window.lab.probeFx(e),opt('probe'));console.log(v.name,'probe',JSON.stringify(r.probe))}
  r.info=await p.evaluate(()=>window.lab.info())
  if(opt('census',false)){r.census=await p.evaluate(()=>window.lab.census());delete r.census.hist}
  if(!opt('no-shots',false)){await p.evaluate(()=>window.lab.frame());await p.screenshot({path:join(out,v.name+tag+'.jpg'),quality:90})}
  report.views[v.name]=r
  console.log(v.name,JSON.stringify(r.fx??''),JSON.stringify(r.wall??''),JSON.stringify(r.time??''),r.census?JSON.stringify({mean:r.census.meanLuma,clip:r.census.clip}):'')
 }
}finally{await browser.close()}
writeFileSync(join(out,`lab${tag}.json`),JSON.stringify({...report,errors},null,1))
if(errors.length){console.error('page errors:',errors.slice(0,5));process.exitCode=1}
