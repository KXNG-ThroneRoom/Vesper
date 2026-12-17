// r7-polish: how much of the frame the falling rain covers, and shots of it.
//   node tools/rain-cover.mjs <out-prefix> [off]
// Renders three views (street, chase at 26 m/s, flight at 60 m/s), saves <out-prefix>-<view>.jpg, and
// measures the air rain (streaks + curtains) by drawing the same frame again with those two meshes
// hidden: coverage = share of pixels the rain brightens by more than 3/255, mean = average lift.
// Splashes, drips and the wet ground stay in both frames, so only the air is measured.
// With `off`, the page's Rain switch is turned off (instantly) before shooting.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join,dirname} from 'node:path'
const [prefix='after/r7-polish-rain',mode='']=process.argv.slice(2)
mkdirSync(dirname(prefix),{recursive:true})
const hooks=`
const __air=()=>{const a=[];scene.traverse(o=>{const v=o.material?.vertexShader;if(v&&(v.includes('attribute vec4 drop;')||v.includes('attribute vec4 veil;')))a.push(o)});return a}
const __read=()=>{const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,px=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,px);return px}
const __diff=(a,b)=>{let n=0,s=0;const N=a.length/4
 for(let i=0;i<a.length;i+=4){const d=(.3*(a[i]-b[i])+.59*(a[i+1]-b[i+1])+.11*(a[i+2]-b[i+2]));if(d>3)n++;if(d>0)s+=d}
 return {coverage:+(100*n/N).toFixed(2),mean:+(s/N).toFixed(3)}}
window.__measure=()=>{
 film.render(scene,camera);const a=__read(),air=__air(),out={},vis=air.map(o=>o.visible)
 air.forEach(o=>o.visible=false);film.render(scene,camera);out.air=__diff(a,__read())
 for(const [k,o] of [['streaks',air[0]],['curtains',air[1]]]){if(!o)continue;air.forEach(q=>q.visible=q!==o);film.render(scene,camera);out[k]=__diff(a,__read())}
 air.forEach((o,i)=>o.visible=vis[i]);film.render(scene,camera)
 return out
}
window.__freeze=()=>{tick=()=>{}}
window.__off=()=>{globalThis.vesperRainSet?.(false,true)}
window.__pose=(v)=>{
 tick=()=>{};flying=false;walking=false;bird.root.visible=false;south.visible=true
 for(let k=0;k<8;k++){u.clock.value=v.clock+k/60;updateWind(u,u.clock.value)
 camera.position.fromArray(v.eye);camera.zoom=1;camera.fov=59;camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
 heavens.position.copy(camera.position);express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
 film.render(scene,camera)}
}
window.__glide=(A,B,speed,clock)=>{
 tick=()=>{};flying=false;walking=false;bird.root.visible=false;south.visible=true
 const d=new T.Vector3(B[0]-A[0],B[1]-A[1],B[2]-A[2]).normalize()
 for(let k=0;k<40;k++){
  u.clock.value=clock+k/60;updateWind(u,u.clock.value)
  camera.position.set(A[0],A[1],A[2]).addScaledVector(d,speed*k/60);camera.fov=59;camera.zoom=1
  camera.lookAt(camera.position.clone().add(d));camera.updateProjectionMatrix()
  heavens.position.copy(camera.position);express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
  film.render(scene,camera)
 }
}`
const js=(await build({stdin:{contents:readFileSync('src/main.js','utf8')+hooks,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const page=prefix+'-_page.html'
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const views=[
 {name:'terrace',pose:{eye:[0,.2,-4.3],at:[0,10,-100],clock:30}},
 {name:'street',pose:{eye:[1,-323.4,-24],at:[1,-322.5,-60],clock:30}},
 {name:'street2',pose:{eye:[-101,-323.4,-138],at:[-101,-323,-170],clock:30}},
 {name:'chase',glide:[[40,60,-60],[-20,20,-300],26,40]},
 {name:'v60',glide:[[40,60,-60],[-20,20,-300],60,40]},
]
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
const res={}
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.error('pageerror',e.message))
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.waitForFunction(()=>document.documentElement.dataset.rainMap==='ready',null,{timeout:30000}).catch(()=>{})
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift{display:none!important}'})
 await p.evaluate(()=>window.__freeze());await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 if(mode==='off')await p.evaluate(()=>window.__off())
 for(const v of views){
  if(v.pose)await p.evaluate(v=>window.__pose(v),v.pose)
  else await p.evaluate(([A,B,s,c])=>window.__glide(A,B,s,c),v.glide)
  res[v.name]=await p.evaluate(()=>window.__measure())
  await p.screenshot({path:`${prefix}-${v.name}.jpg`,quality:88})
 }
}finally{await browser.close()}
console.log(JSON.stringify(res))
