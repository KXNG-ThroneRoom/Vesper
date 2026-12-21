// Frame-time A/B for the floor air: two builds in two tabs of one browser, timed in alternation
// (rounds x frames per view, page order swapped each round), so load on the machine hits both alike.
//
//   node tools/floor-air-ab.mjs <other-checkout-dir> [--rounds 8] [--frames 24]
//
// "A" is the other checkout (e.g. a baseline export), "B" is this one. Prints, per view, the median
// ms of each and the median of the per-round ratios B/A. Uses the views of tools/floor-air.mjs.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
import {startServer} from '../serve.mjs'

const argv=process.argv.slice(2)
const other=resolve(argv[0]||'.')
const arg=(k,d)=>{const i=argv.indexOf('--'+k);return i>0?argv[i+1]:d}
const ROUNDS=+arg('rounds',8),FRAMES=+arg('frames',24)
const tool=readFileSync('tools/floor-air.mjs','utf8')
const views=eval(tool.slice(tool.indexOf('const views=[')+12,tool.indexOf('].filter(')+1).replaceAll('S,','-323.3,'))
const hooks=tool.slice(tool.indexOf('const hooks=`')+13,tool.indexOf('`\nconst code='))
async function page(dir){
 const js=(await build({stdin:{contents:readFileSync(join(dir,'src/main.js'),'utf8')+hooks,resolveDir:join(dir,'src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
 writeFileSync(join(dir,'.floor-air-ab.html'),readFileSync(join(dir,'src/page.html'),'utf8').replace('/*house*/',()=>readFileSync(join(dir,'src/house.css'),'utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
 return {dir,srv:await startServer(dir,0)}
}
// --off-vs-on: one tab of this checkout, the floor air's lights off (A) against on (B)
const SELF=argv.includes('--off-vs-on')
const sides=SELF?[await page(process.cwd())]:[await page(other),await page(process.cwd())]
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]}
try{
 const tabs=[]
 for(const s of sides){
  const p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
  await p.goto(s.srv.url+'/.floor-air-ab.html',{timeout:120000})
  await p.waitForSelector('canvas[data-ready]',{timeout:120000})
  await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:240000}).catch(()=>{})
  tabs.push(p)
 }
 const out=[]
 for(const v of views){
  for(const p of tabs){await p.evaluate(v=>window.pose(v),v);await p.evaluate(()=>window.timeIt(8))}
  if(SELF)tabs[1]=tabs[0]
  const t=[[],[]],ratio=[]
  for(let r=0;r<ROUNDS;r++){
   const order=r%2?[1,0]:[0,1],m=[0,0]
   for(const k of order){const tab=SELF?tabs[0]:tabs[k];if(SELF)await tab.evaluate(off=>window.floorOff(off),k===0);await tab.bringToFront();await tab.evaluate(v=>window.pose(v),v);m[k]=await tab.evaluate(n=>window.timeIt(n),FRAMES)}
   t[0].push(m[0]);t[1].push(m[1]);ratio.push(m[1]/m[0])
  }
  const row={name:v.name,A:+med(t[0]).toFixed(2),B:+med(t[1]).toFixed(2),ratio:+med(ratio).toFixed(3)}
  out.push(row);console.log(JSON.stringify(row))
 }
 writeFileSync(SELF?'after/floor-air-offon.json':'after/floor-air-ab.json',JSON.stringify(out,null,1))
}finally{await browser.close();for(const s of sides){await s.srv.close();try{unlinkSync(join(s.dir,'.floor-air-ab.html'))}catch{}}}
