// r6-rain: evaluate JS inside main.js's scope in a headless page (inspection only).
//   node tools/rain-probe.mjs '<expression>'   prints the JSON result
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
const expr=process.argv[2]||'1'
const out='after/_probe';mkdirSync(out,{recursive:true})
const code=readFileSync('src/main.js','utf8')+`\nwindow.__eval=s=>eval(s)\n`
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:false,target:'es2020',logLevel:'error'})).outputFiles[0].text
const page=join(out,'_probe.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.error('pageerror',e.message));p.on('console',m=>{if(m.type()==='error'||m.text().startsWith('[rain]'))console.error(m.text().slice(0,300))})
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 console.log(JSON.stringify(await p.evaluate(s=>window.__eval(s),expr),null,1))
}finally{await browser.close()}
