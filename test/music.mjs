// Real-time music continuity: fly with ordinary input for a while and check the
// score never goes silent and never jumps back to the start of the tune.
// Usage: node test/music.mjs [seconds=60] [mode=glide|auto|ride]
import {chromium} from 'playwright-core'
import {createRequire} from 'node:module'
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const require=createRequire(import.meta.url)
const {build}=require('esbuild')
const secs=Number(process.argv[2]||60),mode=process.argv[3]||'glide'
const patch={
 'main.js':[['let original,playing=false,lastListen=-Infinity','let original,playing=false,lastListen=-Infinity;window.__music=()=>({playing,d:original?.dbg?.()})']],
 'score.js':[
  ["beat() { return requested && graph ? graph.beat() : null; }","beat() { return requested && graph ? graph.beat() : null; },dbg(){return graph?.dbg?.()}"],
  ['return { play, pause, listen, beat, setBlimp };','return { play, pause, listen, beat, setBlimp, dbg:()=>({bar,pass,total,ahead:nextT-ctx.currentTime,state:ctx.state,gain:master.gain.value,playing}) };']]}
const plugin={name:'dbg',setup(b){b.onLoad({filter:/src\/(main|score)\.js$/},a=>{
 let s=readFileSync(a.path,'utf8');for(const [x,y] of patch[a.path.split('/').pop()]){if(!s.includes(x))throw Error('hook missing '+x);s=s.replace(x,y)}
 return {contents:s,loader:'js',resolveDir:resolve('src')}})}}
const bundle=await build({nodePaths:require.resolve.paths('three'),entryPoints:['src/main.js'],bundle:true,write:false,target:'es2020',plugins:[plugin]})
const html=readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>bundle.outputFiles[0].text.replaceAll('</script','<\\/script'))
mkdirSync('after',{recursive:true});writeFileSync('after/music-debug.html',html)

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream']})
let bad=[]
try{
 const page=await browser.newPage({viewport:{width:+(process.env.W||960),height:+(process.env.H||600)}})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 // Tap everything that reaches the speakers into an analyser.
 await page.addInitScript(()=>{
  const C=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(dst,...r){
   if(dst instanceof AudioDestinationNode){const ctx=dst.context
    if(!ctx.__an){ctx.__an=ctx.createAnalyser();ctx.__an.fftSize=2048;window.__ctx=ctx}
    C.call(this,ctx.__an)}
   return C.call(this,dst,...r)}
  window.__rms=()=>{const a=window.__ctx?.__an;if(!a)return null;const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);let s=0;for(const v of d)s+=v*v;return Math.sqrt(s/d.length)}
 })
 await page.goto(pathToFileURL(resolve('after/music-debug.html')).href)
 await page.waitForSelector('canvas[data-ready]',{timeout:20000})
 if(mode==='ride')await page.locator('#ride').click()
 else{await page.locator('#play').click();await page.locator('#glide').click()}
 const log=[];const t0=Date.now()
 const keys=['a','d','w','s','a','q','e']
 let k=0,next=Date.now()+1500
 while(Date.now()-t0<secs*1000){
  if(mode!=='auto'&&mode!=='ride'&&Date.now()>next){const key=keys[k++%keys.length];await page.keyboard.down(key);await page.waitForTimeout(500);await page.keyboard.up(key);next=Date.now()+1200}
  if(mode==='glide'&&k%9===8){await page.mouse.click(480,300)}
  const s=await page.evaluate(()=>({m:window.__music(),r:window.__rms(),ct:window.__ctx?.currentTime}))
  log.push({t:(Date.now()-t0)/1000,...s});await page.waitForTimeout(150)
 }
 writeFileSync('after/music-log.json',JSON.stringify(log))
 // Analyse: after music is up (8 s), silence > .8 s, bar going backwards (not via the 25→0 wrap), state not running.
 let quiet=0,prev=null
 for(const e of log){const d=e.m?.d;if(e.t<8||!d)continue
  if((e.r??0)<.002){quiet+=.15;if(quiet>.8&&!bad.some(b=>b.t>e.t-2))bad.push({t:e.t,why:'silent',rms:e.r,d})}else quiet=0
  if(d.state!=='running')bad.push({t:e.t,why:'ctx '+d.state})
  if(prev&&d.total<prev.total)bad.push({t:e.t,why:'total went back',from:prev.total,to:d.total})
  if(prev&&d.bar<prev.bar&&!(prev.bar>=20&&d.bar<=2))bad.push({t:e.t,why:'bar jumped back',from:prev.bar,to:d.bar})
  if(d.ahead<.05)bad.push({t:e.t,why:'scheduler starved',ahead:d.ahead})
  prev=d}
 const last=log.at(-1)
 const ah=log.filter(e=>e.t>8&&e.m?.d).map(e=>e.m.d.ahead);console.log('min lookahead',Math.min(...ah).toFixed(2),'s; max sample gap',Math.max(...log.slice(1).map((e,i)=>e.t-log[i].t)).toFixed(2),'s')
 console.log(JSON.stringify({mode,secs,samples:log.length,last:last.m,rms:last.r,errors}))
 console.log(bad.length?'PROBLEMS '+JSON.stringify(bad.slice(0,20)):'music continuous')
}finally{await browser.close()}
process.exit(bad.length?1:0)
