import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {execSync} from 'node:child_process'
import {build} from 'esbuild'
const [mode='base',out='perf-out']=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const NAMES=['terrace','market','belfry','civic-square','old-quarter','long-street','crucible-works','aerial','above-clouds']
const views=JSON.parse(readFileSync('tools/audit/views.json','utf8')).filter(v=>NAMES.includes(v.name))
const soft=process.platform!=='darwin'
const sys=c=>{try{return execSync(c,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{return ''}}
const res={mode,commit:process.env.GITHUB_SHA,machine:{cpu:sys('sysctl -n machdep.cpu.brand_string'),cores:sys('sysctl -n hw.ncpu')||sys('nproc'),linuxCpu:sys('grep -m1 "model name" /proc/cpuinfo'),mem:sys('sysctl -n hw.memsize'),os:sys('sw_vers -productVersion'),model:sys('sysctl -n hw.model'),chrome:sys('google-chrome --version')||sys('"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --version')}}
const save=()=>writeFileSync(join(out,mode+'.json'),JSON.stringify(res,null,1))
const src=readFileSync('tools/audit/page.mjs','utf8'),hooks=src.slice(src.indexOf('const hooks=`')+13,src.indexOf('}`\n')+1)
const more=`
import {floorAirUniforms as __fa} from './floor-air.js'
import {reflectU as __ru} from './reflection.js'
import {setRain as __sr} from './weather.js'
window.__floorAir=__fa;window.__reflectU=__ru;window.__setRain=__sr
window.__tickLog=null
{const t0=tick,r0=film.render;let inner=0
 film.render=function(...a){const s=performance.now();const v=r0.apply(this,a);inner+=performance.now()-s;return v}
 window.__watch=()=>{window.__tickLog=[];tick=function(ms){inner=0;const s=performance.now();t0(ms);const e=performance.now();window.__tickLog.push([ms,e-s,inner])}}
 window.__ride=()=>{reset();guide=nightFlight();toggleFlight()}
 window.__state=()=>({flying,paused,guide:!!guide,auto:!!auto,p:bird.root.position.toArray().map(v=>Math.round(v)),q:canvas.dataset.quality})}
`
const marks={name:'marks',setup(b){b.onLoad({filter:/src[\\/]architecture\.js$/},a=>{
 let inside=false
 const lines=readFileSync(a.path,'utf8').split('\n').map(l=>{
  if(/^export function architecture\(/.test(l)){inside=true;return l}
  if(inside&&/^\}/.test(l)){inside=false;return '  __AT("end",scene);'+l}
  if(inside&&/^  [^\s}/]/.test(l))return '  __AT('+JSON.stringify(l.trim().slice(0,110))+',scene);'+l.slice(2)
  return l})
 return {contents:'const __AT=(s,scene)=>{(globalThis.__marks||(globalThis.__marks=[])).push([scene.children.length,s]);(globalThis.__archT||(globalThis.__archT=[])).push([s,performance.now()])};\n'+lines.join('\n'),loader:'js',resolveDir:resolve('src')}
})}}
async function bundle(){
 const js=(await build({stdin:{contents:readFileSync('src/main.js','utf8')+hooks+more,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020',plugins:[marks]})).outputFiles[0].text
 const page=join(out,'page.html')
 writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
 return page
}
const flags=['--mute-audio','--enable-gpu','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']),'--enable-precise-memory-info','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-gpu-watchdog','--disable-gpu-process-crash-limit','--allow-file-access-from-files']
const init=()=>{window.vesperReflectMode='fast';window.__lost=[];document.addEventListener('webglcontextlost',e=>window.__lost.push([Math.round(performance.now()),e.statusMessage||'']),true);window.__long=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})}catch{}}
async function open(page,{w=1280,h=720,script=init}={}){
 const browser=await chromium.launch({channel:'chrome',headless:true,args:flags}),log=[]
 const p=await browser.newPage({viewport:{width:w,height:h}})
 p.on('pageerror',e=>log.push('pageerror '+e.message));p.on('console',m=>{if(m.type()==='error')log.push(m.text().slice(0,300))})
 await p.addInitScript(script)
 const t0=Date.now();p.setDefaultTimeout(600000);await p.goto(pathToFileURL(resolve(page)).href,{waitUntil:'commit',timeout:120000});await p.waitForFunction(()=>document.querySelector('canvas[data-ready]'),null,{timeout:soft?900000:240000,polling:200}).catch(async e=>{console.log('NOT READY',JSON.stringify(log.slice(0,10)));throw e})
 return {p,browser,log,ready:Date.now()-t0}
}
const glName=p=>p.evaluate(()=>{const g=window.__A.renderer.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');return {renderer:e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),lost:g.isContextLost(),events:window.__lost,at:Math.round(performance.now())}})
async function warm(p){
 console.log('GL after first frame',JSON.stringify(await glName(p)))
 if(mode==='count'||soft){await p.waitForFunction(()=>!!window.vesperRefine,null,{timeout:120000});await p.evaluate(()=>window.__freeze());await p.addScriptTag({content:readFileSync('tools/perf/inpage.js','utf8')});return {skipped:true}}
 const t=Date.now()
 const lit=await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:240000,polling:500}).then(()=>true,()=>false)
 const tLight=Date.now()-t
 console.log('GL after light bake',JSON.stringify(await glName(p)))
 const refl=await p.waitForFunction(()=>window.vesperReflect?.done,null,{timeout:240000,polling:500}).then(()=>true,()=>false)
 const o={lit,lightMs:tLight,refl,reflMs:Date.now()-t-tLight,refine:await p.evaluate(()=>!!window.vesperRefine)}
 const g=await glName(p);console.log('GL after reflections',JSON.stringify(g));if(g.lost)throw new Error('WebGL context lost')
 await p.evaluate(()=>window.__freeze())
 await p.addScriptTag({content:readFileSync('tools/perf/inpage.js','utf8')})
 return o
}
const line=(v,r)=>{for(const [n,x] of Object.entries(r))console.log(v.padEnd(15),n.padEnd(34),String(x.median).padStart(8),'p95',String(x.p95).padStart(8),'js',String(x.js).padStart(6),'x'+x.ratio.toFixed(3),`[${x.lo}-${x.hi}]`,'calls',x.calls,'tris',(x.tris/1e6).toFixed(2)+'M')}
const PLAN={
 base:['full','control'],
 geo:['full','control','tiny 160x90','half 640x360','empty scene (post only)','post off (scene passes only)','no prepass, no post','trivial fragment, no prepass'],
 fx:['full','control','temporal off','depth prepass off','depth twins off','floor air off','city reflections off','lamp halos off','all see-through layers off','sky off','smoke off','rain on'],
}
if(mode==='boot'){
 const pages=[]
 for(const [n,ref] of [['playtest',process.env.REF_PLAYTEST],['perf-boot',process.env.REF_BOOT],['boot-base',process.env.REF_BASE]]){
  if(!ref)continue
  const f=join(out,n+'.html');writeFileSync(f,execSync(`git show ${ref}:Vesper.html`,{maxBuffer:1e9}));pages.push([n,f])
 }
 const inst=await bundle();pages.push(['instrumented',inst])
 res.boot={}
 const watch=()=>{window.__long=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})}catch{}
  const look=()=>{if(document.querySelector('canvas[data-ready]')){window.__ready=performance.now();return}setTimeout(look,4)};look()}
 for(let r=0;r<5;r++)for(const [n,f] of r%2?[...pages].reverse():pages){
  const a=await open(f,{script:watch});await a.p.waitForTimeout(2500)
  const x=await a.p.evaluate(()=>({ready:Math.round(window.__ready),paint:performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)]),long:window.__long.slice(0,12),heap:Math.round(performance.memory.usedJSHeapSize/1048576),arch:(window.__archT||[]).map((e,i,l)=>i+1<l.length?[e[0],+(l[i+1][1]-e[1]).toFixed(1)]:null).filter(Boolean)}))
  if(r===0&&n!=='playtest'&&n!=='boot-base'){await a.p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:60000}).catch(()=>{});x.lightDoneAt=await a.p.evaluate(()=>window.vesperLight?.done?Math.round(performance.now()):null)}
  x.archMs=x.arch.length?Math.round(x.arch.reduce((s,e)=>s+e[1],0)):null;x.arch=x.arch.sort((m,n)=>n[1]-m[1]).slice(0,20);x.log=a.log
  ;(res.boot[n]??=[]).push(x);console.log(n,'ready',x.ready,'paint',JSON.stringify(x.paint),'arch',x.archMs,'long',JSON.stringify(x.long.slice(0,5)),'heap',x.heap,'light',x.lightDoneAt)
  await a.browser.close();save()
 }
 console.log(JSON.stringify(res.boot.instrumented[1].arch,null,0))
}else{
 const hd=mode==='base1080',a=await open(await bundle(),hd?{w:1920,h:1080}:{}),{p}=a
 try{
  res.ready=a.ready;res.warm=await warm(p);res.info=await p.evaluate(()=>window.__perf.info());res.groups=await p.evaluate(()=>window.__perf.groups());res.kinds=await p.evaluate(()=>window.__perf.kinds())
  console.log('RENDERER',res.info.renderer,JSON.stringify(res.machine),JSON.stringify(res.warm),JSON.stringify(res.info));save()
  const [W,H]=hd?[1920,1080]:[1280,720]
  if(mode==='cpu'){
   res.cpu={}
   res.cast=await p.evaluate(()=>{const {T,world}=window.__A,a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),o={};for(const L of [5,25,100,300]){const t=performance.now();for(let i=0;i<2000;i++){a.set(-60+Math.sin(i)*80,-60+Math.cos(i*.7)*60,-220+Math.sin(i*1.3)*90);d.set(Math.sin(i*2.1),Math.sin(i*.37)*.5,Math.cos(i*2.1)).normalize();b.copy(d).multiplyScalar(L).add(a);world.cast(a,b,2.4)}o[L]=+((performance.now()-t)/2).toFixed(2)}return o})
   res.memory=await p.evaluate(()=>{const {scene,renderer}=window.__A,geo=new Set();scene.traverse(o=>o.geometry&&geo.add(o.geometry));let b=0;for(const g of geo){for(const x of Object.values(g.attributes))b+=x.array?.byteLength||0;if(g.index)b+=g.index.array.byteLength}return {geometryMB:Math.round(b/1048576),geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs.length,heapMB:Math.round(performance.memory.usedJSHeapSize/1048576)}})
   await a.browser.close()
   for(const kind of ['night flight','manual']){
    const f=await open(join(out,'page.html'));await f.p.waitForTimeout(8000)
    await f.p.evaluate(k=>{window.__watch();if(k==='night flight')window.__ride();else document.getElementById('glide').click()},kind)
    if(kind==='manual')await f.p.keyboard.down('d')
    await f.p.waitForTimeout(12000);await f.p.evaluate(()=>{window.__tickLog.length=0})
    if(kind==='manual'){await f.p.keyboard.up('d');await f.p.keyboard.down('a')}
    await f.p.waitForTimeout(30000)
    const x=await f.p.evaluate(()=>{const l=window.__tickLog.filter(e=>e[1]>.05),q=(a,x)=>{a=[...a].sort((m,n)=>m-n);return +(a[Math.floor(x*(a.length-1))]||0).toFixed(2)},iv=l.slice(1).map((e,i)=>e[0]-l[i][0])
     return {frames:l.length,interval:[q(iv,.5),q(iv,.95),q(iv,.99)],tick:[q(l.map(e=>e[1]),.5),q(l.map(e=>e[1]),.95)],submit:[q(l.map(e=>e[2]),.5),q(l.map(e=>e[2]),.95)],update:[q(l.map(e=>e[1]-e[2]),.5),q(l.map(e=>e[1]-e[2]),.95)],over33:iv.filter(v=>v>33.5).length,over50:iv.filter(v=>v>50).length,state:window.__state(),long:window.__long.slice(-10)}})
    await f.p.screenshot({path:join(out,'cpu-'+kind.replace(' ','-')+'.jpg'),quality:80});res.cpu[kind]={...x,log:f.log};console.log(kind,JSON.stringify(x));await f.browser.close();save()
   }
   console.log('cast us',JSON.stringify(res.cast),'memory',JSON.stringify(res.memory))
  }else{
   res.views={}
   for(const v of views){
    await p.evaluate(async([v,W,H])=>{window.__perf.size(W,H);await window.__perf.pose(v)},[v,W,H])
    const r={}
    if(mode==='count'){r.count=await p.evaluate(()=>window.__perf.cull());console.log(v.name,JSON.stringify(r.count));res.views[v.name]=r;save();continue}
    if(mode==='cull'){
     r.count=await p.evaluate(()=>window.__perf.cull());console.log(v.name,JSON.stringify(r.count))
     await p.evaluate(()=>window.__perf.makeCull())
     r.t=await p.evaluate(()=>window.__perf.run(['full','control','cull 64 m','cull 128 m','cull 64 m, nothing past 600 m','tiny 160x90','cull 64 m, tiny'],{rounds:8}))
     if(['terrace','market','aerial'].includes(v.name)){for(const c of ['full','cull 64 m']){const url=await p.evaluate(c=>{const s={...window.__perf.configs,...window.__perf.extra},b=s[c]();window.__A.u.clock.value=40;window.__perf.settle(32);const d=document.getElementById('view').toDataURL('image/jpeg',.85);b();return d},c);writeFileSync(join(out,`${v.name}-${c.replaceAll(' ','')}.jpg`),Buffer.from(url.split(',')[1],'base64'))}}
     await p.evaluate(()=>window.__perf.dropCull())
    }else if(mode==='groups'){
     r.t=await p.evaluate(()=>{window.__perf.extra=window.__perf.groupConfigs();return window.__perf.run(['full','control',...Object.keys(window.__perf.extra)],{rounds:6,frames:8,skip:2,budget:90000})})
    }else r.t=await p.evaluate(n=>window.__perf.run(n,{rounds:8}),hd?PLAN.base.concat('empty scene (post only)','post off (scene passes only)'):PLAN[mode])
    {const g=await glName(p);if(g.lost)throw new Error('WebGL context lost at '+v.name+' '+JSON.stringify(g))}
    line(v.name,r.t);res.views[v.name]=r;save()
    if(mode==='base'){const url=await p.evaluate(()=>{window.__A.u.clock.value=40;window.__perf.settle(32);return document.getElementById('view').toDataURL('image/jpeg',.85)});writeFileSync(join(out,v.name+'.jpg'),Buffer.from(url.split(',')[1],'base64'))}
   }
  }
 }finally{res.log=a.log;console.log('page log',JSON.stringify(a.log.slice(0,8)));save();await a.browser.close().catch(()=>{})}
}
save()
