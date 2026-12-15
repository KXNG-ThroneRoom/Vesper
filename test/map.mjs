// District atlas check (Atlas team, 2026-12-15). Bundles src/main.js with a small probe,
// renders the atlas on desktop and phone, sets a course, flies and records frames.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const probe=`
const __up=pilot.update;pilot.update=(dt,i)=>{window.__input={...i};return __up(dt,i)}
window.__state=()=>({flying,paused,keys:[...keys],lift,target:atlas.target()?.id||null,open:atlas.isOpen(),pos:bird.root.position.toArray().map(Math.round),yaw:+pilot.yaw.toFixed(2)})`
const bundle=await build({stdin:{contents:readFileSync('src/main.js','utf8')+probe,resolveDir:resolve('src')},bundle:true,write:false,minify:true})
writeFileSync('map-inspect.html',readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>bundle.outputFiles[0].text.replaceAll('</script','<\\/script')))
mkdirSync('after',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
const errors=[]
try{
for(const mobile of [false,true]){
 const vp=mobile?{width:390,height:760}:{width:1280,height:760},tag=mobile?'phone':'desktop'
 const page=await browser.newPage({viewport:vp,hasTouch:mobile,isMobile:mobile})
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('external request '+r.url())})
 await page.goto(pathToFileURL('map-inspect.html').href)
 await page.waitForSelector('canvas[data-ready]',{timeout:20000})
 const st=()=>page.evaluate(()=>__state()),glide=()=>page.locator('#glide').textContent()
 const nav=await page.locator('nav').boundingBox();assert(nav.x>=0&&nav.x+nav.width<=vp.width+1,'bar fits '+JSON.stringify(nav))
 const mapBox=await page.locator('#map').boundingBox();assert(mapBox&&mapBox.width>20,'map button visible')
 // Launch, then open the atlas: flight pauses.
 if(mobile)await page.tap('#glide');else await page.keyboard.press('Space')
 await page.waitForTimeout(700)
 if(mobile)await page.tap('#map');else await page.keyboard.press('l')
 await page.waitForTimeout(500)
 assert.equal((await st()).open,true);assert.equal((await st()).paused,true);assert.equal(await glide(),'Resume')
 await page.screenshot({path:`after/atlas-${tag}.jpg`,quality:92})
 const names=await page.locator('.atlas-list b').allTextContents()
 console.log(tag,'places',names.length,names.join(' | '))
 for(const want of ['Meridian','Oriole','Lyric','Belfry','Gardens','Market','Hollow','Crescent','Old Quarter','Terrace','Moon Belvedere','Lamplighters'])assert(names.some(n=>n.includes(want)),'missing '+want)
 // Choose a destination: atlas closes, flight resumes, course shows.
 const pick=mobile?'wick-yard':'moon-belvedere'
 if(mobile)await page.tap(`.atlas-list button[data-id="${pick}"]`)
 else{const i=await page.locator('.atlas-list button').evaluateAll((b,id)=>b.findIndex(x=>x.dataset.id===id),pick);for(let k=0;k<i;k++)await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter')}
 await page.waitForTimeout(300)
 let s=await st();assert.equal(s.open,false);assert.equal(s.paused,false);assert.equal(s.target,pick);assert.equal(await glide(),'Pause')
 assert.deepEqual(s.keys,[],'no stuck keys');assert(await page.locator('#course').isVisible(),'course visible')
 for(let i=1;i<=4;i++){
  await page.waitForTimeout(650)
  console.log(tag,'course',i,(await st()).pos,await page.locator('#course span').textContent())
  await page.screenshot({path:`after/course-${tag}-${i}.jpg`,quality:88})
 }
 // Vertical input: E/Q on desktop, ▲/▼ held on touch, passed signed into pilot.update.
 if(mobile){
  assert(await page.locator('#lift').isVisible(),'touch lift visible')
  const cdp=await page.context().newCDPSession(page)
  for(const [id,want] of [['rise',1],['sink',-1]]){
   const b=await page.locator('#'+id).boundingBox(),pt={x:b.x+b.width/2,y:b.y+b.height/2}
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});await page.waitForTimeout(250)
   assert.equal((await page.evaluate(()=>__input)).vertical,want,id)
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(150)
   assert.equal((await page.evaluate(()=>__input)).vertical,0,id+' released')
  }
 }else{
  for(const [k,want] of [['e',1],['q',-1]]){
   await page.keyboard.down(k);await page.waitForTimeout(250)
   assert.equal((await page.evaluate(()=>__input)).vertical,want,k)
   await page.keyboard.up(k);await page.waitForTimeout(120)
   assert.equal((await page.evaluate(()=>__input)).vertical,0,k+' released')
  }
  // Holding a key while opening the atlas must not leave it stuck after closing.
  await page.keyboard.down('a');await page.waitForTimeout(100);await page.keyboard.press('Tab')
  assert.equal((await st()).open,true);await page.keyboard.up('a');await page.keyboard.press('Escape')
  s=await st();assert.equal(s.open,false);assert.equal(s.paused,false);assert.deepEqual(s.keys,[])
  await page.waitForTimeout(150);assert.equal((await page.evaluate(()=>__input)).turn,0,'turn released')
  // X clears the course.
  await page.keyboard.press('x');await page.waitForTimeout(200);assert.equal((await st()).target,null);assert(await page.locator('#course').isHidden())
 }
 // Escape mid-flight still returns home and the bar is intact.
 if(!mobile){await page.keyboard.press('Escape');assert.equal(await glide(),'Glide')}
 await page.close()
}
console.log('errors',errors)
assert.equal(errors.length,0)
console.log('map test passed')
}finally{await browser.close()}
