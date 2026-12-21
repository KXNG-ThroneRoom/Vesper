// Side-by-side census of lab runs: node tools/render/census-table.mjs a/lab.json b/lab-x.json ... [--fam civic-ivory,towers]
import {readFileSync} from 'node:fs'
const files=process.argv.slice(2).filter(a=>!a.startsWith('--'))
const fi=process.argv.indexOf('--fam'),want=fi>0?process.argv[fi+1].split(','):null
const runs=files.map(f=>[f.replace(/^after\/render\//,''),JSON.parse(readFileSync(f,'utf8'))])
const views=Object.keys(runs[0][1].views)
for(const v of views){
 const fams=new Set();for(const [,r] of runs)for(const [f,a] of Object.entries(r.views[v]?.census?.families??{}))if(a.share>.01&&f!=='sky')fams.add(f)
 console.log(`\n${v}`)
 console.log('  '+'family'.padEnd(16)+runs.map(([n])=>n.slice(0,22).padStart(24)).join(''))
 console.log('  '+'frame mean'.padEnd(16)+runs.map(([,r])=>String(r.views[v]?.census?.meanLuma??'-').padStart(24)).join(''))
 for(const f of fams){if(want&&!want.includes(f))continue
  console.log('  '+f.padEnd(16)+runs.map(([,r])=>{const a=r.views[v]?.census?.families?.[f];return (a?`${a.luma.toFixed(3)} p95 ${a.p95.toFixed(2)} g${(a.gainLin??0).toFixed(2)}`:'-').padStart(24)}).join(''))}
}
