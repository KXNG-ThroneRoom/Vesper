// r6-rain: render the boot-time rain map as a greyscale PNG (high = bright) and print bake stats.
//   node tools/rain-map.mjs [out.png]
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
const out=process.argv[2]||'after/r6-rain-map.png'
mkdirSync('after/_probe',{recursive:true})
const code=readFileSync('src/main.js','utf8')+`\nimport * as __R from './rain.js';window.__R=__R\n`
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020',logLevel:'error'})).outputFiles[0].text
const page=join('after/_probe','_map.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const p=await browser.newPage({viewport:{width:800,height:600}})
 p.on('pageerror',e=>console.error('pageerror',e.message));p.on('console',m=>{if(m.type()!=='log'||/rain/.test(m.text()))console.error(m.type(),m.text().slice(0,400))})
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 const r=await p.evaluate(()=>{
  const R=window.__R,{x0,x1,z0,z1,w,h}=R.RAIN_MAP
  const c=document.createElement('canvas');c.width=w;c.height=h
  const g=c.getContext('2d'),im=g.createImageData(w,h)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const y=R.rainTopAt(x0+(i+.5)/w*(x1-x0),z0+(j+.5)/h*(z1-z0))
   const v=y<-344?0:Math.max(8,Math.min(255,(y+345)/(700)*255))
   const k=4*(j*w+i);im.data[k]=v;im.data[k+1]=v;im.data[k+2]=y<-344?60:v;im.data[k+3]=255
  }
  g.putImageData(im,0,0)
  return {bake:document.documentElement.dataset.rainBake,png:c.toDataURL('image/png')}
 })
 writeFileSync(out,Buffer.from(r.png.split(',')[1],'base64'))
 console.log('bake ms / meshes:',r.bake,' ->',out,'(north is up: row 0 = z',-860,')')
}finally{await browser.close()}
