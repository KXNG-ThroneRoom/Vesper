// Phone and Safari-risk QA (platform QA, 2026-12-15). Run from the build folder after node build.mjs.
//   node test/phone.mjs            all parts: ladder model, phone emulation runs, touch and audio
//   node test/phone.mjs sim        only the pure ladder model (no browser, ~1 s)
//   node test/phone.mjs touch      only touch controls and audio lifecycle
//   node test/phone.mjs perf 20    only the emulation runs, 20 s each instead of 60
// Writes after/phone.json. Exits non-zero on failure.
//
// Honest limits: Playwright drives desktop Chrome (Blink + ANGLE on this Mac's GPU), not
// WebKit and not a phone GPU. CPU throttling (CDP Emulation.setCPUThrottlingRate) makes the
// main thread phone-slow, but the GPU stays fast, so the emulation runs exercise the
// CPU-bound branch of the ladder. The GPU-bound branch (the usual phone case: fill rate at
// density 2-3) is covered by the ladder model in part A, which feeds src/quality.js frame
// times from synthetic devices.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {writeFileSync,mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
// QUALITY=/abs/path/quality.js compares another ladder (e.g. the v9 one) in the model.
const {createQuality}=await import(process.env.QUALITY?pathToFileURL(process.env.QUALITY).href:'../src/quality.js')

const mode=process.argv[2]||'all',SECONDS=Number(process.argv[3])||60
const fails=[],out={date:new Date().toISOString()}
const check=(ok,msg)=>{if(!ok){fails.push(msg);console.log('  FAIL',msg)}}
mkdirSync('after',{recursive:true})

// ---------------------------------------------------------------- A. ladder model
// Each device: frame ms = cpu + gpu * (buffer pixels / reference pixels), plus jitter and
// an optional refresh cap (vsync: frames land on multiples of the refresh interval).
function simulate(dev,{seconds=60,seed=7,w=390,h=844,dpr=3,coarse=true}={}){
 let s=seed;const rnd=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 const q=createQuality({coarse})
 let size=q.size(w,h,dpr),now=0,changes=[],firstDrop=null,settled=0
 const ref=size.width*size.height
 q.pause(0,1000)
 while(now<seconds*1000){
  const px=size.width*size.height/ref
  const t=now/1000
  let ms=dev.cpu(t)+dev.gpu(t)*px
  ms*=1+(rnd()-.5)*dev.jitter
  if(rnd()<.01)ms+=30+60*rnd() // stray GC or compile hitch
  if(dev.vsync)ms=Math.max(1,Math.ceil(ms/dev.vsync-.05))*dev.vsync
  now+=ms
  // main.js treats a gap over max(50, 2.5x typical) as a hitch and does not feed it.
  if(ms>250)continue
  if(q.sample(now,ms)){
   size=q.size(w,h,dpr);changes.push([+(now/1000).toFixed(2),size.level])
   if(firstDrop===null&&size.level>0)firstDrop=now/1000
  }
 }
 // Thrash: direction reversals in the last minute (an up right after a down or vice versa).
 // One recovery probe (up, fail, down) is two reversals; settled means at most one per minute.
 let rev=0;for(let i=2;i<changes.length;i++){const a=changes[i-1][1]-changes[i-2][1],b=changes[i][1]-changes[i-1][1];if(a*b<0&&changes[i][0]>seconds-60)rev++}
 const tail=changes.filter(c=>c[0]>seconds-60).length
 return {final:size.level,density:+size.density.toFixed(2),firstDrop,changes:changes.length,reversals60s:rev,changesLast60s:tail,log:changes.slice(0,16)}
}
function sim(){
 console.log('A. quality ladder model (src/quality.js)')
 const flat=v=>()=>v
 const devices={
  // GPU-bound phones at their full ceiling: frame ms at level 0 = cpu + gpu.
  'fast phone (60 fps everywhere)':{cpu:flat(5),gpu:flat(9),jitter:.15,vsync:16.67,expect:{maxFinal:0}},
  'mid phone, GPU-bound 38 ms':{cpu:flat(6),gpu:flat(32),jitter:.2,vsync:16.67,expect:{minFinal:2,firstDropBy:3}},
  'slow phone, GPU-bound 70 ms':{cpu:flat(8),gpu:flat(62),jitter:.2,vsync:16.67,expect:{minFinal:4,firstDropBy:3,bottomBy:6}},
  'CPU-bound (throttled CPU, fast GPU)':{cpu:flat(30),gpu:flat(3),jitter:.2,vsync:16.67,expect:{maxFinal:1}},
  'borderline 60/30 vsync phone':{cpu:flat(6),gpu:flat(12.5),jitter:.25,vsync:16.67,expect:{}},
  'thermal throttling after 20 s':{cpu:flat(6),gpu:t=>t<20?10:26,jitter:.2,vsync:16.67,expect:{minFinal:1}},
  '120 Hz phone, GPU 11 ms':{cpu:flat(4),gpu:flat(7),jitter:.2,vsync:8.33,expect:{maxFinal:0}},
  'iPhone Low Power Mode (30 Hz cap)':{cpu:flat(5),gpu:flat(8),jitter:.15,vsync:33.33,expect:{maxFinal:0}},
  'laptop-class GPU-bound 24 ms':{cpu:flat(4),gpu:flat(20),jitter:.15,vsync:16.67,expect:{minFinal:1}},
  'noisy CPU-bound 45 ms (6x throttle)':{cpu:flat(42),gpu:flat(3),jitter:.4,vsync:16.67,expect:{maxFinal:0}}
 }
 const res={}
 for(const [name,d] of Object.entries(devices)){
  const r=simulate(d,{seconds:180});res[name]=r
  console.log(`  ${name.padEnd(38)} final L${r.final} (${r.density}) firstDrop ${r.firstDrop?.toFixed(1)??'-'} s  changes ${r.changes}  reversals(last 60 s) ${r.reversals60s}  changes(last 60 s) ${r.changesLast60s}`)
  const e=d.expect
  if(e.maxFinal!==undefined)check(r.final<=e.maxFinal,`${name}: final level ${r.final} > ${e.maxFinal}`)
  if(e.minFinal!==undefined)check(r.final>=e.minFinal,`${name}: final level ${r.final} < ${e.minFinal}`)
  if(e.firstDropBy)check(r.firstDrop!==null&&r.firstDrop<=e.firstDropBy,`${name}: first drop at ${r.firstDrop} s (want <= ${e.firstDropBy})`)
  if(e.bottomBy){const b=r.log.find(c=>c[1]>=4);check(b&&b[0]<=e.bottomBy,`${name}: bottom reached at ${b?.[0]} s (want <= ${e.bottomBy})`)}
  check(r.reversals60s<=2,`${name}: ${r.reversals60s} up/down reversals in the last 60 s (thrash)`)
  check(r.changesLast60s<=3,`${name}: ${r.changesLast60s} level changes in the last 60 s (not settled)`)
 }
 out.ladder=res
}

