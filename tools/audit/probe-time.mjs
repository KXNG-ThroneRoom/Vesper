// Timing breakdown of one audit probe face (ID pass, two film renders, world.cast loop).
import {readFileSync} from 'node:fs'
import {open} from './page.mjs'
const A=await open({out:'after/audit/probe-one'})
try{
 await A.page.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 await A.page.evaluate(()=>window.__freeze())
 for(let rep=0;rep<3;rep++)console.log(await A.page.evaluate(()=>{
  const {T,world}=window.__A,au=window.__audit,pc=new T.PerspectiveCamera(90,1,.24,4600)
  pc.position.set(-20,-60,-200);pc.lookAt(-20,-60,-300);pc.updateMatrixWorld()
  const t=[performance.now()];au.idPass(pc,160);t.push(performance.now());au.look(pc,160);t.push(performance.now());au.look(pc,160,true);t.push(performance.now())
  const a=new T.Vector3(-20,-60,-200),b=new T.Vector3();let n=0
  const d=new T.Vector3();for(let i=0;i<6400;i++){d.set(Math.sin(i),Math.cos(i*1.3),-Math.abs(Math.sin(i*.7))).normalize();if(au.castRay(a,d,300))n++}
  t.push(performance.now())
  return t.slice(1).map((v,i)=>(v-t[i]).toFixed(1)).join(' ms, ')+' ms (id, full, bare, 6400 casts)'
 }))
}finally{await A.close()}
