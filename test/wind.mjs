// Run with node test/wind.mjs. Things that wave in the wind must keep a steady rate however long the
// clock has run. A phase written clock*(rate+k*gust) speeds up without limit (its rate picks up
// clock*d(gust)/dt): after ten minutes the banners buzzed at 20-60 Hz. Phases use windGustInt instead.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {windGust,windGustInt,windGLSL} from '../src/wind.js'

// windGustInt is the time integral of windGust (exact in a steady wind, close while it veers).
let worst=0
for(const [x,z] of [[-24,-395],[135,-308],[288,-200],[0,0],[-400,300]])
 for(let t=0;t<3600;t+=1.3){
  const d=(windGustInt(x,z,t+.005)-windGustInt(x,z,t-.005))/.01
  worst=Math.max(worst,Math.abs(d-windGust(x,z,t)))
 }
assert.ok(worst<.4,'windGustInt drifts from the gust: '+worst.toFixed(3))

// A phase built on it keeps its rate after an hour of play (great banner: 1.9 + 1.3*gust rad/s).
const rate=(f,t)=>{let m=0;for(let s=t;s<t+60;s+=.5)m=Math.max(m,Math.abs(f(s+.01)-f(s-.01))/.02);return m}
const great=t=>1.9*t+1.3*windGustInt(-24,-395,t)
assert.ok(rate(great,3600)<3.5,'great banner rate after an hour '+rate(great,3600).toFixed(2))

// No shader in the cloth or the shared wind multiplies the clock by something that changes with it.
const bad=/clock\s*\*\s*\(|\)\s*\*\s*clock|\bt\s*\*\s*\([^)]*\bg\b/
for(const [name,src] of [['wind.js windGLSL',windGLSL],['banners.js',readFileSync(new URL('../src/banners.js',import.meta.url),'utf8')]]){
 const hit=src.split('\n').find(l=>!/^\s*\/\//.test(l)&&bad.test(l.replace(/\/\/.*$/,'')))
 assert.ok(!hit,name+': clock times a changing rate: '+hit)
}
console.log('test/wind.mjs passed: gust integral within',worst.toFixed(3),'great banner',(rate(great,3600)/6.283).toFixed(2),'Hz after an hour')