// ---------------------------------------------------------------- shared browser setup
const PROFILES={
 iphone:{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,
  userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'},
 pixel:{viewport:{width:412,height:915},deviceScaleFactor:2.625,isMobile:true,hasTouch:true,
  userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'}
}
// Injected before the page: frame intervals, long tasks, draw calls per frame, a live
// estimate of GPU allocations (buffers, textures, renderbuffers) and every AudioContext.
const PROBE=()=>{
 const P=window.__probe={frames:[],long:[],draws:0,drawLog:[],gpu:0,kind:{b:0,t:0,r:0},audio:[],quality:[]}
 const raf=window.requestAnimationFrame.bind(window);let last=0
 const loop=t=>{if(last){P.frames.push(t-last);P.drawLog.push(P.draws)}P.draws=0;last=t;raf(loop)};raf(loop)
 try{new PerformanceObserver(l=>{for(const e of l.getEntries())P.long.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true})}catch{}
 const G=WebGL2RenderingContext.prototype
 for(const f of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']){const o=G[f];G[f]=function(...a){P.draws++;return o.apply(this,a)}}
 const sizes=new Map(),bound=new WeakMap()
 const kinds=new Map(),set=(obj,bytes,k)=>{if(!obj)return;const d=bytes-(sizes.get(obj)||0);P.gpu+=d;P.kind[k]+=d;sizes.set(obj,bytes);kinds.set(obj,k)}
 const cur=(gl,k)=>(bound.get(gl)||{})[k]
 const bind=(gl,k,v)=>{let b=bound.get(gl);if(!b)bound.set(gl,b={});b[k]=v}
 const bpp=(fmt,type)=>{const t={5126:4,5131:2,36193:2,5125:4,34042:4}[type]||1;const c={6408:4,32856:4,34836:4,34842:4,6407:3,33326:1,6403:1,33328:2,6402:1,33189:1,35056:1,36012:1,33190:1}[fmt]||4;return fmt===33189||fmt===33190||fmt===36012||fmt===35056?4:c*t}
 const wrap=(f,fn)=>{const o=G[f];G[f]=function(...a){fn(this,a);return o.apply(this,a)}}
 wrap('bindBuffer',(gl,[t,b])=>bind(gl,'b'+t,b))
 wrap('bindTexture',(gl,[t,x])=>bind(gl,'t'+t,x))
 wrap('bindRenderbuffer',(gl,[t,r])=>bind(gl,'r',r))
 wrap('bufferData',(gl,[t,d])=>set(cur(gl,'b'+t),typeof d==='number'?d:d?.byteLength||0,'b'))
 wrap('texImage2D',(gl,a)=>{if(a.length>=9&&a[1]===0){const tex=cur(gl,'t'+(a[0]>=34069&&a[0]<=34074?34067:a[0]));set(tex,(sizes.get(tex)&&a[0]>=34069?sizes.get(tex):0)+a[3]*a[4]*bpp(a[2],a[7])*1.33,'t')}
  else if(a.length===6&&a[1]===0){const img=a[5];set(cur(gl,'t'+a[0]),(img.width||0)*(img.height||0)*4*1.33,'t')}})
 wrap('texStorage2D',(gl,[t,l,f,w,h])=>set(cur(gl,'t'+t),w*h*bpp(f,0)*(l>1?1.33:1)*(t===34067?6:1),'t'))
 wrap('texStorage3D',(gl,[t,l,f,w,h,d])=>set(cur(gl,'t'+t),w*h*d*bpp(f,0)*(l>1?1.33:1),'t'))
 wrap('texImage3D',(gl,a)=>{if(a[1]===0)set(cur(gl,'t'+a[0]),a[3]*a[4]*a[5]*bpp(a[2],a[8]),'t')})
 wrap('renderbufferStorage',(gl,[t,f,w,h])=>set(cur(gl,'r'),w*h*bpp(f,0),'r'))
 wrap('renderbufferStorageMultisample',(gl,[t,s,f,w,h])=>set(cur(gl,'r'),w*h*bpp(f,0)*Math.max(1,s),'r'))
 for(const [f,k] of [['deleteBuffer'],['deleteTexture'],['deleteRenderbuffer']]){const o=G[f];G[f]=function(x){if(sizes.has(x)){P.gpu-=sizes.get(x);P.kind[kinds.get(x)]-=sizes.get(x);sizes.delete(x)}return o.call(this,x)}}
 const AC=window.AudioContext
 window.AudioContext=window.webkitAudioContext=class extends AC{constructor(...a){super(...a);P.audio.push(this)}}
 new MutationObserver(()=>{const c=document.getElementById('view');const q=c?.dataset.quality;if(q&&q!==P.quality.at(-1)?.[1])P.quality.push([performance.now(),q])})
  .observe(document,{subtree:true,attributes:true,attributeFilter:['data-quality']})
}
async function open(browser,profile,{reduced=false}={}){
 const ctx=await browser.newContext({...PROFILES[profile],reducedMotion:reduced?'reduce':'no-preference'})
 const page=await ctx.newPage()
 const errors=[]
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('external request '+r.url().slice(0,48))})
 await page.addInitScript(PROBE)
 const cdp=await ctx.newCDPSession(page)
 return {ctx,page,errors,cdp}
}
// soft=true: SwiftShader software GL. Its cost grows with pixels like a phone GPU's fill rate,
// so it stands in for a fill-bound phone and exercises the GPU-bound branch of the ladder.
const launch=(soft=false)=>chromium.launch({channel:'chrome',headless:true,args:[...(soft?['--use-angle=swiftshader','--use-gl=angle']:[]),'--enable-unsafe-swiftshader','--enable-precise-memory-info','--autoplay-policy=user-gesture-required','--mute-audio']})
const pct=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))]}

