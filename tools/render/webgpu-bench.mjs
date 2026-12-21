// Runs proto/webgpu-clustered in headless Chrome (WebGPU, timestamp queries) at the game's views.
//   node tools/render/webgpu-bench.mjs [out.json] [WxH]
// Serves the folder through request interception at http://localhost/ (a secure context, no server).
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../proto/webgpu-clustered')
const [out='after/render/webgpu/bench.json',size='1920x1080']=process.argv.slice(2),[W,H]=size.split('x').map(Number)
mkdirSync(dirname(out),{recursive:true})
const views=JSON.parse(readFileSync(resolve(root,'../../tools/render/views-time.json'),'utf8'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-webgpu','--enable-gpu','--ignore-gpu-blocklist','--enable-features=WebGPU']})
const res={size:[W,H],runs:[]}
try{
 for(const cfg of [{q:''},{q:'cz=24&cx=16&cy=9'},{q:'rain=262144'},{q:'rain=1048576'}]){
  const p=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:1})
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
  await p.route('http://localhost/**',r=>{const f=join(root,new URL(r.request().url()).pathname);if(!existsSync(f))return r.fulfill({status:404});r.fulfill({body:readFileSync(f),contentType:f.endsWith('.html')?'text/html':'application/octet-stream'})})
  await p.goto('http://localhost/index.html?'+cfg.q)
  await p.waitForFunction(()=>window.ready||document.body.dataset.err,null,{timeout:60000}).catch(()=>{})
  if(errs.length){console.log(cfg.q,errs);await p.close();continue}
  const run={cfg:cfg.q,info:await p.evaluate(()=>window.info),views:{}}
  for(const v of views){
   const on=await p.evaluate(v=>window.bench(v,60,true),v)
   const off=cfg.q?null:await p.evaluate(v=>window.bench(v,60,false),v)
   run.views[v.name]={on,off}
   if(!cfg.q){await p.evaluate(v=>window.bench(v,3,true),v);await p.screenshot({path:join(dirname(out),v.name+'.jpg'),quality:85})}
   console.log(cfg.q||'default',v.name,JSON.stringify(on),off?'off '+JSON.stringify({pre:off.pre,shade:off.shade}):'')
  }
  res.runs.push(run);await p.close()
 }
}finally{await browser.close()}
writeFileSync(out,JSON.stringify(res,null,1))
