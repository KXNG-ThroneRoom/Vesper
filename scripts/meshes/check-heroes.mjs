// Browser check for the hero meshes: serves the repo over local HTTP, confirms all six
// /assets/models/*.glb answer 200 and are fetched by the page, that every module swapped its hero
// geometry in (window 'vesper-hero' events), and that the console stays free of errors (shader
// compile errors included). Screens go to after/heroes-*.jpg. Run after `npm run build`.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {startServer} from '../../serve.mjs'

const NAMES=['glider','blimp','cab','eagle','torchbearer','pedestrian']
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
 for(const n of NAMES){const r=await fetch(`${srv.url}/assets/models/${n}.glb`);assert.equal(r.status,200,n);console.log(`${n}.glb HTTP ${r.status} ${r.headers.get('content-type')} ${r.headers.get('content-length')} B`)}
 const page=await browser.newPage({viewport:{width:960,height:600}})
 const errors=[],fetched=new Map()
 page.on('console',m=>{if(m.type()==='error'||/error|warn/i.test(m.type())&&/shader|WebGL|hero/i.test(m.text()))errors.push(m.text().slice(0,300))})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{const m=r.url().match(/models\/(\w+)\.glb$/);if(m)fetched.set(m[1],r.status())})
 await page.addInitScript(()=>{window.__heroes=[];addEventListener('vesper-hero',e=>window.__heroes.push(e.detail))})
 await page.goto(srv.url+'/index.html')
 await page.waitForSelector('canvas[data-ready]',{timeout:20000})
 await page.waitForFunction(()=>['glider','blimp','life','statuary'].every(k=>window.__heroes.includes(k)),null,{timeout:30000})
 const heroes=await page.evaluate(()=>window.__heroes)
 const count=k=>heroes.filter(h=>h===k).length
 console.log('fetched',Object.fromEntries(fetched))
 console.log('swaps',{glider:count('glider'),blimp:count('blimp'),life:count('life'),statuary:count('statuary')})
 for(const n of NAMES)assert.equal(fetched.get(n),200,`page fetched ${n}.glb`)
 await page.waitForTimeout(1500)
 await page.screenshot({path:'after/heroes-terrace.jpg',quality:92})
 for(const k of['5','7']){await page.keyboard.press(k);await page.waitForTimeout(900);await page.screenshot({path:`after/heroes-${k}.jpg`,quality:92})}
 console.log('console errors',errors)
 assert.equal(errors.length,0)
}finally{await browser.close();await srv.close()}