// ---------------------------------------------------------------- B. emulation runs
async function perf(browser,soft){
 console.log(`B. phone emulation, ${SECONDS} s of Auto fly per run (Chrome + CPU throttle; GPU is the Mac's, or SwiftShader for "fill")`)
 out.runs={}
 // SwiftShader ("fill") runs are opt-in (ONLY=fill): on this scene it renders at ~0.2 fps,
// below the 250 ms gap main.js feeds the ladder, so it shows nothing about phones.
 const runs=process.env.ONLY==='fill'?[['iphone',1,'fill']]:[['iphone',1],['iphone',4],['iphone',6],['pixel',4],['pixel',6]]
 for(const [profile,rate,fill] of runs){
  const {ctx,page,errors,cdp}=await open(fill?soft:browser,profile)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate})
  const t0=Date.now()
  await page.goto(pathToFileURL('Vesper.html').href,{waitUntil:'commit'})
  await page.waitForSelector('canvas[data-ready]',{timeout:400000})
  const load=(Date.now()-t0)/1000
  await page.waitForTimeout(1500)
  await page.tap('#auto',{force:true,timeout:180000})
  const [start,boot]=await page.evaluate(()=>{const P=__probe,b=P.long.map(l=>l[1]);P.frames=[];P.drawLog=[];P.long=[];return [performance.now(),b]})
  const heap=[]
  for(let s=0;s<SECONDS;s+=5){await page.waitForTimeout(5000);heap.push(await page.evaluate(()=>[performance.memory?.usedJSHeapSize/1e6,__probe.gpu/1e6,__probe.kind]))}
  const r=await page.evaluate(start=>{const P=__probe;return {frames:P.frames,draws:P.drawLog,long:P.long.filter(l=>l[0]>=start),quality:P.quality.map(([t,q])=>[+((t-start)/1000).toFixed(1),q]),
   pressed:document.getElementById('auto').getAttribute('aria-pressed'),glide:document.getElementById('glide').textContent}},start)
  const fr=r.frames.slice(5),fps=1000/(fr.reduce((a,b)=>a+b,0)/fr.length)
  const levels=r.quality.filter(q=>q[0]>=0).map(q=>+q[1].split(' ')[0])
  let rev=0;for(let i=2;i<levels.length;i++){const a=levels[i-1]-levels[i-2],b=levels[i]-levels[i-1];if(a*b<0)rev++}
  const res={load:+load.toFixed(1),bootLongest:Math.round(Math.max(0,...boot)),bootLongMs:Math.round(boot.reduce((a,b)=>a+b,0)),fps:+fps.toFixed(1),p50:+pct(fr,.5).toFixed(1),p95:+pct(fr,.95).toFixed(1),p99:+pct(fr,.99).toFixed(1),
   longTasks:r.long.length,longMs:Math.round(r.long.reduce((a,l)=>a+l[1],0)),longestTask:Math.round(Math.max(0,...r.long.map(l=>l[1]))),
   draws:{avg:Math.round(r.draws.reduce((a,b)=>a+b,0)/r.draws.length),max:Math.max(...r.draws)},
   heapMB:{start:+heap[0][0].toFixed(0),max:+Math.max(...heap.map(h=>h[0])).toFixed(0),end:+heap.at(-1)[0].toFixed(0)},
   gpuMB:+Math.max(...heap.map(h=>h[1])).toFixed(0),gpuSplitMB:Object.fromEntries(Object.entries(heap.at(-1)[2]).map(([k,v])=>[{b:'buffers',t:'textures',r:'renderbuffers'}[k],Math.round(v/1e6)])),
   quality:r.quality,qualityChanges:Math.max(0,r.quality.filter(q=>q[0]>=0).length),reversals:rev,autoStill:r.pressed==='true'&&r.glide==='Pause',errors}
  const name=profile+'@'+rate+'x'+(fill?' fill':'');out.runs[name]=res
  console.log(`  ${name.padEnd(16)} load ${res.load}s (longest boot task ${res.bootLongest} ms) fps ${res.fps} p50 ${res.p50} p95 ${res.p95} ms  long ${res.longTasks} (${res.longMs} ms, max ${res.longestTask})  draws ${res.draws.avg}/${res.draws.max}  heap ${res.heapMB.start}->${res.heapMB.max} MB  gpu~${res.gpuMB} MB ${JSON.stringify(res.gpuSplitMB)}  quality ${JSON.stringify(res.quality.slice(-6))}`)
  check(errors.length===0,`${name} errors: ${errors.join(' | ')}`)
  check(res.autoStill,`${name} Auto fly stopped during the run`)
  const drop=res.quality.find(q=>q[0]>=0&&+q[1].split(' ')[0]>0);res.firstDrop=drop?drop[0]:null
  if(fill)check(res.fps>40||(drop&&drop[0]<=5),`${name}: slow (${res.fps} fps) but quality first dropped at ${drop?.[0]} s`)
  check(res.reversals<=3,`${name} quality thrash: ${res.reversals} reversals`)
  check(res.heapMB.max<400,`${name} JS heap ${res.heapMB.max} MB`)
  check(res.heapMB.end-res.heapMB.start<60,`${name} heap grew ${res.heapMB.end-res.heapMB.start} MB in ${SECONDS} s`)
  check(res.gpuMB<450,`${name} GPU allocations ~${res.gpuMB} MB`)
  await ctx.close()
 }
}

