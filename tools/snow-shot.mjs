// Snow mode: posed stills in snow (settled) and rain, for a look at both.
//   node tools/snow-shot.mjs   → after/snow-<view>-<mode>.jpg
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
mkdirSync('after/_probe',{recursive:true})
const views=[
 {name:'street',eye:[-1.35,-323.4,-40],at:[-1,-325,-46]},
 {name:'quarter',eye:[1,-323.4,-24],at:[1,-322.5,-60]},
 {name:'chase',eye:[60,40,-120],at:[0,20,-260]},
 {name:'aerial',eye:[0,260,60],at:[0,0,-300]},
 {name:'terrace',eye:[0,0,-4],at:[0,-20,-80]},
]
const code=readFileSync('src/main.js','utf8')+`
window.__pose=async(v,mode)=>{
 tick=()=>{};await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));flying=false;walking=false;bird.root.visible=false;south.visible=true
 setWeather(mode,true)
 u.clock.value=40;updateWind(u,u.clock.value)
 camera.position.fromArray(v.eye);camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
 heavens.position.copy(camera.position)
 for(let i=0;i<4;i++){u.clock.value+=1/60;film.render(scene,camera)}
}
`
const js=(await build({stdin:{contents:code,resolveDir:resolve('src'),sourcefile:'main.js'},bundle:true,write:false,minify:false,target:'es2020',logLevel:'error'})).outputFiles[0].text
const page=join('after/_probe','_snow.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.waitForFunction(()=>document.documentElement.dataset.rainMap==='ready',null,{timeout:30000})
 await p.waitForTimeout(1500)
 for(const v of views)for(const mode of ['snow','rain']){
  await p.evaluate(([v,m])=>window.__pose(v,m),[v,mode])
  await p.locator('canvas#view').screenshot({path:`after/snow-${v.name}-${mode}.jpg`,quality:85})
 }
 console.log('errors',errors)
}finally{await browser.close()}
