import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const url=process.argv[2]||pathToFileURL('Vesper.html').href
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu']})
try{
 for(const phone of [false,true]){
 const p=await browser.newPage({viewport:phone?{width:390,height:800}:{width:1180,height:760},hasTouch:phone})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,130))})
 await p.goto(url);await p.waitForSelector('canvas[data-ready]')
 const tap=s=>phone?p.tap(s):p.click(s), key=k=>p.keyboard.press(k)
 const snap=s=>p.screenshot({path:'after/'+s+(phone?'-phone':'')+'.jpg',quality:84})
 await tap('#map');await p.waitForSelector('.atlas-card');await p.waitForTimeout(300)
 await snap('district')
 const count=await p.locator('.atlas-list button').count()
 assert(count>=16)
 const select=async()=>{const b=p.locator('.atlas-list button').filter({hasText:'Moon Belvedere'});await b.scrollIntoViewIfNeeded();await b.click()}
 await select();await p.waitForTimeout(350);await tap('#auto');await p.waitForTimeout(1000)
 assert.equal(await p.getAttribute('#auto','aria-pressed'),'true')
 await snap('toward');await key('l');await p.waitForTimeout(400)
 await snap('direction')
 await key('Escape');await p.waitForTimeout(200);await p.keyboard.down('e');await p.waitForTimeout(550);await p.keyboard.up('e')
 assert.equal(await p.getAttribute('#auto','aria-pressed'),'false')
 await key('x');await p.waitForTimeout(300)
 assert(await p.locator('#course').isHidden())
 await key('r');await p.waitForTimeout(300)
 assert.equal(await p.textContent('#glide'),'Glide')
 console.log(phone?'phone':'desktop',count,errors)
 assert.equal(errors.length,0)
 await p.close()
 }

 // r7-polish: the Rain switch. K and the bar button turn it off and on; the choice survives a reload.
 {
 const p=await browser.newPage({viewport:{width:1180,height:760}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,130))})
 await p.goto(url);await p.waitForSelector('canvas[data-ready]')
 await p.evaluate(()=>{try{localStorage.removeItem('vesper.rain')}catch{}});await p.reload();await p.waitForSelector('canvas[data-ready]')
 const state=()=>p.evaluate(()=>({rain:document.documentElement.dataset.rain,pressed:document.getElementById('rain').getAttribute('aria-pressed'),saved:localStorage.getItem('vesper.rain')}))
 await p.waitForFunction(()=>document.documentElement.dataset.rain==='off',null,{timeout:8000})
 assert.deepEqual(await state(),{rain:'off',pressed:'false',saved:null},'rain starts off by default')
 await p.click('#rain')
 assert.deepEqual(await state(),{rain:'on',pressed:'true',saved:'on'})
 await p.keyboard.press('k')
 await p.waitForFunction(()=>document.documentElement.dataset.rain==='off',null,{timeout:8000}) // dries out, then the draws stop
 assert.deepEqual(await state(),{rain:'off',pressed:'false',saved:'off'})
 await p.reload();await p.waitForSelector('canvas[data-ready]')
 assert.deepEqual(await state(),{rain:'off',pressed:'false',saved:'off'},'off survives a reload')
 await p.click('#rain')
 assert.deepEqual(await state(),{rain:'on',pressed:'true',saved:'on'})
 await p.keyboard.press('k');await p.keyboard.press('k') // off and straight back on
 assert.equal((await state()).rain,'on')
 await p.reload();await p.waitForSelector('canvas[data-ready]')
 assert.deepEqual(await state(),{rain:'on',pressed:'true',saved:'on'},'on survives a reload')
 // Snow: N and the bar button. Rain and snow are exclusive; the lit one turns the weather off.
 const wx=()=>p.evaluate(()=>({rain:document.documentElement.dataset.rain,snow:document.documentElement.dataset.snow,rainP:document.getElementById('rain').getAttribute('aria-pressed'),snowP:document.getElementById('snow').getAttribute('aria-pressed'),saved:localStorage.getItem('vesper.rain')}))
 await p.keyboard.press('n')
 assert.deepEqual(await wx(),{rain:'on',snow:'on',rainP:'false',snowP:'true',saved:'snow'},'rain turns to snow')
 await p.reload();await p.waitForSelector('canvas[data-ready]')
 assert.deepEqual(await wx(),{rain:'on',snow:'on',rainP:'false',snowP:'true',saved:'snow'},'snow survives a reload')
 await p.click('#rain')
 assert.deepEqual(await wx(),{rain:'on',snow:'off',rainP:'true',snowP:'false',saved:'on'},'snow turns back to rain')
 await p.keyboard.press('n');await p.keyboard.press('n')
 await p.waitForFunction(()=>document.documentElement.dataset.rain==='off',null,{timeout:8000})
 assert.deepEqual(await wx(),{rain:'off',snow:'off',rainP:'false',snowP:'false',saved:'off'},'N again stops the snow')
 console.log('rain switch',errors)
 assert.equal(errors.length,0)
 await p.close()
 }
}finally{await browser.close()}
