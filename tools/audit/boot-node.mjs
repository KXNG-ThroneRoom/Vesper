// Boot breakdown in node (r8 audit, item 4): architecture() with a clock mark before every top-level
// statement (the same esbuild instrumentation as the browser audit page), three runs.
//   node tools/audit/boot-node.mjs [out=after/audit/boot-node.json]
import {build} from 'esbuild'
import {writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {timingPlugin} from './page.mjs'
mkdirSync('after/audit',{recursive:true})
const file=resolve('after/audit/_arch-timed.mjs')
await build({stdin:{contents:"export {architecture} from './architecture.js'",resolveDir:resolve('src')},bundle:true,format:'esm',platform:'node',outfile:file,plugins:[timingPlugin()],external:['three'],
 nodePaths:[resolve('../../../node_modules'),resolve('node_modules')],logLevel:'error'})
const {architecture}=await import(pathToFileURL(file).href)
const T=await import('three')
const runs=[]
for(let r=0;r<3;r++){
 globalThis.__archT=[]
 const t0=performance.now();architecture(new T.Scene(),{clock:{value:0}});const total=performance.now()-t0
 const t=globalThis.__archT,steps={}
 for(let i=1;i<t.length;i++)steps[t[i-1][0]+' '+t[i-1][1]]=t[i][2]-t[i-1][2]
 runs.push({total,steps})
}
const keys=Object.keys(runs[0].steps),med=k=>{const v=runs.map(r=>r.steps[k]).sort((a,b)=>a-b);return v[1]}
const rows=keys.map(k=>({step:k,ms:+med(k).toFixed(1)})).sort((a,b)=>b.ms-a.ms)
const out={totals:runs.map(r=>Math.round(r.total)),rows}
writeFileSync(process.argv[2]||'after/audit/boot-node.json',JSON.stringify(out,null,1))
console.log('architecture() totals ms',out.totals.join(', '));for(const r of rows.slice(0,25))console.log(String(r.ms).padStart(8),' ',r.step)
