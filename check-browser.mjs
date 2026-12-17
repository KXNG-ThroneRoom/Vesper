import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {startServer} from './serve.mjs'
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
const allowedOrigin=srv.url
// Verify static /assets/basis/ serving over local HTTP
for(const asset of ['/assets/basis/basis_transcoder.js','/assets/basis/basis_transcoder.wasm']){
 const res=await fetch(allowedOrigin+asset)
 assert.equal(res.status,200,`Expected 200 for ${asset}, got ${res.status}`)
}
const errors=[]
for(const mobile of [false,true]){
const page=await browser.newPage({viewport:mobile?{width:390,height:760}:{width:960,height:600},hasTouch:mobile,reducedMotion:mobile?'reduce':'no-preference'})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
page.on('pageerror',e=>errors.push(e.message))
// In-page blob: (the audio synthesis worker), data:, file:, and local same-origin HTTP requests are allowed.
page.on('request',r=>{
 const u=r.url()
 if(!/^(file|blob|data):/.test(u)&&!u.startsWith(allowedOrigin+'/'))errors.push('external request '+u.slice(0,48))
})
await page.goto(allowedOrigin+'/index.html')
await page.waitForSelector('canvas[data-ready]',{timeout:15000})
const key=k=>page.keyboard.press(k),check=async label=>assert.equal(await page.locator('#glide').textContent(),label)
await check('Glide')
const nav=await page.locator('nav').boundingBox()
console.log('bar',nav)
assert(nav.x>=0&&nav.x+nav.width<=(mobile?390:960))
// Auto fly (2026-12-15): enter from the terrace, pause/resume, take over, re-enter mid-glide, reset. No forced music.
const pressed=async v=>assert.equal(await page.locator('#auto').getAttribute('aria-pressed'),v)
const autoBox=await page.locator('#auto').boundingBox()
assert(autoBox&&autoBox.width>20&&autoBox.x+autoBox.width<=(mobile?390:960),'Auto fly button visible')
if(mobile)await page.tap('#auto');else await key('t')
await check('Pause');await pressed('true')
assert.equal(await page.locator('#play').textContent(),'Music')
await page.waitForTimeout(500)
await key('Space');await check('Resume');await pressed('true')
await key('Space');await check('Pause');await pressed('true')
assert.equal(await page.locator('#play').textContent(),'Music')
if(mobile){
 const s=await page.context().newCDPSession(page)
 for(const [type,x] of [['touchStart',200],['touchMove',300],['touchEnd',0]])await s.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:400}]:[]})
}else{await page.keyboard.down('a');await page.waitForTimeout(250);await page.keyboard.up('a')}
await page.waitForTimeout(150)
await pressed('false');await check('Pause')
if(mobile)await page.tap('#auto');else await key('t')
await pressed('true');await check('Pause')
await page.screenshot({path:'after/auto-'+mobile+'.jpg',quality:90})
await key('r');await check('Glide');await pressed('false')
if(mobile)await page.tap('#ride')
else await key('g')
await check('Pause')
await page.waitForTimeout(650)
assert.equal(await page.locator('#play').textContent(),'Mute')
assert(await page.locator('#problem').isHidden())
await page.screenshot({path:'after/intro'+mobile+'.jpg'})
await key('Space');await check('Resume')
await key('Space');await check('Pause')
await page.keyboard.down('d');await page.waitForTimeout(300);await page.keyboard.up('d')
await key('m');await key('r');await check('Glide')
if(mobile)await page.locator('#glide').tap()
else await key('Space')
await check('Pause')
await page.waitForTimeout(480)
await page.screenshot({path:'after/actual'+mobile+'.jpg',quality:94})
if(mobile){
 const session=await page.context().newCDPSession(page)
 for(const [type,y] of [['touchStart',470],['touchMove',322],['touchEnd',0]])await session.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:220,y}]:[]})
}else{
 for(const k of ['w','a','Shift'])await page.keyboard.down(k)
 await page.waitForTimeout(420)
 for(const k of ['w','a','Shift'])await page.keyboard.up(k)
}
await key('Space');await check('Resume')
await key('Space');await check('Pause')
await key('r');await check('Glide')

for(const k of ['1','2','3','4','5','6','7','8','9']){
 if(mobile)await page.selectOption('#places',k)
 else await key(k)
 await page.waitForTimeout(120)
 assert.equal((await page.locator('#help').textContent()).charAt(0),k)
 if(+k>=5){
  await page.addStyleTag({content:'nav,#help{visibility:hidden}'})
  await page.screenshot({path:'after/'+k+(mobile?'m':'d')+'.jpg',quality:96})
  await page.addStyleTag({content:'nav,#help{visibility:visible}'})
 }
}
await key('r');await check('Glide')
await key('m');await page.waitForTimeout(350)
assert.equal(await page.locator('#play').textContent(),'Mute')
await key('m')
assert.equal(await page.locator('#play').textContent(),'Music')
console.log(mobile?'mobile emulation':'desktop',errors)
await page.close()
}
// Smoke-check standalone single-file fallback (file:// Vesper.html) with zero external requests
{
const page=await browser.newPage({viewport:{width:960,height:600}})
const fileErrors=[]
page.on('console',m=>{if(m.type()==='error')fileErrors.push(m.text().slice(0,300))})
page.on('pageerror',e=>fileErrors.push(e.message))
page.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))fileErrors.push('external request '+r.url().slice(0,48))})
await page.goto(pathToFileURL('Vesper.html').href)
await page.waitForSelector('canvas[data-ready]',{timeout:15000})
console.log('file:// fallback',fileErrors)
await page.close()
assert.equal(fileErrors.length,0)
}
assert.equal(errors.length,0)
}finally{await browser.close();await srv.close()}
