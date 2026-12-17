// Same posed/flight inspection harness as tools/shot.mjs, but loads the page over local
// HTTP so the pre-baked assets (KTX2 textures, light volumes, rainWet, plumeFlip, ...) load.
// Usage: node tools/shot-http.mjs <out-dir> <views.json> [--wait=ms]
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
import {startServer} from '../serve.mjs'

const [out='after/shots',viewsFile]=process.argv.slice(2)
if(!viewsFile){console.error('usage: node tools/shot-http.mjs <out-dir> <views.json>');process.exit(2)}
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})

const hooks=`
let __frozen=false
window.pose=(v)=>{
 if(!__frozen){__frozen=true;tick=()=>{}}
 flying=false;walking=false;bird.root.visible=false;south.visible=true
 if(v.clock!=null)u.clock.value=v.clock
 updateWind(u,u.clock.value)
 camera.position.fromArray(v.eye);camera.zoom=1;camera.fov=v.fov??59
 camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
 heavens.position.copy(camera.position)
 express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
 if(typeof film!=='undefined')film.render(scene,camera);else renderer.render(scene,camera)
 return camera.position.toArray()
}`
const code=readFileSync('src/main.js','utf8')+hooks
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const pageName='.shot-http.html'
writeFileSync(pageName,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))

const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 await p.goto(srv.url+'/'+pageName)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 // Wait until every async asset load has settled (dataset marks leave placeholder state).
 await p.waitForFunction(()=>{const d=document.documentElement.dataset
  const pending=k=>d[k]==='placeholder'
  return !pending('pigment')&&!pending('clouds')&&!pending('spill')&&!pending('rain')&&!pending('smokeDeck')&&!pending('deck')
 },null,{timeout:60000}).catch(()=>{})
 await p.waitForTimeout(1200)
 // Stop the page's own animation loop so a queued frame cannot overwrite the posed camera.
 await p.evaluate(()=>{window.requestAnimationFrame=()=>0})
 await p.waitForTimeout(200)
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift{display:none!important}'})
 for(const v of views){
  const info=await p.evaluate(v=>window.pose(v),v)
  await p.screenshot({path:join(out,v.name+'.jpg'),quality:88})
  console.log(v.name,JSON.stringify(info),await p.evaluate(()=>document.documentElement.dataset.spill+'/'+document.documentElement.dataset.pigment+'/'+document.documentElement.dataset.clouds+'/'+document.documentElement.dataset.deck))
 }
}finally{await browser.close();await srv.close();try{unlinkSync(pageName)}catch{}}
if(errors.length){console.error('page errors:',errors);process.exit(1)}