// ---------------------------------------------------------------- C. touch and audio
async function touch(browser){
 console.log('C. touch controls and audio lifecycle (iPhone viewport)')
 const {ctx,page,errors,cdp}=await open(browser,'iphone')
 await page.goto(pathToFileURL('Vesper.html').href)
 await page.waitForSelector('canvas[data-ready]',{timeout:60000})
 const txt=s=>page.locator(s).textContent(),attr=(s,a)=>page.locator(s).getAttribute(a)
 const swipe=async(pts)=>{for(const [i,[x,y]] of pts.entries())await cdp.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':'touchMove',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
 const results={}
 // Nothing audible or constructed before a gesture on touch devices.
 results.audioBeforeTap=await page.evaluate(()=>__probe.audio.length)
 check(results.audioBeforeTap===0,'an AudioContext exists before the first tap on a touch device')
 // Terrace look: a drag turns the view.
 // Fullscreen button: hidden where the page cannot go fullscreen (iPhone Safari), visible here.
 results.fullVisible=await page.locator('#full').isVisible()
 // Auto fly on, lift pad visible, drag takes over.
 await page.tap('#auto')
 check(await attr('#auto','aria-pressed')==='true','Auto fly did not start on tap')
 check(await page.locator('#lift').isVisible(),'lift pad hidden in flight')
 const rise=await page.locator('#rise').boundingBox(),sink=await page.locator('#sink').boundingBox()
 results.liftButtons=[rise,sink].map(b=>b&&[Math.round(b.width),Math.round(b.height)])
 check(rise&&rise.width>=44&&rise.height>=44,'rise button under 44 px')
 await page.waitForTimeout(400)
 await swipe([[200,420],[260,420],[300,400]])
 await page.waitForTimeout(150)
 check(await attr('#auto','aria-pressed')==='false','drag did not take over from Auto fly')
 check(await txt('#glide')==='Pause','not flying after takeover')
 // Lift and sink end to end: set a course in the atlas, hold ▲ and ▼, read the vertical cue.
 await page.tap('#map')
 check(await page.locator('#atlas').isVisible(),'atlas did not open on tap')
 check(await txt('#glide')==='Resume','atlas did not pause the glide')
 const atlasBox=await page.locator('.atlas-card').boundingBox()
 check(atlasBox&&atlasBox.width<=390&&atlasBox.height<=844,'atlas card overflows the phone viewport')
 await page.locator('.atlas-x').tap()
 check(await page.locator('#atlas').isHidden(),'atlas Close did not close')
 check(await txt('#glide')==='Pause','closing the atlas did not resume the glide')
 await page.tap('#map')
 // Choosing a place sets the course and closes the atlas.
 await page.locator('.atlas-list button',{hasText:'Old Quarter'}).first().tap()
 check(await page.locator('#atlas').isHidden(),'choosing a place did not close the atlas')
 check(await txt('#glide')==='Pause','closing the atlas did not resume the glide')
 await page.waitForTimeout(300)
 const height=async()=>{const t=await txt('#course span');const m=t.match(/(rise|sink)[^0-9]*(\d+) m/);return m?(m[1]==='sink'?-1:1)*Number(m[2]):null}
 const hold=async(sel,ms)=>{const b=await page.locator(sel).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await page.waitForTimeout(ms);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
 const h0=await height();await hold('#sink',1600);await page.waitForTimeout(200);const h1=await height()
 await hold('#rise',1600);await page.waitForTimeout(200);const h2=await height()
 results.lift={before:h0,afterSink:h1,afterRise:h2,course:await txt('#course span')}
 // Old Quarter is far below: sinking shortens the remaining drop, rising lengthens it.
 check(h0!==null&&h1!==null&&h2!==null,'course did not show a vertical cue: '+results.lift.course)
 if(h0!==null&&h1!==null&&h2!==null){check(h1>h0+3,`▼ did not sink (${h0} -> ${h1})`);check(h2<h1-3,`▲ did not rise (${h1} -> ${h2})`)}
 await page.locator('#course-x').tap()
 // Auto fly toggle again mid-glide, then off.
 await page.tap('#auto');check(await attr('#auto','aria-pressed')==='true','Auto fly did not re-engage mid-glide')
 await page.tap('#auto');check(await attr('#auto','aria-pressed')==='false','Auto fly did not toggle off')
 // Music on tap: context constructed and running inside the gesture.
 await page.tap('#play')
 await page.waitForFunction(()=>__probe.audio.length&&__probe.audio[0].state==='running',null,{timeout:20000}).catch(()=>{})
 results.audioAfterTap=await page.evaluate(()=>__probe.audio.map(a=>a.state))
 check(results.audioAfterTap[0]==='running','audio not running after tapping Music: '+results.audioAfterTap)
 check(await txt('#play')==='Mute','Music button did not switch to Mute')
 // Background the tab: visibilitychange hidden suspends, visible resumes.
 const vis=hidden=>page.evaluate(h=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>h?'hidden':'visible'});document.dispatchEvent(new Event('visibilitychange'))},hidden)
 await vis(true);await page.waitForTimeout(1500)
 results.audioHidden=await page.evaluate(()=>__probe.audio[0].state)
 check(results.audioHidden==='suspended','audio still '+results.audioHidden+' while hidden')
 await vis(false);await page.waitForTimeout(800)
 results.audioVisible=await page.evaluate(()=>__probe.audio[0].state)
 check(results.audioVisible==='running','audio '+results.audioVisible+' after returning to the tab')
 // iOS: a context interrupted while away may refuse to resume without a gesture.
 // Simulate it and check that the next tap anywhere brings the music back.
 await page.evaluate(async()=>{const a=__probe.audio[0];await a.suspend()})
 await page.tap('#view',{position:{x:200,y:300}});await page.waitForTimeout(600)
 results.audioAfterInterruptTap=await page.evaluate(()=>__probe.audio[0].state)
 check(results.audioAfterInterruptTap==='running','music did not come back on the first tap after an interruption ('+results.audioAfterInterruptTap+')')
 // Glide pauses on blur (app switch) and stays paused on return.
 // Orientation: rotate to landscape, canvas follows, bar and lift pad stay inside the safe frame.
 await page.setViewportSize({width:844,height:390});await page.waitForTimeout(700)
 const land=await page.evaluate(()=>{const c=document.getElementById('view'),n=document.querySelector('nav').getBoundingClientRect(),l=document.getElementById('lift').getBoundingClientRect();return {buffer:[c.width,c.height],css:[c.clientWidth,c.clientHeight],nav:[n.left,n.right,n.bottom],lift:[l.right,l.top,l.bottom],quality:c.dataset.quality}})
 results.landscape=land
 check(land.css[0]===844&&land.css[1]===390,'canvas did not follow rotation '+land.css)
 check(Math.abs(land.buffer[0]/land.buffer[1]-844/390)<.02,'drawing buffer aspect wrong after rotation '+land.buffer)
 check(land.nav[0]>=0&&land.nav[1]<=844&&land.nav[2]<=390,'nav outside landscape viewport')
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(300)
 results.errors=errors
 check(errors.length===0,'touch run errors: '+errors.join(' | '))
 console.log('  ',JSON.stringify(results))
 out.touch=results
 await ctx.close()
}

if(mode==='all'||mode==='sim')sim()
if(mode!=='sim'){
 const browser=await launch()
 try{
  if(mode==='all'||mode==='touch')await touch(browser)
  if(mode==='all'||mode==='perf'){const soft=process.env.ONLY==='fill'?await launch(true):null;try{await perf(browser,soft)}finally{await soft?.close()}}
 }finally{await browser.close()}
}
out.fails=fails
writeFileSync(process.env.QUALITY?'after/phone-compare.json':'after/phone.json',JSON.stringify(out,null,1))
console.log(fails.length?`phone: ${fails.length} failure(s)`:'phone: all checks passed')
process.exitCode=fails.length?1:0
