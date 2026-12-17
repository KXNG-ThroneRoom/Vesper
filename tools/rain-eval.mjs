// r6-rain: evaluate an expression with the rain module (window.__R) and main's scope available.
//   node tools/rain-eval.mjs '<expression>'
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
mkdirSync('after/_probe',{recursive:true})
const code=readFileSync('src/main.js','utf8')+`\nimport * as __R from './rain.js';window.__R=__R;window.__eval=s=>eval(s)\n`
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:false,target:'es2020',logLevel:'error'})).outputFiles[0].text
const page=join('after/_probe','_eval.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.error('pageerror',e.message));p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,300))})
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.evaluate(()=>window.__R.rainReady)
 console.log(JSON.stringify(await p.evaluate(s=>window.__eval(s),process.argv[2]||'1')))
}finally{await browser.close()}
