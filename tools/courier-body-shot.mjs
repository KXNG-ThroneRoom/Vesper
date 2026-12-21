// Stills of the on-foot courier body (src/courier-body.js) in tools/courier-body-view.html.
// node tools/courier-body-shot.mjs [outDir]   → after/courier-body/*.jpg
import {mkdirSync} from 'node:fs'
import {startServer} from '../serve.mjs'
const out=process.argv[2]||'after/courier-body'
mkdirSync(out,{recursive:true})
const server=await startServer('.',0)
const {chromium}=await import('playwright-core')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
page.on('pageerror',e=>console.log('pageerror:',e.message))
const sheets={
 'sheet-poses':'idle:side:2,walk:side:.6,walk:side:.85,run:side:.5,run:side:.7,leap:side:.3,fall:side:.3,land:side:.1,takeoff:side:.3,glide-in:side:.05',
 'sheet-views':'idle:close:2,idle:front:2,idle:back:2,walk:game:.6,run:game:.5,walk:close:.6',
 'walk-cycle':[0,.08,.16,.24,.32,.40,.48,.56].map(t=>`walk:side:${(1+t).toFixed(2)}`).join(','),
 'run-cycle':[0,.06,.12,.18,.24,.30].map(t=>`run:side:${(1+t).toFixed(2)}`).join(','),
 'idle-close':'idle:close:2',
 'game-walk':'walk:game:.6',
}
const only=process.argv[3]
for(const [name,shots] of Object.entries(sheets)){
 if(only&&name!==only)continue
 await page.goto(`${server.url}/tools/courier-body-view.html?shots=${shots}`)
 await page.waitForFunction(()=>window.__ready,null,{timeout:30000})
 const f=`${out}/${name}.jpg`
 await page.screenshot({path:f,type:'jpeg',quality:88})
 console.log(f,JSON.stringify(await page.evaluate(()=>window.__info)))
}
await browser.close();await server.close()
