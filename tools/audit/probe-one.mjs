// Single probe summary (r8 audit): ghost/phantom counts at one eye, grouped by the drawn mesh and
// by 10 m cells of the ghost hit points.   node tools/audit/probe-one.mjs x,y,z [...]
import {readFileSync} from 'node:fs'
import {open} from './page.mjs'
const A=await open({out:'after/audit/probe-one'})
try{
 await A.page.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 await A.page.evaluate(()=>window.__freeze())
 for(const e of process.argv.slice(2)){
  const eye=e.split(',').map(Number)
  const r=await A.page.evaluate(eye=>window.__audit.probe(eye,{S:160,step:2,colour:false}),eye)
  const ents=await A.page.evaluate(()=>window.__audit.entries)
  console.log('eye',eye,'rays',r.rays,'agree',r.agree,'ghost',r.ghost,'phantom',r.phantom)
  const g={};for(const q of r.ghosts){const k=q.slice(0,3).map(v=>Math.floor(v/10)*10).join(',');const c=g[k]||(g[k]={n:0,dc:0,dv:0,drawn:{}});c.n++;c.dc+=q[3];c.dv+=q[4];const d=ents[q[5]]?.path||'none';c.drawn[d]=(c.drawn[d]||0)+1}
  for(const [k,c] of Object.entries(g).sort((a,b)=>b[1].n-a[1].n).slice(0,12))console.log('  ghost cell',k,c.n,'mean dc',(c.dc/c.n).toFixed(1),'mean dv',(c.dv/c.n).toFixed(1),JSON.stringify(c.drawn).slice(0,160))
  const p={};for(const q of r.phantoms){const d=(ents[q[5]]?.path||'?')+' '+(ents[q[5]]?.defs||'');p[d]=(p[d]||0)+1}
  console.log('  phantom by mesh',JSON.stringify(Object.entries(p).sort((a,b)=>b[1]-a[1]).slice(0,8)))
 }
}finally{await A.close()}
