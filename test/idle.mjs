// Round 3: a hands-off glide hands over to Auto fly after ~6 s; steering takes it back.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
 const page=await browser.newPage({viewport:{width:960,height:600}})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(pathToFileURL('Vesper.html').href)
 await page.waitForSelector('canvas[data-ready]',{timeout:15000})
 await page.locator('#glide').click()
 const pressed=()=>page.locator('#auto').getAttribute('aria-pressed')
 assert.equal(await pressed(),'false')
 await page.waitForFunction(()=>document.querySelector('#auto').getAttribute('aria-pressed')==='true',null,{timeout:40000})
 await page.keyboard.down('a');await page.waitForTimeout(400);await page.keyboard.up('a')
 assert.equal(await pressed(),'false')
 assert.deepEqual(errors,[])
 console.log('idle hand-off ok')
}finally{await browser.close()}
